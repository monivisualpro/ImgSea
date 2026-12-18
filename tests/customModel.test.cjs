const assert = require('assert');
const { expandCustom } = require('../electron/customModel.cjs');
const base = { id: 'custom-1', name: 'My model', files: { diffusion: 'E:\\m\\a.gguf', llm: 'E:\\m\\q.gguf' } };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
t('a plain custom model has no edit task', () => { const m = expandCustom(base); assert.deepEqual(m.tasks, ['txt2img', 'img2img']); assert.equal(m.maxRefs, undefined); });
t('marked as editing it gains the edit task and a picture limit', () => { const m = expandCustom({ ...base, edit: true, maxRefs: 2 }); assert.ok(m.tasks.includes('edit')); assert.equal(m.maxRefs, 2); assert.ok(m.badges.includes('Editing')); });
t('picture limit is clamped to 1..10 and defaults to 3', () => { assert.equal(expandCustom({ ...base, edit: true, maxRefs: 99 }).maxRefs, 10); assert.equal(expandCustom({ ...base, edit: true }).maxRefs, 3); });
t('a Qwen model gets the flow-shift flag', () => { assert.ok(expandCustom({ ...base, name: 'Qwen-Image Edit 2.1' }).flags.join(' ').includes('--flow-shift 3')); assert.ok(!expandCustom(base).flags.includes('--flow-shift')); });
console.log(n + ' passed');
