'use strict';
/**
 * electron/updates.cjs: Moni Visual Pro Universal Update Notifier (manifest schema v1).
 * Reads a small latest.json (primary address first, the Worker address if that fails), compares versions with SemVer and
 * tells the person what is new. It NEVER downloads or installs anything: the person opens the https download link themselves.
 *
 * Safety: https only (no user:pass@, no IP addresses, no ports tricks), 128 KB size cap, 12 s timeout, every shown string is
 * reduced to plain text (HTML tags removed), checksum fields must look like a real SHA-256, no secrets or tokens are used.
 */
const engine = require('./downloadEngine.cjs');

const SOFTWARE_ID = 'imgsea';
const SOFTWARE_NAME = 'ImgSea';
const PRIMARY_URL = `https://monivisualpro.web.app/updates/${SOFTWARE_ID}/latest.json`;
const FALLBACK_URL = `https://moni-r2-worker.tahsinirshad7370.workers.dev/updates/${SOFTWARE_ID}/latest.json`;
const MAX_BYTES = 128 * 1024;
const TIMEOUT_MS = 12000;
const CHECK_EVERY_MS = 60 * 60 * 1000;   // background checks at most once an hour (a tiny JSON file)

/** Strictly https, a real host name: no credentials, no IPv4/IPv6 literals, no empty host. */
function isSafeHttps(u) {
  try {
    const x = new URL(String(u));
    if (x.protocol !== 'https:' || x.username || x.password || !x.hostname) return false;
    if (/^\[.*\]$/.test(x.hostname) || /^\d{1,3}(\.\d{1,3}){3}$/.test(x.hostname) || /^\d+$/.test(x.hostname) || !x.hostname.includes('.')) return false;
    return true;
  } catch { return false; }
}

/* ------------------------------------------------------------------ SemVer */
function parseVersion(v) {
  const m = /^v?(\d{1,6})\.(\d{1,6})(?:\.(\d{1,6}))?(?:-([0-9A-Za-z.-]{1,40}))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(v == null ? '' : v).trim());
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3] || 0)], pre: m[4] ? m[4].split('.') : [] } : null;
}
/** 1 when a is newer than b, -1 when older, 0 when equal or not comparable. A release beats its own pre-release (SemVer 2.0 rules). */
function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] > y.n[i] ? 1 : -1;
  if (!x.pre.length && !y.pre.length) return 0;
  if (!x.pre.length) return 1;
  if (!y.pre.length) return -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
    if (pn && qn) { if (Number(p) !== Number(q)) return Number(p) > Number(q) ? 1 : -1; }
    else if (pn !== qn) return pn ? -1 : 1;
    else if (p !== q) return p > q ? 1 : -1;
  }
  return 0;
}
const isPrerelease = (v) => { const p = parseVersion(v); return Boolean(p && p.pre.length); };

/* ------------------------------------------------------------------ platform / architecture */
const OS_NAMES = { win32: 'windows', windows: 'windows', darwin: 'macos', macos: 'macos', linux: 'linux' };
const ARCH_NAMES = { x64: 'x64', x86_64: 'x64', amd64: 'x64', arm64: 'arm64', aarch64: 'arm64', ia32: 'x86', x86: 'x86' };
const osKey = (p) => OS_NAMES[String(p || '').toLowerCase()] || '';
const archKey = (a) => ARCH_NAMES[String(a || '').toLowerCase()] || '';

/** Plain text only: tags removed, control characters dropped, length capped. */
function plain(s, max) {
  return String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
}
const SHA = /^[a-f0-9]{64}$/i;
/** One downloadable file description, or null when its link is not safe. */
function cleanAsset(a) {
  if (!a || typeof a !== 'object' || !isSafeHttps(a.url)) return null;
  const sha256 = SHA.test(String(a.sha256 || '')) ? String(a.sha256).toLowerCase() : '';
  let status = ['verified', 'manual', 'unavailable'].includes(a.checksumStatus) ? a.checksumStatus : (sha256 ? 'manual' : 'unavailable');
  if (!sha256) status = 'unavailable';
  const size = Number(a.sizeBytes);
  const fromUrl = (() => { try { return decodeURIComponent(new URL(a.url).pathname.split('/').pop() || ''); } catch { return ''; } })();
  return {
    url: String(a.url), fileName: plain(a.fileName || fromUrl, 200), sizeBytes: Number.isFinite(size) && size > 0 ? Math.round(size) : 0,
    arch: archKey(a.arch) || 'unknown', format: plain(a.format, 24) || '', sha256, checksumStatus: status,
  };
}
/**
 * Picks the file for this computer: variants[arch], then variants.universal, then the main entry when its arch matches or is unknown.
 * null means "no direct file": the caller falls back to the release page.
 */
