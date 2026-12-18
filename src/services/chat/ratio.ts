export interface RatioDef { id: string; w: number; h: number; label: string }

/** Names follow how people talk about pictures (banner, poster, portrait…). Order = reading order of the picker grid. */
export const RATIOS: RatioDef[] = [
  { id: '8:1', w: 8, h: 1, label: 'Wide banner' }, { id: '1:8', w: 1, h: 8, label: 'Skyscraper' },
  { id: '4:1', w: 4, h: 1, label: 'Panoramic' }, { id: '1:4', w: 1, h: 4, label: 'Tall banner' },
  { id: '21:9', w: 21, h: 9, label: 'Cinematic' }, { id: '9:16', w: 9, h: 16, label: 'Stories' },
  { id: '16:9', w: 16, h: 9, label: 'Widescreen' }, { id: '2:3', w: 2, h: 3, label: 'Poster' },
  { id: '3:2', w: 3, h: 2, label: 'Photo' }, { id: '3:4', w: 3, h: 4, label: 'Portrait' },
  { id: '4:3', w: 4, h: 3, label: 'TV' }, { id: '4:5', w: 4, h: 5, label: 'Social' },
  { id: '5:4', w: 5, h: 4, label: 'Print' }, { id: '1:1', w: 1, h: 1, label: 'Square' },
];

export type SizeScale = 'small' | 'standard' | 'large';
export const SCALES: { id: SizeScale; label: string; k: number }[] = [
  { id: 'small', label: 'Small', k: 0.5 }, { id: 'standard', label: 'Standard', k: 1 }, { id: 'large', label: 'Large', k: 2 },
];

const snap = (v: number) => Math.max(256, Math.min(2048, Math.round(v / 16) * 16));

/**
 * Width and height for a ratio. Area follows the model's own default size (so a model trained for ~1 megapixel stays there),
 * times the scale; every side is a multiple of 16 and stays within 256–2048. Extreme banners get their long side capped, which lowers the area.
 */
export function sizeFor(ratioW: number, ratioH: number, base: { width: number; height: number }, scale: SizeScale = 'standard'): { width: number; height: number } {
  const k = SCALES.find((s) => s.id === scale)?.k ?? 1;
  const area = Math.max(65536, base.width * base.height * k);
  let w = Math.sqrt(area * (ratioW / ratioH));
  let h = w * (ratioH / ratioW);
  const cap = 2048 / Math.max(w, h);
  if (cap < 1) { w *= cap; h *= cap; }
  const floor = 256 / Math.min(w, h);
  if (floor > 1) { w *= floor; h *= floor; }
  return { width: snap(w), height: snap(h) };
}

/** Nearest named ratio for a picture's size (used by "Match my picture"). */
export function nearestRatio(width: number, height: number): RatioDef {
  const r = Math.log(width / height);
  return RATIOS.reduce((best, c) => (Math.abs(Math.log(c.w / c.h) - r) < Math.abs(Math.log(best.w / best.h) - r) ? c : best), RATIOS[0]);
}
