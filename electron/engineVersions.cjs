'use strict';
/**
 * F4: engine versions side by side. Each build lives in <root>/bin/<variant>-<tag>; the state file says which one is active.
 * Switching is just rewriting the state file, so rolling back to the previous build is instant and needs no download.
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const KEEP = 2; // the active build + one previous

function parseName(name) { const i = name.indexOf('-'); return i < 1 ? null : { variant: name.slice(0, i), tag: name.slice(i + 1) }; }

/** @param {{root:string, statePath:string, exe:string, labels?:Record<string,string>}} o */
async function list({ root, statePath, exe, labels = {} }) {
  let state = null; try { state = JSON.parse(await fsp.readFile(statePath, 'utf8')); } catch { /* none */ }
  const bin = path.join(root, 'bin');
  let ents = []; try { ents = await fsp.readdir(bin, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of ents) {
    if (!e.isDirectory()) continue;
    const p = parseName(e.name); if (!p) continue;
    const dir = path.join(bin, e.name);
    let st = null; try { st = await fsp.stat(dir); } catch { continue; }
    const hasExe = await has(dir, exe);
    out.push({ ...p, label: labels[p.variant] || p.variant, dir, usable: hasExe, active: Boolean(state && path.resolve(state.dir || '') === path.resolve(dir)), modified: st.mtime.toISOString() });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || b.modified.localeCompare(a.modified));
}

async function has(dir, name, depth = 0) {
  let ents = []; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return false; }
  if (ents.some((e) => e.isFile() && e.name === name)) return true;
  if (depth > 2) return false;
  for (const e of ents) if (e.isDirectory() && await has(path.join(dir, e.name), name, depth + 1)) return true;
  return false;
}

/** Make an installed build the active one. */
async function activate({ root, statePath, exe }, dir) {
  const bin = path.resolve(root, 'bin');
  if (path.dirname(path.resolve(dir)) !== bin) return { ok: false, error: 'That is not one of the installed engine builds.' };
  if (!(await has(dir, exe))) return { ok: false, error: 'That build is incomplete (the engine program is missing). Install it again.' };
  const p = parseName(path.basename(dir));
  let st = {}; try { st = JSON.parse(await fsp.readFile(statePath, 'utf8')); } catch { /* none */ }
  await fsp.mkdir(root, { recursive: true });
  await fsp.writeFile(statePath, JSON.stringify({ ...st, tag: p.tag, variant: p.variant, dir, installedAt: st.installedAt || new Date().toISOString(), switchedAt: new Date().toISOString() }, null, 2), 'utf8');
  return { ok: true };
}

async function removeVersion({ root, statePath }, dir) {
  const bin = path.resolve(root, 'bin');
  if (path.dirname(path.resolve(dir)) !== bin) return { ok: false, error: 'That is not one of the installed engine builds.' };
  let st = null; try { st = JSON.parse(await fsp.readFile(statePath, 'utf8')); } catch { /* none */ }
  if (st && path.resolve(st.dir || '') === path.resolve(dir)) return { ok: false, error: 'This build is in use. Switch to another one first.' };
  await fsp.rm(dir, { recursive: true, force: true });
  return { ok: true };
}

/** After an install: keep the active build and the most recent others, up to KEEP builds in total. */
async function prune({ root, statePath, exe }, keep = KEEP) {
  const all = await list({ root, statePath, exe });
  const rest = all.filter((v) => !v.active).slice(Math.max(0, keep - 1));
  for (const v of rest) await fsp.rm(v.dir, { recursive: true, force: true });
  return rest.map((v) => v.dir);
}

module.exports = { list, activate, removeVersion, prune, parseName, KEEP };
