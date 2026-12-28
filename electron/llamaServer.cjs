'use strict';
/**
 * electron/llamaServer.cjs
 * Runs llama.cpp's `llama-server` (the chat engine) for ONE chat model at a time and streams chat answers from it.
 * Same idea as sdServer.cjs: a local process on 127.0.0.1, started on demand, stopped to free memory.
 * Loopback traffic uses Node's own fetch on purpose: it must never be routed through a proxy.
 * No electron dependency (tested with a mock server: tests/mock-llama-server.cjs).
 */
const { spawn } = require('child_process');
const net = require('net');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

/** Command line for llama-server. Pure, unit tested. */
function buildArgs({ model, mmproj, port, ctx = 8192, gpuLayers = 999, threads = 0, nCpuMoe = 0, imageMinTokens = 0 }) {
  if (!model) throw new Error('No chat model file was given.');
  const args = ['-m', model, '--host', '127.0.0.1', '--port', String(port), '-c', String(Math.max(512, Math.round(ctx))), '-ngl', String(Math.max(0, Math.round(gpuLayers))), '--jinja', '-np', '1', '--no-webui'];
  if (mmproj) {
    args.push('--mmproj', mmproj);
    // Qwen-VL / Qwen3.5 style models read small pictures badly with the default token budget; the llama.cpp web page uses more.
    if (imageMinTokens > 0) args.push('--image-min-tokens', String(Math.round(imageMinTokens)));
  }
  if (threads > 0) args.push('-t', String(Math.round(threads)));
  if (nCpuMoe > 0) args.push('--n-cpu-moe', String(Math.round(nCpuMoe)));   // mixture-of-experts: experts of the first N layers stay in RAM
  return args;
}

/** Plain-language explanation of llama-server's error output. */
function explainLlamaError(log) {
  const text = String(log || '');
  const lines = text.split(/\r?\n/).filter((l) => /error|failed|unable|cannot|invalid|unknown/i.test(l)).slice(-4);
  const tail = lines.join(' | ').slice(0, 260);
  let hint = '';
  if (/out of memory|OOM|cudaMalloc|failed to allocate|alloc.*failed|VK_ERROR_OUT_OF|insufficient memory/i.test(text)) hint = 'Not enough memory for this chat model. Pick a smaller chat model, lower the context size in Prompt settings, or set "GPU layers" lower (for example 20).';
  else if (/failed to load model|unable to load model|llama_model_load|bad magic|invalid magic|gguf/i.test(text) && /fail|error|invalid|unable/i.test(text)) hint = 'The chat engine could not read this model file. It may be damaged or not a chat model. Download it again, or choose another model.';
  else if (/mmproj|clip_model_load|vision/i.test(text) && /fail|error|unable/i.test(text)) hint = 'The picture-reading file (mmproj) does not match this model. Remove it from this model, or use the matching file.';
  else if (/ggml_cuda_init|no CUDA-capable|CUDA driver|cudart|nvcuda/i.test(text)) hint = 'The NVIDIA/CUDA chat engine could not start. Update your NVIDIA driver, or reinstall the chat engine with the Vulkan or CPU build.';
  else if (/vulkan/i.test(text) && /fail|error|not found/i.test(text)) hint = 'The Vulkan chat engine could not start. Update your graphics driver, or reinstall the chat engine with the CPU build.';
  return { hint, tail };
}

/** Parses Server-Sent-Event text. `state.buf` carries an unfinished line between chunks. Returns the events found. */
function parseSse(chunk, state) {
  state.buf = (state.buf || '') + chunk;
  const out = [];
  let idx;
  while ((idx = state.buf.search(/\r?\n/)) >= 0) {
    const line = state.buf.slice(0, idx);
    state.buf = state.buf.slice(idx + (state.buf[idx] === '\r' ? 2 : 1));
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (!data) continue;
    if (data === '[DONE]') { out.push({ done: true }); continue; }
    try { out.push({ json: JSON.parse(data) }); } catch { /* partial or foreign line: ignore */ }
  }
  return out;
}

