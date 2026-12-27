'use strict';
/**
 * electron/resources.cjs: live RAM / CPU / GPU / disk numbers for the monitor window, and the VRAM limit.
 *
 * What is measured, and how (nothing is guessed):
 *  - RAM and CPU: the operating system (os module). CPU % = change in busy time between two samples.
 *  - NVIDIA GPU: `nvidia-smi` (name, total / used memory, load, temperature, memory per process id). Other GPUs: not measurable
 *    from here, so the window says so instead of showing made-up numbers.
 *  - Our own model processes (image engine, chat engine): their RAM from the OS and, on NVIDIA, their VRAM by process id.
 *  - Disk: free space of the models and pictures folders.
 *
 * What the VRAM limit really does (it is a budget, not a hard wall; no program can cap another program's VRAM):
 *  - image engine: if the model files do not fit in the budget, the engine starts in its low-memory mode (weights offloaded to RAM, tiled VAE);
 *  - chat engine: the number of layers placed on the GPU is reduced so that they fit in the budget, the rest runs on the CPU.
 */
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');

const run = (cmd, args, timeout = 4000) => new Promise((resolve) => {
  try { execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }, (err, out) => resolve(err ? null : String(out || ''))); } catch { resolve(null); }
});

/* ---------------------------------- parsers ---------------------------------- */
const num = (s) => { const n = Number(String(s).replace(/[^\d.\-]/g, '')); return Number.isFinite(n) && /\d/.test(String(s)) ? n : null; };

/** `nvidia-smi --query-gpu=index,name,memory.total,memory.used,utilization.gpu,temperature.gpu --format=csv,noheader,nounits` */
function parseNvidiaGpus(csv) {
  return String(csv || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const [index, name, total, used, util, temp] = l.split(',').map((s) => s.trim());
    return { index: Number(index) || 0, vendor: 'nvidia', name, totalMB: num(total) || 0, usedMB: num(used), utilPercent: num(util), tempC: num(temp) };
  }).filter((g) => g.name);
}
/** `nvidia-smi --query-compute-apps=pid,used_memory --format=csv,noheader,nounits` -> { pid: MB } (Windows drivers may print [N/A]) */
function parseNvidiaApps(csv) {
  const out = {};
  for (const l of String(csv || '').split(/\r?\n/)) { const [pid, mb] = l.split(',').map((s) => s.trim()); const v = num(mb); if (/^\d+$/.test(pid || '') && v != null) out[pid] = v; }
  return out;
}
/** `tasklist /FI "PID eq N" /FO CSV /NH` -> working set in MB, or null */
function parseTasklistMB(csv) {
  const m = /"([\d.,\s]+)\s*K"\s*$/m.exec(String(csv || '').trim());
  if (!m) return null; const kb = Number(m[1].replace(/[^\d]/g, '')); return Number.isFinite(kb) ? kb / 1024 : null;
}
/** Percent busy between two os.cpus() snapshots. */
function cpuPercent(prev, cur) {
  if (!prev || !cur) return null;
  let idle = 0, total = 0;
  for (let i = 0; i < cur.length && i < prev.length; i++) {
    const a = prev[i].times, b = cur[i].times;
    const ta = a.user + a.nice + a.sys + a.idle + a.irq, tb = b.user + b.nice + b.sys + b.idle + b.irq;
    total += tb - ta; idle += b.idle - a.idle;
  }
  return total > 0 ? Math.max(0, Math.min(100, Math.round(((total - idle) / total) * 100))) : null;
}

