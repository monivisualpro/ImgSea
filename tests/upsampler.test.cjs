'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const up = require('../electron/upsampler.cjs');
const { createChat } = require('../electron/chat.cjs');
const { DEFAULTS } = require('../electron/config.cjs');

(async () => {
  let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

  await t('official system prompts are bundled (t2i, i2i, bbox variants)', () => {
    const p = up.loadPrompts();
    assert(/prompt upsampler of a text-to-image model/.test(p.t2i) && /image-editing model/.test(p.i2i));
    assert(p.t2i_bbox && p.i2i_bbox);
  });
  await t('canvas line is the reduced ratio, empty when unknown', () => {
    assert.strictEqual(up.canvasLine(1920, 1080), 'TARGET CANVAS: 16:9');
    assert.strictEqual(up.canvasLine(1024, 1024), 'TARGET CANVAS: 1:1');
    assert.strictEqual(up.canvasLine(0, 5), '');
    assert(/^TARGET CANVAS: \d+:\d+$/.test(up.canvasLine(1013, 997)));
  });
  await t('text request: t2i prompt, canvas line, model-card settings', () => {
    const r = up.buildRequest({ prompt: '  a red fox  ', width: 1344, height: 768 });
    assert.strictEqual(r.mode, 't2i');
    assert.strictEqual(r.messages[0].role, 'system');
    assert.strictEqual(r.messages[1].content, 'TARGET CANVAS: 7:4\na red fox');
    assert.deepStrictEqual(r.params, { temperature: 0, top_p: 0.95, top_k: 20, min_p: 0, repeat_penalty: 1, presence_penalty: 1.5, max_tokens: 3584 });
  });
  await t('edit request: i2i prompt, pictures first, the official wording, presence penalty 0', () => {
    const r = up.buildRequest({ prompt: 'make the sky purple', images: ['data:image/png;base64,AAA', 'data:image/jpeg;base64,BBB', 'not-an-image'] });
    assert.strictEqual(r.mode, 'i2i');
    const c = r.messages[1].content;
    assert.deepStrictEqual(c.slice(0, 2).map((x) => x.image_url.url), ['data:image/png;base64,AAA', 'data:image/jpeg;base64,BBB']);
    assert.strictEqual(c.length, 3);
    assert.strictEqual(c[2].text, 'Reference images follow in order (the first image, the second image, ...). User request: make the sky purple Output the caption.');
    assert.strictEqual(r.params.presence_penalty, 0);
  });
  await t('an empty prompt is refused', () => assert.throws(() => up.buildRequest({ prompt: '   ' }), /Write a prompt/));
  await t('cleanCaption removes quotes, fences and labels but keeps quoted text inside', () => {
    assert.strictEqual(up.cleanCaption('"A fox."'), 'A fox.');
    assert.strictEqual(up.cleanCaption('```\nA fox.\n```'), 'A fox.');
    assert.strictEqual(up.cleanCaption('Caption: A sign reading "OPEN".'), 'A sign reading "OPEN".');
    assert.strictEqual(up.cleanCaption('<think>x</think>A fox.'), 'A fox.');
  });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ups-'));
  const cfg = { ...DEFAULTS, chatModels: [], skillsFolders: [], chatMemory: 'many' };
  const config = { get: () => cfg, patch: (p) => Object.assign(cfg, p) };
  const fakeExe = path.join(tmp, 'llama-server'); fs.writeFileSync(fakeExe, 'x'); cfg.customLlamaPath = fakeExe;
  const sent = [];
  const chat = createChat({ config, userData: tmp, modelsRoot: () => path.join(tmp, 'models'), customModels: () => [], send: (ch, d) => { sent.push([ch, d]); }, hardware: { detect: async () => ({}) }, imageServer: { state: 'stopped', info: () => ({ busy: false }), async stop() {} }, bundledSkillsDir: path.join(__dirname, '..', 'electron', 'skills'), llamaServerOptions: { command: process.execPath, prefixArgs: [path.join(__dirname, 'mock-llama-server.cjs')] } });
  const gg = (f) => { const p = path.join(tmp, f); fs.writeFileSync(p, Buffer.concat([Buffer.from('GGUF'), Buffer.alloc(64)])); return p; };
  const added = chat.addLocal({ file: gg('flux-3-image-klein-pup-UD-Q4_K_XL.gguf'), mmproj: gg('mmproj-F16.gguf') });

  await t('chat.upsample: no model chosen gives a clear message', async () => {
    const r = await chat.upsample({ prompt: 'a fox' });
    assert.strictEqual(r.ok, false); assert(/Choose a prompt-upsampler model/.test(r.error));
  });
  await t('chat.upsample: text request and edit request both return a caption', async () => {
    cfg.upsamplerModelId = added.id;
    const a = await chat.upsample({ prompt: 'a red fox', width: 1024, height: 1024 });
    assert.strictEqual(a.ok, true); assert.strictEqual(a.mode, 't2i'); assert(a.text.length > 0);
    const b = await chat.upsample({ prompt: 'make the sky purple', images: ['data:image/png;base64,AAAA'] });
    assert.strictEqual(b.ok, true); assert.strictEqual(b.mode, 'i2i');
    assert(/\[image\]/.test(b.text), b.text);   // the mock server echoes that it received a picture
  });
  await t('chat.upsample: an empty prompt is an error result, not a crash', async () => {
    const r = await chat.upsample({ prompt: ' ' }); assert.strictEqual(r.ok, false);
  });
  await t('config keeps a per-image-model upsampler map and drops junk entries', () => {
    const { Config } = require('../electron/config.cjs');
    const c = Object.create(Config.prototype); c.data = {}; c.file = path.join(tmp, 'cfg-permodel.json'); c.save = () => {};
    c.patch({ upsamplerByModel: { m1: ' pup ', '': 'x', m2: 5, m3: '  ' } });
    assert.deepStrictEqual(c.data.upsamplerByModel, { m1: 'pup' });
    c.patch({ upsamplerByModel: [1, 2] });
    assert.deepStrictEqual(c.data.upsamplerByModel, { m1: 'pup' });
    assert.deepStrictEqual(DEFAULTS.upsamplerByModel, {});
  });
  await chat.unload();
  console.log(n + ' passed'); fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });

