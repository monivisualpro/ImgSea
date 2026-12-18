const assert = require('assert');
const L = require('../electron/linkImport.cjs');
const cat = require('../electron/catalog.cjs');
(async () => {
  let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
  await t('parses Hugging Face links in every common form', () => {
    assert.deepEqual(L.parseLink('https://huggingface.co/leejet/FLUX.2-klein-4B-GGUF'), { kind: 'hf', repo: 'leejet/FLUX.2-klein-4B-GGUF', ref: 'main' });
    assert.equal(L.parseLink('huggingface.co/a/b/blob/main/x/y.gguf').path, 'x/y.gguf');
    assert.equal(L.parseLink('hf.co/a/b').repo, 'a/b');
    assert.equal(L.parseLink('hf:a/b').repo, 'a/b');
    assert.equal(L.parseLink('a/b').repo, 'a/b');
    assert.equal(L.parseLink('https://huggingface.co/a/b/resolve/dev/m.safetensors').ref, 'dev');
  });
  await t('parses GitHub repo, tree, release and direct links; rejects the rest', () => {
    assert.deepEqual(L.parseLink('https://github.com/o/r'), { kind: 'github', owner: 'o', name: 'r' });
    assert.equal(L.parseLink('https://github.com/o/r.git').name, 'r');
    assert.equal(L.parseLink('https://github.com/o/r/tree/dev/models').path, 'models');
    assert.equal(L.parseLink('https://github.com/o/r/releases/tag/v1').tag, 'v1');
    assert.equal(L.parseLink('https://github.com/o/r/releases/download/v1/m.safetensors').kind, 'direct');
    assert.equal(L.parseLink('https://example.com/files/m.gguf').kind, 'direct');
    assert.equal(L.parseLink('http://huggingface.co/a/b'), null);
    assert.equal(L.parseLink('https://example.com/page'), null);
    assert.equal(L.parseLink('not a link'), null);
    assert.equal(L.parseLink('https://huggingface.co/docs/hub'), null);
  });
  await t('guesses what each file is for', () => {
    const g = L.guessPart;
    assert.equal(g('flux2-vae.safetensors'), 'vae'); assert.equal(g('ae.safetensors'), 'vae');
    assert.equal(g('Qwen_Image_Edit-Q4_K_M.gguf'), 'diffusion'); assert.equal(g('qwen2.5-vl-7b-instruct-q4_k_m.gguf'), 'llm');
    assert.equal(g('mmproj-F16.gguf'), 'llm_vision'); assert.equal(g('t5xxl_fp16.safetensors'), 't5xxl');
    assert.equal(g('clip_l.safetensors'), 'clip_l'); assert.equal(g('my-style-lora.safetensors'), 'lora');
    assert.equal(g('tokenizer.json'), 'tokenizer'); assert.equal(g('v1-5-pruned-emaonly.safetensors'), 'model');
  });
  const tree = [{ path: 'README.md', size: 10 }, { path: 'm-Q8_0.gguf', size: 4.3 * 1024 ** 3 }, { path: 'vae/ae.safetensors', size: 335e6 }, { path: 'tokenizer.json', size: 2e6 }, { path: 'empty.gguf', size: 0 }];
  await t('Hugging Face lookup lists only model files with sizes', async () => {
    const r = await L.lookup('https://huggingface.co/o/My-Model-GGUF', { listHf: async () => tree });
    assert.ok(r.ok); assert.equal(r.source, 'huggingface'); assert.deepEqual(r.files.map((x) => x.path), ['m-Q8_0.gguf', 'vae/ae.safetensors', 'tokenizer.json']); assert.equal(r.title, 'My Model');
    assert.equal(r.files[1].part, 'vae');
  });
  await t('errors are plain words', async () => {
    assert.ok(!(await L.lookup('nonsense')).ok);
    const g = await L.lookup('https://huggingface.co/o/m', { listHf: async () => { const e = new Error('x'); e.status = 401; throw e; } });
    assert.ok(/permission|token/i.test(g.error));
    const e = await L.lookup('https://huggingface.co/o/m', { listHf: async () => [{ path: 'a.md', size: 1 }] }); assert.ok(/No model files/.test(e.error));
  });
  await t('GitHub lookup reads repo files (LFS pointers) and release assets', async () => {
    const fetchImpl = async (u) => {
      const j = (o) => ({ ok: true, status: 200, json: async () => o, headers: { get: () => null } });
      if (/\/git\/trees\//.test(u)) return j({ tree: [{ type: 'blob', path: 'weights/m.safetensors', size: 133 }, { type: 'blob', path: 'README.md', size: 5 }] });
      if (/\/releases/.test(u)) return j([{ tag_name: 'v1', assets: [{ name: 'big.gguf', size: 3e9, browser_download_url: 'https://github.com/o/r/releases/download/v1/big.gguf' }] }]);
      return j({ name: 'My-Repo', default_branch: 'main', html_url: 'https://github.com/o/r' });
    };
    const r = await L.lookup('https://github.com/o/r', { fetchImpl });
    assert.ok(r.ok); assert.equal(r.files.length, 2); assert.equal(r.files[0].size, 0, 'LFS pointer size is not trusted'); assert.ok(r.files[0].url.includes('/raw/main/weights/m.safetensors')); assert.equal(r.files[1].size, 3e9);
  });
  await t('a built model passes the catalog checks and plans downloads from the right places', () => {
    const m = L.buildModel({ name: 'Qwen Image Edit', source: 'github', page: 'https://github.com/o/r', files: [
      { path: 'weights/m.gguf', size: 4e9, url: 'https://github.com/o/r/raw/main/weights/m.gguf', part: 'diffusion' },
      { path: 'vae/ae.safetensors', size: 3e8, url: 'https://example.com/ae.safetensors', part: 'vae' }], edit: true, maxRefs: 2 });
    assert.deepEqual(cat.validateCatalog({ ...cat.catalog, models: [m] }), []);
    assert.ok(m.tasks.includes('edit')); assert.equal(m.maxRefs, 2); assert.ok(m.flags.includes('--flow-shift'));
    const plan = cat.buildPlan(m, {}, {});
    assert.equal(plan.files.length, 2); assert.equal(plan.files[0].url, 'https://github.com/o/r/raw/main/weights/m.gguf'); assert.equal(plan.files[0].rel, 'diffusion/m.gguf'); assert.equal(plan.totalBytes, 4.3e9);
    assert.deepEqual(cat.reposFor(m, {}), []);
  });
  await t('a Hugging Face model uses repo + file like the built-in ones', () => {
    const m = L.buildModel({ name: 'X', source: 'huggingface', page: 'p', repo: 'o/x', files: [{ path: 'a/m.gguf', size: 1e9, part: 'diffusion' }, { path: 'ae.safetensors', size: 1e8, part: 'vae' }] });
    assert.deepEqual(cat.validateCatalog({ ...cat.catalog, models: [m] }), []);
    assert.deepEqual(cat.reposFor(m, {}), ['o/x']);
    const plan = cat.buildPlan(m, {}, { 'o/x': [{ path: 'a/m.gguf', size: 1e9, sha256: 'ab' }, { path: 'ae.safetensors', size: 1e8 }] });
    assert.equal(plan.files[0].path, 'a/m.gguf'); assert.equal(plan.files[0].url, undefined);
  });
  await t('bad choices are refused with a reason', () => {
    const f = (x) => L.buildModel({ name: 'X', source: 'web', page: 'p', files: x });
    assert.throws(() => f([]), /at least one/); assert.throws(() => f([{ path: 'a.gguf', size: 1, url: 'https://e/a.gguf', part: 'vae' }]), /main model/);
    assert.throws(() => f([{ path: 'a.gguf', size: 1, url: 'https://e/a', part: 'diffusion' }, { path: 'b.gguf', size: 1, url: 'https://e/b', part: 'diffusion' }]), /Two files/);
    assert.throws(() => f([{ path: 'a.safetensors', size: 1, url: 'https://e/a', part: 'lora' }]), /LoRA/);
  });
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
