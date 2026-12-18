'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { importFiles, check } = require('../electron/importModel.cjs');
const store = require('../electron/modelStore.cjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-')); const root = path.join(tmp, 'models'); const src = path.join(tmp, 'src');
fs.mkdirSync(src, { recursive: true });
const mk = (n, bytes, fill = 1) => { const p = path.join(src, n); fs.writeFileSync(p, Buffer.alloc(bytes, fill)); return p; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const has = (...p) => fs.existsSync(path.join(root, ...p));
(async () => {
  const D = mk('my-model-Q4.gguf', 5000), V = mk('ae.safetensors', 700), L = mk('qwen.gguf', 3000, 2), K = mk('tokenizer.json', 40);
  await t('rejects missing, wrong or conflicting parts with plain reasons', async () => {
    assert.ok((await check({})).problems.length);
    assert.ok((await check({ vae: V })).problems.join().includes('needed'));
    assert.ok((await check({ diffusion: D, model: D })).problems.join().includes('not both'));
    assert.ok((await check({ diffusion: path.join(src, 'x.txt') })).problems.join().match(/not one of|not found/));
    assert.ok((await check({ diffusion: 'relative.gguf' })).problems.join().includes('full file path'));
  });
  await t('copy puts each part into its shared folder and keeps the originals', async () => {
    const r = await importFiles({ root, id: 'custom-a', files: { diffusion: D, vae: V, llm: L, tokenizer: K }, mode: 'copy' });
    assert.ok(has('diffusion_models', 'my-model-Q4.gguf') && has('vae', 'ae.safetensors') && has('text_encoders', 'qwen.gguf'));
    assert.ok(has('custom-a', 'tokenizer', 'tokenizer.json'));   // tokenizer stays with the model
    assert.ok(fs.existsSync(D) && fs.existsSync(V));
    assert.equal(r.copiedBytes, 5000 + 700 + 3000 + 40); assert.deepEqual(r.libs.sort(), ['diffusion_models/my-model-Q4.gguf', 'text_encoders/qwen.gguf', 'vae/ae.safetensors']);
    assert.ok(!fs.readdirSync(path.join(root, 'vae')).some((f) => f.endsWith('.part')));
  });
  await t('the same file imported for a second model is reused, not copied again', async () => {
    const r = await importFiles({ root, id: 'custom-b', files: { diffusion: mk('other.gguf', 900), vae: V }, mode: 'copy' });
    assert.equal(r.reusedBytes, 700); assert.equal(fs.readdirSync(path.join(root, 'vae')).length, 1);
  });
  await t('a different file with the same name gets a new name', async () => {
    const V2 = path.join(src, 'ae.safetensors'); fs.writeFileSync(V2, Buffer.alloc(700, 9));
    const r = await importFiles({ root, id: 'custom-c', files: { diffusion: mk('c.gguf', 100), vae: V2 }, mode: 'copy' });
    assert.ok(/ae__2\.safetensors$/.test(r.files.vae)); assert.ok(has('vae', 'ae.safetensors') && has('vae', 'ae__2.safetensors'));
  });
  await t('move removes the original only after the copy is safe', async () => {
    const M = mk('move-me.gguf', 2048); const r = await importFiles({ root, id: 'custom-d', files: { diffusion: M }, mode: 'move' });
    assert.ok(has('diffusion_models', 'move-me.gguf')); assert.equal(fs.existsSync(M), false); assert.equal(fs.statSync(r.files.diffusion).size, 2048);
  });
  await t('keep in place changes nothing on disk', async () => {
    const before = fs.readdirSync(root).join(); const K2 = mk('stay.gguf', 64);
    const r = await importFiles({ root, id: 'custom-e', files: { diffusion: K2 }, mode: 'link' });
    assert.equal(r.files.diffusion, K2); assert.equal(fs.readdirSync(root).join(), before); assert.equal(r.libs.length, 0);
  });
  await t('cancelling leaves nothing half-copied', async () => {
    const big = mk('big.gguf', 8 * 1024 * 1024); const ac = new AbortController(); const before = fs.readdirSync(path.join(root, 'diffusion_models')).sort().join();
    let err = null; try { await importFiles({ root, id: 'custom-f', files: { diffusion: big, vae: mk('v-new.safetensors', 10) }, mode: 'copy', signal: ac.signal, onProgress: (p) => { if (p.done > 1e6) ac.abort(); } }); } catch (e) { err = e; }
    assert.ok(err && /cancel/i.test(err.message)); assert.equal(fs.readdirSync(path.join(root, 'diffusion_models')).sort().join(), before);
    assert.ok(!fs.existsSync(path.join(root, 'vae', 'v-new.safetensors')));
  });
  await t('files used by an imported model are protected from other deletions', async () => {
    store.setExtraRefs(() => new Set(['vae/ae.safetensors']));
    assert.deepEqual(await store.unreferenced(root, ['vae/ae.safetensors', 'vae/ae__2.safetensors'], null), ['vae/ae__2.safetensors']);
    store.setExtraRefs(null);
  });
  await t('a LoRA alone imports into the loras folder and is reused when added twice', async () => {
    const l = mk('style.safetensors', 64);
    const r1 = await importFiles({ root, id: 'lora', files: { lora: l }, mode: 'copy' });
    assert.ok(fs.existsSync(path.join(root, 'loras', 'style.safetensors')));
    const r2 = await importFiles({ root, id: 'lora', files: { lora: l }, mode: 'copy' });
    assert.equal(fs.readdirSync(path.join(root, 'loras')).join(), 'style.safetensors'); assert.ok(r1 && r2);
    assert.equal((await check({ lora: l })).problems.length, 0, 'a LoRA alone needs no base model');
    const bad = mk('notes.txt', 5); assert.ok((await check({ lora: bad })).problems.some((x) => /not one of/.test(x)));
  });
  console.log(n + ' passed'); fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
