const path = require('path');

/** Wraps a user-added local model so it behaves like a catalog entry. */
function expandCustom(c) {
  const components = {};
  for (const [key, p] of Object.entries(c.files || {})) {
    const kind = key === 'model' ? 'model' : key;
    components[key] = { kind, label: key, repo: 'local', file: path.basename(p), gb: 0 };
  }
  return {
    id: c.id, name: c.name, tagline: 'Your own model files', vendor: 'Local', family: 'custom', custom: true,
    tasks: c.edit ? ['txt2img', 'img2img', 'edit'] : ['txt2img', 'img2img'], license: { name: 'Unknown (your files)', commercial: false }, badges: c.edit ? ['Custom', 'Editing'] : ['Custom'],
    ...(c.edit ? { maxRefs: Math.max(1, Math.min(10, Number(c.maxRefs) || 3)) } : {}),
    hardware: { minVramGB: 6, recVramGB: 10, minRamGB: 12 },
    defaults: { steps: c.steps || 20, cfg: c.cfg || 5, sampler: 'euler', width: 1024, height: 1024, strength: 0.7, negativePrompt: true },
    flags: /qwen/i.test(c.name || '') ? ['--diffusion-fa', '--flow-shift', '3'] : ['--diffusion-fa'], components, files: c.files,
  };
}


module.exports = { expandCustom };