class LlamaServer {
  /** @param {{emit?:Function, command?:string, prefixArgs?:string[]}} o  command/prefixArgs let tests run a mock. */
  constructor({ emit, command, prefixArgs } = {}) {
    this.emitFn = emit || (() => {});
    this.command = command || null;
    this.prefixArgs = prefixArgs || [];
    this.proc = null;
    this.port = 0;
    this.state = 'stopped'; // stopped | loading | ready | error
    this.modelId = null;
    this.vision = false;
    this.log = '';
    this.error = '';
    this.busy = false;
    this.starting = null;
    this.idleTimer = null;
    this.idleMinutes = 15;
    this.signature = '';
  }

  emit(evt) { this.emitFn(evt); }
  setState(state, extra = {}) { this.state = state; this.emit({ type: 'runtime', state, modelId: this.modelId, ...extra }); }
  info() { return { state: this.state, modelId: this.modelId, vision: this.vision, busy: this.busy, error: this.error, port: this.port }; }
  /** Debug view: the exact command line of the running server and what it printed about the picture reader. */
  debugInfo() { return { args: this.lastArgs || [], vision: this.vision, mmprojLines: String(this.log || '').split(/\r?\n/).filter((l) => /mmproj|mtmd|clip_model|multimodal|image[-_]min/i.test(l)).slice(-8) }; }

  clearIdle() { if (this.idleTimer) { clearTimeout(this.idleTimer); this.idleTimer = null; } }
  armIdle() {
    this.clearIdle();
    if (!this.idleMinutes || this.idleMinutes <= 0 || this.state !== 'ready') return;
    this.idleTimer = setTimeout(() => { if (!this.busy) void this.stop('idle'); }, this.idleMinutes * 60000);
  }

  /**
   * Starts (or reuses) the server for this model. `spec` = {exe, modelId, model, mmproj, ctx, gpuLayers, threads}.
   * Resolves when /health says the model is loaded.
   */
  async ensure(spec) {
    const signature = JSON.stringify([spec.exe, spec.model, spec.mmproj || '', spec.ctx, spec.gpuLayers, spec.threads || 0, spec.nCpuMoe || 0, spec.imageMinTokens || 0]);
    if (this.state === 'ready' && this.signature === signature && this.proc) { this.armIdle(); return this.info(); }
    if (this.starting) { await this.starting.catch(() => {}); return this.ensure(spec); }
    this.starting = this.startNew(spec, signature);
    try { return await this.starting; }
    catch (err) {
      // An older llama-server does not know --image-min-tokens and exits at once: start again without it (pictures still work).
      if (spec.imageMinTokens && spec.mmproj && /image-min-tokens|unknown argument|invalid argument|unrecognized/i.test(`${this.log}\n${err && err.message}`)) {
        return this.ensure({ ...spec, imageMinTokens: 0 });
      }
      throw err;
    } finally { this.starting = null; }
  }

