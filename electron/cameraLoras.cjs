'use strict';
/**
 * The two "Multiple Angles" camera LoRAs the 3D camera picker writes prompts for.
 * They are downloaded into <models>/loras under the file names the app recognises.
 * Sizes are the ones shown on the Hugging Face file pages (rounded); no checksum is pinned,
 * so the download is checked against the size the server reports.
 */
const fsp = require('fs/promises');
const path = require('path');
const dl = require('./downloadEngine.cjs');
const hf = require('./hf.cjs');

const CAMERA_LORAS = [
  {
    id: 'qwen', label: 'Qwen-Image-Edit-2511 Multiple Angles (96 poses)', repo: 'fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA',
    file: 'qwen-image-edit-2511-multiple-angles-lora.safetensors', approxBytes: 295e6, license: 'Apache-2.0', commercial: true,
    forModel: 'Qwen-Image-Edit-2511', note: 'Use it with the Qwen-Image Edit 2511 model.',
  },
  {
    id: 'flux2', label: 'FLUX.2 Multi-Angles v2 (72 poses)', repo: 'lovis93/Flux-2-Multi-Angles-LoRA-v2',
    file: 'flux-multi-angles-v2-72poses-comfy.safetensors', approxBytes: 333e6, license: 'CreativeML OpenRAIL-M', commercial: true,
    forModel: 'FLUX.2', note: 'The model card lists FLUX.2 [dev] as its base. It may not work with FLUX.2 [klein]; the engine reports an error if the model does not match.',
  },
];

const get = (id) => CAMERA_LORAS.find((c) => c.id === id) || null;
const fileOf = (lorasDir, c) => path.join(lorasDir, c.file);

async function list(lorasDir) {
  const out = [];
  for (const c of CAMERA_LORAS) {
    let state = 'none', bytes = 0;
    try { const st = await fsp.stat(fileOf(lorasDir, c)); if (st.size > 1e6) { state = 'installed'; bytes = st.size; } } catch { /* not there */ }
    if (state === 'none') { try { const p = await fsp.stat(`${fileOf(lorasDir, c)}.part`); bytes = p.size; state = 'partial'; } catch { /* no partial */ } }
    out.push({ id: c.id, label: c.label, repo: c.repo, file: c.file, approxBytes: c.approxBytes, license: c.license, commercial: c.commercial, forModel: c.forModel, note: c.note, state, downloadedBytes: bytes });
  }
  return out;
}

async function download({ lorasDir, id, token, signal, onProgress, maxBytesPerSec = 0 }) {
  const c = get(id);
  if (!c) throw new Error('Unknown camera LoRA.');
  const emit = (status, extra) => onProgress && onProgress({ id, status, totalBytes: c.approxBytes, ...(extra || {}) });
  try {
    await dl.downloadFile(
      { url: hf.resolveUrl(c.repo, c.file), dest: fileOf(lorasDir, c), name: c.file, headers: token ? { Authorization: `Bearer ${token}` } : {} },
      {
        signal, opts: { maxBytesPerSec },
        onProgress: (p) => emit(p.phase === 'verifying' ? 'verifying' : 'downloading', { downloadedBytes: p.done || 0, totalBytes: p.total || c.approxBytes, percent: Math.round(Math.min(100, ((p.done || 0) / (p.total || c.approxBytes)) * 1000)) / 10, speedBps: Math.round(p.speed || 0) }),
      },
    );
    const st = await fsp.stat(fileOf(lorasDir, c));
    if (st.size < 1e6) throw new Error('The downloaded file is too small. Press Download again.');
    emit('complete', { downloadedBytes: st.size, percent: 100 });
  } catch (err) {
    emit(err && err.aborted ? 'paused' : 'error', { error: err && err.message ? err.message : String(err) });
    throw err;
  }
}

module.exports = { CAMERA_LORAS, get, fileOf, list, download };
