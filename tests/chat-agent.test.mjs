// Unit tests for the Prompt tab's pure logic: prompt cards, think tags, skills in the system message, picture handling.
// Run: node tests/chat-agent.test.mjs
import assert from 'node:assert/strict';
import { extractCard, stripThink, validateCard, parsePromptList } from '../src/services/chat/card.ts';
import { RATIOS, sizeFor, nearestRatio } from '../src/services/chat/ratio.ts';
import { buildSystem, toApiMessages, autoSkillIds, batchMessages, SKILL_BUDGET_CHARS } from '../src/services/chat/agent.ts';

let failed = 0;
const test = (name, fn) => { try { fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${e.message}`); } };

test('stripThink removes closed and unfinished blocks', () => {
  assert.equal(stripThink('<think>hmm</think>Hello'), 'Hello');
  assert.equal(stripThink('Hi<think>still thinking'), 'Hi');
});
test('extractCard reads a prompt-card block and clamps values', () => {
  const r = extractCard('Here you go.\n```prompt-card\n{"title":"Neon","prompt":"a neon sign","target":"thumbnail","width":1000,"height":99999,"steps":500,"cfg":-3}\n```\nTip.');
  assert.equal(r.card.target, 'thumbnail');
  assert.equal(r.card.width, 1008);
  assert.equal(r.card.height, 2048);
  assert.equal(r.card.steps, 100);
  assert.equal(r.card.cfg, 0);
  assert.match(r.text, /Here you go\./);
  assert.ok(!r.text.includes('```'));
});
test('extractCard: invalid JSON, empty prompt and plain text give no card', () => {
  assert.equal(extractCard('```prompt-card\n{oops}\n```').card, null);
  assert.equal(validateCard({ prompt: '   ' }), null);
  assert.equal(extractCard('just chatting').card, null);
});
test('extractCard hides a half-written block while streaming', () => {
  assert.equal(extractCard('Working on it\n```prompt-card\n{"prompt":"a').text, 'Working on it');
});
test('unknown target falls back to create', () => assert.equal(validateCard({ prompt: 'x', target: 'weird' }).target, 'create'));
test('parsePromptList accepts object, array, fenced JSON, de-duplicates', () => {
  assert.deepEqual(parsePromptList('{"prompts":["a","b","a"]}'), ['a', 'b']);
  assert.deepEqual(parsePromptList('```json\n["x","y"]\n```'), ['x', 'y']);
  assert.deepEqual(parsePromptList('sure! {"prompts":[{"prompt":"p1"}]}'), ['p1']);
  assert.deepEqual(parsePromptList('nothing'), []);
});

