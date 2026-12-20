/**
 * Region fill: the engine room behind Generative Fill, Inpainting, Outpainting and the Create tab's
 * "Change an area" / "Expand picture". It knows nothing about the editor: give it a picture, a mask and a prompt,
 * and it returns a patch (already feathered to the mask) plus where it belongs. The same code serves the editor and Create.
 */
import type { CatalogModel, GenParams, StudioApi } from '../types/studio';
import { imageUrl } from '../services/studio';
import { loadImage } from '../utils/images';
import { makeCanvas } from './doc';
import type { Mask } from './pixels';
import { cropMask, inpaintMasks, planInpaint } from './inpaint';
import { FILL_NEGATIVE, REMOVE_NEGATIVE, fillPrompt, harmonize, prefillHole, scaleMask } from './fillPrep';

export function softMask(m: Mask): HTMLCanvasElement {
  const c = makeCanvas(m.w, m.h), x = c.getContext('2d')!;
  const id = x.createImageData(m.w, m.h);
  for (let i = 0; i < m.data.length; i++) { id.data[i * 4] = 255; id.data[i * 4 + 3] = m.data[i]; }
  x.putImageData(id, 0, 0); return c;
}

export function maskToPng(m: Mask, tw: number, th: number): string {
  const src = makeCanvas(m.w, m.h), sx = src.getContext('2d')!;
  const id = sx.createImageData(m.w, m.h);
  for (let i = 0; i < m.data.length; i++) { id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = m.data[i] > 127 ? 255 : 0; id.data[i * 4 + 3] = 255; }
  sx.putImageData(id, 0, 0);
  const c = makeCanvas(tw, th), x = c.getContext('2d')!; x.imageSmoothingEnabled = false; x.drawImage(src, 0, 0, tw, th);
  return c.toDataURL('image/png');
}

export interface RegionFillInput {
  /** The picture to work on (full size). */
  image: HTMLCanvasElement;
  /** Same size as `image`; 255 = change this. */
  mask: Mask;
  prompt: string;
  negative?: string;
  strength?: number;
  /** LoRAs to apply (for example an outpaint LoRA). */
  loras?: { path: string; multiplier: number }[];
  grow?: number;
  feather?: number;
  /**
   * 'mask' (default): masked image-to-image. 'edit': ask an instruction-editing model (FLUX.2 klein, Qwen-Image Edit…) to
   * extend the picture; it sees the whole picture and the new border together, which blends far better for Expand.
   */
  how?: 'mask' | 'edit';
  /**
   * Clear the area with a content-aware fill before the model sees it, so the old content is not copied back
   * and the model starts from the surrounding scene. Default true (false for Expand, whose border is already blank).
   */
  prefill?: boolean;
  /** Remove: fill from the surroundings. With `refine` false (default) no model is used at all. */
  remove?: boolean;
  /** Remove only: polish the content-aware fill with the model (light strength). */
  refine?: boolean;
}

/** Runs the content-aware fill on a canvas at a size the PatchMatch code handles quickly (about 1.2 megapixels). */
export function prefillCanvas(src: HTMLCanvasElement, mask: Mask): HTMLCanvasElement {
  const maxPx = 1_200_000, k = Math.min(1, Math.sqrt(maxPx / (src.width * src.height)));
  const w = Math.max(1, Math.round(src.width * k)), h = Math.max(1, Math.round(src.height * k));
  const work = makeCanvas(w, h), wx = work.getContext('2d', { willReadFrequently: true })!;
  wx.imageSmoothingQuality = 'high'; wx.drawImage(src, 0, 0, w, h);
  const filled = prefillHole(wx.getImageData(0, 0, w, h), k < 1 ? scaleMask(mask, w, h) : mask);
  { const id = wx.createImageData(w, h); id.data.set(filled.data); wx.putImageData(id, 0, 0); }
  if (k === 1) return work;
  const out = makeCanvas(src.width, src.height), ox = out.getContext('2d')!;
  ox.imageSmoothingQuality = 'high'; ox.drawImage(work, 0, 0, src.width, src.height); return out;
}
const imgOf = (c: HTMLCanvasElement) => { const d = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height); return { data: d.data, width: d.width, height: d.height }; };

export const EXPAND_EDIT_PROMPT = (user: string) =>
  `Extend this picture outward. The soft blurred border around it is empty space: replace it with a natural, seamless continuation of the scene, matching the lighting, colours, perspective, depth of field and texture of the existing picture. Keep everything already in the picture exactly as it is. ${user}`.trim();
