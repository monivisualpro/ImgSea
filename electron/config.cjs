'use strict';
/** Persistent app settings (one JSON file, atomic writes, validated patches). */
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  workspacePath: '',     // one folder for models, Output, chats and engines (folders set one by one still win)
  modelsPath: '',        // empty -> <workspace>/models or <userData>/models
  outputsPath: '',       // empty -> <Pictures>/Local AI Image Studio
  hfToken: '',
  downloadLimitBps: 0,   // 0 = unlimited
  memoryMode: 'auto',    // auto | low | high
  idleMinutes: 15,       // unload the model after N idle minutes (0 = never)
  engineChannel: 'tested', // tested | latest
  customServerPath: '',  // "use my own engine"
  customModels: [],
  lastModelId: '',
  threads: 0,
  vramLimitGB: 0,           // most GPU memory ImgSea may plan for (0 = no limit): bigger models start in low-memory mode, the chat model puts fewer layers on the GPU
  acknowledgedNotice: false,
  updateUrl: '',             // address of the owner's latest.json (https); empty = "Check for updates" asks for it
  updateOnStart: true,       // look for updates in the background when the app starts (and again every hour while the app stays open, silent when offline)
  autoDownloadUpdates: true, // download a newer approved update quietly in the background (only with a published checksum); installing always needs a click
  updatePrerelease: false,   // also announce pre-release versions
  lastUpdateCheckAt: 0,      // time of the last check (ms since 1970), for the 12-hour limit
  dismissedUpdateVersion: '',// "Skip this version": the banner stays away for this version
  // Prompt tab (chat)
  chatModels: [],            // located .gguf files: {id,name,file,mmproj}
  skillsFolders: [],         // any folders the owner pasted
  modelSearchFolders: [],    // extra folders the owner asked to look through for models they already have (files stay where they are)
  adoptIgnored: [],          // model ids the owner removed after they were found; the automatic scan leaves them out until "Find models I already have" is used
  hiddenSkills: [],          // ids of skills the owner removed from the list (bundled and folder skills cannot be deleted, so they are hidden; Restore brings them back)
  chatSessionsPath: '',      // empty -> <userData>/chats
  chatAutoGenerate: 'auto',   // ask | auto (new installs draw straight away; the shield icon switches to Ask first)
  chatMemory: 'one',         // one | both
  chatImageMinTokens: 1024,  // llama-server --image-min-tokens for models with a picture reader (0 = leave the default)
  chatCtx: 8192,
  chatTemp: 0.7,
  chatTopP: 0.9,
  chatMaxTokens: 1536,
  chatGpuLayers: 99,
  customLlamaPath: '',
  defaultChatModelId: '',
  upsamplerByModel: {},   // image model id -> chat model id (overrides the default upsampler for that image model)
  upsamplerModelId: '',   // chat model used as the FLUX prompt upsampler (Create tab switch)
  chatSystemPrompt: '',
};

