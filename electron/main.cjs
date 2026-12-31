'use strict';
// electron/main.cjs - ImgSea | Local AI Image Studio (main process)
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, nativeImage, net, session, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const crypto = require('crypto');
const { pathToFileURL } = require('url');

const downloadEngine = require('./downloadEngine.cjs');
const hardware = require('./hardware.cjs');
const resources = require('./resources.cjs');
const cat = require('./catalog.cjs');
const store = require('./modelStore.cjs');
const adopt = require('./adopt.cjs');
const updates = require('./updates.cjs');
const { createInstaller, shouldAutoDownload } = require('./updateInstaller.cjs');
const { createChat } = require('./chat.cjs');
const { Config } = require('./config.cjs');
const { Gallery, readPngText } = require('./gallery.cjs');
const { EngineManager, recommendVariants, TESTED_TAG } = require('./sdEngine.cjs');
const importModel = require('./importModel.cjs');
const { SdServer } = require('./sdServer.cjs');
const stale = require('./stale.cjs');
const { importPromptFile } = require('./batchImport.cjs');
const upscaler = require('./upscaler.cjs');
const cameraLoras = require('./cameraLoras.cjs');
const vision = require('./vision.cjs');
// Keeps the last 400 console lines so Help ▸ Environment Diagnostics can show them (nothing is written to disk or sent anywhere).
const LOG_RING = [];
for (const lvl of ['log', 'warn', 'error']) { const orig = console[lvl].bind(console); console[lvl] = (...a) => { try { LOG_RING.push(`${new Date().toISOString()} ${lvl} ${a.map((x) => (typeof x === 'string' ? x : x instanceof Error ? x.message : JSON.stringify(x))).join(' ')}`.slice(0, 600)); if (LOG_RING.length > 400) LOG_RING.shift(); } catch { /* never break logging */ } orig(...a); }; }
const { isSupportedFontFile } = require('./fontCheck.cjs');
{   // renamed app: keep using the data folder of the old name when it exists (see legacyData.cjs)
  try {
    const keep = require('./legacyData.cjs').pickUserData({ appData: app.getPath('appData'), current: app.getPath('userData'), exists: (p) => fs.existsSync(p) });
    if (keep !== app.getPath('userData')) app.setPath('userData', keep);
  } catch (e) { console.warn('legacy data folder check failed:', e && e.message); }
}
const os = require('os');

protocol.registerSchemesAsPrivileged([
  { scheme: 'studio', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, bypassCSP: true } },
]);

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
let mainWindow = null;
let config, gallery, engine, server, chat;
const jobs = { importing: null, gen: null, up: null, downloads: new Map(), upDownloads: new Map(), visionDownloads: new Map() };

const send = (channel, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
};

/* ------------------------------ paths & services ------------------------------ */

const workspace = require('./workspace.cjs');
const engineVersions = require('./engineVersions.cjs');
const health = require('./health.cjs');
const wsEnv = () => ({ userData: app.getPath('userData'), pictures: app.getPath('pictures') });
const wsList = (cfg) => workspace.resolve(cfg || config.get(), wsEnv());
const modelsRoot = () => workspace.pathOf(wsList(), 'models');
const outputsRoot = () => workspace.pathOf(wsList(), 'outputs');
/** Engine folders follow the workspace, but an engine already installed in the old place keeps working until it is copied over. */
function engineRootFor(key, file) {
  const list = wsList(); const want = workspace.pathOf(list, key);
  const old = path.join(app.getPath('userData'), key === 'engine' ? 'engine' : 'chat-engine');
  if (want !== old && !fs.existsSync(path.join(want, file)) && fs.existsSync(path.join(old, file))) return old;
  return want;
}
function applyEngineRoots() {
  if (engine && !engine.job) engine.root = engineRootFor('engine', 'engine.json');
  if (chat && chat.engine && !chat.engine.job) chat.engine.root = engineRootFor('chatEngine', 'chat-engine.json');
}

function initServices() {
  const userData = app.getPath('userData');
  config = new Config(path.join(userData, 'config.json'));
  try { reloadUserCatalog(); } catch { /* no catalogue folder yet */ }
  store.setExtraRefs(() => new Set(customModels().flatMap((m) => m.libs || [])));
  gallery = new Gallery({
    indexPath: path.join(userData, 'gallery.json'),
    outputsDir: outputsRoot,
    thumbsDir: path.join(userData, 'thumbs'),
    makeThumb: (png) => {
      const img = nativeImage.createFromBuffer(png);
      if (img.isEmpty()) return null;
      const { width } = img.getSize();
      return (width > 360 ? img.resize({ width: 360, quality: 'good' }) : img).toJPEG(82);
    },
  });
  gallery.prune();
  engine = new EngineManager({ root: engineRootFor('engine', 'engine.json'), maxBytesPerSec: config.get().downloadLimitBps, emit: (e) => send('engine:progress', e) });
  server = new SdServer({ emit: (e) => send('server:event', e), pidFile: path.join(userData, 'server.pid') });
  server.idleMinutes = config.get().idleMinutes;
  chat = createChat({ config, userData, modelsRoot, sessionsRoot: () => workspace.pathOf(wsList(), 'chats'), chatEngineRoot: () => engineRootFor('chatEngine', 'chat-engine.json'), customModels, send, hardware, imageServer: server, bundledSkillsDir: path.join(__dirname, 'skills') });
}

function serverPath() {
  const custom = config.get().customServerPath;
  if (custom && fs.existsSync(custom)) return custom;
  const p = engine.paths();
  return p ? p.server : null;
}

/* ---------------------------------- network ----------------------------------- */

async function configureNetwork() {
  try {
    const verdict = String(await session.defaultSession.resolveProxy('https://huggingface.co')).split(';')[0].trim();
    if (/^(PROXY|HTTPS|HTTP)\s+\S+$/i.test(verdict)) downloadEngine.setFetch((url, init) => net.fetch(url, init)); // honour system proxy
  } catch { /* direct */ }
}

/* ---------------------------------- catalog ----------------------------------- */

function customModels() { return config.get().customModels || []; }

const { expandCustom } = require('./customModel.cjs');

function findModel(id) {
  const base = cat.getModel(id);
  if (base) return base;
  const c = customModels().find((m) => m.id === id);
  return c ? expandCustom(c) : null;
}

let userCatalogProblems = [];
function reloadUserCatalog() {
  const r = cat.loadUserCatalog(path.join(modelsRoot(), 'catalog.d'));
  cat.setUserModels(r.models); userCatalogProblems = r.rejected; return r;
}

async function catalogList() {
  reloadUserCatalog();
  const [hw, installed] = await Promise.all([hardware.detect(), store.listInstalled(modelsRoot(), customModels())]);
  const out = [];
  for (const m of [...cat.allModels([]), ...customModels().map(expandCustom)]) {
    const st = installed[m.id] || { state: 'none', missing: [], paths: {} };
    out.push({ ...m, adopted: Boolean(st.adopted), state: st.state, missing: st.missing, bytes: st.bytes || 0, choices: st.choices || null, fit: cat.estimateFit(m, null, hw), downloading: jobs.downloads.has(m.id) });
  }
  return out;
}

/* -------------------------------- generation ---------------------------------- */

function randomSeed() { return crypto.randomInt(0, 2 ** 31 - 1); }

const withTimeout = (promise, ms, label) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { const e = new Error(`${label} took longer than ${Math.round(ms / 1000)} s`); e.timeout = true; reject(e); }, ms);
  promise.then((v) => { clearTimeout(t); resolve(v); }, (err) => { clearTimeout(t); reject(err); });
});
const setPhase = (name) => { if (jobs.gen) { jobs.gen.phase = name; jobs.gen.phaseAt = Date.now(); } console.log(`[gen] ${new Date().toISOString()} ${name}`); };

