'use strict';
// "Find models I already have": real temp folders, real catalog.
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const adopt = require('../electron/adopt.cjs'); const store = require('../electron/modelStore.cjs'); const cat = require('../electron/catalog.cjs');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adopt-'));
const root = path.join(tmp, 'models'); const other = path.join(tmp, 'elsewhere');
const put = (p, bytes = 10) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(bytes, 1)); return p; };
const models = cat.allModels([]);
const stateOf = (id) => store.inspectFolder(root, id);
(async () => {
  // ComfyUI-style folders in the models folder + a second drive folder
  const dm = put(path.join(root, 'diffusion_models', 'flux-2-klein-4b-Q8_0.gguf'), 100);
  const vae = put(path.join(root, 'vae', 'flux2-vae.safetensors'), 30);
  const llm = put(path.join(root, 'text_encoders', 'Qwen3-4B-Q4_K_M.gguf'), 50);
  put(path.join(root, 'diffusion_models', 'somebody-else-Q8_0.gguf'), 77);                  // generic name: must not become any model
  put(path.join(other, 'sd_xl_base_1.0.safetensors'), 200); put(path.join(other, 'sdxl_vae.safetensors'), 20);
  put(path.join(other, 'half.gguf.part'), 5);
  await t('recognises a model by file names (loose Q8_0 pattern needs the model name)', async () => {
    const r = await adopt.scan({ root, folders: [], models, stateOf });
    const ids = r.found.map((f) => f.id);
    assert.deepStrictEqual(ids, ['flux2-klein-4b']);
    assert(!ids.includes('flux2-klein-base-4b') && !ids.includes('zimage-turbo'));
    assert.strictEqual(r.found[0].parts.length, 3);
  });
  await t('another folder is searched too, .part files are ignored', async () => {
    const r = await adopt.scan({ root, folders: [other], models, stateOf });
    assert.deepStrictEqual(r.found.map((f) => f.id).sort(), ['flux2-klein-4b', 'sdxl-base']);
  });
  await t('apply marks the model installed in place and moves nothing', async () => {
    const r = await adopt.scan({ root, folders: [other], models, stateOf });
    const done = await adopt.apply({ root, found: r.found });
    assert.deepStrictEqual(done.sort(), ['flux2-klein-4b', 'sdxl-base']);
    for (const p of [dm, vae, llm, path.join(other, 'sd_xl_base_1.0.safetensors')]) assert(fs.existsSync(p));
    const st = await store.inspectFolder(root, 'flux2-klein-4b');
    assert.strictEqual(st.state, 'installed'); assert.strictEqual(st.adopted, true);
    assert.strictEqual(st.paths.diffusion, dm); assert.strictEqual(st.paths.vae, vae);
    assert.strictEqual((await store.inspectFolder(root, 'sdxl-base')).paths.model, path.join(other, 'sd_xl_base_1.0.safetensors'));
    assert.strictEqual(st.choices.quants.diffusion, 'Q8_0');
  });
  await t('installed models are not offered again; the Organise step leaves adopted files alone', async () => {
    const r = await adopt.scan({ root, folders: [other], models, stateOf });
    assert.deepStrictEqual(r.found, []);
    const plan = await store.planLayout(root);
    assert.strictEqual(plan.moves.length, 0);
  });
  await t('a file that disappears makes the model partial again (not a crash)', async () => {
    fs.renameSync(vae, vae + '.gone');
    const st = await store.inspectFolder(root, 'flux2-klein-4b');
    assert.strictEqual(st.state, 'partial'); assert(st.missing.length === 1);
    fs.renameSync(vae + '.gone', vae);
  });
  await t('removing an adopted model forgets it and keeps every file', async () => {
    await store.remove(root, 'sdxl-base');
    assert(fs.existsSync(path.join(other, 'sd_xl_base_1.0.safetensors')) && fs.existsSync(path.join(other, 'sdxl_vae.safetensors')));
    assert.strictEqual((await store.inspectFolder(root, 'sdxl-base')).state, 'none');
  });
  await t('a model with an unfinished download is left alone', async () => {
    const dir = path.join(root, 'zimage-turbo', 'diffusion'); put(path.join(dir, 'x.gguf.part'), 4);
    const r = await adopt.scan({ root, folders: [], models, stateOf });
    assert(r.unfinished.includes('zimage-turbo')); assert(!r.found.some((f) => f.id === 'zimage-turbo'));
  });
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${n} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
