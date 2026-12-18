'use strict';
/**
 * F5: read-only environment health check. Pure `evaluate(input)` so it can be tested without a GPU;
 * `collect` gathers the input from the machine. Nothing here changes anything: fixes are separate, explicit buttons.
 */
const fs = require('fs');
const path = require('path');

// Lowest NVIDIA driver that runs CUDA 12.x builds (the CUDA 12.0 minimum driver per NVIDIA's release notes).
const MIN_NVIDIA_DRIVER = { win32: 527.41, linux: 525.60 };

const gb = (b) => Math.round((b / 1024 ** 3) * 10) / 10;
const item = (id, level, title, detail, action) => ({ id, level, title, detail, ...(action ? { action } : {}) });

/**
 * @param {{ hw:object, image:{installed:object|null, recommended:string[]}, chat:{installed:object|null, recommended:string[]},
 *           disk:{path:string, freeBytes:number|null}[], folders:{label:string, path:string, writable:boolean}[], customEngine?:boolean }} i
 */
function evaluate(i) {
  const out = [];
  const hw = i.hw || { gpus: [] };
  const gpus = hw.gpus || [];
  if (!gpus.length) out.push(item('gpu', 'warn', 'No graphics card found', 'Drawing will run on the CPU, which is much slower. If you do have a graphics card, update its driver and press Check again.'));
  else {
    const best = gpus.slice().sort((a, b) => (b.vramMB || 0) - (a.vramMB || 0))[0];
    const v = best.vramMB ? `${gb(best.vramMB * 1048576)} GB video memory` : 'video memory unknown';
    out.push(item('gpu', best.vramMB && best.vramMB < 6144 ? 'warn' : 'ok', `Graphics card: ${best.name}`, best.vramMB && best.vramMB < 6144 ? `${v}. Small cards work with the lighter models and "Low memory" mode.` : v + '.'));
    const nv = gpus.find((g) => g.vendor === 'nvidia' && g.driver);
    const need = MIN_NVIDIA_DRIVER[hw.platform];
    if (nv && need) {
      const have = parseFloat(nv.driver);
      out.push(Number.isFinite(have) && have < need
        ? item('driver', 'bad', `NVIDIA driver ${nv.driver} is too old for the CUDA engine`, `Version ${need} or newer is needed. Update the driver from nvidia.com, or switch to the Vulkan engine, which needs less.`)
        : item('driver', 'ok', `NVIDIA driver ${nv.driver}`, 'New enough for the CUDA engine.'));
    }
  }
  out.push(item('ram', hw.ramGB && hw.ramGB < 12 ? 'warn' : 'ok', `Memory: ${hw.ramGB || '?'} GB RAM`, hw.ramGB && hw.ramGB < 12 ? 'Large models may fail to load. Close other programs while drawing.' : 'Enough for most models.'));

  for (const [key, label] of [['image', 'Image engine'], ['chat', 'Chat engine']]) {
    const e = i[key] || {};
    if (key === 'image' && i.customEngine) { out.push(item('engine-image', 'ok', 'Image engine: your own program', 'You chose your own engine file in Settings. It is not checked here.')); continue; }
    if (!e.installed) { out.push(item(`engine-${key}`, key === 'image' ? 'bad' : 'warn', `${label} is not installed`, key === 'image' ? 'Nothing can be drawn until it is installed (Environment page).' : 'The Prompt tab needs it (Environment page).', { kind: 'open-environment' })); continue; }
    const rec = e.recommended || [];
    if (rec.length && !rec.includes(e.installed.variant)) out.push(item(`engine-${key}`, 'warn', `${label}: ${e.installed.variantLabel || e.installed.variant} is installed, but "${rec[0]}" suits this PC best`, 'It may still work. If drawing is slow or fails, install the recommended build; the old one stays for rollback.', { kind: 'install-variant', which: key, variant: rec[0] }));
    else if (rec.length && e.installed.variant !== rec[0]) out.push(item(`engine-${key}`, 'ok', `${label}: ${e.installed.variantLabel || e.installed.variant} (${e.installed.tag})`, `Works on this PC. "${rec[0]}" would be faster if it runs well for you.`, { kind: 'install-variant', which: key, variant: rec[0] }));
    else out.push(item(`engine-${key}`, 'ok', `${label}: ${e.installed.variantLabel || e.installed.variant} (${e.installed.tag})`, 'Matches this PC.'));
  }

  for (const d of i.disk || []) {
    if (d.freeBytes == null) continue;
    const g = gb(d.freeBytes);
    out.push(item(`disk-${d.path}`, g < 5 ? 'bad' : g < 25 ? 'warn' : 'ok', `Free space for ${d.label}: ${g} GB`, g < 25 ? `${d.path}. Model files are large (10 to 40 GB each). Free space or choose a bigger drive in Settings.` : d.path));
  }
  for (const f of i.folders || []) if (!f.writable) out.push(item(`folder-${f.label}`, 'bad', `Cannot write to the ${f.label} folder`, `${f.path}. Choose another folder in Settings.`));

  const rank = { ok: 0, warn: 1, bad: 2 };
  const worst = out.reduce((m, x) => (rank[x.level] > rank[m] ? x.level : m), 'ok');
  return { level: worst, items: out };
}

async function freeBytes(dir) {
  let d = dir;
  for (let n = 0; n < 8 && d && !fs.existsSync(d); n++) d = path.dirname(d);   // a folder not yet created: ask its parent
  try { const s = await fs.promises.statfs(d); return Number(s.bavail) * Number(s.bsize); } catch { return null; }
}

async function writable(dir) {
  let d = dir;
  for (let n = 0; n < 8 && d && !fs.existsSync(d); n++) d = path.dirname(d);
  try { await fs.promises.access(d, fs.constants.W_OK); return true; } catch { return false; }
}

module.exports = { evaluate, freeBytes, writable, MIN_NVIDIA_DRIVER };
