'use strict';
/** Chat sessions saved as one JSON file each in a folder the owner can choose. No electron dependency. */
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const MAX_BYTES = 40 * 1024 * 1024;

const fileOf = (dir, id) => { if (!ID_RE.test(String(id))) throw new Error('Bad chat id.'); return path.join(dir, `${id}.json`); };

function summary(s) {
  const last = [...(s.messages || [])].reverse().find((m) => m.role === 'assistant' || m.role === 'user');
  return { id: s.id, title: s.title || 'New chat', folder: s.folder || '', createdAt: s.createdAt, updatedAt: s.updatedAt, count: (s.messages || []).length, preview: last ? String(last.content || '').replace(/\s+/g, ' ').slice(0, 120) : '' };
}

async function list(dir, { query = '' } = {}) {
  let names = [];
  try { names = await fsp.readdir(dir); } catch { return []; }
  const q = String(query || '').trim().toLowerCase();
  const out = [];
  for (const n of names) {
    if (!/\.json$/.test(n) || !ID_RE.test(n.slice(0, -5))) continue;
    try {
      const s = JSON.parse(await fsp.readFile(path.join(dir, n), 'utf8'));
      if (q) {
        const hay = `${s.title || ''}\n${(s.messages || []).map((m) => m.content || '').join('\n')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      out.push(summary(s));
    } catch { /* skip a damaged file */ }
  }
  return out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

async function get(dir, id) {
  try { return JSON.parse(await fsp.readFile(fileOf(dir, id), 'utf8')); } catch { return null; }
}

/** Keeps only plain, expected fields. */
function clean(s) {
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const msgs = Array.isArray(s.messages) ? s.messages.slice(-2000) : [];
  return {
    id: s.id, title: str(s.title, 200) || 'New chat', folder: str(s.folder, 80), createdAt: str(s.createdAt, 40) || new Date().toISOString(), updatedAt: new Date().toISOString(),
    modelId: str(s.modelId, 120), imageModelId: str(s.imageModelId, 120),
    skills: Array.isArray(s.skills) ? s.skills.filter((x) => typeof x === 'string').slice(0, 50) : [],
    messages: msgs.filter((m) => m && (m.role === 'user' || m.role === 'assistant')).map((m) => ({
      id: str(m.id, 64), role: m.role, content: str(m.content, 200000), createdAt: str(m.createdAt, 40),
      images: Array.isArray(m.images) ? m.images.filter((x) => typeof x === 'string' && x.startsWith('data:image/')).slice(0, 12) : [],
      ...(m.card && typeof m.card === 'object' ? { card: JSON.parse(JSON.stringify(m.card)) } : {}),
      ...(Array.isArray(m.results) ? { results: m.results.filter((x) => typeof x === 'string').slice(0, 16) } : {}),
      ...(Array.isArray(m.list) ? { list: m.list.filter((x) => typeof x === 'string').slice(0, 2000).map((x) => x.slice(0, 2000)), listStart: Math.max(1, Math.min(100000, Number(m.listStart) || 1)), ...(m.listCut ? { listCut: true } : {}) } : {}),
      ...(m.error ? { error: str(m.error, 500) } : {}),
    })),
  };
}

async function save(dir, session) {
  const s = clean(session);
  const text = JSON.stringify(s);
  if (Buffer.byteLength(text) > MAX_BYTES) throw new Error('This chat is too large to save (pictures take a lot of space). Start a new chat or remove pictures.');
  await fsp.mkdir(dir, { recursive: true });
  const file = fileOf(dir, s.id);
  const tmp = `${file}.tmp`;
  await fsp.writeFile(tmp, text, 'utf8');
  await fsp.rename(tmp, file);
  return summary(s);
}

async function remove(dir, id) { await fsp.rm(fileOf(dir, id), { force: true }); return true; }

function toMarkdown(s) {
  const lines = [`# ${s.title || 'Chat'}`, '', `_${s.createdAt || ''}_`, ''];
  for (const m of s.messages || []) {
    lines.push(`**${m.role === 'user' ? 'You' : 'Assistant'}**${m.images && m.images.length ? ` _(${m.images.length} picture${m.images.length > 1 ? 's' : ''} attached)_` : ''}`, '', String(m.content || ''), '');
  }
  return lines.join('\n');
}

module.exports = { list, get, save, remove, toMarkdown, clean, ID_RE };
