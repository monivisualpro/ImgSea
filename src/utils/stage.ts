/** Pixel size of the stage: the "after" picture's shape fitted into the available box (pure, tested). */
export function fitStage(boxW: number, boxH: number, picW: number, picH: number, margin = 24): { w: number; h: number } {
  if (!(boxW > 0 && boxH > 0 && picW > 0 && picH > 0)) return { w: 0, h: 0 };
  const aw = Math.max(1, boxW - margin * 2), ah = Math.max(1, boxH - margin * 2);
  const k = Math.min(aw / picW, ah / picH);
  return { w: Math.max(1, Math.round(picW * k)), h: Math.max(1, Math.round(picH * k)) };
}

