/**
 * Camera-angle poses for the "Multiple Angles" LoRA of Qwen-Image-Edit-2511 (fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA, Apache-2.0).
 * The LoRA was trained on 96 poses = 8 directions x 4 heights x 3 distances, written as
 *   <sks> front-right quarter view elevated shot close-up
 * Pure helpers (unit-tested): snapping, prompt writing/reading, and the 3D maths the picker draws with.
 */
export const AZIMUTHS = [
  { deg: 0, word: 'front view', short: 'F' }, { deg: 45, word: 'front-right quarter view', short: 'FR' },
  { deg: 90, word: 'right side view', short: 'R' }, { deg: 135, word: 'back-right quarter view', short: 'BR' },
  { deg: 180, word: 'back view', short: 'B' }, { deg: 225, word: 'back-left quarter view', short: 'BL' },
  { deg: 270, word: 'left side view', short: 'L' }, { deg: 315, word: 'front-left quarter view', short: 'FL' },
] as const;
export interface Elevation { deg: number; word: string }
export const ELEVATIONS: readonly Elevation[] = [
  { deg: -30, word: 'low-angle shot' }, { deg: 0, word: 'eye-level shot' }, { deg: 30, word: 'elevated shot' }, { deg: 60, word: 'high-angle shot' },
] as const;
/** `r` = how far the camera is drawn from the subject in the picker. */
export const DISTANCES = [{ word: 'close-up', r: 1.0 }, { word: 'medium shot', r: 1.7 }, { word: 'wide shot', r: 2.5 }] as const;

/** Which LoRA family the camera writes for. Both use the same trigger and the same 8 directions and 3 distances; the heights differ. */
export interface Profile { id: 'qwen' | 'flux2'; label: string; elevations: readonly Elevation[]; match: RegExp; model: string; source: string }
export const PROFILES: Record<Profile['id'], Profile> = {
  qwen: { id: 'qwen', label: 'Qwen-Image-Edit-2511 Multiple Angles (96 poses)', elevations: ELEVATIONS, match: /qwen.*multi(?:ple)?.?angles?|multi(?:ple)?.?angles?.*qwen/i, model: 'Qwen-Image-Edit-2511', source: 'fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA' },
  flux2: { id: 'flux2', label: 'FLUX.2 Multi-Angles v2 (lovis93)', elevations: [
    { deg: 0, word: 'eye-level shot' }, { deg: 10, word: 'low-angle shot' }, { deg: 20, word: 'mid-low shot' }, { deg: 30, word: 'mid-angle shot' }, { deg: 40, word: 'high-mid shot' },
    { deg: 45, word: 'high-angle shot' }, { deg: 50, word: 'steep-mid shot' }, { deg: 60, word: 'steep-angle shot' }, { deg: 75, word: 'overhead shot' },
  ], match: /flux.*multi(?:ple)?.?angles?|multi(?:ple)?.?angles?.*flux/i, model: 'FLUX.2', source: 'lovis93/Flux-2-Multi-Angles-LoRA-v2' },
};
export const minEl = (p: Profile) => p.elevations[0].deg;
export const maxEl = (p: Profile) => p.elevations[p.elevations.length - 1].deg;
/** Which family a set of LoRA names / a model name points to; `fallback` when it cannot tell. */
export function detectProfile(slotNames: string[], modelName = '', fallback: Profile['id'] = 'qwen', availableNames: string[] = []): Profile['id'] {
  for (const n of slotNames) { if (PROFILES.flux2.match.test(n)) return 'flux2'; if (PROFILES.qwen.match.test(n)) return 'qwen'; }
  const hasF = availableNames.some(n => PROFILES.flux2.match.test(n)), hasQ = availableNames.some(n => PROFILES.qwen.match.test(n));
  if (hasF !== hasQ) return hasF ? 'flux2' : 'qwen';          // only one family of camera LoRA is installed
  if (/flux/i.test(modelName)) return 'flux2'; if (/qwen/i.test(modelName)) return 'qwen';
  return fallback;
}

export interface Pose { az: number; el: number; dist: 'close-up' | 'medium shot' | 'wide shot' }
export const DEFAULT_POSE: Pose = { az: 0, el: 0, dist: 'medium shot' };
export const POSE_COUNT = AZIMUTHS.length * ELEVATIONS.length * DISTANCES.length;   // 96 (Qwen profile)
export const TAG = '<sks>';

