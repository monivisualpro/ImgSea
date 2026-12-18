'use strict';
// llama.cpp release handling with made-up release pages (the real site is not reachable from the test machine).
const assert = require('assert');
const { recommendVariants, pickAssets, parseAssetsHtml, isTar } = require('../electron/llamaEngine.cjs');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const sha = (c) => c.repeat(64);
const html = ['llama-b9999-bin-win-cuda-12.4-x64.zip', 'cudart-llama-bin-win-cuda-12.4-x64.zip', 'llama-b9999-bin-win-vulkan-x64.zip', 'llama-b9999-bin-win-cpu-x64.zip', 'llama-b9999-bin-ubuntu-vulkan-x64.tar.gz', 'llama-b9999-bin-macos-arm64.tar.gz']
  .map((f, i) => `<a href="/ggml-org/llama.cpp/releases/download/b9999/${f}">${f}</a><span>sha256:${sha('abcdef0123'[i] || 'f')}</span>`).join('\n');
const assets = parseAssetsHtml(html, 'b9999');
t('parseAssetsHtml finds names, urls and SHA-256 digests', () => {
  assert.strictEqual(assets.length, 6);
  assert(assets[0].url.startsWith('https://github.com/ggml-org/llama.cpp/releases/download/b9999/'));
  assert(assets.every((a) => /^[0-9a-f]{64}$/.test(a.sha256)));
});
t('recommendVariants: NVIDIA Windows prefers CUDA, then Vulkan, then CPU', () => {
  assert.deepStrictEqual(recommendVariants({ platform: 'win32', arch: 'x64', gpus: [{ vendor: 'nvidia' }] }).map((v) => v.id), ['cuda12', 'cuda13', 'vulkan', 'cpu']);
  assert.deepStrictEqual(recommendVariants({ platform: 'win32', arch: 'x64', gpus: [] }).map((v) => v.id), ['cpu']);
  assert.deepStrictEqual(recommendVariants({ platform: 'darwin', arch: 'arm64', gpus: [] }).map((v) => v.id), ['metal']);
  assert.deepStrictEqual(recommendVariants({ platform: 'win32', arch: 'arm64', gpus: [] }), []);
});
t('pickAssets: CUDA needs the engine zip and the cudart zip', () => {
  const got = pickAssets('cuda12', 'win32', assets).map((a) => a.name);
  assert.strictEqual(got.length, 2); assert(got.some((x) => /^cudart/.test(x)));
});
t('pickAssets: Vulkan Linux and macOS builds are tar files', () => {
  assert(isTar(pickAssets('vulkan', 'linux', assets)[0].name));
  assert(isTar(pickAssets('metal', 'darwin', assets)[0].name));
});
t('pickAssets explains a missing build instead of failing silently', () => {
  assert.throws(() => pickAssets('cpu', 'linux', assets), /no "CPU/);
});
t('release with only CUDA 13 builds: CUDA 12 is missing, CUDA 13 works, auto order falls through', () => {
  const only13 = ['llama-b9999-bin-win-cuda-13.5-x64.zip', 'cudart-llama-bin-win-cuda-13.5-x64.zip', 'llama-b9999-bin-win-vulkan-x64.zip'].map((name) => ({ name, url: 'u/' + name }));
  assert.throws(() => pickAssets('cuda12', 'win32', only13), /no "NVIDIA GPU \(CUDA 12\)"/);
  const got = pickAssets('cuda13', 'win32', only13).map((a) => a.name);
  assert.strictEqual(got.length, 2); assert(got.some((x) => /^cudart/.test(x)));
  const ids = recommendVariants({ platform: 'win32', arch: 'x64', gpus: [{ vendor: 'nvidia' }] }).map((v) => v.id);
  const first = ids.find((id) => { try { pickAssets(id, 'win32', only13); return true; } catch { return false; } });
  assert.strictEqual(first, 'cuda13');
});
console.log(`${n} passed`);