function selectAsset(platformEntry, arch) {
  if (!platformEntry || typeof platformEntry !== 'object') return null;
  const a = archKey(arch), v = platformEntry.variants && typeof platformEntry.variants === 'object' ? platformEntry.variants : {};
  if (a && v[a]) { const x = cleanAsset({ arch: a, ...v[a] }); if (x) return x; }
  if (v.universal) { const x = cleanAsset({ arch: 'unknown', ...v.universal }); if (x) return x; }
  const main = cleanAsset(platformEntry);
  if (main && (main.arch === 'unknown' || !a || main.arch === a)) return main;
  return null;
}

/* ------------------------------------------------------------------ manifest */
/** Checks the downloaded JSON (schema v1, or the older `date` / `page` / `downloads` shape) and keeps only what is safe to show. */
function parseManifest(raw, platform, arch, portable = false) {
  let d = raw;
  if (typeof raw === 'string') {
    if (/^\s*</.test(raw)) throw new Error('The update address returned a web page, not a version file.');
    try { d = JSON.parse(raw); } catch { throw new Error('The update file is not valid JSON.'); }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('The update file has an unexpected shape.');
  if (d.softwareId != null && String(d.softwareId) !== SOFTWARE_ID) throw new Error(`The update file is for another program ("${plain(d.softwareId, 40)}").`);
  if (d.schemaVersion != null && Number(d.schemaVersion) !== 1) throw new Error('The update file uses a newer format than this app understands.');
  if (!parseVersion(d.version)) throw new Error(`The update file has no usable "version" (got ${JSON.stringify(plain(d.version, 30))}). Use a form like 1.2.0.`);
  const version = String(d.version).trim().replace(/^v/i, '');
  const releasePage = [d.releasePage, d.page].find((u) => isSafeHttps(u)) || '';
  const notes = Array.isArray(d.notes) ? d.notes.map((x) => plain(x, 300)).filter(Boolean).join('\n') : plain(d.notes, 8000);
  let asset = null;
  const os = osKey(platform);
  if (d.platforms && typeof d.platforms === 'object') {
    const entry = d.platforms[os];
    // A portable copy (unzipped folder) must be updated with the portable download, never with the Setup program: the Setup would install a second copy.
    asset = portable ? selectAsset({ variants: entry && entry.portable }, arch) : selectAsset(entry, arch);
  }
  else if (!portable && d.downloads && typeof d.downloads === 'object') {          // older custom manifests: downloads.{win,mac,linux}
    const legacy = d.downloads[{ windows: 'win', macos: 'mac', linux: 'linux' }[os]];
    asset = cleanAsset({ url: legacy, arch: 'unknown' });
  }
  const dateRaw = String(d.releaseDate || d.publishedAt || d.date || '');
  const releaseDate = /^\d{4}-\d{2}-\d{2}/.test(dateRaw) && !Number.isNaN(Date.parse(dateRaw)) ? dateRaw.slice(0, 10) : '';
  return { version, tag: plain(d.tag, 40) || `v${version}`, prerelease: d.prerelease === true || isPrerelease(version), releaseDate, notes, releasePage, asset };
}

/**
 * True when this copy is a portable one (an unzipped folder / extracted tar.gz) and not the Setup program or an AppImage.
 * Windows: the Setup program puts "Uninstall <name>.exe" next to the app; a plain unzipped folder has none.
 * Linux: an AppImage sets APPIMAGE; an extracted tar.gz does not. macOS: always the disk image. Not packaged (dev): never.
 * When the folder cannot be read the answer is false, so the normal Setup path stays the safe default.
 */
function isPortableInstall({ platform, env = {}, execPath = '', isPackaged = true, readdir } = {}) {
  if (!isPackaged) return false;
  if (platform === 'win32') {
    if (env.PORTABLE_EXECUTABLE_DIR) return true;
    try {
      const dir = require('path').win32.dirname(String(execPath));
      const names = (readdir || require('fs').readdirSync)(dir).map(String);
      return !names.some((n) => /^uninstall .*\.exe$/i.test(n));
    } catch { return false; }
  }
  if (platform === 'linux') return !env.APPIMAGE;
  return false;
}

/** Primary address, then the fallback; an own address typed in Settings replaces the primary. */
function addresses(custom) {
  const list = [custom && isSafeHttps(custom) ? custom : PRIMARY_URL, FALLBACK_URL];
  return [...new Set(list)];
}

async function fetchText(url, fetchFn, timeoutMs) {
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { headers: { 'User-Agent': 'imgsea-update-check', Accept: 'application/json' }, redirect: 'follow', signal: ac.signal });
    if (res.status !== 200) throw new Error(`The update server answered ${res.status}.`);
    const text = await res.text();
    if (text.length > MAX_BYTES) throw new Error('The update file is too large to be a version file.');
    return text;
  } finally { clearTimeout(timer); }
}

