// A model added from a link downloads through the normal pipeline: several Range connections, progress, files in the shared folders.
const assert = require('assert'); const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const store = require('../electron/modelStore.cjs');
(async () => {
  const data = crypto.randomBytes(3 * 1024 * 1024 + 123);
  let ranges = 0, sawAuth = false;
  const srv = http.createServer((req, res) => {
    if (req.headers.authorization) sawAuth = true;
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (m) { ranges++; const a = +m[1], b = m[2] ? Math.min(+m[2], data.length - 1) : data.length - 1; res.writeHead(206, { 'Content-Range': `bytes ${a}-${b}/${data.length}`, 'Content-Length': b - a + 1, 'Accept-Ranges': 'bytes' }); res.end(data.subarray(a, b + 1)); }
    else { res.writeHead(200, { 'Content-Length': data.length, 'Accept-Ranges': 'bytes' }); res.end(data); }
  }).listen(0);
  await new Promise((r) => srv.on('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ld-'));
  const model = { id: 'link-test', name: 'Link test', family: 'custom', tasks: ['txt2img'], components: {
    diffusion: { kind: 'diffusion', label: 'd', url: `${base}/weights/m.gguf`, file: 'm.gguf', bytes: data.length, gb: 0 },
    vae: { kind: 'vae', label: 'v', url: `${base}/ae.safetensors`, file: 'ae.safetensors', bytes: data.length, gb: 0 } } };
  const events = [];
  await store.download({ root, model, token: 'SECRET-HF-TOKEN', onProgress: (p) => events.push(p) });
  const found = []; (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); e.isDirectory() ? walk(p) : found.push(p); } })(root);
  const gg = found.find((f) => f.endsWith('m.gguf')), vv = found.find((f) => f.endsWith('ae.safetensors'));
  assert.ok(gg && vv, 'both files downloaded: ' + found.join(', '));
  assert.ok(gg.includes('diffusion_models') && vv.includes(path.sep + 'vae' + path.sep), 'files land in the shared folders');
  assert.ok(fs.readFileSync(gg).equals(data), 'bytes identical');
  assert.ok(ranges > 1, 'used several Range connections, got ' + ranges);
  assert.ok(events.some((e) => e.percent > 0) && events.at(-1).status, 'progress events');
  assert.equal(sawAuth, false, 'the Hugging Face token is never sent to other websites');
  console.log('ok link download: ' + ranges + ' range requests, ' + events.length + ' progress events');
  srv.close(); fs.rmSync(root, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
