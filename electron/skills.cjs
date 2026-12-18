'use strict';
/**
 * Skills for the Prompt tab: a skill is a folder with a SKILL.md (frontmatter + instructions), the same idea as Claude skills.
 * Text only: skills are never executed. Sources: bundled (electron/skills), the user's own folders (any directory), and the app's skills folder.
 * No electron dependency.
 */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const MAX_BODY = 60000;
const MAX_REF = 30000;
const TEXT_EXT = /\.(md|markdown|txt|json|ya?ml)$/i;
const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

/** Tiny frontmatter reader: `key: value`, `key: [a, b]`, and `key:` followed by `- item` lines. */
function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(String(text).replace(/^﻿/, ''));
  if (!m) return { meta: {}, body: String(text) };
  const meta = {};
  let key = null;
  for (const raw of m[1].split(/\r?\n/)) {
    const li = /^\s+-\s+(.*)$/.exec(raw);
    if (li && key) { (meta[key] = Array.isArray(meta[key]) ? meta[key] : []).push(li[1].trim().replace(/^["']|["']$/g, '')); continue; }
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(raw);
    if (!kv) continue;
    key = kv[1];
    let v = kv[2].trim();
    if (v === '') { meta[key] = []; continue; }
    if (/^\[.*\]$/.test(v)) meta[key] = v.slice(1, -1).split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    else meta[key] = v.replace(/^["']|["']$/g, '');
  }
  return { meta, body: m[2] };
}

const list = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []).map(String);

/** @returns {{id,name,description,models:string[],families:string[],sources:string[],verified:string,body:string,origin,dir}|null} */
function parseSkill(text, { id, origin, dir }) {
  const { meta, body } = parseFrontmatter(text);
  const b = body.trim().slice(0, MAX_BODY);
  if (!b) return null;
  const name = String(meta.name || id || '').trim();
  if (!name) return null;
  return {
    id: String(meta.id || id || name).trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 80),
    name, description: String(meta.description || '').slice(0, 400),
    models: list(meta.models), families: list(meta.families), sources: list(meta.sources),
    kind: String(meta.kind || '').slice(0, 40), verified: String(meta.verified || ''), body: b, origin, dir,
  };
}

/** Extra text files a skill points to (references/*.md). Read as text only. */
async function readRefs(dir) {
  const out = [];
  let names = [];
  try { names = (await fsp.readdir(path.join(dir, 'references'))).filter((n) => TEXT_EXT.test(n)).sort().slice(0, 12); } catch { return out; }
  for (const n of names) {
    try { out.push({ name: n, text: (await fsp.readFile(path.join(dir, 'references', n), 'utf8')).slice(0, MAX_REF) }); } catch { /* unreadable */ }
  }
  return out;
}

async function scanFolder(root, origin) {
  const out = [];
  let entries = [];
  try { entries = await fsp.readdir(root, { withFileTypes: true }); } catch { return out; }
  const tryDir = async (dir, id) => {
    for (const n of ['SKILL.md', 'skill.md', 'Skill.md']) {
      try {
        const sk = parseSkill(await fsp.readFile(path.join(dir, n), 'utf8'), { id, origin, dir });
        if (sk) { sk.refs = await readRefs(dir); out.push(sk); return true; }
      } catch { /* no file */ }
    }
    return false;
  };
  if (await tryDir(root, path.basename(root))) return out; // the folder itself is one skill
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const sub = path.join(root, e.name);
    if (await tryDir(sub, e.name)) continue;
    // one more level (a folder of skill folders)
    let inner = [];
    try { inner = await fsp.readdir(sub, { withFileTypes: true }); } catch { inner = []; }
    for (const i of inner) if (i.isDirectory() && !i.name.startsWith('.')) await tryDir(path.join(sub, i.name), i.name);
  }
  return out;
}

/** All skills. Later sources win on the same id (folders > user > bundled), so a user can replace a bundled skill. */
async function loadAll({ bundledDir, userDir, folders = [] }) {
  const map = new Map();
  const add = (arr) => { for (const s of arr) map.set(s.id, s); };
  if (bundledDir) add(await scanFolder(bundledDir, 'bundled'));
  if (userDir) add(await scanFolder(userDir, 'user'));
  for (const f of folders) if (f) add(await scanFolder(f, 'folder'));
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Writes (creates or updates) a user skill in userDir/<id>/SKILL.md. */
async function saveUserSkill(userDir, { id, name, description, models = [], families = [], body }) {
  const sid = String(id || name || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  if (!sid) throw new Error('A skill needs a name.');
  if (!String(body || '').trim()) throw new Error('A skill needs instructions.');
  const q = (s) => String(s).replace(/[\r\n]+/g, ' ').trim();
  const fm = ['---', `name: ${q(name || sid)}`, `description: ${q(description || '')}`, `models: [${models.map(q).join(', ')}]`, `families: [${families.map(q).join(', ')}]`, '---', ''].join('\n');
  const dir = path.join(userDir, sid);
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(dir, 'SKILL.md'), `${fm}\n${String(body).trim()}\n`, 'utf8');
  return { id: sid, dir };
}

async function removeUserSkill(userDir, id) {
  const sid = String(id).replace(/[^a-z0-9._-]/gi, '');
  if (!sid) return false;
  const dir = path.join(userDir, sid);
  if (!dir.startsWith(path.resolve(userDir))) return false;
  await fsp.rm(dir, { recursive: true, force: true });
  return true;
}

const os = require('os');
const { extractZip } = require('./unzip.cjs');

const safeRel = (p) => String(p).replace(/\\/g, '/').split('/').filter((x) => x && x !== '.' && x !== '..' && !/^[A-Za-z]:$/.test(x)).join('/');

async function copyTextTree(from, to, budget) {
  await fsp.mkdir(to, { recursive: true });
  for (const e of await fsp.readdir(from, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) { await copyTextTree(a, b, budget); continue; }
    if (!TEXT_EXT.test(e.name)) continue; // skills are text only: scripts and binaries are never copied
    const st = await fsp.stat(a);
    budget.left -= st.size;
    if (budget.left < 0) throw new Error('This skill is too large (over 8 MB of text).');
    await fsp.copyFile(a, b);
  }
}

/**
 * Imports skills from dropped or chosen items. `items` = [{ name, data: Buffer }] where name may carry a relative folder path.
 * Accepts .skill / .zip packages, a lone SKILL.md (or any .md), and files of a dropped folder (kept together by their folder path).
 * Scripts and binaries are skipped: a skill is plain text.
 * @returns {{ imported: {id,name}[], skipped: string[] }}
 */
async function importItems(userDir, items) {
  const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'skill-import-'));
  const skipped = [];
  let total = 0;
  try {
    let k = 0;
    for (const it of items) {
      const rel = safeRel(it.name);
      if (!rel) continue;
      total += it.data.length;
      if (total > 64 * 1024 * 1024) throw new Error('Too much data to import at once.');
      if (/\.(skill|zip)$/i.test(rel)) {
        const z = path.join(tmp, `pkg${k}.zip`);
        await fsp.writeFile(z, it.data);
        try { await extractZip(z, path.join(tmp, `pkg${k}`)); } catch (e) { skipped.push(`${rel}: not a readable skill package (${e.message})`); }
        k++;
      } else if (TEXT_EXT.test(rel)) {
        const parts = rel.split('/');
        let target;
        if (parts.length === 1) {
          const base = parts[0].replace(/\.[^.]+$/, '');
          const isSkillFile = /^skill\.md$/i.test(parts[0]);
          target = path.join(tmp, 'loose', isSkillFile ? `skill-${k++}` : base.toLowerCase().replace(/[^a-z0-9._-]+/g, '-') || `skill-${k++}`, isSkillFile || /\.md$/i.test(parts[0]) ? 'SKILL.md' : parts[0]);
        } else target = path.join(tmp, 'loose', ...parts);
        await fsp.mkdir(path.dirname(target), { recursive: true });
        await fsp.writeFile(target, it.data);
      } else skipped.push(`${rel}: skipped (skills are plain text; other file types are ignored)`);
    }
    const found = await scanFolder(tmp, 'import');
    if (!found.length) skipped.push('No SKILL.md was found in what you dropped.');
    const imported = [];
    await fsp.mkdir(userDir, { recursive: true });
    for (const sk of found) {
      const id = /^(pkg\d+|skill-\d+)$/.test(path.basename(sk.dir)) ? sk.name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || sk.id : sk.id;
      const dest = path.join(userDir, id);
      await fsp.rm(dest, { recursive: true, force: true });
      await copyTextTree(sk.dir, dest, { left: MAX_IMPORT_BYTES });
      imported.push({ id, name: sk.name });
    }
    return { imported, skipped };
  } finally { await fsp.rm(tmp, { recursive: true, force: true }).catch(() => {}); }
}

module.exports = { importItems, readRefs, parseFrontmatter, parseSkill, scanFolder, loadAll, saveUserSkill, removeUserSkill };