export interface RegionPatch { canvas: HTMLCanvasElement; x: number; y: number }
export type RegionFillResult = { ok: true; patch: RegionPatch } | { ok: false; error: string };

export async function fillRegion(api: StudioApi | null, model: CatalogModel | null, o: RegionFillInput): Promise<RegionFillResult> {
  if (o.mask.w !== o.image.width || o.mask.h !== o.image.height) return { ok: false, error: 'The mask does not match the picture.' };
  const plan = planInpaint(o.mask); if (!plan) return { ok: false, error: 'Paint or select an area first.' };
  const edit = o.how === 'edit', remove = Boolean(o.remove), prefill = (o.prefill ?? true) && !edit;
  const userPrompt = o.prompt.trim();
  if (!remove && !userPrompt) return { ok: false, error: 'Describe what should appear in the area.' };
  const { send, paste } = inpaintMasks(o.mask, o.grow ?? 8, o.feather ?? 6);
  const sendPlan = cropMask(send, plan), pastePlan = cropMask(paste, plan);
  // the picture around the area, full size
  const orig = makeCanvas(plan.w, plan.h), ocx = orig.getContext('2d', { willReadFrequently: true })!;
  ocx.drawImage(o.image, plan.x, plan.y, plan.w, plan.h, 0, 0, plan.w, plan.h);
  // 1. clear the area so the old content (the perfume, the tree...) cannot come back
  const cleared = prefill ? prefillCanvas(orig, sendPlan) : orig;
  let gen: HTMLCanvasElement;
  if (remove && !o.refine) {
    gen = cleared;                     // Remove without a model: the content-aware fill is the result
  } else {
    if (!api || !model) return { ok: false, error: 'No image model is ready.' };
    const crop = makeCanvas(plan.tw, plan.th), cx = crop.getContext('2d')!;
    cx.imageSmoothingQuality = 'high'; cx.drawImage(edit ? orig : cleared, 0, 0, plan.tw, plan.th);
    const wrapped = remove ? 'clean empty background, natural continuation of the surrounding scene, same lighting, texture and colours' : prefill ? fillPrompt(userPrompt) : userPrompt;
    const negative = o.negative ?? (remove ? REMOVE_NEGATIVE : prefill ? FILL_NEGATIVE : 'object, person, text, watermark, artifacts');
    const strength = remove ? 0.5 : prefill ? Math.max(o.strength ?? 0.6, 0.8) : (o.strength ?? 0.6);
    const params: GenParams = edit ? {
      mode: 'edit', prompt: wrapped, negative: o.negative ?? 'seam, visible edge, border, frame, text, watermark, artifacts, duplicated subject', width: plan.tw, height: plan.th,
      steps: model.defaults.steps, cfg: model.defaults.cfg, sampler: model.defaults.sampler, seed: -1, count: 1,
      refImages: [crop.toDataURL('image/png')],
      ...(o.loras?.length ? { loras: o.loras } : {}),
    } : {
      mode: 'img2img', prompt: wrapped, negative, width: plan.tw, height: plan.th,
      steps: model.defaults.steps, cfg: model.defaults.cfg, sampler: model.defaults.sampler, seed: -1, count: 1,
      strength,
      initImage: crop.toDataURL('image/png'),
      maskImage: maskToPng(sendPlan, plan.tw, plan.th),
      ...(o.loras?.length ? { loras: o.loras } : {}),
    };
    const r = await api.generate.start({ modelId: model.id, params });
    if (!r.ok || !r.items?.length) return { ok: false, error: r.cancelled ? 'Cancelled.' : r.error || 'The engine did not return a picture.' };
    const img = await loadImage(imageUrl(r.items[0].id));
    gen = makeCanvas(plan.w, plan.h); const gx = gen.getContext('2d', { willReadFrequently: true })!;
    gx.imageSmoothingQuality = 'high'; gx.drawImage(img, 0, 0, plan.w, plan.h);
    // 2. remove the colour / brightness step at the edge of the new pixels
    if (!edit) { const gi = imgOf(gen); const oi = imgOf(orig); if (harmonize(gi, oi, sendPlan)) { const id = gx.createImageData(gi.width, gi.height); id.data.set(gi.data); gx.putImageData(id, 0, 0); } }
  }
  const out = makeCanvas(plan.w, plan.h), ox = out.getContext('2d')!;
  ox.imageSmoothingQuality = 'high'; ox.drawImage(gen, 0, 0, plan.w, plan.h);
  ox.globalCompositeOperation = 'destination-in';
  ox.drawImage(softMask(pastePlan), 0, 0);
  return { ok: true, patch: { canvas: out, x: plan.x, y: plan.y } };
}
