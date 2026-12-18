'use strict';
const assert = require('assert');
const li = require('../electron/linkImport.cjs'); const cat = require('../electron/catalog.cjs');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const G = 1024 ** 3;
const spec = () => ({
  name: 'Qwen Image Edit (my mix)', page: 'https://huggingface.co/unsloth/Qwen-Image-Edit-2511-GGUF', edit: true, maxRefs: 3, steps: 20, cfg: 2.5, tags: ['Edit', 'Qwen', 'Edit'],
  license: { name: 'Apache-2.0', url: 'https://www.apache.org/licenses/LICENSE-2.0', commercial: true },
  parts: [
    { part: 'diffusion', source: 'huggingface', repo: 'unsloth/Qwen-Image-Edit-2511-GGUF', defaultIndex: 0, choices: [{ path: 'qwen-image-edit-2511-Q4_K_M.gguf', size: 13 * G }, { path: 'qwen-image-edit-2511-Q8_0.gguf', size: 21.8 * G }] },
    { part: 'vae', source: 'huggingface', repo: 'Comfy-Org/Qwen-Image_ComfyUI', choices: [{ path: 'split_files/vae/qwen_image_vae.safetensors', size: 0.25 * G }] },
    { part: 'llm', source: 'huggingface', repo: 'unsloth/Qwen2.5-VL-7B-Instruct-GGUF', choices: [{ path: 'Qwen2.5-VL-7B-Instruct-UD-Q4_K_XL.gguf', size: 5 * G }] },
  ],
});
t('builds a valid catalog model with a Q4 / Q8 choice', () => {
  const m = li.buildFromParts(spec());
  assert.deepStrictEqual(cat.validateCatalog({ ...cat.catalog, models: [m] }), []);
  assert.deepStrictEqual(m.components.diffusion.quants.map((q) => q.id), ['Q4_K_M', 'Q8_0']);
  assert.strictEqual(m.components.diffusion.default, 'Q4_K_M');
  assert.strictEqual(m.components.vae.file, 'split_files/vae/qwen_image_vae.safetensors');
  assert(m.tasks.includes('edit') && m.maxRefs === 3);
});
t('licence, links and tags end up on the model', () => {
  const m = li.buildFromParts(spec());
  assert.deepStrictEqual([m.license.name, m.license.commercial, m.license.url, m.license.source], ['Apache-2.0', true, 'https://www.apache.org/licenses/LICENSE-2.0', 'https://huggingface.co/unsloth/Qwen-Image-Edit-2511-GGUF']);
  assert.deepStrictEqual(m.badges, ['Built from parts', 'Commercial OK', 'Editing', 'Edit', 'Qwen']);
  assert.deepStrictEqual([m.defaults.steps, m.defaults.cfg], [20, 2.5]);
});
t('the plan follows the chosen quantisation (Q4 instead of Q8)', () => {
  const m = li.buildFromParts(spec());
  const trees = { 'unsloth/Qwen-Image-Edit-2511-GGUF': [{ path: 'qwen-image-edit-2511-Q4_K_M.gguf', size: 13 * G }, { path: 'qwen-image-edit-2511-Q8_0.gguf', size: 21.8 * G }],
    'Comfy-Org/Qwen-Image_ComfyUI': [{ path: 'split_files/vae/qwen_image_vae.safetensors', size: 0.25 * G }], 'unsloth/Qwen2.5-VL-7B-Instruct-GGUF': [{ path: 'Qwen2.5-VL-7B-Instruct-UD-Q4_K_XL.gguf', size: 5 * G }] };
  assert.strictEqual(cat.buildPlan(m, {}, trees).files.find((f) => f.component === 'diffusion').path, 'qwen-image-edit-2511-Q4_K_M.gguf');
  assert.strictEqual(cat.buildPlan(m, { quants: { diffusion: 'Q8_0' } }, trees).files.find((f) => f.component === 'diffusion').path, 'qwen-image-edit-2511-Q8_0.gguf');
});
t('not sure / non-commercial are treated as non-commercial', () => {
  const s = spec(); s.license = { name: '', commercial: null };
  const m = li.buildFromParts(s); assert.strictEqual(m.license.commercial, false); assert(m.badges.includes('Non-commercial')); assert(/not confirmed/i.test(m.license.summary));
});
t('clear errors for bad input', () => {
  const bad = (f, re) => { const s = spec(); f(s); assert.throws(() => li.buildFromParts(s), re); };
  bad((s) => { s.name = ' '; }, /name/); bad((s) => { s.parts = []; }, /at least one/);
  bad((s) => { s.parts = s.parts.filter((p) => p.part !== 'diffusion'); }, /main model/);
  bad((s) => { s.parts.push({ ...s.parts[1] }); }, /twice/);
  bad((s) => { s.parts.push({ part: 'model', source: 'huggingface', repo: 'a/b', choices: [{ path: 'x.safetensors', size: G }] }); }, /not both/);
  bad((s) => { s.license.url = 'http://x'; }, /https/); bad((s) => { s.parts[0].choices[1].size = 0; }, /size/);
  bad((s) => { s.parts[1].source = 'web'; s.parts[1].choices.push({ path: 'b.safetensors', size: G }); }, /one Hugging Face/);
  bad((s) => { s.parts[1].part = 'lora'; }, /not a part/);
});
console.log(`${n} passed`);
