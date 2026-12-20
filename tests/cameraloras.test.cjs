'use strict';
// v42: camera LoRA catalogue: file names the camera picker recognises, state detection, unknown id.
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const c = require('../electron/cameraLoras.cjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cam-'));
let n = 0; const t = (name, fn) => Promise.resolve(fn()).then(() => { n++; console.log('ok -', name); });
(async () => {
  await t('two entries with the real Hugging Face file names', () => {
    assert.deepStrictEqual(c.CAMERA_LORAS.map(x => x.id), ['qwen', 'flux2']);
    assert.strictEqual(c.CAMERA_LORAS[0].file, 'qwen-image-edit-2511-multiple-angles-lora.safetensors');
    assert.strictEqual(c.CAMERA_LORAS[1].file, 'flux-multi-angles-v2-72poses-comfy.safetensors');
  });
  await t('file names match what the picker looks for', () => {
    assert.ok(/qwen.*multi(?:ple)?.?angles?/i.test(c.CAMERA_LORAS[0].file));
    assert.ok(/flux.*multi.?angles?/i.test(c.CAMERA_LORAS[1].file));
  });
  await t('empty folder: both not installed', async () => { const l = await c.list(dir); assert.deepStrictEqual(l.map(x => x.state), ['none', 'none']); });
  await t('a .part file means resumable', async () => { fs.writeFileSync(path.join(dir, c.CAMERA_LORAS[0].file + '.part'), Buffer.alloc(10)); const l = await c.list(dir); assert.strictEqual(l[0].state, 'partial'); assert.strictEqual(l[0].downloadedBytes, 10); });
  await t('a full-size file means installed; a tiny file does not', async () => {
    fs.writeFileSync(path.join(dir, c.CAMERA_LORAS[1].file), Buffer.alloc(10)); assert.strictEqual((await c.list(dir))[1].state, 'none');
    fs.writeFileSync(path.join(dir, c.CAMERA_LORAS[1].file), Buffer.alloc(2e6)); assert.strictEqual((await c.list(dir))[1].state, 'installed');
  });
  await t('unknown id is refused', async () => { await assert.rejects(() => c.download({ lorasDir: dir, id: 'nope' }), /Unknown camera LoRA/); });
  console.log(`${n} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
