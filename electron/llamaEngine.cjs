'use strict';
const EV = require('./engineVersions.cjs');
/**
 * electron/llamaEngine.cjs
 * Installs and manages llama.cpp's `llama-server` (the CHAT engine; the image engine is sdEngine.cjs).
 *   - picks the right build for this PC (CUDA 12 / Vulkan / CPU / Metal-macOS)
 *   - downloads the newest release from GitHub with the resumable downloader, checks SHA-256 when GitHub publishes one,
 *     unpacks it and checks that it starts; falls back to the next build if the first cannot start
 *   - or the user points to their own llama-server ("Locate")
 * Licence of llama.cpp: MIT (see THIRD_PARTY_LICENSES.md). It is downloaded by the user, not bundled.
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { execFile } = require('child_process');
const engine = require('./downloadEngine.cjs');
const { extractZip } = require('./unzip.cjs');

const REPO = 'ggml-org/llama.cpp';
const GH = 'https://github.com';

const VARIANTS = {
  cuda12: {
    label: 'NVIDIA GPU (CUDA 12)', detail: 'Fastest on GeForce/RTX cards. Needs a recent NVIDIA driver.',
    platform: 'win32', assets: [/^llama-.*-bin-win-cuda-12[\d.]*-x64\.zip$/, /^cudart-llama-bin-win-cuda-12[\d.]*-x64\.zip$/],
  },
  cuda13: {
    label: 'NVIDIA GPU (CUDA 13)', detail: 'Fastest on recent GeForce/RTX cards. Needs a very recent NVIDIA driver (580 or newer).',
    platform: 'win32', assets: [/^llama-.*-bin-win-cuda-13[\d.]*-x64\.zip$/, /^cudart-llama-bin-win-cuda-13[\d.]*-x64\.zip$/],
  },
  vulkan: {
    label: 'GPU (Vulkan)', detail: 'Works on NVIDIA, AMD and Intel graphics cards.',
    platform: ['win32', 'linux'], assets: { win32: [/^llama-.*-bin-win-vulkan-x64\.zip$/], linux: [/^llama-.*-bin-ubuntu-vulkan-x64\.tar\.gz$/] },
  },
  metal: {
    label: 'Apple GPU (Metal)', detail: 'Uses the GPU of Apple Silicon Macs.',
    platform: 'darwin', assets: [/^llama-.*-bin-macos-arm64\.tar\.gz$/],
  },
  cpu: {
    label: 'CPU only', detail: 'Works everywhere but is much slower.',
    platform: ['win32', 'linux', 'darwin'], assets: { win32: [/^llama-.*-bin-win-cpu-x64\.zip$/], linux: [/^llama-.*-bin-ubuntu-x64\.tar\.gz$/], darwin: [/^llama-.*-bin-macos-x64\.tar\.gz$/] },
  },
};

/** Ordered list (best first) of builds that suit this machine. */
function recommendVariants(hw) {
  const { platform, arch } = hw;
  const gpus = hw.gpus || [];
  const nvidia = gpus.some((g) => g.vendor === 'nvidia');
  const anyGpu = gpus.some((g) => ['nvidia', 'amd', 'intel'].includes(g.vendor));
  let ids = [];
  if (platform === 'darwin') ids = arch === 'arm64' ? ['metal'] : ['cpu'];
  else if (arch !== 'x64') ids = [];
  else if (platform === 'win32') ids = nvidia ? ['cuda12', 'cuda13', 'vulkan', 'cpu'] : anyGpu ? ['vulkan', 'cpu'] : ['cpu'];
  else if (platform === 'linux') ids = anyGpu ? ['vulkan', 'cpu'] : ['cpu'];
  return ids.map((id) => ({ id, ...VARIANTS[id] }));
}

function assetPatterns(variantId, platform) {
  const v = VARIANTS[variantId];
  if (!v) throw new Error(`Unknown chat engine build "${variantId}".`);
  return Array.isArray(v.assets) ? v.assets : v.assets[platform] || [];
}

/** Every build this platform could use (for a manual choice when the automatic detection is wrong). */
function allVariants(hw) {
  const { platform, arch } = hw;
  const ok = (v) => (Array.isArray(v.platform) ? v.platform.includes(platform) : v.platform === platform);
  if (platform === 'darwin') return arch === 'arm64' ? ['metal', 'cpu'].map((id) => ({ id, ...VARIANTS[id] })) : [{ id: 'cpu', ...VARIANTS.cpu }];
  if (arch !== 'x64') return [];
  return Object.keys(VARIANTS).filter((id) => ok(VARIANTS[id])).map((id) => ({ id, ...VARIANTS[id] }));
}