/**
 * @returns {Promise<{ok:true,source:'primary'|'fallback',current:string,latest:string,newer:boolean,...}|{ok:false,error:string,code:string}>}
 * Never throws. `includePre` lets pre-releases count as updates (also true when the running version is itself a pre-release).
 */
async function check({ url, current, platform, arch, includePre = false, portable = false, fetchFn, timeoutMs = TIMEOUT_MS }) {
  if (url && !isSafeHttps(url)) return { ok: false, code: 'bad-url', error: 'The update address must be a normal https:// web address (no passwords or IP numbers).' };
  const f = fetchFn || engine.fetch;
  const list = addresses(url);
  const wantPre = includePre || isPrerelease(current);
  // Ask every address and keep the NEWEST version: the Firebase copy is a static file that can lag behind the Worker, which is always live.
  const got = await Promise.all(list.map(async (u, i) => {
    try { return { i, m: parseManifest(await fetchText(u, f, timeoutMs), platform, arch, portable) }; }
    catch (err) { return { i, err: err && err.name === 'AbortError' ? new Error('The update server did not answer in time.') : err }; }
  }));
  const good = got.filter((g) => g.m);
  let lastErr = (got.filter((g) => g.err).pop() || {}).err || null;
  if (good.length) {
    // Deterministic choice: highest version wins (never the first responder); a tie keeps the primary address.
    good.sort((x, y) => compareVersions(y.m.version, x.m.version) || x.i - y.i);
    const { i, m } = good[0];
    // Same release from two sources but a different installer hash: do not offer a download, flag it (possible tampering or a bad sync).
    const same = good.filter((g) => compareVersions(g.m.version, m.version) === 0 && g.m.asset && g.m.asset.sha256);
    const hashes = new Set(same.map((g) => g.m.asset.sha256));
    const conflict = hashes.size > 1;
    const newer = compareVersions(m.version, current) > 0 && (wantPre || !m.prerelease);
    const asset = conflict ? null : m.asset;
    return { ok: true, source: i === 0 ? 'primary' : 'fallback', sources: good.length, conflict, current, latest: m.version, tag: m.tag, prerelease: m.prerelease, newer, date: m.releaseDate, notes: m.notes, releasePage: m.releasePage, asset, portable,
      ...(conflict ? { warning: 'The two update servers disagree about this release (different installer checksums). Download is disabled until they match; use the release page.' } : {}) };
  }
  const msg = lastErr && lastErr.message ? lastErr.message : 'Could not check for updates.';
  return { ok: false, code: /fetch failed|ENOTFOUND|ECONN|network/i.test(msg) ? 'offline' : 'error', error: /fetch failed|ENOTFOUND|ECONN|network/i.test(msg) ? 'Could not reach the update server. Check your internet connection.' : msg };
}

/** Whether a background check should run now: switched on, and the last one is older than the interval. */
function shouldAutoCheck({ enabled, lastCheckAt, now = Date.now(), everyMs = CHECK_EVERY_MS }) {
  if (!enabled) return false;
  const last = Number(lastCheckAt) || 0;
  return !last || now - last >= everyMs || now < last;     // a clock set back also allows a check
}

module.exports = { SOFTWARE_ID, SOFTWARE_NAME, PRIMARY_URL, FALLBACK_URL, MAX_BYTES, CHECK_EVERY_MS, isSafeHttps, parseVersion, compareVersions, isPrerelease, selectAsset, isPortableInstall, parseManifest, addresses, check, shouldAutoCheck };