class Config {
  constructor(file) {
    this.file = file;
    this.data = { ...DEFAULTS };
    try { Object.assign(this.data, JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* first run */ }
  }

  get() { return { ...this.data }; }

  /** Safe copy for the renderer: never exposes the token itself. */
  view() {
    const { hfToken, ...rest } = this.data;
    return { ...rest, hasToken: Boolean(hfToken) };
  }

  patch(p = {}) {
    const d = this.data;
    const str = (k) => { if (typeof p[k] === 'string') d[k] = p[k].trim(); };
    ['workspacePath', 'modelsPath', 'outputsPath', 'hfToken', 'customServerPath', 'lastModelId', 'updateUrl'].forEach(str);
    if (['tested', 'latest'].includes(p.engineChannel)) d.engineChannel = p.engineChannel;
    if (['auto', 'low', 'high'].includes(p.memoryMode)) d.memoryMode = p.memoryMode;
    for (const [k, lo, hi] of [['downloadLimitBps', 0, 1e10], ['idleMinutes', 0, 24 * 60], ['threads', 0, 256]]) {
      if (typeof p[k] === 'number' && Number.isFinite(p[k])) d[k] = Math.max(lo, Math.min(hi, Math.round(p[k])));
    }
    ['chatSessionsPath', 'customLlamaPath', 'defaultChatModelId', 'upsamplerModelId'].forEach(str);
    if (p.upsamplerByModel && typeof p.upsamplerByModel === 'object' && !Array.isArray(p.upsamplerByModel)) {
      const m = {}; for (const [k, v] of Object.entries(p.upsamplerByModel).slice(0, 200)) if (typeof k === 'string' && k && typeof v === 'string' && v.trim()) m[k.slice(0, 200)] = v.trim().slice(0, 200);
      d.upsamplerByModel = m;
    }
    if (typeof p.chatSystemPrompt === 'string') d.chatSystemPrompt = p.chatSystemPrompt.slice(0, 4000);
    if (['ask', 'auto'].includes(p.chatAutoGenerate)) d.chatAutoGenerate = p.chatAutoGenerate;
    if (['one', 'both'].includes(p.chatMemory)) d.chatMemory = p.chatMemory;
    for (const [k, lo, hi] of [['chatCtx', 1024, 131072], ['chatMaxTokens', 64, 16384], ['chatGpuLayers', 0, 999], ['chatImageMinTokens', 0, 8192]]) {
      if (typeof p[k] === 'number' && Number.isFinite(p[k])) d[k] = Math.max(lo, Math.min(hi, Math.round(p[k])));
    }
    if (typeof p.vramLimitGB === 'number' && Number.isFinite(p.vramLimitGB)) d.vramLimitGB = Math.max(0, Math.min(1024, Math.round(p.vramLimitGB * 2) / 2));
    for (const [k, lo, hi] of [['chatTemp', 0, 2], ['chatTopP', 0.05, 1]]) {
      if (typeof p[k] === 'number' && Number.isFinite(p[k])) d[k] = Math.max(lo, Math.min(hi, p[k]));
    }
    if (Array.isArray(p.modelSearchFolders)) d.modelSearchFolders = [...new Set(p.modelSearchFolders.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))].slice(0, 20);
    if (Array.isArray(p.adoptIgnored)) d.adoptIgnored = [...new Set(p.adoptIgnored.filter((x) => typeof x === 'string' && x.trim()))].slice(0, 200);
    if (Array.isArray(p.hiddenSkills)) d.hiddenSkills = [...new Set(p.hiddenSkills.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))].slice(0, 200);
    if (Array.isArray(p.skillsFolders)) d.skillsFolders = [...new Set(p.skillsFolders.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim()))].slice(0, 20);
    if (Array.isArray(p.chatModels)) d.chatModels = p.chatModels.filter((m) => m && typeof m.id === 'string' && typeof m.file === 'string').map((m) => ({ id: m.id, name: String(m.name || m.id).slice(0, 120), file: m.file, mmproj: typeof m.mmproj === 'string' ? m.mmproj : '' })).slice(0, 50);
    if (typeof p.updateOnStart === 'boolean') d.updateOnStart = p.updateOnStart;
    if (typeof p.updatePrerelease === 'boolean') d.updatePrerelease = p.updatePrerelease;
    if (typeof p.autoDownloadUpdates === 'boolean') d.autoDownloadUpdates = p.autoDownloadUpdates;
    if (Number.isFinite(p.lastUpdateCheckAt)) d.lastUpdateCheckAt = Math.max(0, Math.round(p.lastUpdateCheckAt));
    if (typeof p.dismissedUpdateVersion === 'string') d.dismissedUpdateVersion = p.dismissedUpdateVersion.slice(0, 40);
    if (typeof p.acknowledgedNotice === 'boolean') d.acknowledgedNotice = p.acknowledgedNotice;
    if (Array.isArray(p.customModels)) d.customModels = p.customModels.filter((m) => m && typeof m.id === 'string' && m.files && typeof m.files === 'object');
    this.save();
    return this.view();
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Config, DEFAULTS };
