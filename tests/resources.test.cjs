'use strict';
const assert = require('assert');
const R = require('../electron/resources.cjs');
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('ok -', name); };
const GB = 1024 ** 3;
(async () => {
  await t('nvidia-smi output is parsed (GPU, per-process memory, [N/A])', () => {
    const g = R.parseNvidiaGpus('0, NVIDIA GeForce RTX 4080, 16376, 9120, 87, 64\n');
    assert.deepStrictEqual(g[0], { index: 0, vendor: 'nvidia', name: 'NVIDIA GeForce RTX 4080', totalMB: 16376, usedMB: 9120, utilPercent: 87, tempC: 64 });
    assert.deepStrictEqual(R.parseNvidiaApps('1234, 6100\n999, [N/A]\n'), { 1234: 6100 });
    assert.deepStrictEqual(R.parseNvidiaGpus(''), []);
    assert.strictEqual(R.parseTasklistMB('"sd-server.exe","1234","Console","1","2,048,000 K"'), 2000);
  });
  await t('CPU percent from two snapshots', () => {
    const a = [{ times: { user: 100, nice: 0, sys: 100, idle: 800, irq: 0 } }], b = [{ times: { user: 300, nice: 0, sys: 200, idle: 900, irq: 0 } }];
    assert.strictEqual(R.cpuPercent(a, b), 75); assert.strictEqual(R.cpuPercent(null, b), null);
  });
  await t('VRAM limit: 16 GB card, 14 GB allowed, 2 GB kept free', () => {
    assert.strictEqual(R.budgetBytes(14, 16 * 1024), 14 * GB); assert.strictEqual(R.budgetBytes(0, 16 * 1024), 0); assert.strictEqual(R.budgetBytes(40, 16 * 1024), 16 * GB);
    assert.strictEqual(R.imageMemoryMode('auto', 14, 16 * 1024, 8 * GB), 'auto');          // fits: unchanged
    assert.strictEqual(R.imageMemoryMode('auto', 14, 16 * 1024, 13 * GB), 'low');          // does not fit with headroom: low-memory mode
    assert.strictEqual(R.imageMemoryMode('auto', 0, 16 * 1024, 30 * GB), 'auto');          // no limit set: unchanged
    assert.strictEqual(R.imageMemoryMode('high', 4, 16 * 1024, 30 * GB), 'high');          // the person's explicit choice wins
  });
  await t('chat layers shrink to fit the budget', () => {
    assert.strictEqual(R.chatGpuLayers(99, 0, 16384, 20 * GB, 40), 99);                      // no limit
    assert.strictEqual(R.chatGpuLayers(99, 14, 16384, 5 * GB, 32), 99);                      // fits
    const part = R.chatGpuLayers(99, 8, 16384, 20 * GB, 40); assert(part > 0 && part < 40, String(part));   // partial offload
    assert.strictEqual(R.chatGpuLayers(99, 0.5, 16384, 20 * GB, 40), 0);                     // budget too small for anything
    assert.strictEqual(R.chatGpuLayers(0, 8, 16384, 20 * GB, 40), 0);
  });
  await t('GGUF block_count is read from the header', () => {
    const s = (x) => { const b = Buffer.from(x, 'utf8'); const l = Buffer.alloc(8); l.writeBigUInt64LE(BigInt(b.length)); return Buffer.concat([l, b]); };
    const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
    const head = Buffer.concat([Buffer.from('GGUF'), u32(3), Buffer.alloc(8), Buffer.alloc(8)]); head.writeBigUInt64LE(2n, 8 + 8); head.writeBigUInt64LE(0n, 8);
    const kv1 = Buffer.concat([s('general.architecture'), u32(8), s('llama')]);
    const kv2 = Buffer.concat([s('llama.block_count'), u32(4), u32(32)]);
    const all = Buffer.concat([head.subarray(0, 16), (() => { const c = Buffer.alloc(8); c.writeBigUInt64LE(2n); return c; })(), kv1, kv2]);
    assert.strictEqual(R.ggufBlockCountFromBuffer(all), 32);
    assert.strictEqual(R.ggufBlockCountFromBuffer(Buffer.from('not a gguf file at all....')), null);
  });
  await t('the monitor samples with injected system calls and never invents GPU numbers', async () => {
    const calls = [];
    const exec = async (cmd, args) => { calls.push(cmd); return cmd === 'nvidia-smi' ? (args[0].includes('compute-apps') ? '4321, 6100\n' : '0, RTX Test, 16000, 7000, 50, 60\n') : '2048\n'; };
    const m = R.createMonitor({ platform: 'linux', exec, getProcs: () => [{ kind: 'image', modelId: 'x', state: 'ready', pid: 4321 }], diskPaths: () => ({ models: '/tmp' }) });
    const a = await m.sample(), b = await m.sample();
    assert(a.gpuLive && a.gpus[0].usedMB === 7000); assert.strictEqual(a.procs[0].vramMB, 6100); assert.strictEqual(a.procs[0].ramMB, 2); assert(a.disk.models.freeBytes > 0);
    assert(b.cpu.percent === null || (b.cpu.percent >= 0 && b.cpu.percent <= 100));
    const none = await R.createMonitor({ platform: 'linux', exec: async () => null }).sample();
    assert.strictEqual(none.gpuLive, false); assert.deepStrictEqual(none.gpus, []);
  });
  await t('a mixture-of-experts header is recognised, even when expert_count comes after block_count', () => {
    const s = (x) => { const b = Buffer.from(x, 'utf8'); const l = Buffer.alloc(8); l.writeBigUInt64LE(BigInt(b.length)); return Buffer.concat([l, b]); };
    const u32 = (v) => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
    const count = (n) => { const c = Buffer.alloc(8); c.writeBigUInt64LE(BigInt(n)); return c; };
    const build = (kvs) => Buffer.concat([Buffer.from('GGUF'), u32(3), count(0), count(kvs.length), ...kvs]);
    const moe = build([Buffer.concat([s('qwen3moe.block_count'), u32(4), u32(48)]), Buffer.concat([s('qwen3moe.expert_count'), u32(4), u32(128)]), Buffer.concat([s('tokenizer.ggml.model'), u32(8), s('gpt2')])]);
    assert.deepStrictEqual(R.ggufInfoFromBuffer(moe), { blockCount: 48, expertCount: 128 });
    const dense = build([Buffer.concat([s('llama.block_count'), u32(4), u32(32)])]);
    assert.deepStrictEqual(R.ggufInfoFromBuffer(dense), { blockCount: 32, expertCount: 0 });
    assert.strictEqual(R.ggufInfoFromBuffer(Buffer.from('nope')), null);
  });
  await t('MoE plan: nothing when it fits, experts of some layers in RAM when it does not, all when even attention does not fit', () => {
    const o = { totalMB: 16384, blockCount: 48, expertCount: 128, ctx: 8192 };
    assert.strictEqual(R.chatMoeCpuLayers({ ...o, limitGB: 0, modelBytes: 5 * GB }), 0);                   // small: fits the card
    const mid = R.chatMoeCpuLayers({ ...o, limitGB: 0, modelBytes: 18.6 * GB }); assert(mid > 0 && mid < 48, String(mid));
    const tight = R.chatMoeCpuLayers({ ...o, limitGB: 8, modelBytes: 18.6 * GB }); assert(tight > mid, `${tight} > ${mid}`);
    assert.strictEqual(R.chatMoeCpuLayers({ ...o, limitGB: 1, modelBytes: 18.6 * GB }), 48);
    assert.strictEqual(R.chatMoeCpuLayers({ ...o, expertCount: 0, limitGB: 8, modelBytes: 18.6 * GB }), 0); // dense models never use it
  });
  await t('llama-server gets --n-cpu-moe only when asked', () => {
    const L = require('../electron/llamaServer.cjs');
    assert(!L.buildArgs({ model: 'm.gguf', port: 1 }).includes('--n-cpu-moe'));
    const a = L.buildArgs({ model: 'm.gguf', port: 1, nCpuMoe: 30 }); assert.strictEqual(a[a.indexOf('--n-cpu-moe') + 1], '30');
  });
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
