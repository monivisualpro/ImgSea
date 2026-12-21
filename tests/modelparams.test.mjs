// v42: every image model uses its own saved Create-tab steps/CFG/sampler in the Prompt tab (a chat model cannot force "40 steps").
import test from 'node:test';
import assert from 'node:assert/strict';
const store = new Map();
globalThis.window = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) } };
const { effectiveParams, saveModelParams, loadModelParams } = await import('../src/utils/modelParams.ts');
const D = { steps: 8, cfg: 1, sampler: 'euler' };

test('without saved values the model uses its own defaults', () => {
  assert.deepEqual(effectiveParams('flux-klein', D), D);
});
test('values saved from the Create tab are used for that model only', () => {
  saveModelParams('qwen', { steps: 30, cfg: 4, sampler: 'dpmpp_2m' });
  assert.deepEqual(effectiveParams('qwen', { steps: 20, cfg: 2.5, sampler: 'euler' }), { steps: 30, cfg: 4, sampler: 'dpmpp_2m' });
  assert.deepEqual(effectiveParams('flux-klein', D), D);
});
test('bad stored values are ignored', () => {
  store.set('imgsea.modelParams.v1', JSON.stringify({ x: { steps: 9999, cfg: -3, sampler: '' }, y: 5 }));
  assert.deepEqual(effectiveParams('x', D), D); assert.deepEqual(loadModelParams('y'), {});
  store.set('imgsea.modelParams.v1', '{broken'); assert.deepEqual(effectiveParams('x', D), D);
});
