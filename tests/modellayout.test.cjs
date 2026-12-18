'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const store = require('../electron/modelStore.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'layout-'));
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const put = (id, rel, bytes) => { const p = path.join(root, id, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(bytes, 7)); };
const manifest = (id, files) => fs.writeFileSync(path.join(root, id, store.MANIFEST), JSON.stringify({ modelId: id, files }));
const rec = (component, rel, repo, p, size) => ({ component, rel, repo, path: p, size });
const exists = (...p) => fs.existsSync(path.join(root, ...p));
(async () => {
  // two models share one VAE; a third has a DIFFERENT file with the same name
  put('mA', 'diffusion/a.gguf', 300); put('mA', 'vae/ae.safetensors', 100); put('mA', 'llm/enc.gguf', 200);
  manifest('mA', [rec('diffusion', 'diffusion/a.gguf', 'r/a', 'a.gguf', 300), rec('vae', 'vae/ae.safetensors', 'r/vae', 'ae.safetensors', 100), rec('llm', 'llm/enc.gguf', 'r/enc', 'enc.gguf', 200)]);
  put('mB', 'diffusion/b.gguf', 400); put('mB', 'vae/ae.safetensors', 100);
  manifest('mB', [rec('diffusion', 'diffusion/b.gguf', 'r/b', 'b.gguf', 400), rec('vae', 'vae/ae.safetensors', 'r/vae', 'ae.safetensors', 100)]);
  put('mC', 'vae/ae.safetensors', 150);
  manifest('mC', [rec('vae', 'vae/ae.safetensors', 'other/repo', 'ae.safetensors', 150)]);
  put('chat-x', 'llm/chat.gguf', 50); manifest('chat-x', [rec('llm', 'llm/chat.gguf', 'r/chat', 'chat.gguf', 50)]);
  put('mT', 'tokenizer/vocab.json', 10); manifest('mT', [rec('tokenizer', 'tokenizer/vocab.json', 'r/t', 'vocab.json', 10)]);

  await t('the plan changes nothing and counts the saving', async () => {
    const pl = await store.planLayout(root);
    assert.equal(pl.savedBytes, 100); assert.equal(exists('vae'), false); assert.ok(!pl.moves.some((m) => m.id === 'mT'));
    assert.equal((await store.layoutState(root)).canUndo, false);
  });
  await t('organising moves files into ComfyUI-style folders', async () => {
    const r = await store.applyLayout(root);
    assert.equal(r.done, r.moves.length);
    assert.ok(exists('diffusion_models', 'a.gguf') && exists('diffusion_models', 'b.gguf') && exists('text_encoders', 'enc.gguf') && exists('llm', 'chat.gguf'));
    assert.ok(exists('vae', 'ae.safetensors'));
    assert.equal(fs.statSync(path.join(root, 'vae', 'ae.safetensors')).size, 100);
  });
  await t('a different file with the same name gets its own name', async () => {
    assert.ok(exists('vae', 'other-repo__ae.safetensors'));
  });
  await t('tokenizer files stay in the model folder', async () => { assert.ok(exists('mT', 'tokenizer', 'vocab.json')); });
  await t('every model is still installed and points into the library', async () => {
    for (const id of ['mA', 'mB', 'mC', 'chat-x', 'mT']) { const s = await store.inspectFolder(root, id); assert.equal(s.state, 'installed', id + JSON.stringify(s.missing)); }
    const a = await store.inspectFolder(root, 'mA'), b = await store.inspectFolder(root, 'mB');
    assert.equal(a.paths.vae, b.paths.vae); assert.ok(a.paths.vae.includes(path.join(root, 'vae')));
    assert.equal(a.bytes, 600);
  });
  await t('running it again finds nothing to do', async () => { assert.equal((await store.planLayout(root)).moves.length, 0); });
  await t('deleting one model keeps the file the other still needs', async () => {
    await store.remove(root, 'mA');
    assert.ok(exists('vae', 'ae.safetensors')); assert.equal(exists('diffusion_models', 'a.gguf'), false); assert.equal(exists('text_encoders', 'enc.gguf'), false);
    assert.equal((await store.inspectFolder(root, 'mB')).state, 'installed');
  });
  await t('deleting the last user removes the shared file', async () => { await store.remove(root, 'mB'); assert.equal(exists('vae', 'ae.safetensors'), false); assert.ok(exists('vae', 'other-repo__ae.safetensors')); });
  await t('a missing library file makes the model incomplete, not broken', async () => {
    fs.rmSync(path.join(root, 'vae', 'other-repo__ae.safetensors'));
    const s = await store.inspectFolder(root, 'mC'); assert.equal(s.state, 'partial');
  });
  await t('undo puts the files back in the model folders', async () => {
    const r2 = fs.mkdtempSync(path.join(os.tmpdir(), 'layout2-'));
    const mk = (id, rel, b, man) => { const p = path.join(r2, id, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(b, 1)); fs.writeFileSync(path.join(r2, id, store.MANIFEST), JSON.stringify({ files: man })); };
    const v = rec('vae', 'vae/ae.safetensors', 'r/vae', 'ae.safetensors', 100);
    mk('x1', 'vae/ae.safetensors', 100, [v]); mk('x2', 'vae/ae.safetensors', 100, [v]);
    await store.applyLayout(r2);
    assert.ok((await store.layoutState(r2)).canUndo);
    const u = await store.undoLayout(r2);
    assert.equal(u.restored, 2);
    assert.ok(fs.existsSync(path.join(r2, 'x1', 'vae', 'ae.safetensors')) && fs.existsSync(path.join(r2, 'x2', 'vae', 'ae.safetensors')));
    assert.equal(fs.existsSync(path.join(r2, 'vae', 'ae.safetensors')), false);
    assert.equal((await store.inspectFolder(r2, 'x1')).state, 'installed');
  });
  console.log(n + ' passed');
  fs.rmSync(root, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
