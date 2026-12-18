'use strict';
// Chat controller with the mock llama server: local model, load/unload, one-model-at-a-time rules, streaming, sessions, skills.
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { createChat } = require('../electron/chat.cjs');
const { DEFAULTS } = require('../electron/config.cjs');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chatc-'));
  const cfg = { ...DEFAULTS, chatModels: [], skillsFolders: [] };
  const config = { get: () => cfg, patch: (p) => Object.assign(cfg, p) };
  const events = [];
  const img = { state: 'ready', stopped: 0, busy: false, info() { return { busy: this.busy }; }, async stop() { this.stopped++; this.state = 'stopped'; } };
  const fakeExe = path.join(tmp, 'llama-server'); fs.writeFileSync(fakeExe, 'x');
  cfg.customLlamaPath = fakeExe;
  const chat = createChat({ config, userData: tmp, modelsRoot: () => path.join(tmp, 'models'), customModels: () => [], send: (c, p) => events.push([c, p]), hardware: { detect: async () => ({}) }, imageServer: img, bundledSkillsDir: path.join(__dirname, '..', 'electron', 'skills'), llamaServerOptions: { command: process.execPath, prefixArgs: [path.join(__dirname, 'mock-llama-server.cjs')] } });
  let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

  const gguf = path.join(tmp, 'q.gguf'); fs.writeFileSync(gguf, Buffer.concat([Buffer.from('GGUF'), Buffer.alloc(64)]));
  await t('loading with no model reports a clear code', async () => { await assert.rejects(chat.load('nope'), (e) => e.code === 'chat-model-missing'); });
  const added = chat.addLocal({ file: gguf });
  await t('located file becomes a ready model; a non-gguf is refused', async () => {
    assert(added.ok);
    assert.strictEqual((await chat.listModels()).ready.some((m) => m.id === added.id && m.source === 'local'), true);
    assert.strictEqual(chat.addLocal({ file: path.join(tmp, 'nothing.gguf') }).ok, false);
  });
  await t('load stops the image engine (one at a time) and refuses while an image is being drawn', async () => {
    img.busy = true; img.state = 'ready';
    await assert.rejects(chat.load(added.id), /being drawn/);
    img.busy = false;
    await chat.load(added.id);
    assert.strictEqual(img.stopped, 1); assert.strictEqual(chat.llama.info().state, 'ready');
  });
  await t('complete streams deltas and returns the text', async () => {
    const r = await chat.complete({ reqId: 'r1', modelId: added.id, messages: [{ role: 'user', content: 'hello' }] });
    assert.strictEqual(r.text, 'Echo: hello');
    assert(events.filter((e) => e[0] === 'chat:delta' && e[1].reqId === 'r1').length > 1);
  });
  await t('cancel stops an answer', async () => {
    const p = chat.complete({ reqId: 'r2', modelId: added.id, messages: [{ role: 'user', content: 'a long message that streams slowly' }] });
    setTimeout(() => chat.cancel('r2'), 20);
    const r = await p; assert.strictEqual(r.aborted, true);
  });
  await t('freeForImage unloads the chat model in "one" mode but not in "both"', async () => {
    cfg.chatMemory = 'both'; await chat.freeForImage(); assert.strictEqual(chat.llama.info().state, 'ready');
    cfg.chatMemory = 'one'; await chat.freeForImage(); assert.strictEqual(chat.llama.info().state, 'stopped');
  });
  await t('complete loads the model by itself when needed', async () => {
    const r = await chat.complete({ reqId: 'r3', modelId: added.id, messages: [{ role: 'user', content: 'again' }] });
    assert.strictEqual(r.ok, true); assert.strictEqual(chat.llama.info().state, 'ready');
  });
  await t('removing a located model unloads it and forgets it', async () => {
    await chat.removeLocal(added.id);
    assert.strictEqual(chat.llama.info().state, 'stopped'); assert.strictEqual(cfg.chatModels.length, 0);
  });
  await t('sessions and skills work through the controller', async () => {
    await chat.sessions.save({ id: 'sess-0001', title: 'T', messages: [{ id: 'a', role: 'user', content: 'x' }] });
    assert.strictEqual((await chat.sessions.list()).length, 1);
    assert((await chat.skills.list()).length >= 9);
    await chat.skills.save({ name: 'Mine', body: 'b' });
    assert((await chat.skills.list()).some((s) => s.id === 'mine' && s.origin === 'user'));
  });
  await t('every skill can be removed: bundled ones are hidden and restorable, mine are deleted', async () => {
    const all = await chat.skills.list(); const id = all.find((x) => x.origin === 'bundled').id;
    const after = await chat.skills.hide(id);
    assert(!after.some((x) => x.id === id) && after.length === all.length - 1);
    assert(!(await chat.skills.list()).some((x) => x.id === id));
    assert((await chat.skills.restoreHidden()).some((x) => x.id === id));
    assert((await chat.skills.list()).length === all.length);
    assert(all.some((x) => x.id === 'character-sheet' && x.origin === 'bundled'), 'the character sheet skill is bundled');
    assert(await chat.skills.remove('mine')); assert(!(await chat.skills.list()).some((x) => x.id === 'mine'));
  });
  await chat.stop(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${n} passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