function pickAssets(variantId, platform, assets) {
  const picked = [];
  const pats = assetPatterns(variantId, platform);
  for (let i = 0; i < pats.length; i++) {
    const re = pats[i];
    const hit = assets.find((a) => re.test(a.name));
    if (!hit) {
      if (i > 0) continue;   // the second file (cudart runtime DLLs) is optional: newer builds may not ship it
      const e = new Error(`The latest llama.cpp release has no "${VARIANTS[variantId].label}" build for this system (looked for ${re}).`);
      e.code = 'engine-asset-missing';
      throw e;
    }
    picked.push(hit);
  }
  return picked;
}

/** Does this GPU/CPU build need to be unpacked with tar (macOS and Linux builds are .tar.gz)? */
const isTar = (name) => /\.tar\.gz$/i.test(name);

function parseAssetsHtml(html, tag, repo = REPO) {
  const out = [];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const re = new RegExp(`/${esc(repo)}/releases/download/${esc(tag)}/([^"]+)"`, 'g');
  let m;
  while ((m = re.exec(html))) {
    const name = decodeURIComponent(m[1]);
    if (out.some((a) => a.name === name)) continue;
    const after = html.slice(m.index, m.index + 4000);
    const next = /releases\/download\//.exec(after.slice(30));
    const window = next ? after.slice(0, next.index + 30) : after;
    const sha = /sha256:([0-9a-f]{64})/.exec(window);
    out.push({ name, url: `${GH}/${repo}/releases/download/${tag}/${m[1]}`, sha256: sha ? sha[1] : undefined });
  }
  return out;
}

async function fetchText(url, signal, timeoutMs = 25000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  const relay = () => ac.abort();
  if (signal) signal.addEventListener('abort', relay, { once: true });
  try {
    const res = await engine.fetch(url, { headers: { 'User-Agent': 'local-ai-image-studio' }, redirect: 'follow', signal: ac.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return { text: await res.text(), url: res.url };
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', relay);
  }
}

/** Newest llama.cpp release (public page, no API key). There is no built-in fallback version: llama.cpp changes weekly. */
async function resolveRelease(signal) {
  const landing = await fetchText(`${GH}/${REPO}/releases/latest`, signal);
  const tag = decodeURIComponent((/\/releases\/tag\/([^/?#]+)/.exec(landing.url) || [])[1] || '');
  if (!tag) throw new Error('could not read the latest llama.cpp release tag');
  const page = await fetchText(`${GH}/${REPO}/releases/expanded_assets/${tag}`, signal);
  const assets = parseAssetsHtml(page.text, tag);
  if (!assets.length) throw new Error('the release page listed no files');
  return { tag, assets };
}

function run(cmd, args, timeoutMs = 25000) {
  return new Promise((resolve) => {
    try {
      execFile(cmd, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }, (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: `${stdout || ''}${stderr || ''}` }));
    } catch (e) { resolve({ code: 1, out: String(e.message || e) }); }
  });
}

async function extractTar(file, dest, signal) {
  await fsp.mkdir(dest, { recursive: true });
  const r = await run('tar', ['-xzf', file, '-C', dest], 10 * 60000);
  if (signal && signal.aborted) { const e = new Error('cancelled'); e.aborted = true; throw e; }
  if (r.code !== 0) throw new Error(`Could not unpack the download with tar: ${r.out.trim().slice(0, 160)}`);
}

async function findExe(dir, name) {
  let entries = [];
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return null; }
  for (const e of entries) if (e.isFile() && e.name === name) return path.join(dir, e.name);
  for (const e of entries) if (e.isDirectory()) { const hit = await findExe(path.join(dir, e.name), name); if (hit) return hit; }
  return null;
}

class LlamaEngineManager {
  /** @param {{root:string, emit?:Function, maxBytesPerSec?:number, verify?:(exe:string)=>Promise<{ok:boolean,out:string}>, resolve?:Function}} o */
  constructor({ root, emit, maxBytesPerSec = 0, verify, resolve }) {
    this.root = root;
    this.emitFn = emit || (() => {});
    this.maxBytesPerSec = maxBytesPerSec;
    this.verifyFn = verify || (async (exe) => { const r = await run(exe, ['--version']); return { ok: r.code === 0, out: r.out }; });
    this.resolveFn = resolve || resolveRelease;
    this.job = null;
  }

  get statePath() { return path.join(this.root, 'chat-engine.json'); }
  installDir(tag, variant) { return path.join(this.root, 'bin', `${variant}-${tag}`); }
  readState() { try { return JSON.parse(fs.readFileSync(this.statePath, 'utf8')); } catch { return null; } }
  exeName() { return process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'; }

  paths() {
    const st = this.readState();
    if (!st) return null;
    const server = path.join(st.dir, this.exeName());
    return fs.existsSync(server) ? { server, dir: st.dir, tag: st.tag, variant: st.variant } : null;
  }

  status(hw) {
    const p = this.paths();
    const st = this.readState();
    return {
      installed: p ? { tag: p.tag, variant: p.variant, variantLabel: (VARIANTS[p.variant] || {}).label || p.variant, dir: p.dir, installedAt: st.installedAt, verified: Boolean(st.verified) } : null,
      recommended: hw ? recommendVariants(hw) : [],
      all: hw ? allVariants(hw) : [],
      root: this.root,
      running: this.job ? { ...this.job.view } : null,
    };
  }

  push(patch, force = false) {
    if (!this.job) return;
    Object.assign(this.job.view, patch);
    const now = Date.now();
    if (!force && now - (this.job.last || 0) < 120) return;
    this.job.last = now;
    this.emitFn({ type: 'progress', ...this.job.view });
  }

  pause() { if (this.job) { this.job.paused = true; this.job.controller.abort(); return true; } return false; }

  /** Direct download addresses of the newest release for every build this PC could use, for people who prefer to download by hand. */
  async links(hw) {
    const page = 'https://github.com/ggml-org/llama.cpp/releases/latest';
    let release;
    try { release = await this.resolveFn(); } catch (err) { return { ok: false, page, error: `Could not reach GitHub (${err.message}). The release page still works in your browser.`, items: [] }; }
    const items = [];
    const rec = new Set(recommendVariants(hw).map((v) => v.id));
    for (const v of allVariants(hw)) {
      try {
        const [main, extra] = pickAssets(v.id, hw.platform, release.assets);
        items.push({ id: v.id, label: v.label, detail: v.detail, recommended: rec.has(v.id), file: main.name, url: main.url, extra: extra ? { file: extra.name, url: extra.url } : null });
      } catch { /* this release has no such build: no button for it */ }
    }
    return { ok: true, tag: release.tag, page, items };
  }

  async install({ variant = 'auto', hw }) {
    if (this.job) return { ok: false, error: 'The chat engine is already being installed.' };
    const controller = new AbortController();
    const view = { state: 'running', step: 'resolve', message: 'Looking up the latest llama.cpp release...', percent: 0, speedBps: 0, etaSeconds: null, downloadedBytes: 0, totalBytes: 0, resumedBytes: 0, connections: 0, files: [], variant: null, tag: null, note: '' };
    this.job = { controller, view, paused: false, last: 0 };
    this.push({}, true);
    try { await fsp.mkdir(path.join(this.root, 'downloads'), { recursive: true }); } catch { /* shown later if the disk is not writable */ }
    const signal = controller.signal;
    try {
      let release;
      try { release = await this.resolveFn(signal); } catch (err) {
        if (err && (err.aborted || signal.aborted)) throw err;
        throw new Error(`Could not reach GitHub to find the chat engine (${err.message}). Check your connection, or press "Locate llama-server" to use a copy you already have.`);
      }
      this.push({ tag: release.tag }, true);
      const candidates = variant === 'auto' ? recommendVariants(hw).map((v) => v.id) : [variant];
      if (!candidates.length) throw new Error(`No prebuilt chat engine exists for this system (${hw.platform}/${hw.arch}). Build llama.cpp yourself and press "Locate llama-server".`);
      let lastError = null;
      for (const id of candidates) {
        try {
          const result = await this.installVariant(id, release, hw, signal);
          this.push({ state: 'done', step: 'done', percent: 100, message: `Chat engine ready: ${VARIANTS[id].label}.`, variant: id }, true);
          return this.finish({ ok: true, variant: id, tag: release.tag, fellBackFrom: lastError ? candidates[0] : null, ...result });
        } catch (err) {
          if (err && (err.aborted || signal.aborted)) throw err;
          lastError = err;
          if (err && err.code !== 'engine-start-failed' && !(variant === 'auto' && err.code === 'engine-asset-missing')) throw err;
          this.push({ note: `${VARIANTS[id].label} ${err.code === 'engine-asset-missing' ? 'is not in this release' : 'could not start'} (${String(err.message).slice(0, 120)}). Trying the next option...` }, true);
        }
      }
      throw lastError || new Error('No chat engine build could be started.');
    } catch (err) {
      if (err && (err.aborted || signal.aborted)) {
        this.push({ state: this.job.paused ? 'paused' : 'cancelled', message: this.job.paused ? 'Paused - progress is saved. Press Resume to continue.' : 'Cancelled.' }, true);
        return this.finish({ ok: false, paused: this.job.paused });
      }
      this.push({ state: 'error', message: err && err.message ? err.message : String(err) }, true);
      return this.finish({ ok: false, error: err && err.message ? err.message : String(err) });
    }
  }

  finish(result) {
    const view = this.job ? { ...this.job.view } : {};
    this.emitFn({ type: 'finished', ...view, result });
    this.job = null;
    return result;
  }

  async installVariant(id, release, hw, signal) {
    const picked = pickAssets(id, hw.platform, release.assets);
    this.push({ step: 'download', variant: id, message: `Downloading ${VARIANTS[id].label}...`, percent: 0 }, true);
    const dlDir = path.join(this.root, 'downloads');
    const jobs = picked.map((a) => ({ url: a.url, dest: path.join(dlDir, a.name), sha256: a.sha256, name: a.name }));
    const verified = picked.every((a) => Boolean(a.sha256));
    await engine.downloadAll(jobs, {
      signal, maxBytesPerSec: this.maxBytesPerSec, connectionsPerFile: 8, maxConnections: 16, fileConcurrency: 2,
      beforeStart: async ({ remainingBytes }) => {
        const free = await engine.freeBytes(dlDir);
        if (free < remainingBytes * 3 + 256 * 1024 * 1024) { const e = new Error(`Not enough free disk space for the chat engine (about ${((remainingBytes * 3) / 1024 ** 3).toFixed(1)} GB needed).`); e.fatal = true; throw e; }
      },
      onProgress: (p) => this.push({
        step: 'download', percent: Math.min(90, p.percent * 0.9), speedBps: p.speed, etaSeconds: p.etaSeconds == null ? null : Math.round(p.etaSeconds),
        downloadedBytes: p.doneBytes, totalBytes: p.totalBytes, resumedBytes: p.resumedBytes, connections: p.connections || 0,
        files: p.files.map((f) => ({ name: f.name, done: f.done, total: f.total, status: f.status, speed: Math.round(f.speed || 0) })),
        message: `Downloading ${(p.doneBytes / 1048576).toFixed(0)} of ${(p.totalBytes / 1048576).toFixed(0)} MB`,
      }),
    });

    this.push({ step: 'extract', message: 'Unpacking the chat engine...', percent: 92, speedBps: 0, etaSeconds: null }, true);
    const dir = this.installDir(release.tag, id);
    const tmp = `${dir}.tmp`;
    await fsp.rm(tmp, { recursive: true, force: true });
    for (const a of picked) {
      if (isTar(a.name)) await extractTar(path.join(dlDir, a.name), tmp, signal);
      else await extractZip(path.join(dlDir, a.name), tmp, { signal, onProgress: (d, t) => this.push({ percent: 92 + (d / t) * 5 }) });
    }
    const found = await findExe(tmp, this.exeName());
    if (!found) throw new Error('The downloaded archive does not contain llama-server. Please try again or choose another build.');
    if (process.platform !== 'win32') await fsp.chmod(found, 0o755).catch(() => {});
    const root = path.dirname(found);

    this.push({ step: 'verify', message: 'Checking that the chat engine starts...', percent: 98 }, true);
    const check = await this.verifyFn(found);
    if (!check.ok) {
      await fsp.rm(tmp, { recursive: true, force: true });
      const e = new Error(`the chat engine did not start: ${String(check.out || '').trim().split('\n').slice(-2).join(' ').slice(0, 200) || 'unknown reason'}`);
      e.code = 'engine-start-failed';
      throw e;
    }

    const previous = this.readState();
    await fsp.rm(dir, { recursive: true, force: true });
    await fsp.mkdir(path.dirname(dir), { recursive: true });
    await fsp.rename(root, dir).catch(async () => { await fsp.cp(root, dir, { recursive: true }); });
    await fsp.rm(tmp, { recursive: true, force: true });
    await fsp.mkdir(this.root, { recursive: true });
    await fsp.writeFile(this.statePath, JSON.stringify({ tag: release.tag, variant: id, dir, installedAt: new Date().toISOString(), verified }, null, 2), 'utf8');
    if (previous && previous.dir && previous.dir !== dir) await EV.prune(this.evOpts());   // keep the new build and one older one for rollback
    for (const a of picked) await fsp.rm(path.join(dlDir, a.name), { force: true });
    return { dir, verified };
  }

  evOpts() { return { root: this.root, statePath: this.statePath, exe: this.exeName(), labels: Object.fromEntries(Object.entries(VARIANTS).map(([k, v]) => [k, v.label])) }; }
  /** Builds installed side by side (F4). */
  versions() { return EV.list(this.evOpts()); }
  activate(dir) { return EV.activate(this.evOpts(), dir); }
  removeVersion(dir) { return EV.removeVersion(this.evOpts(), dir); }

  async remove() {
    const st = this.readState();
    if (st && st.dir) await fsp.rm(st.dir, { recursive: true, force: true });
    await fsp.rm(this.statePath, { force: true });
    return true;
  }
}

module.exports = { LlamaEngineManager, VARIANTS, recommendVariants, allVariants, pickAssets, parseAssetsHtml, resolveRelease, REPO, isTar };
