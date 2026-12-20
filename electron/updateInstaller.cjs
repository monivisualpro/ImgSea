'use strict';
/**
 * electron/updateInstaller.cjs: download an update installer inside the app, check its SHA-256, and (only when the person
 * clicks "Install and restart") hand it to the operating system. Runs in the main process only.
 *
 * Safety rules (each one is covered by tests/updateinstaller.test.cjs):
 *  - https only, and only these hosts: GitHub release downloads, the owner's site and the owner's Worker;
 *  - a real SHA-256 (64 hex characters) from the approved manifest is REQUIRED; without one the app only opens the release page;
 *  - the file name is reduced to a safe name and must have the extension that fits this operating system;
 *  - the file goes to the system temp folder (never the install folder) and is re-hashed right before it is started;
 *  - nothing from latest.json is ever executed as a command: only the downloaded, verified installer file is started;
 *  - one download at a time; cancel stops it; a partial file is resumed or removed.
 */
const path = require('path');

const ALLOWED_HOSTS = [
  /^github\.com$/i, /^objects\.githubusercontent\.com$/i, /^release-assets\.githubusercontent\.com$/i,
  /^monivisualpro\.(web\.app|firebaseapp\.com)$/i, /^moni-r2-worker\.tahsinirshad7370\.workers\.dev$/i,
];
const EXT = { win32: ['.exe'], darwin: ['.dmg'], linux: ['.appimage'] };
const SHA = /^[a-f0-9]{64}$/i;

function checkAsset(asset, platform) {
  if (!asset || typeof asset !== 'object') return { ok: false, error: 'No installer is listed for this computer.' };
  let u; try { u = new URL(String(asset.url)); } catch { return { ok: false, error: 'The download address is not valid.' }; }
  if (u.protocol !== 'https:' || u.username || u.password) return { ok: false, error: 'Only plain https download addresses are allowed.' };
  if (!ALLOWED_HOSTS.some((re) => re.test(u.hostname))) return { ok: false, error: `Downloads from ${u.hostname} are not allowed.` };
  if (!SHA.test(String(asset.sha256 || ''))) return { ok: false, error: 'This update has no published checksum, so it is not installed automatically. Use the release page instead.', code: 'no-checksum' };
  const raw = decodeURIComponent(u.pathname.split('/').pop() || '') || String(asset.fileName || '');
  const base = path.basename(String(asset.fileName || raw)).replace(/[^\w.\- ()]/g, '_').replace(/^\.+/, '').slice(0, 120);
  const exts = EXT[platform];
  if (!exts) return { ok: false, error: 'Automatic install is not supported on this system.' };
  if (!base || !exts.includes(path.extname(base).toLowerCase())) return { ok: false, error: `The installer must be a ${exts.join(' / ')} file.` };
  return { ok: true, url: u.toString(), fileName: base, sha256: String(asset.sha256).toLowerCase(), size: Number(asset.sizeBytes) > 0 ? Number(asset.sizeBytes) : 0 };
}

function createInstaller(deps) {
  const { tempRoot, platform = process.platform, downloadFile, sha256File, fsp, spawn, shell, quit, emit = () => {}, env = process.env } = deps;
  let st = { state: 'idle' };
  let ctrl = null;
  const set = (patch) => { st = { ...st, ...patch }; emit({ ...st }); };

  async function start(asset, version) {
    if (st.state === 'downloading' || st.state === 'verifying') return { ok: true, ...st };   // no duplicate downloads
    const v = String(version || '').replace(/[^\w.\-]/g, '_').slice(0, 40);
    const c = checkAsset(asset, platform);
    if (!c.ok || !v) { st = { state: 'error', error: c.ok ? 'No version given.' : c.error, code: c.code }; emit({ ...st }); return { ok: false, error: st.error, code: st.code }; }
    const dir = path.join(tempRoot, 'imgsea-update', v);
    const dest = path.join(dir, c.fileName);
    await fsp.mkdir(dir, { recursive: true });
    ctrl = new AbortController();
    st = { state: 'downloading', percent: 0, downloaded: 0, total: c.size, speed: 0, file: dest, version: v };
    emit({ ...st });
    let last = Date.now(), lastBytes = 0, got = 0;
    (async () => {
      try {
        await downloadFile({ url: c.url, dest, size: c.size || undefined, sha256: c.sha256, name: c.fileName }, {
          signal: ctrl.signal,
          onProgress: (p) => { if (p && p.total) st.total = p.total; },
          onBytes: (n) => {
            got += n; const now = Date.now();
            if (now - last >= 250) { const speed = ((got - lastBytes) * 1000) / (now - last); last = now; lastBytes = got; set({ downloaded: got, speed, percent: st.total ? Math.min(99, Math.round((got / st.total) * 100)) : 0 }); }
          },
        });
        set({ state: 'verifying', percent: 100 });
        const actual = await sha256File(dest, ctrl.signal);
        if (String(actual).toLowerCase() !== c.sha256) {
          await fsp.rm(dest, { force: true }).catch(() => {});
          set({ state: 'error', error: 'The downloaded file does not match the published checksum, so it was deleted and will not be installed.', code: 'hash-mismatch' });
          return;
        }
        set({ state: 'ready', percent: 100, verified: true, sha256: c.sha256 });
      } catch (err) {
        if (ctrl && ctrl.signal.aborted) set({ state: 'cancelled', error: '' });
        else set({ state: 'error', error: err && err.message ? err.message : 'The download failed.', code: 'download' });
      }
    })();
    return { ok: true, state: 'downloading' };
  }
  function cancel() { if (ctrl && (st.state === 'downloading' || st.state === 'verifying')) { ctrl.abort(); return { ok: true }; } return { ok: false }; }

  /** Starts the installer for this operating system, then quits the app. Only from the "ready" state, after hashing the file again. */
  async function install() {
    if (st.state !== 'ready' || !st.file || !st.sha256) return { ok: false, error: 'No verified update is ready.' };
    const actual = await sha256File(st.file);
    if (String(actual).toLowerCase() !== st.sha256) { set({ state: 'error', error: 'The file changed after it was checked, so it was not started.', code: 'hash-mismatch' }); return { ok: false, error: st.error }; }
    if (platform === 'win32') {
      const child = spawn(st.file, [], { detached: true, stdio: 'ignore' }); child.unref();            // the setup program asks to close the app itself
    } else if (platform === 'darwin') {
      const err = await shell.openPath(st.file);                                                         // mounts the disk image; the person drags the app over the old one
      if (err) return { ok: false, error: err };
    } else {
      let target = st.file;
      if (env.APPIMAGE) {                                                                                // replace the running AppImage in place, atomically
        const next = `${env.APPIMAGE}.new`;
        await fsp.copyFile(st.file, next); await fsp.chmod(next, 0o755); await fsp.rename(next, env.APPIMAGE); target = env.APPIMAGE;
      } else await fsp.chmod(st.file, 0o755);
      const child = spawn(target, [], { detached: true, stdio: 'ignore' }); child.unref();
    }
    set({ state: 'installing' });
    setTimeout(() => quit(), 300);                                                                       // graceful quit: the app's normal close handlers run (autosave, stop engines)
    return { ok: true };
  }
  return { start, cancel, install, status: () => ({ ...st }), reset: () => { if (!['downloading', 'verifying'].includes(st.state)) st = { state: 'idle' }; } };
}

module.exports = { createInstaller, checkAsset, ALLOWED_HOSTS };