async function runGeneration({ modelId, params }) {
  if (jobs.gen) return { ok: false, error: 'Another image is still being generated.' };
  const model = findModel(modelId);
  if (!model) return { ok: false, error: 'That model is not in the catalog.' };

  const installed = await store.listInstalled(modelsRoot(), customModels());
  const st = installed[modelId];
  if (!st || st.state !== 'installed') return { ok: false, code: 'model-missing', error: `${model.name} is not fully downloaded yet. Open Models to download or repair it.` };
  const exe = serverPath();
  if (!exe) return { ok: false, code: 'engine-missing', error: 'The image engine is not installed yet. Open Settings and press "Install engine".' };
  const usingCustomEngine = Boolean(config.get().customServerPath && fs.existsSync(config.get().customServerPath));
  const tooOld = usingCustomEngine ? null : cat.engineProblem(model, (engine.readState() || {}).tag);
  if (tooOld) return { ok: false, code: 'engine-too-old', error: tooOld };

  const genId = crypto.randomUUID();
  const controller = new AbortController();
  jobs.gen = { id: genId, controller };
  const emit = (evt) => send('gen:event', { genId, ...evt });
  try {
    const cfg = config.get();
    // VRAM limit: a model that does not fit in the budget starts in low-memory mode (offload to RAM, tiled VAE)
    const gpus0 = (await hardware.detect()).gpus || [];
    const vramMB0 = Math.max(0, ...gpus0.map((g) => g.vramMB || 0));
    let modelBytes0 = 0; for (const f of Object.values(st.paths || {})) { try { modelBytes0 += fs.statSync(f).size; } catch { /* missing file: the engine reports it */ } }
    const memMode = resources.imageMemoryMode(cfg.memoryMode, cfg.vramLimitGB, vramMB0, modelBytes0);
    const args = cat.buildServerArgs(model, st.paths, { port: 0, loraDir: path.join(modelsRoot(), 'loras'), memoryMode: memMode, threads: cfg.threads });
    const signature = server.signatureOf(model, st.paths, memMode, [exe]);
    const needsLoad = !(server.state === 'ready' && server.signature === signature);
    emit({ type: 'stage', stage: needsLoad ? 'loading-model' : 'queued' });
    setPhase(needsLoad ? 'loading the model into the engine' : 'starting');
    if (needsLoad) await chat.freeForImage(); // one model in memory at a time
    await server.ensure({ serverPath: exe, modelId, args, signature });
    config.patch({ lastModelId: modelId });

    const baseSeed = Number.isFinite(Number(params.seed)) && Number(params.seed) >= 0 ? Math.trunc(Number(params.seed)) : randomSeed();
    const body = cat.buildGenerateRequest(model, { ...params, seed: baseSeed });
    setPhase('engine is drawing');
    const result = await server.generate(body, {
      signal: controller.signal,
      onStage: (s) => emit({ type: 'stage', ...s }),
    });

    const items = [];
    for (let i = 0; i < result.images.length; i++) {
      setPhase(`saving image ${i + 1}/${result.images.length} (${(result.images[i].length / 1048576).toFixed(1)} MB) to ${outputsRoot()}`);
      const meta = {
        prompt: body.prompt, negative: body.negative_prompt || '', modelId, modelName: model.name, mode: params.mode || 'txt2img',
        width: cat.outputSize(body).width, height: cat.outputSize(body).height, seed: baseSeed + i, steps: body.sample_params.sample_steps, cfg: body.sample_params.guidance.txt_cfg,
        sampler: body.sample_params.sample_method, strength: body.strength ?? null, refCount: (body.ref_images || []).length, seconds: Math.round(result.seconds * 10) / 10,
        loras: (body.lora || []).map(l => ({ name: path.basename(String(l.path)), multiplier: l.multiplier })),
      };
      let item;
      const srcB64 = (params.mode === 'img2img' ? body.init_image : params.mode === 'edit' ? (body.ref_images || [])[0] : null);
      const srcBuf = srcB64 ? Buffer.from(String(srcB64), 'base64') : null;
      try {
        item = await withTimeout(gallery.add(result.images[i], meta, srcBuf), 30000, 'Saving the image');
      } catch (e) {
        if (!e.timeout && !/EPERM|EACCES|ENOENT|EBUSY|EIO/.test(String(e.code || e.message))) throw e;
        // The output folder is blocked or very slow (OneDrive, antivirus "controlled folder access", a missing drive...).
        // Never lose the picture: save it in the app's own folder instead and tell the user.
        console.log(`[gen] primary save failed (${e.message}); using the fallback folder`);
        setPhase('saving to the fallback folder');
        const original = gallery.outputsDir;
        gallery.outputsDir = () => path.join(app.getPath('userData'), 'outputs');
        try { item = await withTimeout(gallery.add(result.images[i], meta, srcBuf), 30000, 'Saving the image to the fallback folder'); } finally { gallery.outputsDir = original; }
        send('gen:event', { genId, type: 'notice', message: `Your pictures folder (${outputsRoot()}) could not be written (${e.message}). The image was saved inside the app's own folder instead. Change the output folder in Settings.` });
      }
      const { file, thumb, srcFile, ...pub } = item;
      items.push(pub);
    }
    setPhase('done');
    emit({ type: 'done', items, seconds: result.seconds });
    return { ok: true, items };
  } catch (err) {
    if (err && err.aborted) { emit({ type: 'cancelled' }); return { ok: false, cancelled: true }; }
    emit({ type: 'error', message: err.message, code: err.code });
    return { ok: false, error: err.message, code: err.code };
  } finally {
    jobs.gen = null;
  }
}


/* ---------------------------------- upscaling ---------------------------------- */

const upscalerRoot = () => modelsRoot();

async function runUpscale({ modelId, scale, itemId, dataUrl }) {
  if (jobs.up) return { ok: false, error: 'Another image is being upscaled.' };
  if (jobs.gen) return { ok: false, error: 'Wait for the current image to finish, then upscale.' };
  const u = upscaler.get(modelId);
  if (!u) return { ok: false, error: 'Pick an upscaler model.' };
  const modelFile = upscaler.fileOf(upscalerRoot(), u);
  if (!fs.existsSync(modelFile) || fs.statSync(modelFile).size !== u.bytes) return { ok: false, code: 'upscaler-missing', error: `${u.name} is not downloaded yet. Download it first.` };
  const p = engine.paths();
  if (!p || !fs.existsSync(p.cli)) return { ok: false, code: 'engine-missing', error: 'The image engine is not installed yet. Open Settings and press "Install engine".' };

  let png, source = null;
  if (itemId) {
    source = gallery.find(itemId);
    if (!source) return { ok: false, error: 'That image is no longer in the gallery.' };
    png = fs.readFileSync(source.file);
  } else png = dataUrlToBuffer(dataUrl);
  const img = nativeImage.createFromBuffer(png);
  if (img.isEmpty()) return { ok: false, error: 'That image could not be read.' };
  const size = img.getSize();
  const target = Number(scale);
  const plan = upscaler.planScale(target, u.native);
  const want = upscaler.outputSize(size.width, size.height, target);
  if (Math.max(want.width, want.height) > upscaler.MAX_SIDE) return { ok: false, error: `${want.width}x${want.height} is too large (limit ${upscaler.MAX_SIDE} px on the long side). Pick a smaller scale.` };

  const id = crypto.randomUUID();
  const controller = new AbortController();
  jobs.up = { id, controller };
  const emit = (evt) => send('upscale:event', { id, ...evt });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lais-up-'));
  const started = Date.now();
  try {
    emit({ type: 'stage', stage: 'preparing', message: 'Freeing the GPU…' });
    await server.stop('upscale'); // the drawing model is reloaded automatically for the next image
    const input = path.join(tmp, 'in.png');
    const output = path.join(tmp, 'out.png');
    fs.writeFileSync(input, png);
    const gpu = p.variant && p.variant !== 'cpu';
    const args = upscaler.buildUpscaleArgs({ modelFile, input, output, repeats: plan.repeats, tile: gpu ? 256 : 128, threads: config.get().threads || 0 });
    emit({ type: 'stage', stage: 'upscaling', message: `Upscaling ${size.width}x${size.height} → ${want.width}x${want.height}…` });
    await upscaler.runUpscale({ cli: p.cli, args, output, signal: controller.signal, onLine: (line) => console.log(`[upscale] ${line}`) });
    let out = fs.readFileSync(output);
    if (plan.resize) {
      emit({ type: 'stage', stage: 'resizing', message: `Fitting to ${want.width}x${want.height}…` });
      out = nativeImage.createFromBuffer(out).resize({ width: want.width, height: want.height, quality: 'best' }).toPNG();
    }
    emit({ type: 'stage', stage: 'saving', message: 'Saving…' });
    const seconds = Math.round((Date.now() - started) / 100) / 10;
    const base = source || {};
    const item = await withTimeout(gallery.add(out, {
      prompt: base.prompt || '', negative: base.negative || '', modelId: base.modelId || '', modelName: `Upscaled ${target}x · ${u.name}`,
      mode: base.mode || 'txt2img', width: want.width, height: want.height, seed: base.seed || 0, steps: base.steps || 0, cfg: base.cfg || 0, sampler: base.sampler || '',
      strength: null, refCount: 0, seconds, upscale: { from: itemId || null, scale: target, model: u.id },
    }), 60000, 'Saving the upscaled image');
    const { file, thumb, srcFile, ...pub } = item;
    emit({ type: 'done', item: pub, seconds });
    return { ok: true, item: pub, seconds };
  } catch (err) {
    if (err && err.aborted) { emit({ type: 'cancelled' }); return { ok: false, cancelled: true }; }
    emit({ type: 'error', message: err.message });
    return { ok: false, error: err.message };
  } finally {
    jobs.up = null;
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* temp */ }
  }
}

