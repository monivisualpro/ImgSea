'use strict';
/**
 * electron/chatModels.cjs
 * Which chat models can the Prompt tab use?
 *   1. "reused": the text encoders that already came with a downloaded image model (Qwen3 4B, Qwen3 4B Instruct,
 *      Qwen2.5-VL 7B + its picture reader, Qwen3.5 9B). No extra disk space.
 *   2. "download": the short Apache-2.0 list in chatModels.json (downloaded like image models, into <models>/chat-*).
 *   3. "local": any .gguf file the user locates on disk (optionally with its mmproj picture-reader file).
 * Pure functions plus tiny fs checks; no electron dependency.
 */
const fs = require('fs');
const path = require('path');
const list = require('./chatModels.json');

/** Image models whose "llm" file is a normal chat-capable GGUF. (Ovis uses a safetensors encoder, SDXL/FLUX.1/Chroma use CLIP/T5: not chat models.) */
const REUSE_NOTES = {
  'flux2-klein-4b': 'Qwen3 4B (FLUX.2 [klein] text encoder)',
  'flux2-klein-base-4b': 'Qwen3 4B (FLUX.2 [klein] Base text encoder)',
  'zimage-turbo': 'Qwen3 4B Instruct (Z-Image Turbo text encoder)',
  'zimage-base': 'Qwen3 4B Instruct (Z-Image text encoder)',
  'qwen-image-edit-2511': 'Qwen2.5-VL 7B Instruct (Qwen-Image Edit text + vision encoder)',
  'moss-image-sft': 'Qwen3.5 9B (MOSS-Image text encoder)',
};

const isGguf = (p) => typeof p === 'string' && /\.gguf$/i.test(p);
const sizeOf = (p) => { try { return fs.statSync(p).size; } catch { return 0; } };
const existsFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** The curated catalog (same component schema as the image models, so the same downloader is used). */
function catalog() { return list.models.map((m) => ({ ...m, tasks: ['chat'], badges: [], defaults: {}, family: 'chat' })); }
function getCatalogModel(id) { return catalog().find((m) => m.id === id) || null; }

/**
 * @param {{installedImage: Record<string, {state:string, paths:Record<string,string>}>, installedChat: Record<string, {state:string, paths:Record<string,string>}>, local: {id:string,name:string,file:string,mmproj?:string}[]}} src
 * @returns {{id:string,name:string,source:'reused'|'download'|'local',file:string,mmproj:string|null,vision:boolean,gb:number,note:string,license?:string}[]} ONLY models that are ready to load.
 */
const moeCache = new Map();
/** True when the GGUF file is a mixture-of-experts model (read once from its header, remembered by file name and size). */
function isMoe(file) {
  try {
    const key = `${file}|${fs.statSync(file).size}`;
    if (!moeCache.has(key)) { const i = require('./resources.cjs').ggufInfo(file); moeCache.set(key, Boolean(i && i.expertCount > 1)); }
    return moeCache.get(key);
  } catch { return false; }
}

function discover({ installedImage = {}, installedChat = {}, local = [] }) {
  const out = [];
  for (const [id, note] of Object.entries(REUSE_NOTES)) {
    const st = installedImage[id];
    if (!st || st.state !== 'installed' || !isGguf(st.paths && st.paths.llm)) continue;
    const mm = st.paths.llm_vision && isGguf(st.paths.llm_vision) ? st.paths.llm_vision : null;
    out.push({ id: `reuse:${id}`, name: note, source: 'reused', file: st.paths.llm, mmproj: mm, vision: Boolean(mm), moe: isMoe(st.paths.llm), gb: Math.round((sizeOf(st.paths.llm) / 1024 ** 3) * 10) / 10, note: 'Already on your computer (shared with the image model).', license: 'Apache-2.0' });
  }
  for (const m of catalog()) {
    const st = installedChat[m.id];
    if (!st || st.state !== 'installed' || !isGguf(st.paths && st.paths.llm)) continue;
    const mm = st.paths.llm_vision && isGguf(st.paths.llm_vision) ? st.paths.llm_vision : null;
    out.push({ id: m.id, name: m.name, source: 'download', file: st.paths.llm, mmproj: mm, vision: Boolean(mm), moe: isMoe(st.paths.llm), gb: Math.round((sizeOf(st.paths.llm) / 1024 ** 3) * 10) / 10, note: m.tagline, license: m.license.name });
  }
  for (const l of local) {
    if (!l || !existsFile(l.file)) continue;
    const mm = l.mmproj && existsFile(l.mmproj) ? l.mmproj : null;
    out.push({ id: l.id, name: l.name || path.basename(l.file), source: 'local', file: l.file, mmproj: mm, vision: Boolean(mm), moe: isMoe(l.file), gb: Math.round((sizeOf(l.file) / 1024 ** 3) * 10) / 10, note: l.file, license: 'your own file' });
  }
  return out;
}

/** Validates a located file: must be a .gguf; an mmproj (if given) must be a .gguf too and look like a projector. */
function validateLocal({ file, mmproj }) {
  if (!existsFile(file)) return { ok: false, error: 'That file does not exist.' };
  if (!isGguf(file)) return { ok: false, error: 'A chat model must be a .gguf file.' };
  if (/mmproj/i.test(path.basename(file))) return { ok: false, error: 'That looks like a picture-reader (mmproj) file, not the chat model itself. Choose the main .gguf file and add the mmproj as the second file.' };
  if (mmproj) {
    if (!existsFile(mmproj) || !isGguf(mmproj)) return { ok: false, error: 'The picture-reader file must be an existing .gguf file.' };
  }
  try { const fd = fs.openSync(file, 'r'); const b = Buffer.alloc(4); fs.readSync(fd, b, 0, 4, 0); fs.closeSync(fd); if (b.toString('latin1') !== 'GGUF') return { ok: false, error: 'This file is not a valid GGUF model (wrong file header).' }; } catch { return { ok: false, error: 'The file could not be read.' }; }
  return { ok: true };
}

module.exports = { catalog, getCatalogModel, discover, validateLocal, REUSE_NOTES };