/* -------------------------------- the VRAM budget ------------------------------- */
/** The most VRAM ImgSea may plan for, in bytes (0 = no limit set). */
function budgetBytes(limitGB, totalMB) {
  const lim = Number(limitGB);
  if (!Number.isFinite(lim) || lim <= 0) return 0;
  const cap = totalMB > 0 ? totalMB * 1024 * 1024 : Infinity;
  return Math.min(lim * 1024 ** 3, cap);
}
/** 'low' when the model files do not fit in the budget (a little headroom is kept for working memory); otherwise the person's own mode. */
function imageMemoryMode(configMode, limitGB, totalMB, modelBytes) {
  if (configMode !== 'auto') return configMode;           // the person chose Low or High on purpose: respected
  const b = budgetBytes(limitGB, totalMB);
  if (!b || !modelBytes) return configMode;
  return modelBytes * 1.2 > b ? 'low' : configMode;
}
/** How many chat-model layers to put on the GPU: all (the configured number) when they fit, else the share that fits. */
function chatGpuLayers(configLayers, limitGB, totalMB, modelBytes, blockCount, ctx = 8192) {
  const b = budgetBytes(limitGB, totalMB);
  if (!b || !modelBytes || !blockCount || configLayers <= 0) return configLayers;
  const work = 400 * 1024 ** 2 + (Math.max(512, ctx) / 1024) * 64 * 1024 ** 2;    // buffers + a rough KV-cache allowance
  const room = b - work;
  if (room >= modelBytes) return configLayers;
  if (room <= 0) return 0;
  return Math.min(configLayers, Math.max(0, Math.floor(blockCount * (room / modelBytes))));
}

/** Reads `<arch>.block_count` from the start of a GGUF file (null if not found). Only the small metadata header is read. */
function ggufBlockCount(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(1024 * 1024); const n = fs.readSync(fd, buf, 0, buf.length, 0); return ggufBlockCountFromBuffer(buf.subarray(0, n));
  } catch { return null; } finally { if (fd != null) try { fs.closeSync(fd); } catch { /* ignore */ } }
}
function ggufBlockCountFromBuffer(b) { const i = ggufInfoFromBuffer(b); return i ? i.blockCount : null; }

/** Reads `<arch>.block_count` and `<arch>.expert_count` (a mixture-of-experts model has experts) from a GGUF header. */
function ggufInfoFromBuffer(b) {
  try {
    if (b.length < 24 || b.toString('latin1', 0, 4) !== 'GGUF') return null;
    const nKV = Number(b.readBigUInt64LE(16)); let o = 24;
    const sizes = { 0: 1, 1: 1, 2: 2, 3: 2, 4: 4, 5: 4, 6: 4, 7: 1, 10: 8, 11: 8, 12: 8 };
    const readStr = () => { const len = Number(b.readBigUInt64LE(o)); o += 8; const s = b.toString('utf8', o, o + len); o += len; return s; };
    const skip = (t) => {
      if (t === 8) { const len = Number(b.readBigUInt64LE(o)); o += 8 + len; return; }
      if (t === 9) { const et = b.readUInt32LE(o); const cnt = Number(b.readBigUInt64LE(o + 4)); o += 12; for (let i = 0; i < cnt; i++) { skip(et); if (o > b.length) throw new Error('cut'); } return; }
      o += sizes[t]; if (!sizes[t]) throw new Error('type');
    };
    const num = (t) => (t === 4 || t === 5 ? b.readUInt32LE(o) : t === 10 || t === 11 ? Number(b.readBigUInt64LE(o)) : null);
    let blockCount = null, expertCount = 0;
    for (let i = 0; i < nKV; i++) {
      const key = readStr(); const t = b.readUInt32LE(o); o += 4;
      if (key.startsWith('tokenizer.')) break;                  // the model's own numbers come before the word list
      if (/\.block_count$/.test(key)) { const v = num(t); if (v != null) blockCount = v; }
      if (/\.expert_count$/.test(key)) { const v = num(t); if (v != null) expertCount = v; }
      skip(t);
      if (o > b.length) break;
    }
    return blockCount == null ? null : { blockCount, expertCount };
  } catch { return null; }                                      // unknown or cut header
}
function ggufInfo(file) {
  let fd;
  try { fd = fs.openSync(file, 'r'); const buf = Buffer.alloc(1024 * 1024); const n = fs.readSync(fd, buf, 0, buf.length, 0); return ggufInfoFromBuffer(buf.subarray(0, n)); } catch { return null; } finally { if (fd != null) try { fs.closeSync(fd); } catch { /* ignore */ } }
}