/* ------------------------------ design (poster / thumbnail) ------------------------------ */

const FONT_EXT = /\.(ttf|otf|woff2?|ttc)$/i;
const fontsDir = () => path.join(app.getPath('userData'), 'fonts');
const dataUrlToBuffer = (u) => {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/s.exec(String(u || ''));
  if (!m) throw new Error('That is not an image.');
  return Buffer.from(m[2], 'base64');
};
const cleanFamily = (file) => path.basename(file).replace(FONT_EXT, '').replace(/["\\<>]/g, '').slice(0, 60) || 'Custom font';

function listUserFonts() {
  const dir = fontsDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => FONT_EXT.test(f)).map((f) => {
    const full = path.join(dir, f);
    let ok = false;
    try { const fd = fs.openSync(full, 'r'); const head = Buffer.alloc(12); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd); ok = isSupportedFontFile(head); } catch { ok = false; }
    if (!ok) return { file: f, family: cleanFamily(f), mime: 'font/ttf', data: '', invalid: true };
    const mime = /\.woff2$/i.test(f) ? 'font/woff2' : /\.woff$/i.test(f) ? 'font/woff' : /\.otf$/i.test(f) ? 'font/otf' : 'font/ttf';
    return { file: f, family: cleanFamily(f), mime, data: fs.readFileSync(full).toString('base64') };
  });
}

/** Keeps only plain JSON of a sensible size from the page, so a composed image's metadata cannot bloat the gallery. */
function sanitizeDesign(d) {
  try {
    if (!d || typeof d !== 'object' || d.version !== 1) return undefined;
    const json = JSON.stringify(d);
    return json.length < 200000 ? JSON.parse(json) : undefined;
  } catch { return undefined; }
}

/* ------------------------------------ IPC ------------------------------------- */

