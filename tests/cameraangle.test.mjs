import assert from 'node:assert/strict';
import { PROFILES, detectProfile, minEl, maxEl, AZIMUTHS, ELEVATIONS, DISTANCES, POSE_COUNT, snapAz, snapEl, snapDist, snapPose, promptFor, parsePose, withPose, cameraPosition, anglesOf, viewProject, isAnglesLora, normAz } from '../src/utils/cameraAngle.ts';
let n = 0; const t = (name, fn) => { fn(); n++; };
t('96 trained poses', () => assert.equal(POSE_COUNT, 96));
t('snap azimuth wraps', () => { assert.equal(snapAz(350), 0); assert.equal(snapAz(22), 0); assert.equal(snapAz(23), 45); assert.equal(snapAz(-40), 315); assert.equal(snapAz(720 + 91), 90); });
t('snap elevation', () => { assert.equal(snapEl(-80), -30); assert.equal(snapEl(14), 0); assert.equal(snapEl(16), 30); assert.equal(snapEl(100), 60); });
t('snap distance', () => { assert.equal(snapDist(0.2), 'close-up'); assert.equal(snapDist(1.7), 'medium shot'); assert.equal(snapDist(9), 'wide shot'); });
t('prompt phrase exact', () => assert.equal(promptFor({ az: 0, el: 0, dist: 'medium shot' }), '<sks> front view eye-level shot medium shot'));
t('prompt phrase for every one of the 96 poses round-trips', () => {
  const seen = new Set();
  for (const a of AZIMUTHS) for (const e of ELEVATIONS) for (const d of DISTANCES) {
    const p = { az: a.deg, el: e.deg, dist: d.word }, s = promptFor(p); seen.add(s);
    assert.deepEqual(parsePose(s), p, s);
  }
  assert.equal(seen.size, 96);
});
t('flip mirrors left and right only', () => {
  assert.equal(promptFor({ az: 45, el: 30, dist: 'close-up' }, true), '<sks> front-left quarter view elevated shot close-up');
  assert.equal(promptFor({ az: 180, el: 0, dist: 'wide shot' }, true), '<sks> back view eye-level shot wide shot');
  assert.deepEqual(parsePose('<sks> front-left quarter view elevated shot close-up', true), { az: 45, el: 30, dist: 'close-up' });
});
t('withPose replaces the old phrase and keeps the rest', () => {
  const old = '<sks> front view eye-level shot medium shot\nkeep the red coat';
  const out = withPose(old, { az: 90, el: 60, dist: 'wide shot' });
  assert.equal(out, '<sks> right side view high-angle shot wide shot\nkeep the red coat');
  assert.equal(withPose('', { az: 0, el: 0, dist: 'medium shot' }), '<sks> front view eye-level shot medium shot');
  assert.equal(withPose('make it night', { az: 0, el: -30, dist: 'close-up' }), '<sks> front view low-angle shot close-up\nmake it night');
});
t('parsePose ignores prompts without the tag', () => assert.equal(parsePose('front view eye-level shot medium shot'), null));
t('camera position and angles are inverse', () => {
  for (const az of [0, 45, 135, 270]) for (const el of [-30, 0, 60]) {
    const a = anglesOf(cameraPosition(az, el, 1.7));
    assert.ok(Math.abs(normAz(a.az - az + 180) - 180) < 1e-6 && Math.abs(a.el - el) < 1e-6 && Math.abs(a.r - 1.7) < 1e-9, `${az} ${el}`);
  }
});
t('az 90 puts the camera on the subject\'s right (-x), front is +z', () => {
  const r = cameraPosition(90, 0, 2); assert.ok(r[0] < -1.9 && Math.abs(r[2]) < 1e-9);
  assert.ok(cameraPosition(0, 0, 2)[2] > 1.9); assert.ok(cameraPosition(180, 0, 2)[2] < -1.9);
});
t('projection: target maps to centre, nearer is larger', () => {
  const v = { yaw: 0.4, pitch: 0.3, dist: 6.5, focal: 200, cx: 160, cy: 120, target: [0, 0.6, 0] };
  const c = viewProject([0, 0.6, 0], v); assert.ok(Math.abs(c.x - 160) < 1e-9 && Math.abs(c.y - 120) < 1e-9);
  const near = viewProject(cameraPosition(0, 0, 2.5), v), far = viewProject(cameraPosition(180, 0, 2.5), v);
  assert.ok(near.s > far.s);
});
t('lora name match', () => { assert.ok(isAnglesLora('qwen-image-edit-2511-multiple-angles-lora')); assert.ok(isAnglesLora('Multiple_Angle_v2')); assert.ok(!isAnglesLora('outpaint-lora')); });
const FX = PROFILES.flux2;
t('flux2: documented prompt example', () => assert.equal(promptFor({ az: 0, el: 0, dist: 'close-up' }, false, FX), '<sks> front view eye-level shot close-up'));
t('flux2: nine heights, 0 to 75, snapping', () => { assert.equal(FX.elevations.length, 9); assert.equal(minEl(FX), 0); assert.equal(maxEl(FX), 75); assert.equal(snapEl(-30, FX), 0); assert.equal(snapEl(70, FX), 75); assert.equal(snapEl(44, FX), 45); });
t('flux2: every documented pose round-trips', () => { for (const a of AZIMUTHS) for (const e of FX.elevations) for (const d of DISTANCES) { const p = { az: a.deg, el: e.deg, dist: d.word }; assert.deepEqual(parsePose(promptFor(p, false, FX), false, FX), p); } });
t('flux2: overhead and steep words', () => { assert.equal(promptFor({ az: 90, el: 75, dist: 'wide shot' }, false, FX), '<sks> right side view overhead shot wide shot'); assert.equal(promptFor({ az: 45, el: 60, dist: 'medium shot' }, false, FX), '<sks> front-right quarter view steep-angle shot medium shot'); });
t('switching family replaces the old phrase', () => { const q = withPose('<sks> back view elevated shot close-up\nred coat', { az: 180, el: 30, dist: 'close-up' }); const f = withPose(q, { az: 180, el: 30, dist: 'close-up' }, false, FX); assert.equal(f, '<sks> back view mid-angle shot close-up\nred coat'); });
t('detect family from LoRA names, folder content, model', () => {
  assert.equal(detectProfile(['flux-multi-angles-v2-72poses-comfy']), 'flux2');
  assert.equal(detectProfile(['qwen-image-edit-2511-multiple-angles-lora']), 'qwen');
  assert.equal(detectProfile([], 'FLUX.2 klein', 'qwen', ['x', 'flux-multi-angles-v2']), 'flux2');
  assert.equal(detectProfile([], 'FLUX.2 klein', 'qwen', ['qwen-image-edit-2511-multiple-angles-lora']), 'qwen');
  assert.equal(detectProfile([], 'FLUX.2 klein', 'qwen', ['flux-multi-angles', 'qwen-multiple-angles']), 'flux2');
  assert.equal(detectProfile([], 'Qwen-Image Edit', 'flux2', []), 'qwen'); assert.equal(detectProfile([], '', 'qwen', []), 'qwen');
});
t('lora name matching for both families', () => { assert.ok(isAnglesLora('flux-multi-angles-v2-72poses-fal')); assert.ok(PROFILES.flux2.match.test('flux-multi-angles-v2-72poses-comfy')); assert.ok(!PROFILES.qwen.match.test('flux-multi-angles-v2')); assert.ok(!PROFILES.flux2.match.test('qwen-image-edit-2511-multiple-angles-lora')); });
console.log(`cameraangle: ${n} passed`);
