'use strict';
/**
 * Import your own model files into the shared library (<models>/diffusion_models, vae, text_encoders, …).
 *  copy: leaves the originals alone.  move: removes an original only after its copy is verified.  link: keeps files where they are.
 * A file that is already in the library (same name, same size and same content sample) is reused, never copied twice.
 * Nothing is left half-done: if anything fails, the files this import created are removed again.
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const store = require('./modelStore.cjs');

/** Parts the form offers, with what each one accepts. */
const PARTS = {
  model: { exts: ['.safetensors', '.ckpt', '.gguf', '.sft'], label: 'Checkpoint' },
  diffusion: { exts: ['.safetensors', '.gguf', '.sft'], label: 'Diffusion model' },
  vae: { exts: ['.safetensors', '.sft', '.pt', '.ckpt'], label: 'VAE' },
  llm: { exts: ['.gguf', '.safetensors'], label: 'Text encoder / LLM' },
  llm_vision: { exts: ['.gguf', '.safetensors'], label: 'Vision encoder' },
  clip_l: { exts: ['.safetensors', '.gguf'], label: 'CLIP-L' },
  clip_g: { exts: ['.safetensors', '.gguf'], label: 'CLIP-G' },
  t5xxl: { exts: ['.safetensors', '.gguf'], label: 'T5-XXL' },
  tokenizer: { exts: ['.json', '.model', '.txt'], label: 'Tokenizer file' },
  lora: { exts: ['.safetensors', '.gguf', '.sft'], label: 'LoRA' },
};

const safeName = (n) => String(n).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 180) || 'file';

async function sample(file, size) {
  const h = crypto.createHash('sha1'); h.update(String(size));
  const fh = await fsp.open(file, 'r');
  try {
    const n = Math.min(1 << 20, size); const buf = Buffer.alloc(n);
    await fh.read(buf, 0, n, 0); h.update(buf);
    if (size > n) { const m = Math.min(1 << 20, size - n); const b2 = Buffer.alloc(m); await fh.read(b2, 0, m, size - m); h.update(b2); }
  } finally { await fh.close(); }
  return h.digest('hex');
}

/** Checks the picked files; returns problems (empty = fine) and the sizes. */
async function check(files) {
  const problems = []; const sizes = {};
  const keys = Object.keys(files || {}).filter((k) => files[k]);
  if (!keys.length) problems.push('Choose at least one file.');
  const loraOnly = keys.length > 0 && keys.every((k) => k === 'lora');
  if (!loraOnly && !files.model && !files.diffusion) problems.push('A checkpoint or a diffusion model is needed.');
  if (files.model && files.diffusion) problems.push('Choose either a checkpoint or a diffusion model, not both.');
  for (const k of keys) {
    const part = PARTS[k];
    if (!part) { problems.push(`Unknown part "${k}".`); continue; }
    const f = files[k];
    if (!path.isAbsolute(f)) { problems.push(`${part.label}: not a full file path.`); continue; }
    if (!part.exts.includes(path.extname(f).toLowerCase())) problems.push(`${part.label}: ${path.basename(f)} is not one of ${part.exts.join(', ')}.`);
    try { const st = await fsp.stat(f); if (!st.isFile() || !st.size) problems.push(`${part.label}: ${path.basename(f)} is empty or not a file.`); else sizes[k] = st.size; }
    catch { problems.push(`${part.label}: ${path.basename(f)} was not found.`); }
  }
  return { problems, sizes };
}

