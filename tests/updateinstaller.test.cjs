'use strict';
const assert = require('assert'); const os = require('os'); const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const { createInstaller, checkAsset } = require('../electron/updateInstaller.cjs');
const H = (b) => crypto.createHash('sha256').update(b).digest('hex');
const DATA = Buffer.from('installer bytes'); const SHA = H(DATA);
const good = (o = {}) => ({ url: 'https://github.com/monivisualpro/ImgSea/releases/download/v1.0.1/ImgSea-Setup.exe', fileName: 'ImgSea-Setup.exe', sizeBytes: DATA.length, sha256: SHA, ...o });
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'upd-'));
const mk = (o = {}) => {
  const log = { spawn: [], quit: 0, open: [], events: [] };
  const inst = createInstaller({ tempRoot: tmp(), platform: o.platform || 'win32', fsp: fs.promises,
    sha256File: async (f) => H(fs.readFileSync(f)),
    downloadFile: o.downloadFile || (async (job, ctx) => { fs.mkdirSync(path.dirname(job.dest), { recursive: true }); fs.writeFileSync(job.dest, o.bytes || DATA); ctx.onBytes(DATA.length, {}); }),
    spawn: (...a) => { log.spawn.push(a); return { unref() {} }; }, shell: { openPath: async (p) => { log.open.push(p); return ''; } }, quit: () => { log.quit++; }, emit: (e) => log.events.push(e), env: o.env || {} });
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
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
