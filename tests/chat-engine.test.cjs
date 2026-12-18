'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { LlamaServer, buildArgs, parseSse, explainLlamaError } = require('../electron/llamaServer.cjs');
const chatModels = require('../electron/chatModels.cjs');
const chatStore = require('../electron/chatStore.cjs');
const skills = require('../electron/skills.cjs');

let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

(async () => {
  await t('buildArgs basic + vision + threads', () => {
    const a = buildArgs({ model: 'm.gguf', port: 1234, ctx: 4096, gpuLayers: 10, threads: 4, mmproj: 'p.gguf' });
    assert.deepStrictEqual(a.slice(0, 4), ['-m', 'm.gguf', '--host', '127.0.0.1']);
    assert(a.includes('--mmproj') && a.includes('-t') && a.includes('--jinja'));
    assert.throws(() => buildArgs({ port: 1 }));
  });
  await t('parseSse handles split chunks and DONE', () => {
    const st = {};
    const e1 = parseSse('data: {"a":1}\n\ndata: {"b"', st);
    const e2 = parseSse(':2}\n\ndata: [DONE]\n\n', st);
    assert.deepStrictEqual(e1, [{ json: { a: 1 } }]);
    assert.deepStrictEqual(e2, [{ json: { b: 2 } }, { done: true }]);
  });
  await t('explainLlamaError gives plain hints', () => {
    assert(/Not enough memory/.test(explainLlamaError('CUDA error: out of memory').hint));
  });

  const mock = path.join(__dirname, 'mock-llama-server.cjs');
  const events = [];
  const srv = new LlamaServer({ emit: (e) => events.push(e), command: process.execPath, prefixArgs: [mock] });
  await t('server loads mock, streams a reply, reuses and stops', async () => {
    const info = await srv.ensure({ exe: 'x', modelId: 'a', model: 'a.gguf', ctx: 2048, gpuLayers: 0 });
    assert.strictEqual(info.state, 'ready');
    let pieces = 0;
    const r = await srv.chat({ messages: [{ role: 'user', content: 'hello' }] }, { onDelta: () => { pieces++; } });
    assert.strictEqual(r.text, 'Echo: hello');
    assert(pieces > 1);
    const again = await srv.ensure({ exe: 'x', modelId: 'a', model: 'a.gguf', ctx: 2048, gpuLayers: 0 });
    assert.strictEqual(again.port, info.port);
    await srv.stop('manual');
    assert.strictEqual(srv.info().state, 'stopped');
  });
  await t('vision flag and image parts', async () => {
    await srv.ensure({ exe: 'x', modelId: 'v', model: 'v.gguf', mmproj: 'p.gguf', ctx: 2048, gpuLayers: 0 });
    assert.strictEqual(srv.info().vision, true);
    const r = await srv.chat({ messages: [{ role: 'user', content: [{ type: 'text', text: 'see' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AA' } }] }] });
    assert(/vision/.test(r.text) && /\[image\]/.test(r.text));
  });
  await t('switching models restarts; cancel aborts', async () => {
    await srv.ensure({ exe: 'x', modelId: 'b', model: 'b.gguf', ctx: 2048, gpuLayers: 0 });
    assert.strictEqual(srv.info().modelId, 'b');
    const ac = new AbortController();
    const p = srv.chat({ messages: [{ role: 'user', content: 'a long message to stream slowly enough' }] }, { signal: ac.signal, onDelta: () => ac.abort() });
    await assert.rejects(p, (e) => e.aborted === true);
    assert.strictEqual(srv.info().busy, false);
  });
  await t('constrained request returns json', async () => {
    const r = await srv.chat({ messages: [{ role: 'user', content: 'x' }], response_format: { type: 'json_object' } });
    assert.deepStrictEqual(JSON.parse(r.text).prompts, ['one', 'two', 'three']);
  });
  await t('bad model reports an error', async () => {
    await assert.rejects(srv.ensure({ exe: 'x', modelId: 'f', model: 'FAIL.gguf', ctx: 2048, gpuLayers: 0 }), /chat engine stopped/);
    assert.strictEqual(srv.info().state, 'error');
  });
  await srv.stop('manual');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-'));
  await t('chatModels.validateLocal', async () => {
    const good = path.join(tmp, 'm.gguf'); fs.writeFileSync(good, Buffer.concat([Buffer.from('GGUF'), Buffer.alloc(32)]));
    const bad = path.join(tmp, 'b.gguf'); fs.writeFileSync(bad, 'nope-not-gguf');
    assert((await chatModels.validateLocal({ file: good })).ok !== false);
    const r = await chatModels.validateLocal({ file: bad });
    assert(r.ok === false || r.error);
  });
  await t('chatStore save/list/search/get/remove/markdown', async () => {
    const dir = path.join(tmp, 'sessions');
    const s = { id: 'abc123xyz', title: 'Poster ideas', messages: [{ id: 'm1', role: 'user', content: 'Make a neon poster' }, { id: 'm2', role: 'assistant', content: 'Sure', card: { prompt: 'x' } }] };
    await chatStore.save(dir, s);
    assert.strictEqual((await chatStore.list(dir)).length, 1);
    assert.strictEqual((await chatStore.list(dir, { query: 'neon' })).length, 1);
    assert.strictEqual((await chatStore.list(dir, { query: 'zzz' })).length, 0);
    assert.strictEqual((await chatStore.get(dir, 'abc123xyz')).messages[1].card.prompt, 'x');
    assert(/Poster ideas/.test(chatStore.toMarkdown(await chatStore.get(dir, 'abc123xyz'))));
    await assert.rejects(chatStore.save(dir, { id: '../evil', messages: [] }));
    await chatStore.remove(dir, 'abc123xyz');
    assert.strictEqual((await chatStore.list(dir)).length, 0);
  });
  await t('skills: scan folders, override, save/remove', async () => {
    const b = path.join(tmp, 'bundled'); fs.mkdirSync(path.join(b, 'one'), { recursive: true });
    fs.writeFileSync(path.join(b, 'one', 'SKILL.md'), '---\nname: One\nfamilies: [flux]\n---\nBody one');
    const u = path.join(tmp, 'user');
    await skills.saveUserSkill(u, { name: 'Mine', body: 'my text', families: ['z'] });
    const f = path.join(tmp, 'folder'); fs.mkdirSync(path.join(f, 'one'), { recursive: true });
    fs.writeFileSync(path.join(f, 'one', 'SKILL.md'), '---\nname: One (mine)\n---\nOverride');
    const all = await skills.loadAll({ bundledDir: b, userDir: u, folders: [f] });
    assert.strictEqual(all.length, 2);
    assert.strictEqual(all.find((s) => s.id === 'one').origin, 'folder');
    assert.deepStrictEqual(all.find((s) => s.id === 'mine').families, ['z']);
    await skills.removeUserSkill(u, 'mine');
    assert.strictEqual((await skills.loadAll({ userDir: u })).length, 0);
    await assert.rejects(skills.saveUserSkill(u, { name: 'x', body: '' }));
  });

  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`${n} passed`);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
