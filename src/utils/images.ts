/** Image helpers: files <-> data URLs, and fitting an input image to the requested output size. */

export type FitMode = 'cover' | 'contain' | 'stretch';

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the image file.'));
    r.readAsDataURL(file);
  });
}

/**
 * Pictures from the app's own studio:// address come from another origin than the page. Without `crossOrigin` the browser
 * lets us DRAW them but marks the canvas as "tainted", and then toDataURL() fails with "Tainted canvases may not be exported".
 * The studio:// scheme answers with Access-Control-Allow-Origin, so asking for a CORS load is safe. Data/blob URLs need nothing.
 */
export function corsImage(src: string): HTMLImageElement {
  const img = new Image();
  if (!/^(data|blob):/i.test(src)) img.crossOrigin = 'anonymous';
  return img;
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = corsImage(src);
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That file is not a readable image.'));
    img.src = src;
  });
}

export async function imageSize(src: string): Promise<{ width: number; height: number }> {
  const img = await loadImage(src);
  return { width: img.naturalWidth, height: img.naturalHeight };
}

/**
 * Draws `src` onto a width x height canvas the way the user sees it in the preview:
 * cover = fill and crop, contain = fit with padding, stretch = distort. Returns a PNG data URL.
 */
export async function fitToSize(src: string, width: number, height: number, mode: FitMode): Promise<string> {
  const img = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available.');
  ctx.imageSmoothingQuality = 'high';
  if (mode === 'stretch') {
    ctx.drawImage(img, 0, 0, width, height);
  } else {
    const scale = mode === 'cover' ? Math.max(width / img.naturalWidth, height / img.naturalHeight) : Math.min(width / img.naturalWidth, height / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    if (mode === 'contain') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, width, height); }
    ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
  }
  return canvas.toDataURL('image/png');
}

/** Limits the longest side (reference images do not need to be huge; saves memory and time). */
export async function limitSize(src: string, maxSide: number): Promise<string> {
  const img = await loadImage(src);
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  if (longest <= maxSide) return src;
  const k = maxSide / longest;
  return fitToSize(src, Math.round(img.naturalWidth * k), Math.round(img.naturalHeight * k), 'stretch');
}

export async function urlToDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  return fileToDataUrl(await res.blob());
}

/** Largest width/height (multiples of `step`) with the same shape as the source that fits `maxSide`. */
export function matchAspect(srcW: number, srcH: number, maxSide: number, step = 64): { width: number; height: number } {
  const k = maxSide / Math.max(srcW, srcH);
  const snap = (v: number) => Math.max(256, Math.round((v * k) / step) * step);
  return { width: snap(srcW), height: snap(srcH) };
}

export const ASPECTS: { id: string; label: string; w: number; h: number }[] = [
  { id: '1:1', label: 'Square', w: 1, h: 1 },
  { id: '4:3', label: 'Photo', w: 4, h: 3 },
  { id: '3:2', label: 'Classic', w: 3, h: 2 },
  { id: '16:9', label: 'Wide', w: 16, h: 9 },
  { id: '3:4', label: 'Portrait', w: 3, h: 4 },
  { id: '2:3', label: 'Tall', w: 2, h: 3 },
  { id: '9:16', label: 'Stories', w: 9, h: 16 },
  { id: '4:5', label: 'Social', w: 4, h: 5 },
  { id: '5:4', label: 'Print', w: 5, h: 4 },
  { id: '21:9', label: 'Cinematic', w: 21, h: 9 },
  { id: '4:1', label: 'Panoramic', w: 4, h: 1 },
  { id: '1:4', label: 'Tall banner', w: 1, h: 4 },
  { id: '8:1', label: 'Wide banner', w: 8, h: 1 },
  { id: '1:8', label: 'Skyscraper', w: 1, h: 8 },
];

export function sizeFor(aspect: { w: number; h: number }, base: number, step = 64): { width: number; height: number } {
  // same area as a base×base picture; very wide or tall shapes keep their true ratio (long side capped at 2048, short side at least 256)
  const k = base / Math.sqrt(aspect.w * aspect.h);
  let w = aspect.w * k, h = aspect.h * k;
  const cap = 2048 / Math.max(w, h);
  if (cap < 1) { w *= cap; h *= cap; }
  const floor = 256 / Math.min(w, h);
  if (floor > 1) { w *= floor; h *= floor; }
  const snap = (v: number) => Math.max(256, Math.min(2048, Math.round(v / step) * step));
  return { width: snap(w), height: snap(h) };
}
