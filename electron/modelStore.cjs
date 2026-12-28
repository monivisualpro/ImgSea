'use strict';
/**
 * electron/modelStore.cjs
 * Downloads, verifies and manages model files on disk:
 *   <modelsRoot>/<modelId>/<component>/<file>   +   <modelsRoot>/<modelId>/.model.json (written only when COMPLETE)
 * A model is "installed" only when the manifest exists, every file is present with the right size and
 * nothing is left half-downloaded, so an interrupted download never looks ready.
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const engine = require('./downloadEngine.cjs');
const hf = require('./hf.cjs');
const cat = require('./catalog.cjs');

const MANIFEST = '.model.json';

/**
 * Shared library (ComfyUI-style folders). A file of a model can live in `<modelsRoot>/<folder>/<name>` instead of the model's own
 * folder; the manifest then says so (`lib`). One file serves every model that needs it (same repo, path and size).
 * Models installed before v35 keep working from their own folder until "Organise" moves them.
 */
const LIB_DIRS = ['diffusion_models', 'checkpoints', 'vae', 'text_encoders', 'llm', 'loras', 'upscale_models', 'clip_vision', 'controlnet', 'embeddings', 'other'];
const LIB_BY_COMPONENT = { diffusion: 'diffusion_models', model: 'checkpoints', vae: 'vae', llm: 'text_encoders', llm_vision: 'text_encoders', t5xxl: 'text_encoders', clip_l: 'text_encoders', clip_g: 'text_encoders', mmproj: 'llm', lora: 'loras' };
let extraRefs = () => new Set(); // library files used by models that have no manifest (imported ones)
function setExtraRefs(fn) { extraRefs = typeof fn === 'function' ? fn : () => new Set(); }
const JOURNAL = '.layout-journal.json';
const PENDING = '.pending.json'; // written while a download is running: which library files belong to this model
/** Library folder for one file, or null when it stays inside the model's own folder (tokenizer files, unknown parts). */
function libFolder(modelId, component) {
  if (String(modelId).startsWith('chat-')) return component === 'tokenizer' ? null : 'llm';
  return LIB_BY_COMPONENT[component] || null;
}
const slug = (t) => String(t || '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'file';
const libAbs = (root, lib) => path.join(root, ...String(lib).split('/'));
const identOf = (r) => `${r.repo || ''}|${r.path || ''}|${r.size || 0}`;
const listingCache = new Map(); // repo -> { at, files }

async function listRepo(repo, token) {
  const hit = listingCache.get(repo);
  if (hit && Date.now() - hit.at < 5 * 60 * 1000) return hit.files;
  const files = await hf.fetchTree(repo, token);
  listingCache.set(repo, { at: Date.now(), files });
  return files;
}

async function listingsFor(model, choices, token) {
  const trees = {};
  for (const repo of cat.reposFor(model, choices)) trees[repo] = await listRepo(repo, token);
  return trees;
}

/** Live information for the download dialog: real quant sizes, availability, and the planned total. */
async function inspect(model, choices, token, root) {
  const repos = new Set();
  for (const spec of Object.values(model.components)) {
    if (spec.url || cat.isExternal(spec)) continue;
    repos.add(spec.repo);
    for (const q of spec.quants || []) if (q.repo) repos.add(q.repo);
  }
  const trees = {};
  const problems = [];
  for (const repo of repos) {
    try { trees[repo] = await listRepo(repo, token); } catch (err) { problems.push({ repo, code: err.code || 'error', message: err.message }); }
  }
  let plan = null;
  let planError = null;
  try { plan = cat.buildPlan(model, choices, trees); } catch (err) { planError = { message: err.message, code: err.code, available: err.available || [] }; }
  let reuse = { bytes: 0, files: [] };
  if (plan && root) { try { reuse = await reusableBytes(root, model, plan); } catch { /* informational only */ } }
  return { options: cat.describeOptions(model, trees), plan, planError, problems, reuse };
}

function modelDir(root, id) {
  return path.join(root, id);
}

async function exists(p) {
  try { await fsp.access(p); return true; } catch { return false; }
}

async function readManifest(dir) {
  try { return JSON.parse(await fsp.readFile(path.join(dir, MANIFEST), 'utf8')); } catch { return null; }
}

async function walk(dir) {
  const out = [];
  async function rec(d, rel) {
    let entries = [];
    try { entries = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const abs = path.join(d, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await rec(abs, r);
      else if (e.isFile()) { try { out.push({ rel: r, size: (await fsp.stat(abs)).size }); } catch { /* vanished */ } }
    }
  }
  await rec(dir, '');
  return out;
}


/** Every finished model with its manifest (library folders are not models). */
async function allManifests(root) {
  const out = [];
  let entries = [];
  try { entries = await fsp.readdir(root, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (!e.isDirectory() || LIB_DIRS.includes(e.name)) continue;
    const dir = path.join(root, e.name);
    const manifest = await readManifest(dir);
    if (manifest && Array.isArray(manifest.files)) out.push({ id: e.name, dir, manifest });
  }
  return out;
}

/** lib path -> { ident, owners:Set<modelId> } for every library file some manifest already names. */
async function libClaims(root, excludeId) {
  const claims = new Map();
  for (const { id, manifest } of await allManifests(root)) {
    if (id === excludeId) continue;
    for (const rec of manifest.files) {
      if (!rec.lib) continue;
      const c = claims.get(rec.lib) || { ident: identOf(rec), owners: new Set() };
      c.owners.add(id); claims.set(rec.lib, c);
    }
  }
  return claims;
}

/** Where a file goes in the library: the plain name, or `<repo>__<name>` when a different file already uses that name. */
async function libTarget(root, modelId, f, claims) {
  const folder = libFolder(modelId, f.component);
  if (!folder) return null;
  const base = path.posix.basename(f.rel);
  const plain = `${folder}/${base}`;
  const ident = identOf(f);
  const claim = claims.get(plain);
  if (claim) return claim.ident === ident ? plain : `${folder}/${slug(f.repo)}__${base}`;
  try { const st = await fsp.stat(libAbs(root, plain)); if (f.size && st.size !== f.size) return `${folder}/${slug(f.repo)}__${base}`; } catch { /* free name */ }
  return plain;
}

/** Library files named by `libs` that no manifest other than `exceptId` still uses. */
async function unreferenced(root, libs, exceptId) {
  const used = new Set(extraRefs());
  for (const { id, manifest } of await allManifests(root)) if (id !== exceptId) for (const r of manifest.files) if (r.lib) used.add(r.lib);
  return libs.filter((l) => !used.has(l));
}

/**
 * State of one model folder.
 * @returns {{state:'none'|'partial'|'installed', missing:string[], bytes:number, paths:Record<string,string>, choices?:object}}
 */
async function inspectFolder(root, id) {
  const dir = modelDir(root, id);
  if (!(await exists(dir))) return { state: 'none', missing: [], bytes: 0, paths: {} };
  const files = (await walk(dir)).filter((f) => f.rel !== MANIFEST && f.rel !== PENDING);
  const manifest = await readManifest(dir);
  const bytes = files.reduce((s, f) => s + f.size, 0);
  const missing = [];
  const paths = {};
  for (const f of files) if (/\.part(\.state)?$/.test(f.rel) && !/\.state$/.test(f.rel)) missing.push(`${f.rel.replace(/\.part$/, '')} (unfinished)`);
  if (!manifest) {
    let pend = null; try { pend = JSON.parse(await fsp.readFile(path.join(dir, PENDING), 'utf8')); } catch { /* none */ }
    let libStarted = 0;
    for (const r of (pend && pend.files) || []) {
      const abs = libAbs(root, r.lib);
      if (await exists(`${abs}.part`)) { missing.push(`${r.rel} (unfinished)`); libStarted++; }
      else if (await exists(abs)) libStarted++;
    }
    const any = files.length > 0 || libStarted > 0;
    return { state: any ? 'partial' : 'none', missing: missing.length ? missing : any ? ['download not finished'] : [], bytes, paths };
  }
  const have = new Map(files.map((f) => [f.rel, f.size]));
  let libBytes = 0;
  for (const rec of manifest.files || []) {
    let size = have.get(rec.rel), abs = path.join(dir, ...rec.rel.split('/'));
    if (rec.abs) { abs = rec.abs; try { size = (await fsp.stat(abs)).size; libBytes += size; } catch { size = null; } }   // adopted in place: the file stays where the user keeps it
    else if (rec.lib) { abs = libAbs(root, rec.lib); try { size = (await fsp.stat(abs)).size; libBytes += size; } catch { size = null; } }
    if (size == null) missing.push(rec.rel);
    else if (rec.size && size !== rec.size) missing.push(`${rec.rel} (wrong size)`);
    else paths[rec.component] = abs;
  }
  return { state: missing.length ? 'partial' : 'installed', missing, bytes: bytes + libBytes, paths, choices: manifest.choices, completedAt: manifest.completedAt, adopted: Boolean(manifest.adopted) };
}

/** All models (catalog + custom) with their state. */
async function listInstalled(root, custom = []) {
  const result = {};
  for (const m of cat.allModels([])) result[m.id] = await inspectFolder(root, m.id);
  for (const c of custom) {
    const missing = [];
    const paths = {};
    for (const [key, p] of Object.entries(c.files || {})) { if (await exists(p)) paths[key] = p; else missing.push(p); }
    result[c.id] = { state: missing.length ? 'partial' : 'installed', missing, bytes: 0, paths, custom: true };
  }
  return result;
}

/**
 * Downloads the files for one model (resumes automatically; finished files are skipped).
 * onProgress receives the shape the UI shows: percent, speed, eta, per-file rows...
 */
/** Turns "HTTP 401 for https://huggingface.co/<repo>/resolve/..." into something a person can act on. */
function friendlyDownloadError(err) {
  const msg = err && err.message ? String(err.message) : '';
  const m = msg.match(/HTTP (401|403) for https:\/\/huggingface\.co\/([^/]+\/[^/]+)\/resolve\/[^/]+\/([^?\s]+)/);
  if (!m) return null;
  return `Hugging Face refused access to ${m[3].split('/').pop()} (repository ${m[2]} is gated or needs a login). Your other files are kept. Add a free Hugging Face access token in Settings ▸ Environment and accept the model's terms on its Hugging Face page, then press Download again.`;
}

async function download({ root, model, choices = {}, token, signal, onProgress, maxBytesPerSec = 0 }) {
  const trees = await listingsFor(model, choices, token);
  const plan = cat.buildPlan(model, choices, trees);
  const dir = modelDir(root, model.id);
  await fsp.mkdir(dir, { recursive: true });
  // Shared library: every file that has a library folder is stored there once, whichever model asked for it.
  const claims = await libClaims(root, model.id);
  for (const f of plan.files) { const lib = await libTarget(root, model.id, f, claims); if (lib) { f.lib = lib; if (!claims.has(lib)) claims.set(lib, { ident: identOf(f), owners: new Set() }); } }
  await fsp.writeFile(path.join(dir, PENDING), JSON.stringify({ files: plan.files.filter((f) => f.lib).map((f) => ({ rel: f.rel, lib: f.lib })) }), 'utf8');
  const destOf = (f) => (f.lib ? libAbs(root, f.lib) : path.join(dir, ...f.rel.split('/')));

  // switching quantization: remove the old, different files of the same component so disk is not wasted
  let staleLibs = [];
  const previous = await readManifest(dir);
  if (previous) {
    const keep = new Set(plan.files.map((f) => f.rel));
    const keepLib = new Set(plan.files.filter((f) => f.lib).map((f) => f.lib));
    for (const rec of previous.files || []) if (!keep.has(rec.rel) && !(rec.lib && keepLib.has(rec.lib)) && !rec.lib) await fsp.rm(path.join(dir, ...rec.rel.split('/')), { force: true });
    staleLibs = (previous.files || []).filter((r) => r.lib && !keepLib.has(r.lib)).map((r) => r.lib);
    await fsp.rm(path.join(dir, MANIFEST), { force: true });
  }

  // The same VAE / text encoder is often used by several models: reuse what is already on disk instead of downloading it again.
  let reused = [];
  try { reused = await linkShared(root, model, plan); } catch { reused = []; }

  // Small files first: a gated or missing file then fails in seconds, before any multi-GB download has started.
  const ordered = [...plan.files].sort((a, b) => (a.size || 0) - (b.size || 0));
  const jobs = ordered.map((f) => ({
    url: f.url || hf.resolveUrl(f.repo, f.path),
    dest: destOf(f),
    size: f.size,
    sha256: f.sha256,
    name: f.rel,
    headers: token && !f.url ? { Authorization: `Bearer ${token}` } : {},   // the Hugging Face token never goes to other websites
  }));

  let last = null;
  const emit = (status, extra) => {
    if (!onProgress) return;
    const p = last || {};
    onProgress({
      modelId: model.id,
      status,
      totalBytes: p.totalBytes || plan.totalBytes,
      downloadedBytes: p.doneBytes || 0,
      percent: p.percent ? Math.min(100, Math.round(p.percent * 10) / 10) : 0,
      speedBps: Math.round(p.speed || 0),
      etaSeconds: p.etaSeconds == null ? null : Math.round(p.etaSeconds),
      resumedBytes: p.resumedBytes || 0,
      connections: p.connections || 0,
      files: (p.files || []).map((f) => ({ name: f.name, done: f.done, total: f.total, status: f.status, speed: Math.round(f.speed || 0) })),
      ...(extra || {}),
    });
  };

  try {
    await engine.downloadAll(jobs, { signal, maxBytesPerSec, onProgress: (p) => { last = p; emit('downloading'); } });
    const manifest = {
      modelId: model.id,
      choices,
      completedAt: new Date().toISOString(),
      files: plan.files.map((f) => ({ component: f.component, rel: f.rel, repo: f.repo, path: f.path, size: f.size, ...(f.lib ? { lib: f.lib } : {}) })),
    };
    const state = await inspectFolder(root, model.id); // no manifest yet: only .part files matter here
    if (state.missing.some((m) => /unfinished/.test(m))) throw new Error('A file is still unfinished. Press Download again to retry.');
    await fsp.writeFile(path.join(dir, MANIFEST), JSON.stringify(manifest, null, 2), 'utf8');
    await fsp.rm(path.join(dir, PENDING), { force: true });
    const final = await inspectFolder(root, model.id);
    if (final.state !== 'installed') throw new Error(`The download finished but these parts are missing: ${final.missing.slice(0, 4).join(', ')}.`);
    try { for (const l of await unreferenced(root, staleLibs, model.id)) await fsp.rm(libAbs(root, l), { force: true }); } catch { /* leftovers are harmless */ }
    emit('complete', { percent: 100, etaSeconds: 0, downloadedBytes: plan.totalBytes, totalBytes: plan.totalBytes });
    return { plan, state: final, reused };
  } catch (err) {
    const friendly = friendlyDownloadError(err);
    if (friendly && err && !err.aborted) err.message = friendly;
    emit(err && err.aborted ? 'paused' : 'error', { error: err && err.message ? err.message : String(err) });
    throw err;
  }
}

/**
 * Files that another installed model already has (same Hugging Face repo and path, same size).
 * Used so the same VAE or text encoder is downloaded once for all models.
 * @returns {Map<string,string>} "repo|path|size" -> absolute file path
 */
async function sharedIndex(root, excludeId) {
  const index = new Map();
  let entries = [];
  try { entries = await fsp.readdir(root, { withFileTypes: true }); } catch { return index; }
  for (const e of entries) {
    if (!e.isDirectory() || e.name === excludeId) continue;
    const dir = path.join(root, e.name);
    const manifest = await readManifest(dir);
    if (!manifest || !Array.isArray(manifest.files)) continue;
    for (const rec of manifest.files) {
      if (!rec.repo || !rec.path || !rec.size) continue;
      const abs = rec.abs ? rec.abs : rec.lib ? libAbs(root, rec.lib) : path.join(dir, ...rec.rel.split('/'));
      try { if ((await fsp.stat(abs)).size === rec.size && !index.has(`${rec.repo}|${rec.path}|${rec.size}`)) index.set(`${rec.repo}|${rec.path}|${rec.size}`, abs); } catch { /* not there */ }
    }
  }
  return index;
}

/** Bytes of the planned files that are already on disk inside another model (nothing is changed). */
async function reusableBytes(root, model, plan) {
  const index = await sharedIndex(root, model.id);
  const claims = await libClaims(root, model.id);
  let bytes = 0; const files = [];
  for (const f of plan.files) {
    const lib = await libTarget(root, model.id, f, claims);
    const dest = lib ? libAbs(root, lib) : path.join(modelDir(root, model.id), ...f.rel.split('/'));
    const c = lib && claims.get(lib);
    if (c && c.ident === identOf(f) && (await exists(dest))) { bytes += f.size || 0; files.push(f.rel); continue; }
    if (await exists(dest)) continue;
    if (f.size && index.has(`${f.repo}|${f.path}|${f.size}`)) { bytes += f.size; files.push(f.rel); }
  }
  return { bytes, files };
}

/** Puts files that another model already has into this model's folder: a hard link (no extra disk space), or a copy if links are not possible. */
async function linkShared(root, model, plan) {
  const index = await sharedIndex(root, model.id);
  const done = [];
  for (const f of plan.files) {
    const dest = f.lib ? libAbs(root, f.lib) : path.join(modelDir(root, model.id), ...f.rel.split('/'));
    const src = f.size ? index.get(`${f.repo}|${f.path}|${f.size}`) : null;
    if (!src || (await exists(dest)) || path.resolve(src) === path.resolve(dest)) continue;
    await fsp.mkdir(path.dirname(dest), { recursive: true });
    try { await fsp.link(src, dest); done.push({ rel: f.rel, how: 'link', bytes: f.size }); }
    catch { try { await fsp.copyFile(src, dest); done.push({ rel: f.rel, how: 'copy', bytes: f.size }); } catch { /* download it instead */ } }
  }
  return done;
}


async function sameFile(a, b) {
  try { const x = await fsp.stat(a), y = await fsp.stat(b); return x.ino !== 0 && x.ino === y.ino && x.dev === y.dev; } catch { return false; }
}

async function moveFile(from, to) {
  await fsp.mkdir(path.dirname(to), { recursive: true });
  try { await fsp.rename(from, to); }
  catch { await fsp.copyFile(from, to); await fsp.rm(from, { force: true }); }
}

async function writeManifest(dir, manifest) {
  const tmp = path.join(dir, `${MANIFEST}.tmp`);
  await fsp.writeFile(tmp, JSON.stringify(manifest, null, 2), 'utf8');
  await fsp.rename(tmp, path.join(dir, MANIFEST));
}

/**
 * What "Organise into shared folders" would do (changes nothing).
 * @returns {{moves:{id:string,rel:string,lib:string,size:number,action:'move'|'merge'}[], savedBytes:number, movedBytes:number, models:number}}
 */
async function planLayout(root) {
  const claims = new Map();           // lib -> ident (existing library claims + ones planned now)
  for (const [k, v] of await libClaims(root)) claims.set(k, v);
  const moves = []; const models = new Set(); let savedBytes = 0, movedBytes = 0;
  for (const { id, dir, manifest } of await allManifests(root)) {
    for (const rec of manifest.files) {
      if (rec.lib || rec.abs) continue;
      const abs = path.join(dir, ...rec.rel.split('/'));
      let st; try { st = await fsp.stat(abs); } catch { continue; }
      if (rec.size && st.size !== rec.size) continue;
      const lib = await libTarget(root, id, { ...rec }, claims);
      if (!lib) continue;
      const target = libAbs(root, lib);
      const there = claims.has(lib) || (await exists(target));
      if (there && !(await sameFile(abs, target))) { savedBytes += st.size; moves.push({ id, rel: rec.rel, lib, size: st.size, action: 'merge' }); }
      else { movedBytes += st.size; moves.push({ id, rel: rec.rel, lib, size: st.size, action: 'move' }); }
      if (!claims.has(lib)) claims.set(lib, { ident: identOf(rec), owners: new Set([id]) });
      models.add(id);
    }
  }
  return { moves, savedBytes, movedBytes, models: models.size };
}

/**
 * Moves every file that has a library folder out of the model folders into the shared library and points the manifests at it.
 * A file that two models both have is kept once. A journal is written first so `undoLayout` can put everything back.
 */
async function applyLayout(root, onProgress) {
  const plan = await planLayout(root);
  if (!plan.moves.length) return { ...plan, done: 0 };
  await fsp.writeFile(path.join(root, JOURNAL), JSON.stringify({ at: new Date().toISOString(), moves: plan.moves }, null, 2), 'utf8');
  const byModel = new Map();
  for (const m of plan.moves) { if (!byModel.has(m.id)) byModel.set(m.id, []); byModel.get(m.id).push(m); }
  let done = 0;
  for (const [id, list] of byModel) {
    const dir = modelDir(root, id);
    const manifest = await readManifest(dir);
    if (!manifest) continue;
    for (const m of list) {
      const rec = manifest.files.find((r) => r.rel === m.rel);
      if (!rec || rec.lib) continue;
      const abs = path.join(dir, ...m.rel.split('/'));
      const target = libAbs(root, m.lib);
      try {
        if (await exists(target)) { if (!(await sameFile(abs, target))) await fsp.rm(abs, { force: true }); else await fsp.rm(abs, { force: true }); }
        else await moveFile(abs, target);
        rec.lib = m.lib; done++;
        await writeManifest(dir, manifest);            // after every file: an interruption never leaves a manifest pointing nowhere
        if (onProgress) onProgress({ done, total: plan.moves.length, id, rel: m.rel });
      } catch { /* leave this file where it is; the model keeps working from its own folder */ }
    }
    // tidy empty component folders
    try { for (const e of await fsp.readdir(dir, { withFileTypes: true })) if (e.isDirectory()) { const sub = path.join(dir, e.name); if (!(await fsp.readdir(sub)).length) await fsp.rmdir(sub); } } catch { /* fine */ }
  }
  return { ...plan, done };
}

/** Puts the files back into the model folders (hard link or copy for files shared by several models) and removes the library entries nobody needs. */
async function undoLayout(root) {
  let journal; try { journal = JSON.parse(await fsp.readFile(path.join(root, JOURNAL), 'utf8')); } catch { return { restored: 0 }; }
  let restored = 0; const libs = new Set();
  for (const { id, dir, manifest } of await allManifests(root)) {
    let changed = false;
    for (const rec of manifest.files) {
      if (!rec.lib || !journal.moves.some((m) => m.id === id && m.rel === rec.rel)) continue;
      const src = libAbs(root, rec.lib), dest = path.join(dir, ...rec.rel.split('/'));
      try {
        await fsp.mkdir(path.dirname(dest), { recursive: true });
        if (!(await exists(dest))) { try { await fsp.link(src, dest); } catch { await fsp.copyFile(src, dest); } }
        libs.add(rec.lib); delete rec.lib; changed = true; restored++;
      } catch { /* keep it in the library */ }
    }
    if (changed) await writeManifest(dir, manifest);
  }
  for (const l of await unreferenced(root, [...libs], null)) await fsp.rm(libAbs(root, l), { force: true });
  await fsp.rm(path.join(root, JOURNAL), { force: true });
  return { restored };
}

async function layoutState(root) {
  const plan = await planLayout(root);
  let canUndo = false; try { await fsp.access(path.join(root, JOURNAL)); canUndo = true; } catch { /* none */ }
  return { pending: plan.moves.length, savedBytes: plan.savedBytes, movedBytes: plan.movedBytes, models: plan.models, canUndo };
}

async function remove(root, id) {
  const manifest = await readManifest(modelDir(root, id));
  const libs = manifest && Array.isArray(manifest.files) ? manifest.files.filter((r) => r.lib).map((r) => r.lib) : [];
  // an unfinished download leaves half-files in the library: clean up the ones this model started
  try {
    const pend = JSON.parse(await fsp.readFile(path.join(modelDir(root, id), PENDING), 'utf8'));
    for (const r of pend.files || []) for (const ext of ['.part', '.part.state']) await fsp.rm(`${libAbs(root, r.lib)}${ext}`, { force: true });
  } catch { /* no pending download */ }
  await fsp.rm(modelDir(root, id), { recursive: true, force: true });
  // a shared file goes only when no other model uses it any more
  for (const l of await unreferenced(root, libs, id)) await fsp.rm(libAbs(root, l), { force: true });
  return true;
}

async function diskUsage(root) {
  let total = 0;
  try {
    for (const e of await fsp.readdir(root, { withFileTypes: true })) if (e.isDirectory()) total += (await walk(path.join(root, e.name))).reduce((s, f) => s + f.size, 0);
  } catch { /* no models yet */ }
  return total;
}

module.exports = {
  friendlyDownloadError, inspect, inspectFolder, listInstalled, download, remove, diskUsage, listRepo, MANIFEST, sharedIndex, reusableBytes, linkShared, LIB_DIRS, libFolder, libAbs, unreferenced, setExtraRefs, planLayout, applyLayout, undoLayout, layoutState };
