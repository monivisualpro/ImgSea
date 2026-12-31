'use strict';
const resources = require('./resources.cjs');
/**
 * Prompt tab controller (main process): chat engine, chat models, one-model-at-a-time memory, streaming, sessions, skills.
 * No electron import: everything it needs is passed in, so it can be tested.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { LlamaServer } = require('./llamaServer.cjs');
const { LlamaEngineManager } = require('./llamaEngine.cjs');
const chatModels = require('./chatModels.cjs');
const chatStore = require('./chatStore.cjs');
const skills = require('./skills.cjs');
const store = require('./modelStore.cjs');
const upsampler = require('./upsampler.cjs');

function createChat({ config, userData, modelsRoot, sessionsRoot, chatEngineRoot, customModels, send, hardware, imageServer, bundledSkillsDir, llamaServerOptions }) {
  const engine = new LlamaEngineManager({ root: chatEngineRoot ? chatEngineRoot() : path.join(userData, 'chat-engine'), maxBytesPerSec: config.get().downloadLimitBps, emit: (e) => send('chat:engine-progress', e) });
  const llama = new LlamaServer({ emit: (e) => send('chat:runtime', e), ...(llamaServerOptions || {}) });
  llama.idleMinutes = config.get().idleMinutes;
  const downloads = new Map();
  const requests = new Map();
  const sessionsDir = () => config.get().chatSessionsPath || (sessionsRoot ? sessionsRoot() : path.join(userData, 'chats'));
  const userSkillsDir = () => path.join(userData, 'skills');

  const exePath = () => {
    const c = config.get().customLlamaPath;
    if (c && fs.existsSync(c)) return c;
    const p = engine.paths();
    return p ? p.server : null;
  };

  async function listModels() {
    const root = modelsRoot();
    const installedImage = await store.listInstalled(root, customModels());
    const installedChat = {};
    for (const m of chatModels.catalog()) installedChat[m.id] = await store.inspectFolder(root, m.id);
    const ready = chatModels.discover({ installedImage, installedChat, local: config.get().chatModels });
    const readyIds = new Set(ready.map((m) => m.id));
    const recommended = chatModels.catalog().map((m) => ({
      id: m.id, name: m.name, vendor: m.vendor || '', tagline: m.tagline, vision: Boolean(m.vision), license: m.license, hardware: m.hardware || null,
      components: m.components, installed: readyIds.has(m.id), state: installedChat[m.id].state, downloading: downloads.has(m.id),
    }));
    return { ready, recommended, loaded: llama.info(), defaultId: config.get().defaultChatModelId };
  }

  async function status() {
    const hw = await hardware.detect();
    const st = engine.status(hw);
    const custom = config.get().customLlamaPath;
    return { ...st, custom: custom && fs.existsSync(custom) ? custom : '', hasEngine: Boolean(exePath()), runtime: llama.info(), memory: config.get().chatMemory };
  }

  /** Loads a chat model. One model in memory at a time: the image engine is stopped first (unless memory mode is "both"). */
  async function load(modelId) {
    const exe = exePath();
    if (!exe) { const e = new Error('The chat engine is not installed yet. Open Settings ▸ Environment and press "Install chat engine", or locate your own llama-server.'); e.code = 'chat-engine-missing'; throw e; }
    const { ready } = await listModels();
    const m = ready.find((x) => x.id === modelId);
    if (!m) { const e = new Error('That chat model is not ready. Download it or locate its file in the Prompt tab.'); e.code = 'chat-model-missing'; throw e; }
    const cfg = config.get();
    if (cfg.chatMemory === 'one' && imageServer.state !== 'stopped') {
      if (imageServer.info().busy) throw new Error('An image is being drawn right now. Wait for it to finish, then ask again.');
      await imageServer.stop('chat');
    }
    // GPU memory: a normal model gets as many layers on the GPU as fit the limit; a mixture-of-experts model keeps all layers
    // on the GPU but leaves the experts of some layers in RAM (--n-cpu-moe), which is how a 30B model runs on a small card.
    let layers = cfg.chatGpuLayers; let nCpuMoe = 0;
    try {
      const info = resources.ggufInfo(m.file); const size = fs.statSync(m.file).size;
      const gpus = (await require('./hardware.cjs').detect()).gpus || []; const vramMB = Math.max(0, ...gpus.map((g) => g.vramMB || 0));
      if (info && info.expertCount > 1 && vramMB > 0 && cfg.chatGpuLayers > 0) {
        nCpuMoe = resources.chatMoeCpuLayers({ limitGB: cfg.vramLimitGB, totalMB: vramMB, modelBytes: size, blockCount: info.blockCount, expertCount: info.expertCount, ctx: cfg.chatCtx });
      } else if (cfg.vramLimitGB > 0) {
        layers = resources.chatGpuLayers(cfg.chatGpuLayers, cfg.vramLimitGB, vramMB, size, info ? info.blockCount : null, cfg.chatCtx);
      }
    } catch { /* keep the configured number */ }
    await llama.ensure({ exe, modelId, model: m.file, mmproj: m.mmproj, imageMinTokens: cfg.chatImageMinTokens, ctx: cfg.chatCtx, gpuLayers: layers, threads: cfg.threads, nCpuMoe });
    return llama.info();
  }

  async function unload() { await llama.stop('manual'); return llama.info(); }
  /** Called before an image is generated (main.cjs) so the two never fight over VRAM. */
  async function freeForImage() { if (config.get().chatMemory === 'one' && llama.state !== 'stopped' && !llama.busy) await llama.stop('image'); }

  async function complete({ reqId, modelId, messages, json, temperature, maxTokens, extraBody }) {
    if (!Array.isArray(messages) || !messages.length) throw new Error('Nothing to send.');
    // A server that was started without the picture reader must not be reused for a message that carries a picture: load() restarts it with the reader.
    const hasPicture = JSON.stringify(messages).includes('"image_url"');
    if (llama.state !== 'ready' || (modelId && llama.modelId !== modelId) || (hasPicture && !llama.vision)) await load(modelId || config.get().defaultChatModelId);
    const cfg = config.get();
    const ac = new AbortController();
    requests.set(reqId, ac);
    try {
      const body = { messages, temperature: temperature ?? cfg.chatTemp, top_p: cfg.chatTopP, max_tokens: maxTokens || cfg.chatMaxTokens };
      if (extraBody && typeof extraBody === 'object') Object.assign(body, extraBody);
      if (json) body.response_format = json === true ? { type: 'json_object' } : json;
      const r = await llama.chat(body, { signal: ac.signal, onDelta: (t) => send('chat:delta', { reqId, text: t }) });
      return { ok: true, text: r.text, finishReason: r.finishReason, usage: r.usage };
    } catch (err) {
      if (err.aborted) return { ok: false, aborted: true, error: 'Stopped.' };
      throw err;
    } finally { requests.delete(reqId); }
  }
  /**
   * Expands a short prompt with the prompt-upsampler model (a chat model the owner picked). Returns {ok, text, mode} or {ok:false, error}.
   * The model is unloaded afterwards when the chat memory setting is "one at a time", so the picture model gets its memory back.
   */
  async function upsample({ reqId = `up-${Date.now()}`, modelId, prompt, images, width, height }) {
    const id = modelId || config.get().upsamplerModelId;
    if (!id) return { ok: false, error: 'Choose a prompt-upsampler model first (Models page, Chat models: "Use as prompt upsampler").' };
    let req;
    try { req = upsampler.buildRequest({ prompt, images, width, height }); } catch (e) { return { ok: false, error: e.message }; }
    try {
      const r = await complete({ reqId, modelId: id, messages: req.messages, temperature: 0, maxTokens: req.params.max_tokens, extraBody: req.params });
      if (!r.ok) return r;
      const text = upsampler.cleanCaption(r.text);
      if (!text) return { ok: false, error: 'The upsampler returned nothing. Try again, or turn the switch off.' };
      return { ok: true, text, mode: req.mode };
    } finally { await freeForImage().catch(() => {}); }
  }
  const cancel = (reqId) => { const a = requests.get(reqId); if (a) { a.abort(); return true; } return false; };

  async function downloadModel(id) {
    const model = chatModels.getCatalogModel(id);
    if (!model) return { ok: false, error: 'Unknown chat model.' };
    if (downloads.has(id)) return { ok: false, error: 'Already downloading.' };
    const ac = new AbortController();
    downloads.set(id, ac);
    try {
      await store.download({ root: modelsRoot(), model, choices: {}, token: config.get().hfToken, signal: ac.signal, maxBytesPerSec: config.get().downloadLimitBps, onProgress: (p) => send('chat:model-progress', { ...p, modelId: id }) });
      return { ok: true };
    } catch (err) {
      if (err && err.aborted) return { ok: false, paused: true };
      return { ok: false, error: store.friendlyDownloadError(err) || err.message };
    } finally { downloads.delete(id); }
  }
  const pauseModel = (id) => { const c = downloads.get(id); if (c) { c.abort(); return true; } return false; };
  async function removeModel(id) {
    if (llama.modelId === id) await llama.stop('delete');
    if (!chatModels.getCatalogModel(id)) return false;
    return store.remove(modelsRoot(), id);
  }

  function addLocal({ file, mmproj, name }) {
    const v = chatModels.validateLocal({ file, mmproj });
    if (!v.ok) return v;
    const id = `local-${crypto.createHash('sha1').update(file).digest('hex').slice(0, 8)}`;
    const list = config.get().chatModels.filter((m) => m.id !== id);
    list.push({ id, name: name || path.basename(file).replace(/\.gguf$/i, ''), file, mmproj: mmproj || '' });
    config.patch({ chatModels: list });
    return { ok: true, id };
  }
  async function removeLocal(id) {
    if (llama.modelId === id) await llama.stop('delete');
    config.patch({ chatModels: config.get().chatModels.filter((m) => m.id !== id) });
    return true;
  }

  const hiddenIds = () => config.get().hiddenSkills || [];
  const loadSkills = async () => { const hide = new Set(hiddenIds()); return (await skills.loadAll({ bundledDir: bundledSkillsDir, userDir: userSkillsDir(), folders: config.get().skillsFolders })).filter((s) => !hide.has(s.id)); };
  /** The renderer gets everything except nothing secret; bodies are needed to inject them into the prompt. */

  return {
    engine, llama, exePath, status, listModels, load, unload, freeForImage, complete, upsample, cancel, downloadModel, pauseModel, removeModel, addLocal, removeLocal,
    sessions: {
      list: (q) => chatStore.list(sessionsDir(), { query: q }), get: (id) => chatStore.get(sessionsDir(), id), save: (s) => chatStore.save(sessionsDir(), s),
      remove: (id) => chatStore.remove(sessionsDir(), id), markdown: async (id) => { const s = await chatStore.get(sessionsDir(), id); return s ? chatStore.toMarkdown(s) : ''; }, dir: sessionsDir,
    },
    skills: { importItems: (items) => skills.importItems(userSkillsDir(), items), list: loadSkills, save: (s) => skills.saveUserSkill(userSkillsDir(), s), remove: (id) => skills.removeUserSkill(userSkillsDir(), id), hide: (id) => { config.patch({ hiddenSkills: [...hiddenIds(), String(id)] }); return loadSkills(); }, restoreHidden: () => { config.patch({ hiddenSkills: [] }); return loadSkills(); }, userDir: userSkillsDir },
    stop: () => llama.stop('quit'),
  };
}

module.exports = { createChat };