/**
 * Mixture-of-experts models keep most of their size in "expert" tensors that only a few are used per word. llama.cpp can keep the
 * experts of the first N layers in normal RAM (`--n-cpu-moe N`) and everything else (attention, which is small) on the GPU.
 * Returns how many layers need that, or 0 when the whole model fits the GPU budget. The share of non-expert weights is an
 * ESTIMATE (about 12% for Qwen3-30B-A3B style models), so this is a starting point, not a measurement.
 */
const NON_EXPERT_SHARE = 0.12;
function chatMoeCpuLayers({ limitGB = 0, totalMB = 0, modelBytes = 0, blockCount = 0, expertCount = 0, ctx = 8192 }) {
  if (!(expertCount > 1) || !modelBytes || !blockCount || !totalMB) return 0;
  const b = limitGB > 0 ? budgetBytes(limitGB, totalMB) : totalMB * 1024 ** 2 * 0.9;
  const work = 400 * 1024 ** 2 + (Math.max(512, ctx) / 1024) * 64 * 1024 ** 2;
  const room = b - work;
  if (room >= modelBytes) return 0;
  const fixed = modelBytes * NON_EXPERT_SHARE;
  if (room <= fixed) return blockCount;                          // not even attention fits: all experts stay in RAM
  const perLayer = (modelBytes - fixed) / blockCount;
  const onGpu = Math.max(0, Math.min(blockCount, Math.floor((room - fixed) / perLayer)));
  return blockCount - onGpu;
}

/* ----------------------------------- sampling ----------------------------------- */
function createMonitor({ getProcs = () => [], diskPaths = () => ({}), platform = process.platform, exec = run, osApi = os } = {}) {
  let prevCpu = null;
  async function procRamMB(pid) {
    if (!pid) return null;
    if (platform === 'win32') return parseTasklistMB(await exec('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH']));
    const out = await exec('ps', ['-o', 'rss=', '-p', String(pid)]); const kb = out ? Number(out.trim()) : NaN; return Number.isFinite(kb) ? kb / 1024 : null;
  }
  async function disk(p) {
    if (!p) return null;
    try { const st = await fs.promises.statfs(p); return { path: p, freeBytes: Number(st.bavail) * Number(st.bsize), totalBytes: Number(st.blocks) * Number(st.bsize) }; } catch { return null; }
  }
  async function sample() {
    const total = osApi.totalmem(), free = osApi.freemem();
    const cpus = osApi.cpus(); const cpu = cpuPercent(prevCpu, cpus); prevCpu = cpus;
    const [gpuCsv, appsCsv] = await Promise.all([
      exec('nvidia-smi', ['--query-gpu=index,name,memory.total,memory.used,utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits']),
      exec('nvidia-smi', ['--query-compute-apps=pid,used_memory', '--format=csv,noheader,nounits']),
    ]);
    const gpus = parseNvidiaGpus(gpuCsv); const apps = parseNvidiaApps(appsCsv);
    const procs = await Promise.all(getProcs().map(async (p) => ({ kind: p.kind, modelId: p.modelId || null, state: p.state || '', pid: p.pid || null, ramMB: await procRamMB(p.pid), vramMB: p.pid && apps[String(p.pid)] != null ? apps[String(p.pid)] : null })));
    const paths = diskPaths();
    return {
      at: Date.now(), platform,
      ram: { totalMB: total / 1024 ** 2, usedMB: (total - free) / 1024 ** 2, freeMB: free / 1024 ** 2 },
      cpu: { percent: cpu, cores: cpus.length, model: (cpus[0] && cpus[0].model || '').trim() },
      gpus, gpuLive: gpus.length > 0, vramPerProcess: Object.keys(apps).length > 0,
      procs, disk: { models: await disk(paths.models), outputs: await disk(paths.outputs) },
    };
  }
  return { sample };
}

module.exports = { ggufInfo, ggufInfoFromBuffer, chatMoeCpuLayers, createMonitor, parseNvidiaGpus, parseNvidiaApps, parseTasklistMB, cpuPercent, budgetBytes, imageMemoryMode, chatGpuLayers, ggufBlockCount, ggufBlockCountFromBuffer };