async function copyVerified(src, dest, size, onBytes, signal) {
  await fsp.mkdir(path.dirname(dest), { recursive: true });
  const part = `${dest}.part`;
  await new Promise((resolve, reject) => {
    const rs = fs.createReadStream(src); const ws = fs.createWriteStream(part);
    const onAbort = () => { rs.destroy(new Error('cancelled')); };
    if (signal) { if (signal.aborted) return reject(new Error('cancelled')); signal.addEventListener('abort', onAbort, { once: true }); }
    rs.on('data', (c) => onBytes(c.length)); rs.on('error', reject); ws.on('error', reject); ws.on('finish', resolve);
    rs.pipe(ws);
  }).catch(async (e) => { await fsp.rm(part, { force: true }); throw e; });
  const st = await fsp.stat(part);
  if (st.size !== size) { await fsp.rm(part, { force: true }); throw new Error(`Copy of ${path.basename(src)} is incomplete (${st.size} of ${size} bytes). Is the disk full?`); }
  await fsp.rename(part, dest);
}

/**
 * @param {{root:string,id:string,files:Record<string,string>,mode:'copy'|'move'|'link',onProgress?:Function,signal?:AbortSignal}} o
 * @returns {{files:Record<string,string>, libs:string[], copiedBytes:number, reusedBytes:number, movedFrom:string[]}}
 */
async function importFiles({ root, id, files, mode = 'copy', onProgress, signal }) {
  const { problems, sizes } = await check(files);
  if (problems.length) { const e = new Error(problems.join(' ')); e.problems = problems; throw e; }
  if (mode === 'link') return { files: { ...files }, libs: [], copiedBytes: 0, reusedBytes: 0, movedFrom: [] };
  const out = {}; const libs = []; const created = []; const toRemove = [];
  let copiedBytes = 0, reusedBytes = 0, doneBytes = 0;
  const total = Object.values(sizes).reduce((a, b) => a + b, 0);
  const keys = Object.keys(sizes);
  try {
    for (const k of keys) {
      const src = files[k]; const size = sizes[k];
      const folder = store.libFolder(id, k);
      const base = safeName(path.basename(src));
      let rel = folder ? `${folder}/${base}` : `${id}/${k}/${base}`;
      let dest = store.libAbs(root, rel);
      const srcSample = await sample(src, size);
      let reuse = false;
      for (let n = 2; ; n++) {
        let st = null; try { st = await fsp.stat(dest); } catch { /* free */ }
        if (!st) break;
        if (path.resolve(dest) === path.resolve(src)) { reuse = true; break; }               // already the library file itself
        if (st.size === size && (await sample(dest, size)) === srcSample) { reuse = true; break; }
        const ext = path.extname(base);
        rel = folder ? `${folder}/${path.basename(base, ext)}__${n}${ext}` : `${id}/${k}/${path.basename(base, ext)}__${n}${ext}`;
        dest = store.libAbs(root, rel);
      }
      if (reuse) { reusedBytes += size; doneBytes += size; }
      else {
        let moved = false;
        if (mode === 'move') { try { await fsp.mkdir(path.dirname(dest), { recursive: true }); await fsp.rename(src, dest); moved = true; } catch { /* other drive: copy then delete */ } }
        if (moved) { created.push({ dest, restore: src }); doneBytes += size; copiedBytes += size; }
        else {
          await copyVerified(src, dest, size, (n) => { doneBytes += n; if (onProgress) onProgress({ part: k, name: base, done: doneBytes, total }); }, signal);
          created.push({ dest }); copiedBytes += size;
          if (mode === 'move') toRemove.push(src);
        }
      }
      out[k] = dest; if (folder) libs.push(rel);
      if (onProgress) onProgress({ part: k, name: base, done: doneBytes, total });
    }
  } catch (err) {
    for (const c of created.reverse()) {                    // undo this import only
      if (c.restore) { try { await fsp.rename(c.dest, c.restore); } catch { /* leave it in the library */ } }
      else await fsp.rm(c.dest, { force: true });
    }
    throw err;
  }
  const movedFrom = [];
  for (const src of toRemove) { try { await fsp.rm(src, { force: true }); movedFrom.push(src); } catch { /* the copy is safe; the original just stays */ } }
  return { files: out, libs, copiedBytes, reusedBytes, movedFrom };
}

module.exports = { importFiles, check, PARTS };
