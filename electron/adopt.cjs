'use strict';
/**
 * electron/adopt.cjs
 * "Find models I already have": looks through folders for the files a catalog model needs (by file name) and, on request,
 * marks that model as installed WHERE THE FILES ARE. Nothing is copied, moved or deleted; the only thing written is the
 * small `.model.json` marker in `<models>/<modelId>/` that lists the real file paths (`abs`).
 */
const fsp = require('fs/promises');
const path = require('path');
const cat = require('./catalog.cjs');

const MANIFEST = '.model.json';
const SKIP_DIRS = /^(\.|node_modules$|\$recycle\.bin$|system volume information$|__pycache__$)/i;
const MODEL_EXT = /\.(gguf|safetensors|sft|ckpt|pth|bin|json)$/i;
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Every candidate file under the folders (depth-limited, each file once). */
async function scanFiles(folders, { maxDepth = 7, maxFiles = 40000, signal } = {}) {
  const seen = new Set(); const out = [];
  async function rec(dir, depth) {
    if (out.length >= maxFiles || (signal && signal.aborted)) return;
    let entries = [];
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < maxDepth && !SKIP_DIRS.test(e.name)) await rec(abs, depth + 1); continue; }
      if (!e.isFile() || !MODEL_EXT.test(e.name) || /\.part$/i.test(e.name)) continue;
      const key = abs.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
      let size = 0; try { size = (await fsp.stat(abs)).size; } catch { continue; }
      if (size > 0) out.push({ abs, name: e.name, lname: e.name.toLowerCase(), size, nPath: norm(abs) });
    }
  }
  for (const f of folders) if (f) await rec(f, 0);
  return out;
}

/** The repo name without GGUF/format suffixes, squashed: "leejet/FLUX.2-klein-4B-GGUF" -> "flux2klein4b". */
const identityOf = (repo) => norm(String(repo || '').split('/').pop().replace(/[-_.]?gguf$/i, ''));

/** Best file for one component, or null. Prefers the default quantization, then the others in catalog order. */
function findComponent(spec, files) {
  if (spec.url && !spec.file) { const n = decodeURIComponent(String(spec.url).split('?')[0].split('/').pop()).toLowerCase(); return pick(files.filter((f) => f.lname === n), spec, null); }
  if (spec.file) return pick(files.filter((f) => f.lname === path.posix.basename(spec.file).toLowerCase()), spec, null);
  const quants = [...(spec.quants || [])].sort((a, b) => (b.id === spec.default) - (a.id === spec.default));
  for (const q of quants) {
    const re = q.match ? new RegExp(q.match, 'i') : null;
    if (!re) continue;
    const need = q.match.startsWith('^') ? '' : identityOf(q.repo || spec.repo);   // a loose pattern like "Q8_0.gguf" needs the model name in the path too
    const hit = pick(files.filter((f) => re.test(f.name) && !/\.json$/i.test(f.name) && (!need || f.nPath.includes(need))), spec, q);
    if (hit) return hit;
  }
  return null;
}
function pick(list, spec, quant) {
  if (!list.length) return null;
  const best = [...list].sort((a, b) => a.name.length - b.name.length || b.size - a.size)[0];
  return { ...best, quantId: quant ? quant.id : null };
}

/** Which catalog models can be recognised from `files`. `skip` = ids that must be left alone. */
function findModels(models, files, skip = new Set()) {
  const found = [];
  for (const model of models) {
    if (skip.has(model.id)) continue;
    const parts = []; const optionalOff = {}; let ok = true;
    for (const [key, spec] of Object.entries(model.components || {})) {
      if (require('./catalog.cjs').isExternal(spec)) continue;   // e.g. the prompt upsampler: never needed to recognise or run the model
      let hit = null;
      if (spec.kind === 'tokenizer' || /^tokenizer\//.test(spec.file || '')) {
        const who = norm(String(model.id).split('-')[0]);
        hit = findComponent(spec, files.filter((f) => f.nPath.includes(who)));
      } else hit = findComponent(spec, files);
      if (hit) parts.push({ component: key, kind: spec.kind, repo: spec.repo, quantId: hit.quantId, size: hit.size, abs: hit.abs, name: hit.name });
      else if (spec.optional) optionalOff[key] = false;
      else { ok = false; break; }
    }
    if (ok && parts.length) found.push({ id: model.id, name: model.name, parts, optional: optionalOff });
  }
  return found;
}

async function exists(p) { try { await fsp.access(p); return true; } catch { return false; } }

/** Models that are not installed yet and could be recognised (nothing is written). */
async function scan({ root, folders, models, stateOf, signal }) {
  const all = [...new Set([root, ...(folders || [])].filter(Boolean).map((p) => path.resolve(p)))];
  const files = await scanFiles(all, { signal });
  const skip = new Set();
  const unfinished = [];
  for (const m of models) {
    const st = await stateOf(m.id);
    if (st.state === 'installed') skip.add(m.id);
    else if (st.state === 'partial') { skip.add(m.id); unfinished.push(m.id); }
  }
  return { folders: all, scanned: files.length, found: findModels(models, files, skip), unfinished };
}

/** Writes the marker for each chosen model. Never touches the model files themselves. */
async function apply({ root, found, ids }) {
  const done = [];
  for (const f of found) {
    if (ids && !ids.includes(f.id)) continue;
    for (const p of f.parts) if (!(await exists(p.abs))) throw new Error(`${p.name} is no longer there.`);
    const dir = path.join(root, f.id);
    await fsp.mkdir(dir, { recursive: true });
    const quants = {}; for (const p of f.parts) if (p.quantId) quants[p.component] = p.quantId;
    const manifest = {
      modelId: f.id,
      choices: { quants, ...(Object.keys(f.optional || {}).length ? { optional: f.optional } : {}) },
      adopted: true,
      completedAt: new Date().toISOString(),
      files: f.parts.map((p) => ({ component: p.component, rel: `${p.component}/${p.name}`, repo: p.repo, path: p.name, size: p.size, abs: p.abs })),
    };
    const tmp = path.join(dir, `${MANIFEST}.tmp`);
    await fsp.writeFile(tmp, JSON.stringify(manifest, null, 2), 'utf8');
    await fsp.rename(tmp, path.join(dir, MANIFEST));
    done.push(f.id);
  }
  return done;
}

module.exports = { scanFiles, findComponent, findModels, scan, apply, identityOf };
