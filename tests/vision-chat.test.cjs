'use strict';
// Vision chat + prompt upsampler manifest: llama-server arguments, restart when the picture reader changes, picture payload, catalog.d rules.
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { buildArgs, LlamaServer } = require('../electron/llamaServer.cjs');
const { createChat } = require('../electron/chat.cjs');
const { DEFAULTS } = require('../electron/config.cjs');
const cat = require('../electron/catalog.cjs');

(async () => {
  let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };

  await t('(a) command line: --mmproj and --image-min-tokens only when a picture reader is given', () => {
    const plain = buildArgs({ model: 'm.gguf', port: 1, imageMinTokens: 1024 });
    assert(!plain.includes('--mmproj') && !plain.includes('--image-min-tokens'));
    const v = buildArgs({ model: 'm.gguf', port: 1, mmproj: 'p.gguf', imageMinTokens: 1024 });
    assert.strictEqual(v[v.indexOf('--mmproj') + 1], 'p.gguf');
    assert.strictEqual(v[v.indexOf('--image-min-tokens') + 1], '1024');
    assert(!buildArgs({ model: 'm.gguf', port: 1, mmproj: 'p.gguf' }).includes('--image-min-tokens'));
    assert.strictEqual(DEFAULTS.chatImageMinTokens, 1024);
  });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vis-'));
  const cfg = { ...DEFAULTS, chatModels: [], skillsFolders: [] };
  const config = { get: () => cfg, patch: (p) => Object.assign(cfg, p) };
  const img = { state: 'stopped', busy: false, info() { return { busy: false }; }, async stop() {} };
  const fakeExe = path.join(tmp, 'llama-server'); fs.writeFileSync(fakeExe, 'x'); cfg.customLlamaPath = fakeExe;
  const chat = createChat({ config, userData: tmp, modelsRoot: () => path.join(tmp, 'models'), customModels: () => [], send: () => {}, hardware: { detect: async () => ({}) }, imageServer: img, bundledSkillsDir: path.join(__dirname, '..', 'electron', 'skills'), llamaServerOptions: { command: process.execPath, prefixArgs: [path.join(__dirname, 'mock-llama-server.cjs')] } });
  const gg = (f) => { const p = path.join(tmp, f); fs.writeFileSync(p, Buffer.concat([Buffer.from('GGUF'), Buffer.alloc(64)])); return p; };
  const model = gg('Qwen3.5-9B-Q4_K_M.gguf'); const mm = gg('mmproj-F16-Qwen3.5-9B-Q4_K_M.gguf');
  const added = chat.addLocal({ file: model });
  const withPic = [{ role: 'system', content: 's' }, { role: 'user', content: [{ type: 'text', text: 'what is this?' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }] }];
  const textOnly = [{ role: 'user', content: 'hello' }];

  await t('(b) a server started WITHOUT the picture reader is never reused for a message with a picture', async () => {
    await chat.load(added.id);
    assert.strictEqual(chat.llama.info().vision, false);
    cfg.chatModels[0].mmproj = mm;                       // the owner adds the picture reader later (same model id)
    const r = await chat.complete({ reqId: 'r1', modelId: added.id, messages: withPic });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(chat.llama.info().vision, true, 'restarted with the reader');
    assert(/\(vision\)/.test(r.text) && /\[image\]/.test(r.text), r.text);
    const d = chat.llama.debugInfo();
    assert(d.args.includes('--mmproj') && d.args.includes(mm) && d.args.includes('--image-min-tokens'));
  });
  await t('a text-only message keeps the running server (no needless restart)', async () => {
    const port = chat.llama.info().port;
    await chat.complete({ reqId: 'r2', modelId: added.id, messages: textOnly });
    assert.strictEqual(chat.llama.info().port, port);
  });
  await t('a model that really has no picture reader gives a clear error instead of silence', async () => {
    cfg.chatModels[0].mmproj = '';
    await chat.unload();
    await assert.rejects(chat.complete({ reqId: 'r3', modelId: added.id, messages: withPic }), /without its picture reader/);
  });
  await chat.unload();

  const flux = {
    id: 'parts-flux-3-image-klein-int8', name: 'FLUX 3 Image Klein (INT8)', tagline: 't', vendor: 'v', family: 'custom', tasks: ['txt2img', 'edit'], maxRefs: 10,
    license: { name: 'x', commercial: true }, hardware: { minVramGB: 9, recVramGB: 16, minRamGB: 24 }, defaults: { steps: 16, cfg: 1, sampler: 'euler', width: 1024, height: 1024, strength: 0.7 }, flags: ['--diffusion-fa'],
    components: {
      diffusion: { kind: 'diffusion', label: 'diffusion', repo: 'o/flux', file: 'diffusion_models/d.safetensors', gb: 5 },
      llm: { kind: 'llm', label: 'llm', repo: 'o/flux', file: 'text_encoders/q.safetensors', gb: 4 },
      prompt_upsampler: { kind: 'prompt_upsampler', label: 'prompt_upsampler', repo: 'o/flux', file: 'text_encoders/qwen3.5_9b_flux3_prompt_upsampler_w4a8.safetensors', gb: 6.7 },
      vae: { kind: 'vae', label: 'vae', repo: 'o/flux', file: 'vae/v.safetensors', gb: 0.3 },
    },
  };
  await t('(c) catalog.d: a manifest with components.prompt_upsampler is accepted', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'catd2-')); fs.writeFileSync(path.join(d, 'parts-flux-3-image-klein-int8.json'), JSON.stringify(flux));
    const r = cat.loadUserCatalog(d); assert.deepStrictEqual(r.rejected, []); assert.strictEqual(r.models.length, 1);
    assert.strictEqual(cat.validateCatalog({ ...cat.catalog, models: [{ ...flux, components: { ...flux.components, bogus: { kind: 'nope', repo: 'o/x', file: 'a' } } }] }).filter((p) => /unknown kind nope/.test(p)).length, 1);
  });
  await t('(c) the upsampler is never an engine flag, never downloaded and never makes the model incomplete', () => {
    const paths = { diffusion: '/m/d.safetensors', llm: '/m/q.safetensors', prompt_upsampler: '/m/u.safetensors', vae: '/m/v.safetensors' };
    const args = cat.buildServerArgs(flux, paths, { port: 1 });
    assert(!args.includes('/m/u.safetensors') && !args.includes(undefined) && args.includes('--diffusion-model') && args.includes('--llm'));
    assert.deepStrictEqual(cat.buildPlan(flux, {}, { 'o/flux': [{ path: 'diffusion_models/d.safetensors', size: 1 }, { path: 'text_encoders/q.safetensors', size: 1 }, { path: 'vae/v.safetensors', size: 1 }] }).files.map((f) => f.component).sort(), ['diffusion', 'llm', 'vae']);
    assert.strictEqual(cat.externalAssets(flux)[0].file, 'text_encoders/qwen3.5_9b_flux3_prompt_upsampler_w4a8.safetensors');
    assert(!('prompt_upsampler' in cat.describeOptions(flux, {})));
  });
  console.log(n + ' passed'); fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