const model = { id: 'zimage-turbo', name: 'Z-Image Turbo', family: 'zimage', tasks: ['txt2img'], defaults: { steps: 8, cfg: 1, width: 1024, height: 1024, negativePrompt: false } };
const skills = [
  { id: 'model-zimage', name: 'Z', description: '', models: ['zimage-turbo'], families: ['zimage'], sources: [], kind: 'model', verified: 'official', body: 'ZBODY', origin: 'bundled', dir: '' },
  { id: 'model-flux', name: 'F', description: '', models: [], families: ['flux2'], sources: [], kind: 'model', verified: '', body: 'FBODY', origin: 'bundled', dir: '' },
  { id: 'big', name: 'Big', description: '', models: [], families: [], sources: [], kind: 'general', verified: '', body: 'x'.repeat(30000), origin: 'user', dir: '' },
];
test('autoSkillIds picks skills for the selected image model only', () => assert.deepEqual(autoSkillIds(skills, model), ['model-zimage']));
test('system message has card format, model facts, chosen skills', () => {
  const s = buildSystem({ model, skills, chosen: ['model-zimage'], canSeePictures: false, hasPictures: false });
  assert.match(s, /prompt-card/); assert.match(s, /Z-Image Turbo/); assert.match(s, /ZBODY/); assert.ok(!s.includes('FBODY'));
  assert.match(s, /not used by this model/);
});
test('skills are cut to the size budget', () => {
  const s = buildSystem({ model, skills, chosen: ['model-zimage', 'big'], canSeePictures: false, hasPictures: false });
  assert.ok(s.length < SKILL_BUDGET_CHARS + 3000);
  assert.match(s, /shortened/);
});
test('pictures go to the model only when it can see; otherwise a note', () => {
  const msgs = [{ id: '1', role: 'user', content: 'describe', createdAt: '', images: ['data:image/png;base64,AA'] }];
  const a = toApiMessages('sys', msgs, true);
  assert.ok(Array.isArray(a[1].content) && a[1].content[1].type === 'image_url');
  const b = toApiMessages('sys', msgs, false);
  assert.equal(typeof b[1].content, 'string'); assert.match(b[1].content, /cannot see pictures/);
});
test('a picture-capable chat model is never told it cannot see, and the payload keeps data URLs + the question', () => {
  const msgs = [{ id: '1', role: 'user', content: 'what angle is this?', createdAt: '', images: ['data:image/png;base64,QUJD', 'data:image/jpeg;base64,REVG'] }];
  const sys = buildSystem({ model: null, skills: [], chosen: [], canSeePictures: true, hasPictures: true });
  assert.doesNotMatch(sys, /cannot see pictures|cannot view/i);
  const a = toApiMessages(sys, msgs, true);
  const parts = a[1].content;
  assert.deepEqual(parts[0], { type: 'text', text: 'what angle is this?' });
  assert.deepEqual(parts.slice(1).map((x) => x.image_url.url), ['data:image/png;base64,QUJD', 'data:image/jpeg;base64,REVG']);
  assert.match(buildSystem({ model: null, skills: [], chosen: [], canSeePictures: false, hasPictures: true }), /cannot see pictures/);
});
test('assistant cards are sent back so follow-ups can edit them; errored messages are skipped', () => {
  const m = [
    { id: '1', role: 'assistant', content: 'ok', createdAt: '', images: [], card: { title: 't', prompt: 'P', negative: '', target: 'create' } },
    { id: '2', role: 'assistant', content: '', createdAt: '', images: [], error: 'boom' },
  ];
  const a = toApiMessages('sys', m, false);
  assert.equal(a.length, 2); assert.match(a[1].content, /"prompt":"P"/);
});
test('batch request asks for N prompts as JSON', () => assert.match(batchMessages('s', 'cats', 20)[1].content, /Write 20/));

test('ratio sizes: multiples of 16, within 256-2048, area close to the model default', () => {
  for (const r of RATIOS) for (const sc of ['small', 'standard', 'large']) {
    const { width, height } = sizeFor(r.w, r.h, { width: 1024, height: 1024 }, sc);
    assert.ok(width % 16 === 0 && height % 16 === 0, `${r.id} ${sc} ${width}x${height}`);
    assert.ok(width >= 256 && width <= 2048 && height >= 256 && height <= 2048, `${r.id} ${sc} ${width}x${height}`);
  }
  const sq = sizeFor(1, 1, { width: 1024, height: 1024 });
  assert.deepEqual(sq, { width: 1024, height: 1024 });
  const wide = sizeFor(16, 9, { width: 1024, height: 1024 });
  assert.deepEqual(wide, { width: 1360, height: 768 });
  const tall = sizeFor(9, 16, { width: 1024, height: 1024 });
  assert.deepEqual(tall, { width: 768, height: 1360 });
  const banner = sizeFor(8, 1, { width: 1024, height: 1024 });
  assert.equal(banner.width, 2048); assert.equal(banner.height, 256);
});
test('nearestRatio picks the closest named ratio', () => {
  assert.equal(nearestRatio(1920, 1080).id, '16:9');
  assert.equal(nearestRatio(1000, 1010).id, '1:1');
  assert.equal(nearestRatio(800, 1200).id, '2:3');
});
test('system message tells the model the owner chose a picture shape', () => {
  const s = buildSystem({ model, skills, chosen: [], canSeePictures: false, hasPictures: false, shape: { ratio: '9:16', width: 768, height: 1376, count: 2 } });
  assert.match(s, /9:16/); assert.match(s, /768x1376/);
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); } console.log('\nAll passed');