export const normAz = (deg: number) => ((deg % 360) + 360) % 360;
export const snapAz = (deg: number) => (Math.round(normAz(deg) / 45) * 45) % 360;
export const snapEl = (deg: number, prof: Profile = PROFILES.qwen) => prof.elevations.reduce((b, e) => (Math.abs(e.deg - deg) < Math.abs(b.deg - deg) ? e : b)).deg;
export const snapDist = (r: number): Pose['dist'] => DISTANCES.reduce((b, d) => (Math.abs(d.r - r) < Math.abs(b.r - r) ? d : b)).word;
export const radiusOf = (d: Pose['dist']): number => DISTANCES.find(x => x.word === d)!.r;
export const snapPose = (az: number, el: number, r: number, prof: Profile = PROFILES.qwen): Pose => ({ az: snapAz(az), el: snapEl(el, prof), dist: snapDist(r) });

const azWord = (deg: number) => AZIMUTHS.find(a => a.deg === snapAz(deg))!.word;
const elWord = (deg: number, prof: Profile = PROFILES.qwen) => prof.elevations.find(e => e.deg === snapEl(deg, prof))!.word;
/** `flip` mirrors left and right, for the case the LoRA treats "right" the other way round. */
export function promptFor(p: Pose, flip = false, prof: Profile = PROFILES.qwen): string {
  return `${TAG} ${azWord(flip ? normAz(360 - p.az) : p.az)} ${elWord(p.el, prof)} ${p.dist}`;
}

const ALL_EL = [...new Set(Object.values(PROFILES).flatMap(p => p.elevations.map(e => e.word)))];
const WORDS = [...AZIMUTHS.map(a => a.word), ...ALL_EL, ...DISTANCES.map(d => d.word)].sort((a, b) => b.length - a.length);
const SEG = new RegExp(`<sks>\\s+(?:(?:${WORDS.map(w => w.replace(/[-]/g, '\\-')).join('|')})\\s*)+`, 'i');
/** Reads a pose from a prompt that holds a `<sks> …` phrase, or null. */
export function parsePose(prompt: string, flip = false, prof: Profile = PROFILES.qwen): Pose | null {
  const m = SEG.exec(prompt); if (!m) return null;
  const t = m[0].toLowerCase();
  const az = AZIMUTHS.find(a => t.includes(a.word) && (a.word !== 'front view' || !/(?:front-right|front-left) quarter view/.test(t.replace('front view', '')) || t.includes('front view')));
  const el = prof.elevations.find(e => t.includes(e.word)), di = DISTANCES.find(d => t.includes(d.word));
  if (!az || !el || !di) return null;
  return { az: flip ? normAz(360 - az.deg) : az.deg, el: el.deg, dist: di.word };
}
/** Puts the pose phrase into the prompt: replaces an existing `<sks> …` phrase, otherwise starts the prompt with it. */
export function withPose(prompt: string, p: Pose, flip = false, prof: Profile = PROFILES.qwen): string {
  const tag = promptFor(p, flip, prof);
  if (SEG.test(prompt)) return prompt.replace(SEG, m => tag + (/\s+$/.exec(m)?.[0] ?? ''));
  const rest = prompt.trim();
  return rest ? `${tag}\n${rest}` : tag;
}
export const isAnglesLora = (name: string) => /multi(?:ple)?[-_ ]?angles?/i.test(name);
export const poseLabel = (p: Pose, prof: Profile = PROFILES.qwen) => `${azWord(p.az)}, ${elWord(p.el, prof)}, ${p.dist}`;

/* ---------- 3D maths for the picker ---------- */
export type V3 = [number, number, number];
/** Subject faces +z (towards the viewer), y is up. The subject's right hand is -x, so az 90 puts the camera on the subject's right. */
export function cameraPosition(azDeg: number, elDeg: number, r: number, target: V3 = [0, 0.6, 0]): V3 {
  const a = (azDeg * Math.PI) / 180, e = (elDeg * Math.PI) / 180;
  return [target[0] - Math.sin(a) * Math.cos(e) * r, target[1] + Math.sin(e) * r, target[2] + Math.cos(a) * Math.cos(e) * r];
}
/** The inverse: where is this point, as a direction, height and distance around the target. */
export function anglesOf(pos: V3, target: V3 = [0, 0.6, 0]) {
  const dx = pos[0] - target[0], dy = pos[1] - target[1], dz = pos[2] - target[2];
  const r = Math.hypot(dx, dy, dz) || 1e-9;
  return { az: normAz((Math.atan2(-dx, dz) * 180) / Math.PI), el: (Math.asin(dy / r) * 180) / Math.PI, r };
}
export interface View { yaw: number; pitch: number; dist: number; focal: number; cx: number; cy: number; target: V3 }
export function viewProject(p: V3, v: View): { x: number; y: number; depth: number; s: number } {
  const x = p[0] - v.target[0], y = p[1] - v.target[1], z = p[2] - v.target[2];
  const cy = Math.cos(v.yaw), sy = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
  const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
  const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
  const s = v.focal / (v.dist - z2);
  return { x: v.cx + x1 * s, y: v.cy - y2 * s, depth: z2, s };
}
