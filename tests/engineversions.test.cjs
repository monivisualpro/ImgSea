const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const EV = require('../electron/engineVersions.cjs');
const WS = require('../electron/workspace.cjs');
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ev-')); let n = 0;
  const t = async (name, f) => { await f(); n++; console.log('ok', name); };
  const o = { root, statePath: path.join(root, 'engine.json'), exe: 'sd-server' };
  const mk = (name, withExe = true) => { const d = path.join(root, 'bin', name); fs.mkdirSync(d, { recursive: true }); if (withExe) fs.writeFileSync(path.join(d, 'sd-server'), 'x'); return d; };
  const a = mk('cuda12-master-1'), b = mk('vulkan-master-2'), c = mk('cpu-master-3'), broken = mk('cpu-master-0', false);
  fs.writeFileSync(o.statePath, JSON.stringify({ tag: 'master-2', variant: 'vulkan', dir: b }));
  await t('lists builds with variant and tag, the active one first', async () => { const l = await EV.list(o); assert.equal(l.length, 4); assert.equal(l[0].dir, b); assert.equal(l[0].active, true); assert.equal(l.find((x) => x.dir === a).tag, 'master-1'); assert.equal(l.find((x) => x.dir === broken).usable, false); });
  await t('switching writes the state file (rollback needs no download)', async () => { const r = await EV.activate(o, a); assert.ok(r.ok); const st = JSON.parse(fs.readFileSync(o.statePath)); assert.equal(st.dir, a); assert.equal(st.variant, 'cuda12'); assert.equal(st.tag, 'master-1'); });
  await t('an incomplete build or a foreign folder cannot be activated', async () => { assert.equal((await EV.activate(o, broken)).ok, false); assert.equal((await EV.activate(o, os.tmpdir())).ok, false); });
  await t('the active build cannot be removed, others can', async () => { assert.equal((await EV.removeVersion(o, a)).ok, false); assert.ok((await EV.removeVersion(o, broken)).ok); assert.ok(!fs.existsSync(broken)); });
  await t('prune keeps the active build plus one other', async () => { await EV.prune(o); const l = await EV.list(o); assert.equal(l.length, 2); assert.ok(l.some((x) => x.active)); });
  // workspace
  const cfg = (x) => ({ modelsPath: '', outputsPath: '', chatSessionsPath: '', workspacePath: '', ...x });
  const env = { userData: path.join(root, 'ud'), pictures: path.join(root, 'pic') };
  await t('without a workspace the old defaults apply', async () => { const r = WS.resolve(cfg({}), env); assert.equal(WS.pathOf(r, 'models'), path.join(env.userData, 'models')); assert.ok(r.every((x) => x.from === 'default')); });
  await t('a workspace folder holds everything', async () => { const w = path.join(root, 'W'); const r = WS.resolve(cfg({ workspacePath: w }), env); assert.equal(WS.pathOf(r, 'models'), path.join(w, 'models')); assert.equal(WS.pathOf(r, 'outputs'), path.join(w, 'Output')); assert.equal(WS.pathOf(r, 'engine'), path.join(w, 'runtime', 'engine')); });
  await t('a folder set one by one still wins', async () => { const r = WS.resolve(cfg({ workspacePath: path.join(root, 'W'), modelsPath: 'D:\\big' }), env); assert.equal(WS.pathOf(r, 'models'), 'D:\\big'); assert.equal(r.find((x) => x.key === 'models').from, 'setting'); assert.equal(r.find((x) => x.key === 'outputs').from, 'workspace'); });
  await t('check refuses a relative path and accepts a writable folder', async () => { assert.ok(await WS.check('relative/x')); assert.equal(await WS.check(path.join(root, 'newws')), ''); });
  await t('copy plan lists only folders that have files and differ; copying keeps the originals and rewrites engine state', async () => {
    const oldEng = path.join(root, 'old-engine'); fs.mkdirSync(path.join(oldEng, 'bin', 'cpu-m1'), { recursive: true }); fs.writeFileSync(path.join(oldEng, 'bin', 'cpu-m1', 'sd-server'), 'x'); fs.writeFileSync(path.join(oldEng, 'engine.json'), JSON.stringify({ tag: 'm1', variant: 'cpu', dir: path.join(oldEng, 'bin', 'cpu-m1') }));
    const cur = [{ key: 'engine', label: 'Image engine', path: oldEng }, { key: 'models', label: 'Models', path: path.join(root, 'empty') }];
    const tgt = [{ key: 'engine', label: 'Image engine', path: path.join(root, 'W', 'runtime', 'engine') }, { key: 'models', label: 'Models', path: path.join(root, 'W', 'models') }];
    const pl = await WS.plan(cur, tgt); assert.equal(pl.length, 1); assert.equal(pl[0].key, 'engine'); assert.ok(pl[0].bytes > 0);
    await WS.copyParts(pl); assert.ok(fs.existsSync(path.join(oldEng, 'engine.json')), 'original kept');
    const st = JSON.parse(fs.readFileSync(path.join(root, 'W', 'runtime', 'engine', 'engine.json'))); assert.equal(st.dir, path.join(root, 'W', 'runtime', 'engine', 'bin', 'cpu-m1'));
  });
  console.log(n + ' passed'); fs.rmSync(root, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
