'use strict';
/**
 * One workspace folder (F3). A single setting, e.g. E:\Local AI Image Studio, holds
 *   models/  Output/  data/chats  runtime/engine  runtime/chat-engine
 * Folders you set one by one in Settings still win over the workspace; with neither, the old defaults apply.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

/** @returns {{ key:string, label:string, path:string, from:'setting'|'workspace'|'default' }[]} */
function resolve(cfg, { userData, pictures }) {
  const ws = (cfg.workspacePath || '').trim();
  const pick = (own, wsSub, dflt) => (own ? { path: own, from: 'setting' } : ws ? { path: path.join(ws, ...wsSub), from: 'workspace' } : { path: dflt, from: 'default' });
  return [
    { key: 'models', label: 'Models', ...pick(cfg.modelsPath, ['models'], path.join(userData, 'models')) },
    { key: 'outputs', label: 'Pictures you make', ...pick(cfg.outputsPath, ['Output'], path.join(pictures, 'Local AI Image Studio')) },
    { key: 'chats', label: 'Prompt tab chats', ...pick(cfg.chatSessionsPath, ['data', 'chats'], path.join(userData, 'chats')) },
    { key: 'engine', label: 'Image engine', ...pick('', ['runtime', 'engine'], path.join(userData, 'engine')) },
    { key: 'chatEngine', label: 'Chat engine', ...pick('', ['runtime', 'chat-engine'], path.join(userData, 'chat-engine')) },
  ];
}
const pathOf = (list, key) => (list.find((x) => x.key === key) || {}).path;

async function size(dir, cap = 5000000) {
  let total = 0, n = 0;
  const walk = async (d) => {
    let ents = []; try { ents = await fsp.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (n++ > cap) return;
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else if (e.isFile()) { try { total += (await fsp.stat(p)).size; } catch { /* skip */ } }
    }
  };
  await walk(dir); return total;
}

/** Folders can be created and written to? Returns '' when fine, otherwise the reason. */
async function check(dir) {
  if (!dir || !path.isAbsolute(dir)) return 'Choose a full folder path, for example E:\\Local AI Image Studio.';
  try {
    await fsp.mkdir(dir, { recursive: true });
    const probe = path.join(dir, `.write-test-${process.pid}`);
    await fsp.writeFile(probe, 'x'); await fsp.rm(probe, { force: true });
    return '';
  } catch (e) { return `This folder cannot be used: ${e.code || e.message}.`; }
}

/** What "Copy my existing files here" would copy: parts whose current folder differs from the target and has files. */
async function plan(current, target) {
  const out = [];
  for (const c of current) {
    if (!['models', 'outputs', 'chats', 'engine', 'chatEngine'].includes(c.key)) continue;
    const t = target.find((x) => x.key === c.key);
    if (!t || path.resolve(t.path) === path.resolve(c.path)) continue;
    if (!fs.existsSync(c.path)) continue;
    const bytes = await size(c.path);
    if (bytes > 0) out.push({ key: c.key, label: c.label, from: c.path, to: t.path, bytes });
  }
  return out;
}

/** Copies (never moves or deletes). Existing files at the target are kept. Engine state files get their paths rewritten. */
async function copyParts(parts, onProgress, signal) {
  const done = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (signal && signal.aborted) throw new Error('cancelled');
    onProgress && onProgress({ index: i, total: parts.length, key: p.key, label: p.label });
    await fsp.mkdir(p.to, { recursive: true });
    await fsp.cp(p.from, p.to, { recursive: true, force: false, errorOnExist: false });
    if (p.key === 'engine' || p.key === 'chatEngine') {
      const f = path.join(p.to, p.key === 'engine' ? 'engine.json' : 'chat-engine.json');
      try {
        const st = JSON.parse(await fsp.readFile(f, 'utf8'));
        if (st.dir && path.resolve(st.dir).startsWith(path.resolve(p.from))) st.dir = path.join(p.to, path.relative(p.from, st.dir));
        await fsp.writeFile(f, JSON.stringify(st, null, 2), 'utf8');
      } catch { /* no state yet */ }
    }
    done.push(p.key);
  }
  return done;
}

module.exports = { resolve, pathOf, size, check, plan, copyParts };
