'use strict';
// Shared files: a VAE / text encoder that one model already has is not downloaded again for another model.
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const store = require('../electron/modelStore.cjs');
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
  const a = path.join(root, 'model-a'); fs.mkdirSync(path.join(a, 'vae'), { recursive: true });
  fs.writeFileSync(path.join(a, 'vae', 'ae.safetensors'), Buffer.alloc(4096, 7));
  fs.writeFileSync(path.join(a, store.MANIFEST), JSON.stringify({ files: [{ component: 'vae', rel: 'vae/ae.safetensors', repo: 'r/x', path: 'split/ae.safetensors', size: 4096 }] }));
  const plan = { files: [
    { component: 'vae', rel: 'vae/ae.safetensors', repo: 'r/x', path: 'split/ae.safetensors', size: 4096 },
    { component: 'vae', rel: 'vae/other.safetensors', repo: 'r/x', path: 'split/other.safetensors', size: 10 },
    { component: 'vae', rel: 'vae/wrongsize.safetensors', repo: 'r/x', path: 'split/ae.safetensors', size: 5000 }] };
  const model = { id: 'model-b' };
  const r = await store.reusableBytes(root, model, plan);
  assert.strictEqual(r.bytes, 4096); assert.deepStrictEqual(r.files, ['vae/ae.safetensors']);
  const done = await store.linkShared(root, model, plan);
  assert.strictEqual(done.length, 1); assert.strictEqual(done[0].rel, 'vae/ae.safetensors');
  const b = path.join(root, 'model-b', 'vae', 'ae.safetensors');
  assert.ok(fs.existsSync(b)); assert.strictEqual(fs.statSync(b).size, 4096);
  assert.ok(!fs.existsSync(path.join(root, 'model-b', 'vae', 'other.safetensors')), 'files nobody has are not invented');
  assert.strictEqual(done[0].how, 'link', 'hard link on this file system');
  assert.strictEqual(fs.statSync(b).ino, fs.statSync(path.join(a, 'vae', 'ae.safetensors')).ino);
  // deleting the first model keeps the second one's file
  await store.remove(root, 'model-a'); assert.strictEqual(fs.statSync(b).size, 4096);
  // the model's own folder is never a source for itself
  assert.strictEqual((await store.sharedIndex(root, 'model-b')).size, 0);
  fs.rmSync(root, { recursive: true, force: true });
  console.log('All passed');
})().catch((e) => { console.error(e); process.exit(1); });
