import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ImagePlus } from 'lucide-react';
import { RATIOS, SCALES, nearestRatio, sizeFor, type SizeScale } from '../../services/chat/ratio';

export interface RatioChoice { ratio: string; scale: SizeScale; count: number }

const Shape: React.FC<{ w: number; h: number; active?: boolean }> = ({ w, h, active }) => {
  const k = 22 / Math.max(w, h);
  return <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><rect x={13 - (w * k) / 2} y={13 - (h * k) / 2} width={Math.max(3, w * k)} height={Math.max(3, h * k)} rx="2.5" fill="none" stroke={active ? '#36C8FF' : 'currentColor'} strokeWidth="1.6" /></svg>;
};

/** Picture shape, size and number of pictures, in one pop-up next to the send button. */
export const RatioMenu: React.FC<{ value: RatioChoice; onChange: (v: RatioChoice) => void; modelName: string; base: { width: number; height: number } | null; matchSize: { width: number; height: number } | null; disabled?: boolean }> = ({ value, onChange, modelName, base, matchSize, disabled }) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  const match = matchSize ? nearestRatio(matchSize.width, matchSize.height) : null;
  const cur = value.ratio === 'auto' ? null : value.ratio === 'match' ? match : RATIOS.find((r) => r.id === value.ratio) || null;
  const label = value.ratio === 'auto' ? 'Auto' : value.ratio === 'match' ? (match ? `Like picture (${match.id})` : 'Like picture') : value.ratio;
  const size = base && (cur || value.ratio === 'auto') ? (cur ? sizeFor(cur.w, cur.h, base, value.scale) : base) : null;
  const set = (p: Partial<RatioChoice>) => onChange({ ...value, ...p });
  return (
    <div className="relative" ref={box}>
      <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open} data-testid="ratio-button"
        className="flex items-center gap-1.5 rounded-full bg-raised px-3 h-9 text-xs text-ink hover:bg-raised/70 disabled:opacity-50" title="Shape, size and number of pictures" aria-label={`Picture shape ${label}, ${value.count} per prompt. Change shape, size and number of pictures`}>
        <span className="text-accent"><Shape w={cur?.w ?? 4} h={cur?.h ?? 3} active /></span>
        <span className="font-semibold">{label}</span><span className="text-dim">×{value.count}</span><ChevronDown size={12} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label="Picture shape and size" data-testid="ratio-menu" className="absolute bottom-full right-0 mb-2 z-30 w-[420px] max-w-[92vw] rounded-[20px] border border-(color:--border-subtle) bg-[var(--bg-panel)] shadow-2xl p-3 space-y-3">
          <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Aspect ratio">
            {RATIOS.map((r) => (
              <button key={r.id} role="radio" aria-checked={value.ratio === r.id} onClick={() => set({ ratio: r.id })}
                className={`flex items-center gap-3 rounded-[14px] px-3 py-2 text-left ${value.ratio === r.id ? 'bg-raised text-ink' : 'text-dim hover:bg-raised/60'}`}>
                <Shape w={r.w} h={r.h} active={value.ratio === r.id} /><span><span className="block text-sm font-semibold text-ink">{r.id}</span><span className="block text-[11px]">{r.label}</span></span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button role="radio" aria-checked={value.ratio === 'auto'} onClick={() => set({ ratio: 'auto' })} className={`rounded-[12px] px-3 py-2 text-xs text-left ${value.ratio === 'auto' ? 'bg-raised text-ink' : 'text-dim hover:bg-raised/60'}`}><b className="text-ink">Auto</b><span className="block text-[11px]">The assistant or the model decides</span></button>
            <button role="radio" aria-checked={value.ratio === 'match'} disabled={!matchSize} onClick={() => set({ ratio: 'match' })} className={`rounded-[12px] px-3 py-2 text-xs text-left disabled:opacity-40 ${value.ratio === 'match' ? 'bg-raised text-ink' : 'text-dim hover:bg-raised/60'}`}><b className="text-ink flex items-center gap-1"><ImagePlus size={12} aria-hidden />Like my picture</b><span className="block text-[11px]">{matchSize ? `Attached picture: ${match?.id}` : 'Attach a picture first'}</span></button>
          </div>
          <div>
            <div className="text-[11px] text-faint px-1 pb-1">Size {size ? `· ${size.width}×${size.height} px` : ''}</div>
            <div className="grid grid-cols-3 gap-1 rounded-[14px] bg-inset p-1" role="radiogroup" aria-label="Size">
              {SCALES.map((s) => <button key={s.id} role="radio" aria-checked={value.scale === s.id} onClick={() => set({ scale: s.id })} className={`rounded-[10px] py-1.5 text-xs font-semibold ${value.scale === s.id ? 'bg-raised text-ink' : 'text-dim'}`}>{s.label}</button>)}
            </div>
            <div className="text-[10px] text-faint px-1 pt-1">Large uses more graphics memory and time. Sizes stay between 256 and 2048 pixels.</div>
          </div>
          <div>
            <div className="text-[11px] text-faint px-1 pb-1">Pictures per prompt</div>
            <div className="grid grid-cols-4 gap-1 rounded-[14px] bg-inset p-1" role="radiogroup" aria-label="Pictures per prompt">
              {[1, 2, 3, 4].map((n) => <button key={n} role="radio" aria-checked={value.count === n} onClick={() => set({ count: n })} className={`rounded-[10px] py-1.5 text-xs font-semibold ${value.count === n ? 'bg-raised text-ink' : 'text-dim'}`}>×{n}</button>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