function registerIpc() {
  const handle = (channel, fn) => ipcMain.handle(channel, async (_e, ...a) => {
    try { return await fn(...a); } catch (err) { return { ok: false, error: err && err.message ? err.message : String(err), code: err && err.code }; }
  });

  /* app */
  handle('app:info', async () => ({ version: app.getVersion(), platform: process.platform, arch: process.arch, userData: app.getPath('userData'), modelsPath: modelsRoot(), outputsPath: outputsRoot(), testedEngine: TESTED_TAG }));
  // Update notifier: manual check, throttled background check, "skip this version". Never downloads anything.
  let lastUpdate = null;                                    // the installer is chosen from THIS result in the main process; the window cannot pass its own address
  const installer = createInstaller({
    tempRoot: app.getPath('temp'), downloadFile: (job, ctx) => downloadEngine.downloadFile(job, ctx), sha256File: (f, sig) => downloadEngine.sha256File(f, sig),
    fsp: fs.promises, spawn: require('child_process').spawn, shell, quit: () => app.quit(), emit: (e) => send('app:update-progress', e),
  });
  handle('app:update-install-start', async () => {
    if (!lastUpdate || !lastUpdate.ok || !lastUpdate.newer || lastUpdate.conflict) return { ok: false, error: 'Check for updates first.' };
    if (lastUpdate.portable) return { ok: false, error: 'This is the portable version. Download the new portable ZIP and replace the old folder.' };
    return installer.start(lastUpdate.asset, lastUpdate.latest);
  });
  handle('app:update-install-cancel', () => installer.cancel());
  handle('app:update-install-status', () => installer.status());
  handle('app:update-install-now', async () => {
    if (jobs.gen || jobs.up) return { ok: false, error: 'A picture is being made. Wait until it finishes, then install.' };
    return installer.install();
  });
  const runUpdateCheck = async () => {
    const c = config.get();
    const r = await updates.check({ url: c.updateUrl, current: app.getVersion(), platform: process.platform, arch: process.arch, includePre: c.updatePrerelease, portable: updates.isPortableInstall({ platform: process.platform, env: process.env, execPath: process.execPath, isPackaged: app.isPackaged }) });
    if (r.ok) { config.patch({ lastUpdateCheckAt: Date.now() }); lastUpdate = r; }
    const dismissed = r.ok && r.newer && c.dismissedUpdateVersion === r.latest;
    if (r.ok) maybeAutoDownload(r, c, dismissed);
    return r.ok ? { ...r, dismissed } : r;
  };
  /** Quiet background download of an approved newer update. Never installs and never closes the app. */
  function maybeAutoDownload(r, c, dismissed) {
    if (!shouldAutoDownload(r, c, dismissed)) return;
    void installer.start(r.asset, r.latest, { auto: true }).catch(() => {});
  }
  handle('app:update-check', () => runUpdateCheck());
  handle('app:update-auto', async () => {
    const c = config.get();
    if (!updates.shouldAutoCheck({ enabled: c.updateOnStart, lastCheckAt: c.lastUpdateCheckAt })) return { ok: true, skipped: true };
    try { return await runUpdateCheck(); } catch { return { ok: true, skipped: true }; }
  });
  handle('app:update-skip', ({ version }) => { config.patch({ dismissedUpdateVersion: String(version || '') }); return { ok: true }; });
  handle('app:open-external', (url) => { if (/^https:\/\//i.test(String(url))) { shell.openExternal(url); return true; } return false; });
  handle('app:reveal', (p) => { if (p && fs.existsSync(p)) { shell.showItemInFolder(p); return true; } if (p) { fs.mkdirSync(p, { recursive: true }); shell.openPath(p); return true; } return false; });
  handle('app:select-folder', async () => { const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; });
  handle('app:select-images', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }] });
    if (r.canceled) return [];
    return r.filePaths.map((p) => {
      const ext = path.extname(p).slice(1).toLowerCase().replace('jpg', 'jpeg');
      return { name: path.basename(p), dataUrl: `data:image/${ext};base64,${fs.readFileSync(p).toString('base64')}`, params: readPngText(fs.readFileSync(p), 'parameters') };
    });
  });
  handle('app:select-model-file', async (kind) => {
    const ext = kind === 'tokenizer' ? ['json', 'model', 'txt'] : ['gguf', 'safetensors', 'ckpt', 'sft', 'pt'];
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: kind === 'tokenizer' ? 'Tokenizer files' : 'Model files', extensions: ext }, { name: 'All files', extensions: ['*'] }] });
    return r.canceled ? null : r.filePaths[0];
  });
  handle('hw:get', () => hardware.detect(true));
  const monitor = resources.createMonitor({
    getProcs: () => [
      { kind: 'image', modelId: server.modelId, state: server.state, pid: server.proc && server.proc.pid },
      { kind: 'chat', modelId: chat.llama.modelId, state: chat.llama.state, pid: chat.llama.proc && chat.llama.proc.pid },
    ].filter((p) => p.state && !['stopped', 'idle'].includes(p.state) && p.pid),
    diskPaths: () => ({ models: modelsRoot(), outputs: outputsRoot() }),
  });
  handle('system:stats', async () => ({ ...(await monitor.sample()), limitGB: config.get().vramLimitGB, threads: config.get().threads, memoryMode: config.get().memoryMode }));
  handle('diag:get', async () => {
    const os = require('os'); let free = null, total = null;
    try { const st = await fs.promises.statfs(modelsRoot()); free = Number(st.bavail) * Number(st.bsize); total = Number(st.blocks) * Number(st.bsize); } catch { /* folder missing or statfs unsupported */ }
    const models = await vision.list(modelsRoot());
    return { ok: true, app: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node, platform: process.platform, arch: process.arch, osRelease: os.release(), cpus: os.cpus().length, cpuModel: (os.cpus()[0] || {}).model || '', ramGB: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10, freeRamGB: Math.round((os.freemem() / 1024 ** 3) * 10) / 10, modelsRoot: modelsRoot(), diskFreeGB: free == null ? null : Math.round((free / 1024 ** 3) * 10) / 10, diskTotalGB: total == null ? null : Math.round((total / 1024 ** 3) * 10) / 10, vision: models.map((m) => ({ id: m.id, state: m.state })) };
  });
  handle('diag:logs', () => ({ ok: true, lines: LOG_RING.slice(-200) }));
  handle('network:check', () => downloadEngine.checkConnectivity([
    { name: 'Hugging Face (models)', url: 'https://huggingface.co/' },
    { name: 'GitHub (engine)', url: 'https://github.com/' },
    { name: 'GitHub downloads', url: 'https://objects.githubusercontent.com/' },
  ]));

  /* settings */
  handle('settings:get', () => config.view());
  handle('settings:patch', (patch) => {
    const view = config.patch(patch);
    if ('idleMinutes' in patch) { server.idleMinutes = config.get().idleMinutes; server.armIdle(); chat.llama.idleMinutes = config.get().idleMinutes; chat.llama.armIdle(); }
    if ('downloadLimitBps' in patch) engine.maxBytesPerSec = config.get().downloadLimitBps;
    return view;
  });

  /* workspace folder (F3) */
  const busyNow = () => (jobs.downloads.size ? 'a download is running' : jobs.gen ? 'a picture is being drawn' : jobs.importing ? 'a model import is running' : (engine && engine.job) || (chat && chat.engine && chat.engine.job) ? 'an engine is being installed' : '');
  const wsInfo = async () => {
    const items = wsList().map((x) => ({ ...x, exists: fs.existsSync(x.path) }));
    return { workspacePath: config.get().workspacePath, items, freeBytes: await health.freeBytes(config.get().workspacePath || modelsRoot()) };
  };
  handle('workspace:info', wsInfo);
  handle('workspace:preview', async (dir) => {
    const err = await workspace.check(dir); if (err) return { ok: false, error: err };
    const parts = await workspace.plan(wsList(), wsList({ ...config.get(), workspacePath: dir }));
    return { ok: true, parts, freeBytes: await health.freeBytes(dir) };
  });
  handle('workspace:apply', async ({ dir, copy }) => {
    const b = busyNow(); if (b) return { ok: false, error: `Wait until it has finished: ${b}.` };
    const err = await workspace.check(dir); if (err) return { ok: false, error: err };
    const target = wsList({ ...config.get(), workspacePath: dir });
    if (copy) {
      const parts = await workspace.plan(wsList(), target);
      const need = parts.reduce((n, p) => n + p.bytes, 0); const free = await health.freeBytes(dir);
      if (free != null && need > free) return { ok: false, error: `Not enough free space there: ${(need / 1073741824).toFixed(1)} GB needed, ${(free / 1073741824).toFixed(1)} GB free.` };
      await server.stop('workspace'); await chat.llama.stop('workspace');
      try { await workspace.copyParts(parts, (p) => send('workspace:progress', p)); } catch (e) { return { ok: false, error: `Copying stopped: ${e.message}. Nothing was deleted and the workspace was not switched.` }; }
    }
    for (const t of target) await fsp.mkdir(t.path, { recursive: true }).catch(() => {});
    config.patch({ workspacePath: dir }); applyEngineRoots(); reloadUserCatalog();
    return { ok: true, info: await wsInfo() };
  });
  handle('workspace:clear', async () => { const b = busyNow(); if (b) return { ok: false, error: `Wait until it has finished: ${b}.` }; config.patch({ workspacePath: '' }); applyEngineRoots(); return { ok: true, info: await wsInfo() }; });

  /* engine versions (F4) and health check (F5) */
  const mgr = (which) => (which === 'chat' ? chat.engine : engine);
  handle('engine:versions', async (which) => ({ which, root: mgr(which).root, versions: await mgr(which).versions() }));
  handle('engine:activate', async ({ which, dir }) => { const b = busyNow(); if (b) return { ok: false, error: `Wait until it has finished: ${b}.` }; await server.stop('switch'); await chat.llama.stop('switch'); return mgr(which).activate(dir); });
  handle('engine:remove-version', ({ which, dir }) => mgr(which).removeVersion(dir));
  handle('health:check', async () => {
    const hw = await hardware.detect(true);
    const img = await engine.status(hw); const ch = chat.status ? await chat.status() : null;
    const chatSt = ch && ch.engine ? ch.engine : ch;
    const list = wsList();
    const dirs = [['models', 'models'], ['outputs', 'pictures']];
    const cfg = config.get();
    return health.evaluate({
      hw, customEngine: Boolean(cfg.customServerPath && fs.existsSync(cfg.customServerPath)),
      image: { installed: img.installed, recommended: (img.recommended || []).map((r) => r.id) },
      chat: cfg.customLlamaPath && fs.existsSync(cfg.customLlamaPath) ? { installed: { variant: 'custom', variantLabel: 'your own program', tag: 'custom' }, recommended: [] } : { installed: chatSt && chatSt.installed, recommended: ((chatSt && chatSt.recommended) || []).map((r) => r.id) },
      disk: await Promise.all(dirs.map(async ([k, label]) => ({ label, path: workspace.pathOf(list, k), freeBytes: await health.freeBytes(workspace.pathOf(list, k)) }))),
      folders: await Promise.all(dirs.map(async ([k, label]) => ({ label, path: workspace.pathOf(list, k), writable: await health.writable(workspace.pathOf(list, k)) }))),
    });
  });

  /* engine */
  handle('engine:status', async () => {
    const hw = await hardware.detect();
    const st = await engine.status(hw);
    const custom = config.get().customServerPath;
    return { ...st, custom: custom && fs.existsSync(custom) ? custom : '', testedTag: TESTED_TAG, hasEngine: Boolean(serverPath()), server: server.info() };
  });
  handle('engine:install', async ({ variant = 'auto', channel } = {}) => {
    await server.stop('reinstall');
    return engine.install({ variant, hw: await hardware.detect(), channel: channel || config.get().engineChannel });
  });
  handle('engine:pause', () => engine.pause());
  handle('engine:remove', async () => { await server.stop('remove'); return engine.remove(); });
  handle('engine:check-update', () => engine.checkUpdate());
  handle('engine:devices', () => engine.listDevices());
  handle('server:unload', async () => { await server.stop('manual'); return server.info(); });
  handle('server:status', () => server.info());
  handle('server:diagnostics', () => ({ ...server.diagnose(), phase: jobs.gen ? jobs.gen.phase || '' : '', phaseSeconds: jobs.gen && jobs.gen.phaseAt ? Math.round((Date.now() - jobs.gen.phaseAt) / 1000) : 0 }));

  /* chat (Prompt tab) */
  handle('chat:engine-status', () => chat.status());
  handle('chat:engine-install', async ({ variant = 'auto' } = {}) => { await chat.llama.stop('reinstall'); return chat.engine.install({ variant, hw: await hardware.detect() }); });
  handle('chat:engine-links', async () => chat.engine.links(await hardware.detect()));
  handle('chat:engine-pause', () => chat.engine.pause());
  handle('chat:engine-remove', async () => { await chat.llama.stop('remove'); return chat.engine.remove(); });
  handle('chat:engine-locate', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: process.platform === 'win32' ? [{ name: 'llama-server', extensions: ['exe'] }] : [] });
    if (r.canceled) return { ok: false, canceled: true };
    const file = r.filePaths[0];
    if (!/llama-server/i.test(path.basename(file))) return { ok: false, error: 'Please choose the file called llama-server (llama-server.exe on Windows).' };
    config.patch({ customLlamaPath: file });
    return { ok: true, file };
  });
  handle('chat:engine-clear-custom', () => { config.patch({ customLlamaPath: '' }); return true; });
  handle('chat:models', () => chat.listModels());
  handle('chat:model-download', (id) => chat.downloadModel(id));
  handle('chat:model-pause', (id) => chat.pauseModel(id));
  handle('chat:model-remove', (id) => chat.removeModel(id));
  handle('chat:model-locate', async () => {
    const pick = async (title, name) => { const r = await dialog.showOpenDialog(mainWindow, { title, properties: ['openFile'], filters: [{ name, extensions: ['gguf'] }] }); return r.canceled ? null : r.filePaths[0]; };
    const file = await pick('Choose the chat model (.gguf)', 'GGUF model');
    if (!file) return { ok: false, canceled: true };
    const ask = await dialog.showMessageBox(mainWindow, { type: 'question', buttons: ['No, text only', 'Yes, choose it', 'Cancel'], defaultId: 0, cancelId: 2, message: 'Does this model have a separate picture-reader (mmproj) file?', detail: 'Only needed if you want the chat to look at pictures. You can skip it.' });
    if (ask.response === 2) return { ok: false, canceled: true };
    const mmproj = ask.response === 1 ? await pick('Choose the mmproj .gguf', 'GGUF mmproj') : '';
    return chat.addLocal({ file, mmproj: mmproj || '' });
  });
  handle('chat:model-remove-local', (id) => chat.removeLocal(id));
  handle('chat:load', async (modelId) => { await chat.load(modelId); return { ok: true, runtime: chat.llama.info() }; });
  handle('chat:unload', async () => ({ ok: true, runtime: await chat.unload() }));
  handle('chat:runtime', () => chat.llama.info());
  handle('chat:complete', (req) => chat.complete(req));
  handle('chat:upsample', (req) => chat.upsample(req || {}));
  handle('chat:cancel', (reqId) => chat.cancel(reqId));
  // Header button "Unload all models": stops a drawing in progress, any upscale, and every model process (image + chat) so the GPU memory is free.
  handle('models:unload-all', async () => {
    try {
      if (jobs.gen) jobs.gen.controller.abort();
      if (jobs.up) jobs.up.controller.abort();
      await chat.llama.stop('manual'); await server.stop('manual');
      return { ok: true };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('chat:free-vram', async () => { if (jobs.gen) return { ok: false, error: 'An image is being drawn right now. Wait for it to finish.' }; await chat.llama.stop('manual'); await server.stop('manual'); return { ok: true }; });
  handle('chat:sessions-list', (q) => chat.sessions.list(q));
  handle('chat:sessions-get', (id) => chat.sessions.get(id));
  handle('chat:sessions-save', (s) => chat.sessions.save(s));
  handle('chat:sessions-remove', (id) => chat.sessions.remove(id));
  handle('chat:sessions-export', async (id) => {
    const md = await chat.sessions.markdown(id);
    if (!md) return { ok: false, error: 'Chat not found.' };
    const r = await dialog.showSaveDialog(mainWindow, { defaultPath: 'chat.md', filters: [{ name: 'Markdown', extensions: ['md'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    await fs.promises.writeFile(r.filePath, md, 'utf8');
    return { ok: true, file: r.filePath };
  });
  handle('chat:sessions-folder', async () => { const r = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null; config.patch({ chatSessionsPath: r.filePaths[0] }); return r.filePaths[0]; });
  handle('chat:sessions-reveal', async () => { const d = chat.sessions.dir(); await fs.promises.mkdir(d, { recursive: true }); shell.openPath(d); return d; });
  handle('chat:skills-list', () => chat.skills.list());
  handle('chat:skills-save', (s) => chat.skills.save(s));
  handle('chat:skills-remove', (id) => chat.skills.remove(id));
  handle('chat:skills-hide', (id) => chat.skills.hide(id));
  handle('chat:skills-restore', () => chat.skills.restoreHidden());
  handle('chat:skills-add-folder', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Choose a folder of skills (or one skill folder with a SKILL.md)', properties: ['openDirectory'] });
    if (r.canceled) return { ok: false, canceled: true };
    const folders = [...new Set([...config.get().skillsFolders, r.filePaths[0]])];
    config.patch({ skillsFolders: folders });
    return { ok: true, folder: r.filePaths[0], skills: await chat.skills.list() };
  });
  handle('chat:skills-remove-folder', async (folder) => { config.patch({ skillsFolders: config.get().skillsFolders.filter((f) => f !== folder) }); return { ok: true, skills: await chat.skills.list() }; });
  handle('chat:skills-import', async (items) => {
    const list = (Array.isArray(items) ? items : []).slice(0, 400).map((i) => ({ name: String(i.name || ''), data: Buffer.from(String(i.data || ''), 'base64') }));
    const r = await chat.skills.importItems(list);
    return { ok: true, ...r, skills: await chat.skills.list() };
  });
  handle('chat:skills-import-dialog', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Choose skills: .skill or .zip packages, SKILL.md files, or folders', properties: ['openFile', 'openDirectory', 'multiSelections'], filters: [{ name: 'Skills', extensions: ['skill', 'zip', 'md'] }, { name: 'All files', extensions: ['*'] }] });
    if (r.canceled) return { ok: false, canceled: true };
    const items = [];
    const walk = async (dir, rel) => {
      for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
        if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) await walk(full, `${rel}/${e.name}`); else if (items.length < 400) items.push({ name: `${rel}/${e.name}`, data: await fs.promises.readFile(full) });
      }
    };
    for (const p of r.filePaths) {
      const st = await fs.promises.stat(p);
      if (st.isDirectory()) await walk(p, path.basename(p)); else items.push({ name: path.basename(p), data: await fs.promises.readFile(p) });
    }
    const out = await chat.skills.importItems(items);
    return { ok: true, ...out, skills: await chat.skills.list() };
  });
  handle('chat:skills-reveal', async () => { const d = chat.skills.userDir(); await fs.promises.mkdir(d, { recursive: true }); shell.openPath(d); return d; });

  /* models */
  handle('catalog:list', () => catalogList());
  /* models from a web link (Hugging Face / GitHub / direct file) */
  const linkImport = require('./linkImport.cjs');
  handle('links:lookup', (url) => linkImport.lookup(url, { token: config.get().hfToken }));
  const saveCatalogModel = async (model) => {
    const dir = path.join(modelsRoot(), 'catalog.d');
    const taken = new Set(cat.allModels().map((m) => m.id));
    let id = model.id, n = 2; while (taken.has(id)) id = `${model.id}-${n++}`;
    model.id = id;
    const bad = cat.validateCatalog({ ...cat.catalog, models: [model] });
    if (bad.length) return { ok: false, error: `This choice cannot be used: ${bad[0]}` };
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, `${id}.json`), JSON.stringify(model, null, 2), 'utf8');
    reloadUserCatalog();
    return { ok: true, id };
  };
  handle('links:add', async (o) => {
    let model;
    try { model = linkImport.buildModel(o || {}); } catch (e) { return { ok: false, error: e.message }; }
    return saveCatalogModel(model);
  });
  handle('links:build', async (o) => {
    let model;
    try { model = linkImport.buildFromParts(o || {}); } catch (e) { return { ok: false, error: e.message }; }
    return saveCatalogModel(model);
  });
  handle('catalog:problems', () => ({ folder: path.join(modelsRoot(), 'catalog.d'), rejected: userCatalogProblems }));
  handle('catalog:open-folder', async () => { const d = path.join(modelsRoot(), 'catalog.d'); await fs.promises.mkdir(d, { recursive: true }); await shell.openPath(d); return d; });
  handle('catalog:inspect', ({ modelId, choices }) => store.inspect(findModel(modelId), choices || {}, config.get().hfToken, modelsRoot()));
  handle('models:download', async ({ modelId, choices }) => {
    const model = findModel(modelId);
    if (!model || model.custom) return { ok: false, error: 'Unknown model.' };
    if (jobs.downloads.has(modelId)) return { ok: false, error: 'Already downloading.' };
    const controller = new AbortController();
    jobs.downloads.set(modelId, controller);
    try {
      await store.download({
        root: modelsRoot(), model, choices: choices || {}, token: config.get().hfToken, signal: controller.signal,
        maxBytesPerSec: config.get().downloadLimitBps, onProgress: (p) => send('models:progress', p),
      });
      return { ok: true };
    } catch (err) {
      if (err && err.aborted) return { ok: false, paused: true };
      return { ok: false, error: err.message, code: err.code };
    } finally {
      jobs.downloads.delete(modelId);
    }
  });
  // Shared folders (ComfyUI-style library)
  // "Find models I already have": recognise files by name and mark the model installed where the files are (nothing is copied or moved).
  const adoptModels = () => cat.allModels([]).filter((m) => m && m.components);
  const adoptScan = (folders, ignore = true) => adopt.scan({ root: modelsRoot(), folders, models: adoptModels().filter((m) => !(ignore && (config.get().adoptIgnored || []).includes(m.id))), stateOf: (id) => store.inspectFolder(modelsRoot(), id) });
  handle('models:adopt-auto', async () => {
    try {
      const r = await adoptScan(config.get().modelSearchFolders || []);
      const done = await adopt.apply({ root: modelsRoot(), found: r.found });
      return { ok: true, scanned: r.scanned, adopted: r.found.filter((f) => done.includes(f.id)).map((f) => ({ id: f.id, name: f.name })) };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('models:adopt-preview', async ({ folder }) => {
    try {
      const r = await adoptScan([...(config.get().modelSearchFolders || []), ...(folder ? [folder] : [])], false);
      return { ok: true, scanned: r.scanned, folders: r.folders, unfinished: r.unfinished, found: r.found.map((f) => ({ id: f.id, name: f.name, files: f.parts.map((p) => p.abs) })) };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('models:adopt-apply', async ({ folder, ids }) => {
    try {
      if (folder) config.patch({ modelSearchFolders: [...new Set([...(config.get().modelSearchFolders || []), folder])] });
      const r = await adoptScan(config.get().modelSearchFolders || [], false);
      const done = await adopt.apply({ root: modelsRoot(), found: r.found, ids: Array.isArray(ids) ? ids : null });
      if (done.length) config.patch({ adoptIgnored: (config.get().adoptIgnored || []).filter((x) => !done.includes(x)) });
      return { ok: true, adopted: r.found.filter((f) => done.includes(f.id)).map((f) => ({ id: f.id, name: f.name })) };
    } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('models:layout-state', () => store.layoutState(modelsRoot()));
  handle('models:layout-apply', async () => {
    if (jobs.downloads.size || jobs.gen) return { ok: false, error: 'Wait until downloads and drawing have finished.' };
    await chat.llama.stop('layout'); await server.stop('layout'); // files must not be in use while they move
    try { const r = await store.applyLayout(modelsRoot(), (p) => send('models:layout-progress', p)); return { ok: true, done: r.done, total: r.moves.length, savedBytes: r.savedBytes }; }
    catch (err) { return { ok: false, error: err.message }; }
  });
  handle('models:layout-undo', async () => {
    if (jobs.downloads.size || jobs.gen) return { ok: false, error: 'Wait until downloads and drawing have finished.' };
    await chat.llama.stop('layout'); await server.stop('layout');
    try { return { ok: true, ...(await store.undoLayout(modelsRoot())) }; } catch (err) { return { ok: false, error: err.message }; }
  });
  handle('models:pause', (modelId) => { const c = jobs.downloads.get(modelId); if (c) { c.abort(); return true; } return false; });
  handle('models:delete', async (modelId) => {
    if (server.modelId === modelId) await server.stop('delete');
    const was = await store.inspectFolder(modelsRoot(), modelId);
    // a model that was only "found" is forgotten, not deleted: remember that so the automatic scan does not bring it straight back
    if (was.adopted) config.patch({ adoptIgnored: [...new Set([...(config.get().adoptIgnored || []), modelId])] });
    return store.remove(modelsRoot(), modelId);
  });
  handle('models:custom-add', ({ name, files, steps, cfg }) => {
    const id = `custom-${crypto.createHash('sha1').update(JSON.stringify(files)).digest('hex').slice(0, 8)}`;
    const list = customModels().filter((m) => m.id !== id);
    list.push({ id, name: String(name || 'My model').slice(0, 60), files, steps, cfg });
    config.patch({ customModels: list });
    return { ok: true, id };
  });
  // Tell the app a model you added yourself can edit pictures by instruction (Qwen-Image Edit, FLUX.2 klein, ...).
  handle('models:custom-update', ({ id, edit, maxRefs }) => {
    const list = customModels().map((m) => (m.id === id ? { ...m, edit: Boolean(edit), maxRefs: edit ? Math.max(1, Math.min(10, Number(maxRefs) || m.maxRefs || 3)) : undefined } : m));
    config.patch({ customModels: list });
    return { ok: list.some((m) => m.id === id) };
  });
  handle('models:custom-remove', async (id) => {
    const entry = customModels().find((m) => m.id === id);
    config.patch({ customModels: customModels().filter((m) => m.id !== id) });
    if (server.modelId === id) await server.stop('delete');
    if (entry && entry.imported) {                    // files we copied into the library: remove the ones nobody else uses
      try { for (const l of await store.unreferenced(modelsRoot(), entry.libs || [], null)) await fs.promises.rm(store.libAbs(modelsRoot(), l), { force: true }); await fs.promises.rm(path.join(modelsRoot(), id), { recursive: true, force: true }); } catch { /* leftovers are harmless */ }
    }
    return true;
  });
  // Import your own files into the shared folders (copy / move / keep in place)
  handle('models:import', async ({ name, files, mode, steps, cfg, edit, maxRefs }) => {
    if (jobs.importing) return { ok: false, error: 'Another import is running.' };
    const ac = new AbortController(); jobs.importing = ac;
    try {
      const id = `custom-${crypto.createHash('sha1').update(JSON.stringify(files) + String(name)).digest('hex').slice(0, 8)}`;
      const r = await importModel.importFiles({ root: modelsRoot(), id, files, mode: ['copy', 'move', 'link'].includes(mode) ? mode : 'copy', signal: ac.signal, onProgress: (p) => send('models:import-progress', p) });
      const list = customModels().filter((m) => m.id !== id);
      list.push({ id, name: String(name || 'My model').slice(0, 60), files: r.files, steps, cfg, edit: Boolean(edit), maxRefs: edit ? Math.max(1, Math.min(10, Number(maxRefs) || 3)) : undefined, imported: r.libs.length > 0 || mode !== 'link', libs: r.libs });
      config.patch({ customModels: list });
      return { ok: true, id, copiedBytes: r.copiedBytes, reusedBytes: r.reusedBytes, movedFrom: r.movedFrom };
    } catch (err) { return { ok: false, error: err.message === 'cancelled' ? 'Import cancelled. Nothing was changed.' : err.message }; }
    finally { jobs.importing = null; }
  });
  // LoRA files live in <models>/loras (copied there when you add one; files you paste there by hand are found automatically)
  const lorasDir = () => path.join(modelsRoot(), 'loras');
  handle('loras:import', async (file) => {
    try { const r = await importModel.importFiles({ root: modelsRoot(), id: 'lora', files: { lora: file }, mode: 'copy' }); return { ok: true, path: r.files.lora, reused: r.reusedBytes > 0 }; }
    catch (err) { return { ok: false, error: err.message }; }
  });
  handle('loras:list', async () => {
    try { return (await fs.promises.readdir(lorasDir())).filter((n) => /\.(safetensors|gguf|sft)$/i.test(n)).sort().map((n) => ({ name: n, path: path.join(lorasDir(), n) })); } catch { return []; }
  });
  handle('loras:camera-list', async () => ({ items: await cameraLoras.list(lorasDir()) }));
  const cameraDownloads = new Map();
  handle('loras:camera-download', async (id) => {
    if (cameraDownloads.has(id)) return { ok: false, error: 'Already downloading.' };
    const controller = new AbortController();
    cameraDownloads.set(id, controller);
    try {
      await cameraLoras.download({ lorasDir: lorasDir(), id, token: config.get().hfToken, signal: controller.signal, maxBytesPerSec: config.get().downloadLimitBps, onProgress: (p) => send('loras:camera-progress', p) });
      return { ok: true };
    } catch (err) {
      if (err && err.aborted) return { ok: false, paused: true };
      return { ok: false, error: err.message, code: err.code };
    } finally { cameraDownloads.delete(id); }
  });
  handle('loras:camera-pause', (id) => { const c = cameraDownloads.get(id); if (c) { c.abort(); return true; } return false; });
  handle('loras:open-folder', async () => { await fs.promises.mkdir(lorasDir(), { recursive: true }); await shell.openPath(lorasDir()); return lorasDir(); });
  handle('models:import-cancel', () => { if (jobs.importing) { jobs.importing.abort(); return true; } return false; });
  handle('models:disk', async () => ({ bytes: await store.diskUsage(modelsRoot()), path: modelsRoot() }));

  /* generation */
  handle('gen:start', (payload) => runGeneration(payload));
  handle('gen:cancel', () => { if (jobs.gen) { jobs.gen.controller.abort(); return true; } return false; });

  /* gallery */
  handle('gallery:list', (q) => gallery.list(q || {}));
  handle('gallery:favorite', ({ id, value }) => gallery.setFavorite(id, value));
  handle('gallery:delete', ({ ids }) => gallery.remove(ids || [], true));
  handle('gallery:reveal', (id) => { const it = gallery.find(id); if (it) shell.showItemInFolder(it.file); return Boolean(it); });
  handle('gallery:export', async (id) => {
    const it = gallery.find(id);
    if (!it) return null;
    const r = await dialog.showSaveDialog(mainWindow, { defaultPath: path.basename(it.file), filters: [{ name: 'PNG image', extensions: ['png'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.copyFileSync(it.file, r.filePath);
    return r.filePath;
  });
  handle('gallery:count', () => gallery.list({ limit: 1 }).total);

  /* upscaler: model files + running an upscale */
  handle('upscale:list', async () => ({ models: await upscaler.list(upscalerRoot()), scales: upscaler.SCALES, engineReady: Boolean(engine.paths() && fs.existsSync(engine.paths().cli)), busy: Boolean(jobs.up) }));
  handle('upscale:download', async (id) => {
    if (jobs.upDownloads.has(id)) return { ok: false, error: 'Already downloading.' };
    const controller = new AbortController();
    jobs.upDownloads.set(id, controller);
    try {
      await upscaler.download({ root: upscalerRoot(), id, signal: controller.signal, maxBytesPerSec: config.get().downloadLimitBps, onProgress: (p) => send('upscale:progress', p) });
      return { ok: true };
    } catch (err) {
      if (err && err.aborted) return { ok: false, paused: true };
      return { ok: false, error: err.message };
    } finally { jobs.upDownloads.delete(id); }
  });
  handle('upscale:pause', (id) => { const c = jobs.upDownloads.get(id); if (c) { c.abort(); return true; } return false; });
  handle('upscale:remove', (id) => upscaler.remove(upscalerRoot(), id));
  handle('upscale:run', (payload) => runUpscale(payload || {}));
  handle('upscale:cancel', () => { if (jobs.up) { jobs.up.controller.abort(); return true; } return false; });

  /* editor: small local AI models for selection / background removal, project files, import, save */
  handle('vision:list', async () => ({ models: await vision.list(modelsRoot()) }));
  handle('vision:download', async (id) => {
    if (jobs.visionDownloads.has(id)) return { ok: false, error: 'Already downloading.' };
    const controller = new AbortController();
    jobs.visionDownloads.set(id, controller);
    try {
      await vision.download({ root: modelsRoot(), id, signal: controller.signal, maxBytesPerSec: config.get().downloadLimitBps, onProgress: (p) => send('vision:progress', p) });
      return { ok: true };
    } catch (err) {
      if (err && err.aborted) return { ok: false, paused: true };
      return { ok: false, error: err.message };
    } finally { jobs.visionDownloads.delete(id); }
  });
  handle('vision:pause', (id) => { const c = jobs.visionDownloads.get(id); if (c) { c.abort(); return true; } return false; });
  handle('vision:remove', (id) => vision.remove(modelsRoot(), id));
  handle('vision:import', async (id) => {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'ONNX model', extensions: ['onnx'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    try { const meta = await vision.importFile({ root: modelsRoot(), id, src: r.filePaths[0] }); return { ok: true, meta }; } catch (err) { return { ok: false, error: err.message }; }
  });

  handle('editor:save', async ({ dataUrl, prompt }) => {
    const png = dataUrlToBuffer(dataUrl);
    const img = nativeImage.createFromBuffer(png);
    if (img.isEmpty()) return { ok: false, error: 'The picture could not be read.' };
    const { width, height } = img.getSize();
    const item = await gallery.add(png, {
      prompt: String(prompt || 'Editor composition').slice(0, 4000), negative: '', modelId: '', modelName: 'Editor', mode: 'txt2img',
      width, height, seed: 0, steps: 0, cfg: 0, sampler: '', strength: null, refCount: 0, seconds: 0,
    });
    const { file, thumb, srcFile, ...pub } = item;
    return { ok: true, item: pub };
  });
  handle('editor:open-image', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }] });
    if (r.canceled || !r.filePaths.length) return { ok: true, files: [] };
    const files = r.filePaths.slice(0, 20).map((p) => {
      const ext = path.extname(p).slice(1).toLowerCase();
      const mime = ext === 'jpg' ? 'jpeg' : ext;
      return { name: path.basename(p), dataUrl: `data:image/${mime};base64,${fs.readFileSync(p).toString('base64')}` };
    });
    return { ok: true, files };
  });
  /* recent projects: only paths this app saved or opened can be re-opened from the list */
  const recentFile = () => path.join(app.getPath('userData'), 'recent-projects.json');
  const readRecent = () => { try { const j = JSON.parse(fs.readFileSync(recentFile(), 'utf8')); return Array.isArray(j) ? j.filter(x => typeof x === 'string') : []; } catch { return []; } };
  const addRecent = (file) => { try { const l = [file, ...readRecent().filter(x => x !== file)].slice(0, 10); fs.writeFileSync(recentFile(), JSON.stringify(l)); } catch { /* recents are a convenience */ } };
  handle('editor:recent-list', async () => ({ ok: true, paths: readRecent().filter(f => fs.existsSync(f)) }));
  handle('editor:project-save', async ({ json, defaultName, path: knownPath }) => {
    let file = knownPath && String(knownPath).endsWith('.lasproj') ? knownPath : null;
    if (!file) {
      const base = String(defaultName || 'project').replace(/[\/:*?"<>|]+/g, '_').slice(0, 80);
      const r = await dialog.showSaveDialog(mainWindow, { defaultPath: `${base}.lasproj`, filters: [{ name: 'Studio editor project', extensions: ['lasproj'] }] });
      if (r.canceled || !r.filePath) return { ok: true, path: null };
      file = r.filePath;
    }
    fs.writeFileSync(file, String(json), 'utf8'); addRecent(file);
    return { ok: true, path: file, bytes: Buffer.byteLength(String(json)) };
  });
  /* Export As: the renderer encodes the file (PNG/JPEG/WebP/BMP/TIFF…), the main process only shows the save dialog and writes it.
     The dialog asks before overwriting an existing file, so an original is never replaced silently. */
  handle('editor:export-file', async ({ base64, defaultName, ext }) => {
    const e = String(ext || '').toLowerCase().replace(/^\./, '');
    const names = { png: 'PNG image', jpg: 'JPEG image', jpeg: 'JPEG image', webp: 'WebP image', bmp: 'BMP image', tif: 'TIFF image', tiff: 'TIFF image', json: 'JSON metadata', zip: 'ZIP archive' };
    if (!names[e]) return { ok: false, error: 'That file type is not supported for export.' };
    const buf = Buffer.from(String(base64 || ''), 'base64');
    if (!buf.length || buf.length > 600 * 1024 * 1024) return { ok: false, error: 'The file to save is empty or too large.' };
    const base = String(defaultName || 'image').replace(/[\/:*?"<>|]+/g, '_').slice(0, 80);
    const r = await dialog.showSaveDialog(mainWindow, { defaultPath: `${base}.${e}`, filters: [{ name: names[e], extensions: [e] }] });
    if (r.canceled || !r.filePath) return { ok: true, path: null };
    fs.writeFileSync(r.filePath, buf);
    return { ok: true, path: r.filePath, bytes: buf.length };
  });
  handle('editor:project-open', async (o) => {
    let file = o && o.path && readRecent().includes(String(o.path)) ? String(o.path) : null;
    if (o && o.path && !file) return { ok: false, error: 'That project is not in the recent list any more.' };
    if (!file) {
      const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Studio editor project', extensions: ['lasproj'] }] });
      if (r.canceled || !r.filePaths[0]) return { ok: true, canceled: true };
      file = r.filePaths[0];
    }
    if (!fs.existsSync(file)) return { ok: false, error: 'That file no longer exists.' };
    const st = fs.statSync(file);
    if (st.size > 1.5 * 1024 * 1024 * 1024) return { ok: false, error: 'That project file is too large to open.' };
    addRecent(file);
    return { ok: true, path: file, json: fs.readFileSync(file, 'utf8') };
  });

  /* design: save a composed poster/thumbnail into the gallery, export it, and manage the user's own fonts */
  handle('design:save', async ({ dataUrl, meta }) => {
    const png = dataUrlToBuffer(dataUrl);
    const img = nativeImage.createFromBuffer(png);
    if (img.isEmpty()) return { ok: false, error: 'The composed image could not be read.' };
    const { width, height } = img.getSize();
    const m = meta || {};
    const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    const item = await gallery.add(png, {
      prompt: String(m.prompt || '').slice(0, 4000), negative: String(m.negative || '').slice(0, 2000),
      modelId: String(m.modelId || ''), modelName: String(m.modelName || 'Design'),
      mode: ['txt2img', 'img2img', 'edit'].includes(m.mode) ? m.mode : 'txt2img',
      width, height, seed: Math.trunc(n(m.seed, 0)), steps: Math.trunc(n(m.steps, 0)), cfg: n(m.cfg, 0), sampler: String(m.sampler || ''),
      strength: null, refCount: Math.trunc(n(m.refCount, 0)), seconds: 0, design: sanitizeDesign(m.design),
    });
    const { file, thumb, srcFile, ...pub } = item;
    return { ok: true, item: pub };
  });
  handle('design:export', async ({ dataUrl, defaultName, format, maxBytes }) => {
    const buf = dataUrlToBuffer(dataUrl);
    const img = nativeImage.createFromBuffer(buf);
    if (img.isEmpty()) return { ok: false, error: 'The composed image could not be read.' };
    const jpeg = format === 'jpeg';
    const base = String(defaultName || 'design').replace(/[\/:*?"<>|]+/g, '_').slice(0, 80);
    const r = await dialog.showSaveDialog(mainWindow, { defaultPath: `${base}.${jpeg ? 'jpg' : 'png'}`, filters: [jpeg ? { name: 'JPEG image', extensions: ['jpg', 'jpeg'] } : { name: 'PNG image', extensions: ['png'] }] });
    if (r.canceled || !r.filePath) return { ok: true, path: null };
    let out = buf, quality = 92;
    if (jpeg) {
      const limit = Number(maxBytes) > 0 ? Number(maxBytes) : Infinity;
      out = img.toJPEG(quality);
      while (out.length > limit && quality > 50) { quality -= 6; out = img.toJPEG(quality); } // e.g. YouTube's 2 MB thumbnail limit
    }
    fs.writeFileSync(r.filePath, out);
    return { ok: true, path: r.filePath, bytes: out.length, quality: jpeg ? quality : null };
  });
  /* batch: import prompts from a file, and copy each result into a numbered folder */
  handle('batch:import', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Prompt lists', extensions: ['txt', 'csv', 'tsv', 'docx', 'pdf', 'md'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: true, canceled: true };
    return { ok: true, ...(await importPromptFile(r.filePaths[0])) };
  });
  handle('batch:export-item', ({ runName, index, label, itemId }) => {
    const it = gallery.find(String(itemId || ''));
    if (!it || !fs.existsSync(it.file)) return { ok: false, error: 'The image is no longer in the gallery.' };
    const safe = (v, max) => String(v || '').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim().slice(0, max);
    const dir = path.join(outputsRoot(), 'Batches', safe(runName, 60) || 'batch');
    fs.mkdirSync(dir, { recursive: true });
    const name = `${String(Math.max(0, Math.trunc(Number(index) || 0))).padStart(3, '0')}_${safe(label, 50) || 'image'}${path.extname(it.file)}`;
    let dest = path.join(dir, name);
    for (let k = 2; fs.existsSync(dest); k++) dest = path.join(dir, name.replace(/(\.[^.]+)$/, `-${k}$1`));
    fs.copyFileSync(it.file, dest);
    return { ok: true, path: dest, dir };
  });
  handle('ocr:run', async (_e, o) => {
    try {
      const m = /^data:image\/(?:png|jpeg|webp);base64,(.+)$/.exec(String(o?.dataUrl || '')); if (!m) return { ok: false, error: 'No picture to check.' };
      const buf = Buffer.from(m[1], 'base64'); if (buf.length > 40 * 1024 * 1024) return { ok: false, error: 'The picture is too large to check.' };
      const r = await require('./ocr.cjs').recognize(buf, String(o?.lang || 'eng'));
      return { ok: true, text: r.text, confidence: r.confidence, words: r.words.length };
    } catch (e) { return { ok: false, error: String(e?.message || e) }; }
  });
  handle('fonts:list', () => listUserFonts());
  handle('fonts:add', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
    if (r.canceled) return { added: [], skipped: [] };
    fs.mkdirSync(fontsDir(), { recursive: true });
    const added = [];
    const skipped = [];
    for (const src of r.filePaths) {
      let head = Buffer.alloc(12);
      try { const fd = fs.openSync(src, 'r'); fs.readSync(fd, head, 0, 12, 0); fs.closeSync(fd); } catch { head = Buffer.alloc(0); }
      if (!FONT_EXT.test(src) || fs.statSync(src).size > 30 * 1024 * 1024 || !isSupportedFontFile(head)) { skipped.push(path.basename(src)); continue; }
      const dest = path.join(fontsDir(), path.basename(src));
      fs.copyFileSync(src, dest);
      added.push(path.basename(src));
    }
    return { added: listUserFonts().filter((f) => added.includes(f.file)), skipped };
  });
  handle('fonts:clear', () => {
    const dir = fontsDir();
    let n = 0;
    if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (FONT_EXT.test(f)) { fs.rmSync(path.join(dir, f), { force: true }); n++; }
    return n;
  });
  handle('fonts:remove', (file) => {
    const name = path.basename(String(file || ''));
    const full = path.join(fontsDir(), name);
    if (FONT_EXT.test(name) && fs.existsSync(full)) { fs.rmSync(full, { force: true }); return true; }
    return false;
  });
}

/* ---------------------------------- application menu -------------------------- */

/** Build the native app menu. Each item forwards to the renderer via IPC so
 *  the CommandRegistry (which owns the editor state) executes the command. */
/**
 * The editor has its own in-app menu bar (File, Edit, Image, Layer, Select, Filter, AI, View, Window, Help) built from the
 * same command list as the keyboard shortcuts. A second native menu would duplicate it (and double-fire shortcuts), so on
 * Windows and Linux the native menu is removed. macOS needs an application menu for copy/paste and quit to work, so it
 * gets a minimal one made only of standard system roles.
 */
function buildMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setMenuBarVisibility(false);
    return;
  }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { role: 'editMenu' },
    { role: 'windowMenu' },
  ]));
}

/** Send an IPC message from main to the renderer window. */
function sendToRenderer(channel, ...args) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

/* ---------------------------------- window ------------------------------------ */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480, height: 940, minWidth: 1040, minHeight: 680, backgroundColor: '#080F1C', title: 'ImgSea | Local AI Image Studio', icon: [path.join(__dirname, '..', 'dist', 'icon.png'), path.join(__dirname, '..', 'public', 'icon.png')].find((f) => fs.existsSync(f)), show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  mainWindow.once('ready-to-show', () => { mainWindow.show(); buildMenu(); });
  mainWindow.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (/^https:\/\//i.test(url)) shell.openExternal(url);
    // Editor panels detached into their own window: only blank pages named "panel-<id>" are allowed; the editor draws into them.
    if ((url === 'about:blank' || url === '') && /^panel-[a-z0-9-]+$/.test(frameName || '')) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#080F1C', minWidth: 220, minHeight: 160, title: 'Panel' } };
    return { action: 'deny' };
  });
  if (isDev) mainWindow.loadURL('http://127.0.0.1:3000');
  else mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
  // If the page process dies (usually out of memory with very large pictures), say so and reload instead of leaving a dead window.
  let reloads = [];
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    console.error('[window] render process gone:', details.reason, details.exitCode);
    const now = Date.now(); reloads = reloads.filter((t) => now - t < 60000);
    if (details.reason === 'clean-exit' || reloads.length >= 3 || !mainWindow) return;
    reloads.push(now);
    try { dialog.showMessageBoxSync(mainWindow, { type: 'warning', title: 'ImgSea | Local AI Image Studio', message: 'The window ran out of memory and was restarted.', detail: `Reason: ${details.reason}. Unsaved work in the editor could not be kept. Saved projects and the gallery are not affected. Very large pictures use a lot of memory; try a smaller canvas or close other tabs' big documents.` }); } catch { /* window gone */ }
    if (mainWindow) mainWindow.webContents.reload();
  });
}

const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on('second-instance', () => { if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); } });
  app.whenReady().then(async () => {
    initServices();
    await stale.killStale(path.join(app.getPath('userData'), 'server.pid')); // an engine left over from a crash
    protocol.handle('studio', async (request) => {
      // studio://image/<id>  and  studio://thumb/<id>   (only files that are in the gallery index)
      const u = new URL(request.url);
      if (u.hostname === 'vision' || u.hostname === 'ort') {
        // studio://vision/<model file> (only files from our own catalog) and studio://ort/ort-wasm-simd-threaded.wasm
        const name = decodeURIComponent(u.pathname.replace(/^\//, ''));
        const file = u.hostname === 'vision' ? vision.servableFile(modelsRoot(), name) : (name === 'ort-wasm-simd-threaded.wasm' ? [path.join(__dirname, '..', 'dist', 'ort', name), path.join(__dirname, '..', 'public', 'ort', name), path.join(__dirname, '..', 'node_modules', 'onnxruntime-web', 'dist', name)].find((f) => fs.existsSync(f)) || null : null);
        if (!file || !fs.existsSync(file)) return new Response('Not found', { status: 404 });
        const r = await net.fetch(pathToFileURL(file).toString());
        const h = new Headers();
        h.set('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream');
        h.set('Access-Control-Allow-Origin', '*');
        return new Response(r.body, { status: 200, headers: h });
      }
      const item = gallery.find(decodeURIComponent(u.pathname.replace(/^\//, '')));
      if (!item) return new Response('Not found', { status: 404 });
      const file = u.hostname === 'source' ? item.srcFile : (u.hostname === 'thumb' && item.thumb && fs.existsSync(item.thumb) ? item.thumb : item.file);
      if (!file) return new Response('No source picture', { status: 404 });
      if (!fs.existsSync(file)) return new Response('Gone', { status: 404 });
      // The page (http://127.0.0.1 in dev, file:// when packaged) must be allowed to READ these images with
      // fetch() - needed for "Use as input" / "Edit this image" - so CORS is opened for this local-only scheme.
      const res = await net.fetch(pathToFileURL(file).toString());
      const headers = new Headers();
      headers.set('Content-Type', file.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
      headers.set('Access-Control-Allow-Origin', '*');
      headers.set('Cache-Control', 'no-cache');
      return new Response(res.body, { status: 200, headers });
    });
    await configureNetwork();
    registerIpc();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('before-quit', () => { try { chat && chat.stop(); } catch { /* quitting */ } try { server && server.stop('quit'); } catch { /* quitting */ } });
}
