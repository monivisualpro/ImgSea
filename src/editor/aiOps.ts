/** Glue between the Editor and the image engine: AI inpainting and AI background generation. */
import type { CatalogModel, GenParams, StudioApi } from '../types/studio';
import { bestGenSize } from '../design/formats';
import { imageUrl } from '../services/studio';
import { loadImage } from '../utils/images';
import type { EditorController } from './controller';
import { makeCanvas } from './doc';
import { planInpaint } from './inpaint';
import { fillRegion } from './regionFill';

export interface InpaintOptions { modelId: string; prompt: string; remove: boolean; strength: number; grow: number; feather: number; steps?: number; /** Remove only: polish the content-aware fill with the model. */ refine?: boolean }

/**
 * Remove / Change on the painted area. Remove uses a content-aware fill (no model needed); Change clears the area first and lets
 * the model paint the prompt, then colour-matches the new pixels to their surroundings. See fillRegion.
 */
export async function runInpaint(ctl: EditorController, api: StudioApi | null, model: CatalogModel | null, o: InpaintOptions): Promise<{ ok: boolean; error?: string; layerId?: string }> {
  const mask = ctl.inpaintMask; if (!mask) return { ok: false, error: 'Paint over the area you want to change first.' };
  if (!planInpaint(mask)) return { ok: false, error: 'Paint over the area you want to change first.' };
  if (!o.remove && !o.prompt.trim()) return { ok: false, error: 'Describe what should appear in the painted area.' };
  const r = await fillRegion(api, model, { image: ctl.recompose(), mask, prompt: o.prompt, strength: o.strength, grow: o.grow, feather: o.feather, remove: o.remove, refine: o.refine });
  if (!r.ok) return { ok: false, error: r.error };
  const { canvas: out, x, y } = r.patch;
  const L = ctl.doc.addImage(out, o.remove ? 'AI remove' : 'AI edit', 'image', false);
  L.cx = x + out.width / 2; L.cy = y + out.height / 2;
  ctl.doc.reorder(L.id, ctl.doc.layers.length); ctl.doc.activeId = L.id;   // keep the new layer on top so it is visible
  ctl.doc.commit('AI inpaint'); ctl.markDirty(); ctl.emit();
  return { ok: true, layerId: L.id };
}

export interface GenLayerOptions { modelId: string; prompt: string; behind: boolean; steps?: number }
export async function runGenerateLayer(ctl: EditorController, api: StudioApi, model: CatalogModel, o: GenLayerOptions): Promise<{ ok: boolean; error?: string }> {
  if (!o.prompt.trim()) return { ok: false, error: 'Describe the picture to create.' };
  const size = bestGenSize(ctl.doc.w, ctl.doc.h, Math.min(1024, Math.max(512, model.defaults.width)));
  const params: GenParams = { mode: 'txt2img', prompt: o.prompt.trim(), negative: '', width: size.width, height: size.height, steps: o.steps ?? model.defaults.steps, cfg: model.defaults.cfg, sampler: model.defaults.sampler, seed: -1, count: 1 };
  const r = await api.generate.start({ modelId: model.id, params });
  if (!r.ok || !r.items?.length) return { ok: false, error: r.cancelled ? 'Cancelled.' : r.error || 'The engine did not return a picture.' };
  const img = await loadImage(imageUrl(r.items[0].id));
  const active = ctl.doc.activeId;
  if (o.behind) { ctl.doc.activeId = null; }
  const L = ctl.doc.addCover(img, o.behind ? 'AI background' : 'AI image');
  if (o.behind) { ctl.doc.reorder(L.id, 0); ctl.doc.activeId = active ?? L.id; } 
  ctl.doc.commit('AI image layer'); ctl.markDirty(); ctl.emit();
  return { ok: true };
}

export { planExpand, expandMask, type ExpandSide, type ExpandPlan } from './outpaint';
