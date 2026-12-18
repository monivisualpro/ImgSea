import { useCallback, useState } from 'react';

/** Width of a side panel that the user can drag wider or narrower; remembered between runs. */
export function useSideWidth(key: string, def: number, min = 300, max = 760) {
  const clamp = useCallback((w: number) => Math.round(Math.max(min, Math.min(max, Number.isFinite(w) ? w : def))), [min, max, def]);
  const [width, setW] = useState<number>(() => { try { return clamp(Number(localStorage.getItem(key) || def)); } catch { return def; } });
  const set = useCallback((w: number) => { const c = clamp(w); setW(c); try { localStorage.setItem(key, String(c)); } catch { /* storage blocked */ } }, [clamp, key]);
  return { width, set, min, max, def };
}

/** The drag handle on the edge of a side panel (the panel must be `relative`). Drag, arrow keys (Shift = bigger steps), double-click to reset. */
export const SideResizer: React.FC<{ w: ReturnType<typeof useSideWidth>; label: string; edge?: 'right' | 'left'; testId?: string }> = ({ w, label, edge = 'right', testId }) => {
  const dir = edge === 'right' ? 1 : -1;
  return (
    <div role="separator" aria-orientation="vertical" aria-label={`Drag to make ${label} wider or narrower (or use the left and right arrow keys; double-click resets)`} aria-valuemin={w.min} aria-valuemax={w.max} aria-valuenow={w.width} tabIndex={0} data-testid={testId ?? 'side-resize'}
      className={`absolute top-0 bottom-0 w-2 cursor-col-resize z-20 hover:bg-[#36C8FF]/40 focus-visible:bg-[#36C8FF]/60 touch-none ${edge === 'right' ? 'right-0 -mr-1' : 'left-0 -ml-1'}`}
      onDoubleClick={() => w.set(w.def)}
      onPointerDown={(e) => {
        e.preventDefault(); const startX = e.clientX, startW = w.width;
        const move = (ev: PointerEvent) => w.set(startW + dir * (ev.clientX - startX));
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 120 : 40;
        if (e.key === 'ArrowRight') { e.preventDefault(); w.set(w.width + dir * step); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); w.set(w.width - dir * step); }
        else if (e.key === 'Home') { e.preventDefault(); w.set(w.min); } else if (e.key === 'End') { e.preventDefault(); w.set(w.max); }
      }} />
  );
};