  async startNew(spec, signature) {
    await this.stop('switch');
    this.log = '';
    this.error = '';
    this.modelId = spec.modelId;
    this.vision = Boolean(spec.mmproj);
    this.setState('loading');
    const port = await freePort();
    const args = [...this.prefixArgs, ...buildArgs({ ...spec, port })];
    this.lastArgs = [spec.exe, ...args];
    if (process.env.IMGSEA_DEBUG || process.env.NODE_ENV === 'development') console.log('[llama-server] start:', this.lastArgs.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(' '));
    const cmd = this.command || spec.exe;
    let proc;
    try {
      proc = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      this.fail(`Could not start the chat engine: ${e.message}`);
      throw new Error(this.error);
    }
    this.proc = proc;
    this.port = port;
    const onData = (b) => { this.log = (this.log + b.toString()).slice(-20000); };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    let exited = null;
    proc.on('exit', (code, sig) => { exited = { code, sig }; if (this.proc === proc) { this.proc = null; if (this.state !== 'stopped') this.fail(this.describeExit(code, sig)); } });
    proc.on('error', (e) => { exited = { code: -1, sig: null, err: e }; if (this.proc === proc) { this.proc = null; this.fail(`Could not start the chat engine: ${e.message}`); } });

    const deadline = Date.now() + (spec.timeoutMs || 10 * 60000);
    for (;;) {
      if (exited || this.proc !== proc) throw new Error(this.error || this.describeExit(exited && exited.code, exited && exited.sig));
      if (Date.now() > deadline) { await this.stop('timeout'); this.fail('The chat model took too long to load.'); throw new Error(this.error); }
      try {
        const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(2000) });
        if (r.status === 200) break;
      } catch { /* not listening yet */ }
      await sleep(250);
    }
    this.signature = signature;
    this.setState('ready');
    this.armIdle();
    return this.info();
  }

  describeExit(code, sig) {
    const { hint, tail } = explainLlamaError(this.log);
    return `The chat engine stopped${code != null ? ` (code ${code})` : sig ? ` (${sig})` : ''}.${hint ? ` ${hint}` : ''}${tail ? ` Details: ${tail}` : ''}`;
  }

  fail(message) {
    this.error = message;
    this.signature = '';
    this.setState('error', { error: message });
  }

  async stop(reason = 'manual') {
    this.clearIdle();
    const proc = this.proc;
    this.proc = null;
    const was = this.state;
    if (proc) {
      await new Promise((resolve) => {
        const t = setTimeout(() => { try { proc.kill('SIGKILL'); } catch { /* gone */ } resolve(); }, 4000);
        proc.once('exit', () => { clearTimeout(t); resolve(); });
        try { proc.kill(); } catch { clearTimeout(t); resolve(); }
      });
    }
    this.signature = '';
    this.vision = false;
    if (was !== 'stopped') { this.state = 'stopped'; this.error = ''; this.emit({ type: 'runtime', state: 'stopped', modelId: this.modelId, reason }); }
    this.modelId = reason === 'switch' ? this.modelId : null;
    return this.info();
  }

  /**
   * Streams one chat answer. body = OpenAI-style {messages, temperature, top_p, max_tokens, response_format}.
   * onDelta(text) is called for every piece. Resolves {text, finishReason, usage}.
   */
  async chat(body, { signal, onDelta } = {}) {
    if (this.state !== 'ready' || !this.port) throw new Error('The chat model is not loaded.');
    if (this.busy) throw new Error('The chat model is still answering another message.');
    if (!this.vision && JSON.stringify(body.messages || []).includes('"image_url"')) throw new Error('The chat model is running without its picture reader (mmproj), so it cannot see the attached picture. Choose a model marked "Sees pictures" or add its picture-reader file, then send again.');
    this.busy = true;
    this.clearIdle();
    const ac = new AbortController();
    const relay = () => ac.abort();
    if (signal) { if (signal.aborted) ac.abort(); else signal.addEventListener('abort', relay, { once: true }); }
    try {
      const res = await fetch(`http://127.0.0.1:${this.port}/v1/chat/completions`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ac.signal,
        body: JSON.stringify({ model: 'local', stream: true, chat_template_kwargs: { enable_thinking: false }, ...body }),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`The chat engine answered HTTP ${res.status}${txt ? `: ${txt.slice(0, 240)}` : ''}${/image|mmproj|multimodal/i.test(txt) ? ' (this model cannot read pictures)' : ''}`);
      }
      const dec = new TextDecoder();
      const st = { buf: '' };
      let text = '';
      let finishReason = null;
      let usage = null;
      for await (const part of res.body) {
        for (const ev of parseSse(dec.decode(part, { stream: true }), st)) {
          if (ev.done) continue;
          const j = ev.json;
          const choice = j.choices && j.choices[0];
          const piece = choice && choice.delta && typeof choice.delta.content === 'string' ? choice.delta.content : '';
          if (piece) { text += piece; if (onDelta) onDelta(piece); }
          if (choice && choice.finish_reason) finishReason = choice.finish_reason;
          if (j.usage) usage = j.usage;
        }
      }
      return { text, finishReason, usage };
    } catch (err) {
      if (ac.signal.aborted) { const e = new Error('Stopped.'); e.aborted = true; throw e; }
      throw err;
    } finally {
      this.busy = false;
      if (signal) signal.removeEventListener('abort', relay);
      this.armIdle();
    }
  }
}

module.exports = { LlamaServer, buildArgs, parseSse, explainLlamaError, freePort };
