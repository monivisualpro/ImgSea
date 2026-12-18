import assert from 'node:assert/strict';
import { PALETTES, TEMPLATES, isHex, paletteNote, addMyStyle, enhanceSize } from '../src/services/chat/studioKit.ts';
assert.ok(PALETTES.every((p) => p.colors.every(isHex)));
assert.equal(isHex('#12abEF'), true); assert.equal(isHex('red'), false);
assert.equal(paletteNote(['#000000', '#ffffff']), '(Colour palette: #000000, #ffffff)'); assert.equal(paletteNote([]), '');
for (const t of TEMPLATES) { const v = Object.fromEntries(t.fields.map((f) => [f.key, 'X'])); assert.ok(t.build(v).includes('X'), t.id); assert.ok(!t.build(Object.fromEntries(t.fields.filter((f) => !f.optional).map((f) => [f.key, 'Y']))).includes('undefined'), t.id + ' optional fields'); }
let l = addMyStyle([], ' Inky ', 'black ink, heavy lines');
assert.equal(l.length, 1); assert.equal(addMyStyle(l, 'inky', 'x').length, 1); assert.equal(addMyStyle(l, '', 'x').length, 1);
assert.deepEqual(enhanceSize(1024, 1024), { width: 1536, height: 1536 });
const e = enhanceSize(2000, 1000); assert.ok(e.width <= 2048 && e.width % 16 === 0 && e.height % 16 === 0);
console.log('All passed');
