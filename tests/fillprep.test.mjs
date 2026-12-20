// v42: Generative Fill preparation: content-aware prefill removes the old object, harmonize hides the colour step at the edge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prefillHole, harmonize, fillPrompt } from '../src/editor/fillPrep.ts';

const W = 96, H = 96;
const img = (fn) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = fn(x, y), i = (y * W + x) * 4; d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2]; d[i + 3] = 255; } return { data: d, width: W, height: H }; };
const rect = (x0, y0, x1, y1) => { const m = new Uint8Array(W * H); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = 255; return { w: W, h: H, data: m }; };
const at = (im, x, y) => { const i = (y * W + x) * 4; return [im.data[i], im.data[i + 1], im.data[i + 2]]; };
const bgFn = (x, y) => [150 + (x % 6 < 3 ? 10 : -10), 140 + (y % 6 < 3 ? 8 : -8), 120];

test('prefillHole removes a dark object from a textured background', () => {
  const withObj = img((x, y) => (x >= 38 && x < 58 && y >= 38 && y < 58) ? [20, 20, 20] : bgFn(x, y));
  const out = prefillHole(withObj, rect(36, 36, 60, 60));
  let dark = 0; for (let y = 38; y < 58; y++) for (let x = 38; x < 58; x++) if (at(out, x, y)[0] < 90) dark++;
  assert.equal(dark, 0, 'no dark pixels left in the hole');
  const c = at(out, 48, 48); assert.ok(c[0] > 120 && c[0] < 180, `fill looks like the background, got ${c}`);
  assert.deepEqual(at(out, 5, 5), at(withObj, 5, 5), 'pixels outside the mask are untouched');
});

test('prefillHole does not modify its input', () => {
  const a = img(() => [100, 100, 100]); const copy = new Uint8ClampedArray(a.data); prefillHole(a, rect(30, 30, 50, 50));
  assert.deepEqual(a.data, copy);
});

test('harmonize pulls a too-bright patch towards the surroundings at the edge, less in the middle', () => {
  const orig = img(() => [100, 100, 100]);
  const gen = img((x, y) => (x >= 20 && x < 76 && y >= 20 && y < 76) ? [140, 140, 140] : [100, 100, 100]);
  const m = rect(20, 20, 76, 76);
  const r = harmonize(gen, orig, m);
  assert.ok(r && r.offset[0] < -20, `offset ${r && r.offset}`);
  const edge = at(gen, 21, 48)[0], mid = at(gen, 48, 48)[0];
  assert.ok(edge < 110, `edge matches the surroundings: ${edge}`);
  assert.ok(mid > edge + 15, `centre keeps more of the new content: ${mid} vs ${edge}`);
  assert.equal(at(gen, 5, 5)[0], 100, 'outside the mask is untouched');
});

test('harmonize caps a huge difference (a real bright object is not a tint)', () => {
  const orig = img(() => [20, 20, 20]); const gen = img(() => [250, 250, 250]);
  const r = harmonize(gen, orig, rect(20, 20, 76, 76));
  assert.ok(r && r.offset[0] >= -48);
});

test('harmonize returns null for an empty mask', () => {
  assert.equal(harmonize(img(() => [1, 1, 1]), img(() => [1, 1, 1]), { w: W, h: H, data: new Uint8Array(W * H) }), null);
});

test('fillPrompt keeps the user words and asks for a seamless blend', () => {
  const p = fillPrompt('a red balloon.');
  assert.ok(p.startsWith('a red balloon.') && /seamlessly blended/i.test(p) && /Only this area changes/.test(p));
});
