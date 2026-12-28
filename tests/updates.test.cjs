'use strict';
// Moni Visual Pro Universal Update Notifier (schema v1): versions, fallback, platform/arch, safety, offline, throttle.
const assert = require('assert');
const U = require('../electron/updates.cjs');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const SHA = 'a'.repeat(64);
const asset = (o = {}) => ({ url: 'https://github.com/o/r/releases/download/v1.4.2/Setup.exe', fileName: 'Setup.exe', sizeBytes: 42000000, arch: 'x64', format: 'installer', sha256: SHA, checksumStatus: 'verified', ...o });
const manifest = (o = {}) => ({
  schemaVersion: 1, softwareId: 'imgsea', name: 'ImgSea', version: '1.4.2', tag: 'v1.4.2', prerelease: false, releaseDate: '2026-12-01T10:00:00Z', notes: 'Fixes <b>things</b>\r\nMore',
  releasePage: 'https://github.com/o/r/releases/tag/v1.4.2',
  platforms: {
    windows: { ...asset(), variants: { x64: asset(), arm64: asset({ arch: 'arm64', url: 'https://github.com/o/r/releases/download/v1.4.2/Setup-arm64.exe', fileName: 'Setup-arm64.exe', sizeBytes: 41000000, sha256: '', checksumStatus: 'unavailable' }) } },
    macos: { url: 'https://github.com/o/r/releases/download/v1.4.2/a.dmg', arch: 'x64', variants: { universal: { url: 'https://github.com/o/r/releases/download/v1.4.2/u.dmg', fileName: 'u.dmg' } } },
    linux: { url: 'https://github.com/o/r/releases/download/v1.4.2/a.AppImage', arch: 'unknown' },
  }, ...o,
});
const resp = (body, status = 200) => async () => ({ status, ok: status === 200, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
const routes = (map) => async (url) => { const r = map[url]; if (!r) throw new TypeError('fetch failed'); return r(url); };
const base = { current: '1.1.0', platform: 'win32', arch: 'x64' };

(async () => {
  await t('SemVer: newer, same, older, v prefix, pre-release rules', () => {
    const c = U.compareVersions;
    assert.strictEqual(c('1.4.2', '1.1.0'), 1); assert.strictEqual(c('v1.10.0', '1.9.9'), 1); assert.strictEqual(c('1.1.0', 'v1.1.0'), 0); assert.strictEqual(c('1.0.9', '1.1.0'), -1);
    assert.strictEqual(c('1.2.0', '1.2.0-beta.1'), 1); assert.strictEqual(c('1.2.0-beta.1', '1.2.0'), -1);
    assert.strictEqual(c('1.2.0-beta.2', '1.2.0-beta.10'), -1); assert.strictEqual(c('1.2.0-rc.1', '1.2.0-beta.9'), 1); assert.strictEqual(c('1.2.0-1', '1.2.0-alpha'), -1);
    assert.strictEqual(c('junk', '1.0.0'), 0);
  });
  await t('newer version found from the primary address', async () => {
    const r = await U.check({ ...base, fetchFn: routes({ [U.PRIMARY_URL]: resp(manifest()) }) });
    assert(r.ok && r.newer && r.source === 'primary' && r.latest === '1.4.2' && r.date === '2026-12-01');
    assert.strictEqual(r.notes, 'Fixes things\nMore');                                  // tags removed, line ends normalised
    assert.strictEqual(r.asset.fileName, 'Setup.exe'); assert.strictEqual(r.asset.checksumStatus, 'verified');
  });
  await t('same / older version is not an update', async () => {
    for (const cur of ['1.4.2', 'v1.4.2', '2.0.0']) assert.strictEqual((await U.check({ ...base, current: cur, fetchFn: routes({ [U.PRIMARY_URL]: resp(manifest()) }) })).newer, false);
  });
  await t('pre-releases are ignored unless opted in or already on one', async () => {
    const pre = manifest({ version: '1.5.0-beta.1', prerelease: true });
    const f = routes({ [U.PRIMARY_URL]: resp(pre) });
    assert.strictEqual((await U.check({ ...base, fetchFn: f })).newer, false);
    assert.strictEqual((await U.check({ ...base, includePre: true, fetchFn: f })).newer, true);
    assert.strictEqual((await U.check({ ...base, current: '1.4.0-beta.2', fetchFn: f })).newer, true);
  });
  await t('primary failure (error, 404, HTML, bad JSON, timeout) falls back to the Worker address', async () => {
    const ok = resp(manifest());
    for (const bad of [async () => { throw new TypeError('fetch failed'); }, resp('', 404), resp('<!doctype html><html></html>'), resp('{nope'), resp('x'.repeat(200000)), (url, o) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))))]) {
      const r = await U.check({ ...base, timeoutMs: 40, fetchFn: routes({ [U.PRIMARY_URL]: bad, [U.FALLBACK_URL]: ok }) });
      assert(r.ok && r.source === 'fallback' && r.newer, JSON.stringify(r).slice(0, 200));
    }
  });
  await t('a stale primary (older version) loses to a newer Worker copy', async () => {
    const stale = resp(manifest({ version: '1.0.0' })), fresh = resp(manifest({ version: '1.9.0' }));
    const r = await U.check({ ...base, fetchFn: routes({ [U.PRIMARY_URL]: stale, [U.FALLBACK_URL]: fresh }) });
    assert(r.ok && r.latest === '1.9.0' && r.source === 'fallback' && r.newer, JSON.stringify(r).slice(0, 200));
    const same = await U.check({ ...base, fetchFn: routes({ [U.PRIMARY_URL]: fresh, [U.FALLBACK_URL]: fresh }) });
    assert(same.ok && same.source === 'primary', 'a tie keeps the primary');
  });
  await t('same version with different installer hashes is flagged and the direct download is withheld', async () => {
    const a = (h) => resp(manifest({ platforms: { windows: { url: 'https://github.com/x/y/releases/download/v1/a.exe', sha256: h, arch: 'x64' } } }));
    const r = await U.check({ ...base, platform: 'win32', arch: 'x64', fetchFn: routes({ [U.PRIMARY_URL]: a('a'.repeat(64)), [U.FALLBACK_URL]: a('b'.repeat(64)) }) });
    assert(r.ok && r.conflict === true && r.asset === null && /disagree/.test(r.warning), JSON.stringify(r).slice(0, 300));
    const ok2 = await U.check({ ...base, platform: 'win32', arch: 'x64', fetchFn: routes({ [U.PRIMARY_URL]: a('a'.repeat(64)), [U.FALLBACK_URL]: a('a'.repeat(64)) }) });
    assert(ok2.ok && !ok2.conflict && ok2.asset && ok2.asset.sha256 === 'a'.repeat(64));
  });
  await t('a withdrawn software (0.0.0 tombstone) never offers an update', async () => {
    const r = await U.check({ ...base, fetchFn: routes({ [U.PRIMARY_URL]: resp({ schemaVersion: 1, softwareId: 'imgsea', version: '0.0.0', withdrawn: true }), [U.FALLBACK_URL]: resp({ schemaVersion: 1, softwareId: 'imgsea', version: '0.0.0', withdrawn: true }) }) });
    assert(r.ok && r.newer === false);
  });
  await t('an own address replaces the primary, the Worker stays the fallback; the standard one is the default', async () => {
    assert.deepStrictEqual(U.addresses(''), [U.PRIMARY_URL, U.FALLBACK_URL]);
    assert.deepStrictEqual(U.addresses('https://my.example.com/x.json'), ['https://my.example.com/x.json', U.FALLBACK_URL]);
    assert.deepStrictEqual(U.addresses('http://nope'), [U.PRIMARY_URL, U.FALLBACK_URL]);
  });
  await t('both addresses failing gives one plain error, never a throw; offline is named', async () => {
    const r = await U.check({ ...base, fetchFn: routes({}) }); assert(!r.ok && r.code === 'offline' && /internet/.test(r.error));
    const r2 = await U.check({ ...base, fetchFn: routes({ [U.PRIMARY_URL]: resp('', 500), [U.FALLBACK_URL]: resp('', 503) }) }); assert(!r2.ok && /503/.test(r2.error));
  });
  await t('platform and architecture: variants[arch], universal, main entry, else release page', () => {
    const s = U.selectAsset;
    assert.strictEqual(s(manifest().platforms.windows, 'x64').fileName, 'Setup.exe');
    assert.strictEqual(s(manifest().platforms.windows, 'arm64').fileName, 'Setup-arm64.exe');
    assert.strictEqual(s(manifest().platforms.windows, 'aarch64').fileName, 'Setup-arm64.exe');            // aarch64 = arm64
    assert.strictEqual(s(manifest().platforms.windows, 'amd64').arch, 'x64');                                  // amd64 = x64
    assert.strictEqual(s(manifest().platforms.macos, 'arm64').fileName, 'u.dmg');                              // universal
    assert.strictEqual(s(manifest().platforms.macos, 'x64').fileName, 'u.dmg');
    assert.strictEqual(s(manifest().platforms.linux, 'arm64').fileName, 'a.AppImage');                         // unknown arch matches anything
    assert.strictEqual(s({ ...asset(), arch: 'x64' }, 'arm64'), null);                                         // wrong arch, nothing else: release page
    assert.strictEqual(s({ ...asset(), arch: 'x64' }, 'ia32'), null); assert.strictEqual(s(undefined, 'x64'), null);
    const p = U.parseManifest(manifest(), 'darwin', 'arm64'); assert.strictEqual(p.asset.fileName, 'u.dmg');
    assert.strictEqual(U.parseManifest(manifest(), 'freebsd', 'x64').asset, null);
  });
  await t('checksum badge data: only a real SHA-256 is kept, status falls back safely', () => {
    const a = U.selectAsset({ url: 'https://x.example.com/a.exe', sha256: 'zz', checksumStatus: 'verified' }, 'x64');
    assert.strictEqual(a.sha256, ''); assert.strictEqual(a.checksumStatus, 'unavailable');
    assert.strictEqual(U.selectAsset({ url: 'https://x.example.com/a.exe', sha256: SHA.toUpperCase() }, 'x64').checksumStatus, 'manual');
    assert.strictEqual(U.selectAsset({ url: 'https://x.example.com/a.exe', sha256: SHA, checksumStatus: 'weird' }, 'x64').sha256, SHA);
  });
  await t('unsafe links are rejected: http, javascript, file, data, user:pass@, IP addresses, single-label hosts', () => {
    for (const bad of ['http://a.example.com/x', 'javascript:alert(1)', 'file:///c:/x', 'data:text/html,x', 'https://user:pw@a.example.com/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://2130706433/x', 'https://localhost/x', '', 'not a url']) assert.strictEqual(U.isSafeHttps(bad), false, bad);
    assert.strictEqual(U.isSafeHttps('https://github.com/o/r/releases/download/v1/x.exe'), true);
    const m = U.parseManifest(manifest({ releasePage: 'javascript:alert(1)', platforms: { windows: asset({ url: 'http://x.example.com/a.exe' }) } }), 'win32', 'x64');
    assert.strictEqual(m.releasePage, ''); assert.strictEqual(m.asset, null);
  });
  await t('a bad own address is refused before anything is fetched', async () => {
    let called = false;
    const r = await U.check({ ...base, url: 'http://insecure.example.com/x.json', fetchFn: async () => { called = true; throw new Error('no'); } });
    assert(!r.ok && r.code === 'bad-url' && !called);
  });
  await t('invalid files: HTML, bad JSON, wrong shape, no version, another program, newer schema, oversize', () => {
    const bad = (x, re) => assert.throws(() => U.parseManifest(x, 'win32', 'x64'), re);
    bad('<html></html>', /web page/); bad('{nope', /valid JSON/); bad([], /shape/); bad({ version: 'x' }, /version/);
    bad(manifest({ softwareId: 'other-app' }), /another program/); bad(manifest({ schemaVersion: 2 }), /newer format/);
    assert(U.MAX_BYTES === 128 * 1024);
  });
  await t('legacy manifests (date, page, downloads.win/mac/linux, notes array) still work', () => {
    const m = U.parseManifest({ version: '1.2.0', date: '2026-12-20', notes: ['One', 'Two'], downloads: { win: 'https://github.com/o/r/a.exe', mac: 'http://bad' }, page: 'https://example.com/p' }, 'win32', 'x64');
    assert.deepStrictEqual([m.version, m.releaseDate, m.notes, m.releasePage, m.asset.url], ['1.2.0', '2026-12-20', 'One\nTwo', 'https://example.com/p', 'https://github.com/o/r/a.exe']);
    assert.strictEqual(U.parseManifest({ version: '1.2.0', downloads: { mac: 'http://bad' } }, 'darwin', 'arm64').asset, null);
  });
  await t('start-up throttle: off, first run, inside 1 h, after 1 h, clock set back', () => {
    const H = 3600e3, now = 1e12, s = U.shouldAutoCheck;
    assert.strictEqual(s({ enabled: false, lastCheckAt: 0, now }), false);
    assert.strictEqual(s({ enabled: true, lastCheckAt: 0, now }), true);
    assert.strictEqual(s({ enabled: true, lastCheckAt: now - 0.5 * H, now }), false);
    assert.strictEqual(s({ enabled: true, lastCheckAt: now - 1.5 * H, now }), true);
    assert.strictEqual(s({ enabled: true, lastCheckAt: now + H, now }), true);
  });
  await t('portable copy: detected from the folder, and updated with the portable file, never the Setup', async () => {
    const P = 'https://github.com/o/r/releases/download/v1.4.2/';
    const m = manifest();
    m.platforms.windows.portable = { x64: asset({ url: P + 'ImgSea-Windows-x64-Portable-v1.4.2.zip', fileName: 'ImgSea-Windows-x64-Portable-v1.4.2.zip', format: 'portable_zip' }) };
    m.platforms.linux = { url: P + 'ImgSea-Linux-x86_64-v1.4.2.AppImage', arch: 'x64', format: 'package', portable: { x64: asset({ url: P + 'ImgSea-Linux-x64-v1.4.2.tar.gz', fileName: 'ImgSea-Linux-x64-v1.4.2.tar.gz', format: 'archive' }) } };
    const f = routes({ [U.PRIMARY_URL]: resp(m), [U.FALLBACK_URL]: resp(m) });
    const inst = await U.check({ ...base, fetchFn: f });
    assert.strictEqual(inst.asset.fileName, 'Setup.exe'); assert.strictEqual(inst.portable, false);
    const port = await U.check({ ...base, portable: true, fetchFn: f });
    assert.strictEqual(port.asset.fileName, 'ImgSea-Windows-x64-Portable-v1.4.2.zip'); assert.strictEqual(port.portable, true); assert.strictEqual(port.newer, true);
    const lin = await U.check({ ...base, platform: 'linux', portable: true, fetchFn: f });
    assert.strictEqual(lin.asset.fileName, 'ImgSea-Linux-x64-v1.4.2.tar.gz');
    const linApp = await U.check({ ...base, platform: 'linux', portable: false, fetchFn: f });
    assert.ok(/AppImage$/.test(linApp.asset.fileName || linApp.asset.url));
    // no portable file published: no direct file at all (release page), and certainly not the Setup
    const m2 = manifest(); const f2 = routes({ [U.PRIMARY_URL]: resp(m2), [U.FALLBACK_URL]: resp(m2) });
    const none = await U.check({ ...base, portable: true, fetchFn: f2 });
    assert.strictEqual(none.asset, null); assert.ok(none.releasePage);
    // a portable zip is never offered to the in-app installer
    const { shouldAutoDownload } = require('../electron/updateInstaller.cjs');
    assert.strictEqual(shouldAutoDownload(port, {}, false), false);
  });
  await t('isPortableInstall: Setup folder, unzipped folder, AppImage, tar.gz, mac, dev, unreadable folder', () => {
    const w = (names) => ({ platform: 'win32', execPath: 'C:\\Users\\a\\AppData\\Local\\Programs\\ImgSea\\ImgSea.exe', readdir: () => names });
    assert.strictEqual(U.isPortableInstall(w(['ImgSea.exe', 'Uninstall ImgSea.exe', 'resources'])), false);
    assert.strictEqual(U.isPortableInstall(w(['ImgSea.exe', 'resources', 'locales'])), true);
    assert.strictEqual(U.isPortableInstall({ ...w(['ImgSea.exe', 'Uninstall ImgSea.exe']), env: { PORTABLE_EXECUTABLE_DIR: 'D:\\x' } }), true);
    assert.strictEqual(U.isPortableInstall({ ...w([]), readdir: () => { throw new Error('denied'); } }), false);
    assert.strictEqual(U.isPortableInstall({ ...w(['ImgSea.exe']), isPackaged: false }), false);
    assert.strictEqual(U.isPortableInstall({ platform: 'linux', env: { APPIMAGE: '/home/a/ImgSea.AppImage' } }), false);
    assert.strictEqual(U.isPortableInstall({ platform: 'linux', env: {} }), true);
    assert.strictEqual(U.isPortableInstall({ platform: 'darwin', env: {} }), false);
  });
  await t('the standard addresses are the ones in the brief', () => {
    assert.strictEqual(U.PRIMARY_URL, 'https://monivisualpro.web.app/updates/imgsea/latest.json');
    assert.strictEqual(U.FALLBACK_URL, 'https://moni-r2-worker.tahsinirshad7370.workers.dev/updates/imgsea/latest.json');
  });
  console.log(`${n} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
