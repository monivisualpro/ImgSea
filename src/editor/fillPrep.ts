/**
 * Pure helpers that make Generative Fill, Remove and Inpainting follow the request and blend in:
 *
 *  - prefillHole(): clears the selected area with a content-aware (PatchMatch) fill BEFORE the model sees it, so the
 *    old object cannot be copied back ("remove the perfume" used to paint a perfume again because the model was
 *    handed the picture with the perfume still in it).
 *  - harmonize(): after the model has painted, removes the colour/brightness step at the edge of the new pixels by
 *    pulling the inside of the patch towards the pixels just outside it. The correction fades out towards the middle,
 *    so a red balloon stays red.
 *  - fillPrompt()/FILL_NEGATIVE: wording that asks for a seamless result that matches the scene.
 */
import { spotHeal, type Img } from './algo/retouchOps.ts';
import { edt } from './algo/inpaint.ts';

export interface HoleMask { w: number; h: number; data: ArrayLike<number> }

/** Returns a copy of `img` where the masked (value > 127) area is replaced by a content-aware fill of its surroundings. */
export function prefillHole(img: Img, mask: HoleMask): Img {
  const out: Img = { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
  const cov = new Uint8ClampedArray(mask.w * mask.h);
  for (let i = 0; i < cov.length; i++) cov[i] = mask.data[i] > 127 ? 255 : 0;
  spotHeal(out, cov, 'content', 1);
  return out;
}

/**
 * Colour-matches the new pixels to their surroundings. `orig` is the picture before the fill, `gen` the model's pixels
 * (same size, modified in place), `mask` where the new pixels are used (0..255, may be feathered).
 * Per channel: offset = mean(original ring just outside the mask) - mean(generated band just inside it), applied with a weight
 * that is 1 at the edge and falls to 0 over `reach` pixels.
 */
export function harmonize(gen: Img, orig: Img, mask: HoleMask, o: { band?: number; reach?: number } = {}): { offset: [number, number, number] } | null {
  const { width: w, height: h } = gen, n = w * h;
  const inside = new Uint8Array(n); let count = 0;
  for (let i = 0; i < n; i++) if (mask.data[i] > 127) { inside[i] = 1; count++; }
  if (!count) return null;
  const outside = new Uint8Array(n); for (let i = 0; i < n; i++) outside[i] = inside[i] ? 0 : 1;
  const dIn = edt(outside, w, h);    // inside the mask: distance to the nearest outside pixel
  const dOut = edt(inside, w, h);    // outside the mask: distance to the nearest inside pixel
  let bb = 0, bx0 = w, by0 = h, bx1 = 0, by1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside[y * w + x]) { bb++; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  const size = Math.min(bx1 - bx0 + 1, by1 - by0 + 1);
  const band = o.band ?? Math.max(4, Math.min(16, Math.round(size / 8)));
  const reach = o.reach ?? Math.max(10, Math.min(64, Math.round(size / 3)));
  const sumO = [0, 0, 0], sumG = [0, 0, 0]; let nO = 0, nG = 0;
  for (let i = 0; i < n; i++) {
    if (inside[i] && dIn[i] <= band) { for (let c = 0; c < 3; c++) sumG[c] += gen.data[i * 4 + c]; nG++; }
    else if (!inside[i] && dOut[i] <= band) { for (let c = 0; c < 3; c++) sumO[c] += orig.data[i * 4 + c]; nO++; }
  }
  if (nO < 8 || nG < 8) return null;
  const off: [number, number, number] = [0, 0, 0];
  // limit the correction: a big difference is probably real content (a bright object), not a tint
  for (let c = 0; c < 3; c++) off[c] = Math.max(-48, Math.min(48, sumO[c] / nO - sumG[c] / nG));
  for (let i = 0; i < n; i++) {
    if (!inside[i]) continue;
    const t = Math.max(0, 1 - Math.max(0, dIn[i] - 1) / reach), wgt = t * t * (3 - 2 * t);
    if (wgt <= 0) continue;
    for (let c = 0; c < 3; c++) gen.data[i * 4 + c] = Math.max(0, Math.min(255, gen.data[i * 4 + c] + off[c] * wgt));
  }
  return { offset: off };
}

export const FILL_NEGATIVE = 'seam, visible edge, border, outline, halo, cut-out, mismatched lighting, mismatched colours, floating object, duplicate, blurry patch, text, watermark, artifacts';
export const REMOVE_NEGATIVE = 'object, person, animal, tree, plant, furniture, text, logo, watermark, artifacts, seam, visible edge';

/** The user's words plus what the model needs to know to blend the new content in. */
export function fillPrompt(user: string): string {
  const u = user.trim().replace(/[.\s]+$/, '');
  return `${u}. Seamlessly blended into the surrounding picture: same lighting direction, perspective, colour grading, sharpness and film grain as the rest of the picture. Only this area changes.`;
}

/** Nearest-neighbour resize of a mask (used to run the fill at a smaller working size). */
export function scaleMask(m: HoleMask, w: number, h: number): { w: number; h: number; data: Uint8ClampedArray } {
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) { const sy = Math.min(m.h - 1, Math.floor((y + 0.5) * m.h / h)); for (let x = 0; x < w; x++) out[y * w + x] = m.data[sy * m.w + Math.min(m.w - 1, Math.floor((x + 0.5) * m.w / w))]; }
  return { w, h, data: out };
}
