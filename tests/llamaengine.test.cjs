'use strict';
// Chat engine (llama.cpp) build selection and folder creation. Asset names follow the real release layout (e.g. b8067).
const assert = require('assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { pickAssets, allVariants, recommendVariants, LlamaEngineManager } = require('../electron/llamaEngine.cjs');
const names = ['llama-b8067-bin-win-cpu-x64.zip', 'llama-b8067-bin-win-cuda-12.4-x64.zip', 'cudart-llama-bin-win-cuda-12.4-x64.zip', 'llama-b8067-bin-win-cuda-13.1-x64.zip', 'cudart-llama-bin-win-cuda-13.1-x64.zip', 'llama-b8067-bin-win-vulkan-x64.zip', 'llama-b8067-bin-ubuntu-x64.tar.gz', 'llama-b8067-bin-ubuntu-vulkan-x64.tar.gz', 'llama-b8067-bin-macos-arm64.tar.gz'];
const assets = names.map((name) => ({ name, url: 'http://127.0.0.1:1/' + name }));
(async () => {
  assert.deepStrictEqual(pickAssets('cuda12', 'win32', assets).map((a) => a.name), [names[1], names[2]]);
  assert.deepStrictEqual(pickAssets('cuda13', 'win32', assets).map((a) => a.name), [names[3], names[4]]);
  assert.strictEqual(pickAssets('vulkan', 'linux', assets)[0].name, names[7]);
  assert.strictEqual(pickAssets('cpu', 'win32', assets)[0].name, names[0]);
  // a release without the cudart zip still works (the runtime DLLs are optional)
  assert.strictEqual(pickAssets('cuda12', 'win32', assets.filter((a) => !/^cudart/.test(a.name))).length, 1);
  assert.throws(() => pickAssets('cuda12', 'win32', assets.filter((a) => !/cuda-12/.test(a.name))), (e) => e.code === 'engine-asset-missing');
  const hw = { platform: 'win32', arch: 'x64', gpus: [] };
  assert.deepStrictEqual(allVariants(hw).map((v) => v.id), ['cuda12', 'cuda13', 'vulkan', 'cpu']);   // manual choice even if no GPU was detected
  assert.deepStrictEqual(recommendVariants(hw).map((v) => v.id), ['cpu']);
  // the folder exists as soon as the install starts, and auto falls through a missing build to the next one
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chateng-'));
  const m = new LlamaEngineManager({ root: path.join(root, 'chat-engine'), resolve: async () => ({ tag: 'b1', assets: assets.filter((a) => !/cuda/.test(a.name)) }) });
  const notes = []; m.emitFn = (e) => { if (e.note) notes.push(e.note); };
  const r = await m.install({ variant: 'auto', hw: { platform: 'win32', arch: 'x64', gpus: [{ vendor: 'nvidia' }] } });
  assert.ok(fs.existsSync(path.join(root, 'chat-engine', 'downloads')), 'chat-engine folder is created up front');
  assert.ok(notes.some((n) => /not in this release/.test(n)), 'missing CUDA builds are skipped, not fatal');
  assert.strictEqual(r.ok, false);   // the fake download address is unreachable
  assert.strictEqual(m.status({ platform: 'win32', arch: 'x64', gpus: [] }).root, path.join(root, 'chat-engine'));
  // manual download links: newest release, direct URLs, cudart as the extra file, and a graceful offline answer
  const ml = new LlamaEngineManager({ root: path.join(root, 'x'), resolve: async () => ({ tag: 'b8067', assets }) });
  const L = await ml.links({ platform: 'win32', arch: 'x64', gpus: [{ vendor: 'nvidia' }] });
  assert.ok(L.ok && L.tag === 'b8067' && /releases\/latest$/.test(L.page));
  const c12 = L.items.find((i) => i.id === 'cuda12');
  assert.ok(c12 && c12.file === names[1] && c12.extra && c12.extra.file === names[2] && c12.recommended);
  assert.ok(L.items.find((i) => i.id === 'cpu').extra === null);
  const L2 = await new LlamaEngineManager({ root: path.join(root, 'y'), resolve: async () => { throw new Error('offline'); } }).links({ platform: 'win32', arch: 'x64', gpus: [] });
  assert.ok(!L2.ok && L2.items.length === 0 && /releases\/latest$/.test(L2.page) && /offline/.test(L2.error));
  fs.rmSync(root, { recursive: true, force: true });
  console.log('llamaengine tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
