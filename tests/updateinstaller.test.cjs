'use strict';
const assert = require('assert'); const os = require('os'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { createInstaller, checkAsset, shouldAutoDownload } = require('../electron/updateInstaller.cjs');
const H = (b) => crypto.createHash('sha256').update(b).digest('hex');
const DATA = Buffer.from('installer bytes'); const SHA = H(DATA);
const good = (o = {}) => ({ url: 'https://github.com/monivisualpro/ImgSea/releases/download/v1.0.1/ImgSea-Setup.exe', fileName: 'ImgSea-Setup.exe', sizeBytes: DATA.length, sha256: SHA, ...o });
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'upd-'));
const mk = (o = {}) => {
  const sleeps = [];
  const log = { spawn: [], quit: 0, open: [], events: [] };
  const inst = createInstaller({ tempRoot: tmp(), platform: o.platform || 'win32', fsp: fs.promises,
    sha256File: async (f) => H(fs.readFileSync(f)),
    downloadFile: o.downloadFile || (async (job, ctx) => { fs.mkdirSync(path.dirname(job.dest), { recursive: true }); fs.writeFileSync(job.dest, o.bytes || DATA); ctx.onBytes(DATA.length, {}); }),
    spawn: (...a) => { log.spawn.push(a); return { unref() {} }; }, shell: { openPath: async (p) => { log.open.push(p); return ''; } }, quit: () => { log.quit++; }, emit: (e) => log.events.push(e), env: o.env || {}, retryDelays: o.retryDelays || [5000, 20000], sleep: async (ms) => { sleeps.push(ms); } });
  log.sleeps = sleeps;
  return { inst, log };
};
const settle = async (inst, want) => { for (let i = 0; i < 100; i++) { if (want.includes(inst.status().state)) return inst.status(); await new Promise((r) => setTimeout(r, 10)); } throw new Error('stuck in ' + inst.status().state); };
(async () => {
  await t('asset checks: https, allowed host, checksum required, safe name, right extension', () => {
    assert(checkAsset(good(), 'win32').ok);
    assert(!checkAsset(good({ url: 'http://github.com/a/b.exe' }), 'win32').ok);
    assert(!checkAsset(good({ url: 'https://evil.example/ImgSea-Setup.exe' }), 'win32').ok);
    assert(!checkAsset(good({ url: 'https://user:pw@github.com/a/ImgSea-Setup.exe' }), 'win32').ok);
    assert.strictEqual(checkAsset(good({ sha256: '' }), 'win32').code, 'no-checksum');
    assert(!checkAsset(good({ url: 'https://github.com/a/b/c.dmg', fileName: 'c.dmg' }), 'win32').ok);
    assert(checkAsset(good({ url: 'https://github.com/a/b/c.dmg', fileName: 'c.dmg' }), 'darwin').ok);
    assert.strictEqual(checkAsset(good({ fileName: '../../x/ImgSea Setup?.exe' }), 'win32').fileName, 'ImgSea Setup_.exe');   // path parts and odd characters removed
  });
  await t('download, verify, install on Windows: starts the verified file, then quits gracefully', async () => {
    const { inst, log } = mk(); await inst.start(good(), '1.0.1');
    const s = await settle(inst, ['ready', 'error']); assert.strictEqual(s.state, 'ready'); assert(s.verified && s.file.includes('imgsea-update'));
    assert.deepStrictEqual((await inst.install()).ok, true); assert.strictEqual(log.spawn[0][0], s.file); assert(log.spawn[0][2].detached);
    await new Promise((r) => setTimeout(r, 400)); assert.strictEqual(log.quit, 1);
  });
  await t('a wrong checksum deletes the file and never starts it', async () => {
    const { inst, log } = mk({ bytes: Buffer.from('tampered') }); await inst.start(good(), '1.0.1');
    const s = await settle(inst, ['ready', 'error']); assert.strictEqual(s.state, 'error'); assert.strictEqual(s.code, 'hash-mismatch');
    assert(!fs.existsSync(s.file)); assert.strictEqual((await inst.install()).ok, false); assert.strictEqual(log.spawn.length, 0);
  });
  await t('a file changed after verification is refused at install time', async () => {
    const { inst, log } = mk(); await inst.start(good(), '1.0.1'); const s = await settle(inst, ['ready']);
    fs.writeFileSync(s.file, 'swapped'); const r = await inst.install(); assert.strictEqual(r.ok, false); assert.strictEqual(log.spawn.length, 0);
  });
  await t('no duplicate downloads; cancel works; a failure is reported', async () => {
    let calls = 0; const slow = async (job, ctx) => { calls++; await new Promise((res, rej) => { ctx.signal.addEventListener('abort', () => rej(new Error('aborted'))); }); };
    const a = mk({ downloadFile: slow }); await a.inst.start(good(), '1.0.1'); await a.inst.start(good(), '1.0.1'); assert.strictEqual(calls, 1);
    assert.strictEqual(a.inst.cancel().ok, true); assert.strictEqual((await settle(a.inst, ['cancelled'])).state, 'cancelled');
    const b = mk({ downloadFile: async () => { throw new Error('Cannot reach github.com'); } }); await b.inst.start(good(), '1.0.1');
    assert.match((await settle(b.inst, ['error'])).error, /Cannot reach/);
  });
  await t('macOS opens the disk image; Linux replaces the running AppImage; unsupported or unsafe input never reaches the shell', async () => {
    const m = mk({ platform: 'darwin' }); await m.inst.start(good({ url: 'https://github.com/a/b/c.dmg', fileName: 'c.dmg' }), '1.0.1'); await settle(m.inst, ['ready']);
    await m.inst.install(); assert.strictEqual(m.log.open.length, 1); assert.strictEqual(m.log.spawn.length, 0);
    const dir = tmp(); const app = path.join(dir, 'ImgSea.AppImage'); fs.writeFileSync(app, 'old');
    const l = mk({ platform: 'linux', env: { APPIMAGE: app } }); await l.inst.start(good({ url: 'https://github.com/a/b/c.AppImage', fileName: 'c.AppImage' }), '1.0.1'); await settle(l.inst, ['ready']);
    await l.inst.install(); assert.strictEqual(fs.readFileSync(app).toString(), 'installer bytes'); assert.strictEqual(l.log.spawn[0][0], app);
    const bad = mk(); const r = await bad.inst.start(good({ url: 'https://evil.example/x.exe' }), '1.0.1'); assert.strictEqual(r.ok, false); assert.strictEqual(bad.log.spawn.length, 0);
  });
  const r0 = { ok: true, newer: true, conflict: false, asset: { sha256: SHA } };
  await t('auto-download rules: on by default, off by setting, never with a conflict, no checksum, skipped or not-newer releases', () => {
    assert.strictEqual(shouldAutoDownload(r0, { autoDownloadUpdates: true }, false), true);
    assert.strictEqual(shouldAutoDownload(r0, {}, false), true);                                         // default ON when the key is missing
    assert.strictEqual(shouldAutoDownload(r0, { autoDownloadUpdates: false }, false), false);            // setting OFF
    assert.strictEqual(shouldAutoDownload({ ...r0, conflict: true }, {}, false), false);
    assert.strictEqual(shouldAutoDownload({ ...r0, asset: { sha256: '' } }, {}, false), false);
    assert.strictEqual(shouldAutoDownload({ ...r0, asset: null }, {}, false), false);
    assert.strictEqual(shouldAutoDownload({ ...r0, newer: false }, {}, false), false);
    assert.strictEqual(shouldAutoDownload(r0, {}, true), false);                                         // "Skip this version"
    assert.strictEqual(shouldAutoDownload({ ok: false }, {}, false), false);
  });
  await t('an automatic download ends in "ready" without starting or quitting anything', async () => {
    const { inst, log } = mk(); await inst.start(good(), '1.0.1', { auto: true }); const s = await settle(inst, ['ready', 'error']);
    assert.strictEqual(s.state, 'ready'); assert(s.auto && s.verified); assert.strictEqual(log.spawn.length, 0); assert.strictEqual(log.quit, 0);
    await new Promise((r) => setTimeout(r, 400)); assert.strictEqual(log.quit, 0, 'never closes the app by itself');
    assert.strictEqual(log.events.filter((e) => e.state === 'ready').length >= 1, true);
  });
  await t('a network failure is retried with growing waits, then succeeds; a manual download does not retry', async () => {
    let tries = 0; const flaky = async (job, ctx) => { tries++; if (tries < 3) throw new Error('read ECONNRESET'); fs.mkdirSync(path.dirname(job.dest), { recursive: true }); fs.writeFileSync(job.dest, DATA); ctx.onBytes(DATA.length, {}); };
    const a = mk({ downloadFile: flaky }); await a.inst.start(good(), '1.0.1', { auto: true });
    assert.strictEqual((await settle(a.inst, ['ready', 'error'])).state, 'ready'); assert.strictEqual(tries, 3); assert.deepStrictEqual(a.log.sleeps, [5000, 20000]);
    assert(a.log.events.some((e) => e.state === 'retrying' && e.retryIn === 5));
    tries = 0; const m = mk({ downloadFile: flaky }); await m.inst.start(good(), '1.0.1'); assert.strictEqual((await settle(m.inst, ['ready', 'error'])).state, 'error'); assert.strictEqual(tries, 1);
  });
  await t('retries stop after the last wait, and a checksum mismatch is never retried', async () => {
    let tries = 0; const dead = async () => { tries++; throw new Error('getaddrinfo ENOTFOUND'); };
    const a = mk({ downloadFile: dead, retryDelays: [1, 1] }); await a.inst.start(good(), '1.0.1', { auto: true });
    assert.strictEqual((await settle(a.inst, ['error'])).state, 'error'); assert.strictEqual(tries, 3);
    let t2 = 0; const bad = mk({ bytes: Buffer.from('tampered'), downloadFile: async (job, ctx) => { t2++; fs.mkdirSync(path.dirname(job.dest), { recursive: true }); fs.writeFileSync(job.dest, 'tampered'); } });
    await bad.inst.start(good(), '1.0.1', { auto: true }); const s = await settle(bad.inst, ['ready', 'error']); assert.strictEqual(s.code, 'hash-mismatch'); assert.strictEqual(t2, 1);
    assert.strictEqual((await bad.inst.install()).ok, false); assert.strictEqual(bad.log.spawn.length, 0);
  });
  await t('cancelling an automatic download stops it, and it is not restarted automatically for that version', async () => {
    let calls = 0; const slow = async (job, ctx) => { calls++; await new Promise((res, rej) => ctx.signal.addEventListener('abort', () => rej(new Error('aborted')))); };
    const a = mk({ downloadFile: slow }); await a.inst.start(good(), '1.0.1', { auto: true }); assert.strictEqual(a.inst.cancel().ok, true);
    assert.strictEqual((await settle(a.inst, ['cancelled'])).state, 'cancelled');
    const again = await a.inst.start(good(), '1.0.1', { auto: true }); assert.strictEqual(again.ok, false); assert.strictEqual(calls, 1);
    await a.inst.start(good(), '1.0.1');   // the person can still start it by hand
    assert.strictEqual(a.inst.status().state, 'downloading'); a.inst.cancel();
  });
  await t('never two downloads at once, and a finished matching file is reused (postponing "Later" keeps it ready)', async () => {
    let calls = 0; const slow = async (job, ctx) => { calls++; await new Promise((res) => setTimeout(res, 60)); fs.mkdirSync(path.dirname(job.dest), { recursive: true }); fs.writeFileSync(job.dest, DATA); ctx.onBytes(DATA.length, {}); };
    const a = mk({ downloadFile: slow }); await a.inst.start(good(), '1.0.1', { auto: true }); await a.inst.start(good(), '1.0.1', { auto: true }); await a.inst.start(good(), '1.0.1');
    await settle(a.inst, ['ready']); assert.strictEqual(calls, 1);
    const dir = tmp(); const sub = path.join(dir, 'imgsea-update', '1.0.1'); fs.mkdirSync(sub, { recursive: true }); fs.writeFileSync(path.join(sub, 'ImgSea-Setup.exe'), DATA);
    let c2 = 0; const inst2 = createInstaller({ tempRoot: dir, platform: 'win32', fsp: fs.promises, sha256File: async (f) => H(fs.readFileSync(f)), downloadFile: async () => { c2++; }, spawn() { throw new Error('no'); }, shell: {}, quit() { throw new Error('no'); } });
    await inst2.start(good(), '1.0.1', { auto: true }); assert.strictEqual((await settle(inst2, ['ready'])).state, 'ready'); assert.strictEqual(c2, 0, 'no second download');
  });
  await t('the setting exists, is ON by default and only accepts true/false', () => {
    const { DEFAULTS, Config } = require('../electron/config.cjs');
    assert.strictEqual(DEFAULTS.autoDownloadUpdates, true);
    const c = new Config(path.join(tmp(), 'config.json')); assert.strictEqual(c.get().autoDownloadUpdates, true);
    c.patch({ autoDownloadUpdates: false }); assert.strictEqual(c.get().autoDownloadUpdates, false);
    c.patch({ autoDownloadUpdates: 'no' }); assert.strictEqual(c.get().autoDownloadUpdates, false);   // junk is ignored
  });
  await t('the hourly re-check does not restart a finished download', async () => {
    let calls = 0;
    const { inst } = mk({ downloadFile: async (job, ctx) => { calls++; fs.mkdirSync(path.dirname(job.dest), { recursive: true }); fs.writeFileSync(job.dest, DATA); ctx.onBytes(DATA.length, {}); } });
    await inst.start(good(), '1.0.1', { auto: true }); await settle(inst, ['ready']);
    const again = await inst.start(good(), '1.0.1', { auto: true });
    assert.strictEqual(again.ok, true); assert.strictEqual(inst.status().state, 'ready'); assert.strictEqual(calls, 1);
  });
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
