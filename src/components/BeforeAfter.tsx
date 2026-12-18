import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ZoomView } from './ZoomView';
import { fitStage } from '../utils/stage';

interface Props {
  /** URL of the picture shown on the LEFT of the line ("before"). */
  before: string;
  /** URL of the picture shown on the RIGHT of the line ("after"). */
  after: string;
  beforeLabel?: string;
  afterLabel?: string;
  /** Changing this resets zoom and the slider. */
  resetKey?: string | number;
  className?: string;
}

/**
 * Before | After wipe with zoom. Both pictures live in ONE stage with the same size and position, and are scaled together
 * (wheel = zoom at the cursor, middle button / Space / hand tool = pan), so every detail stays exactly on top of its twin
 * at any zoom. Pictures of a different shape are fitted (contained) in the same frame, centred.
 */
export const BeforeAfter: React.FC<Props> = ({ before, after, beforeLabel = 'Before', afterLabel = 'After', resetKey, className }) => {
  const [pos, setPos] = useState(50);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const wrap = useRef<HTMLDivElement>(null);
  const afterImg = useRef<HTMLImageElement>(null);

  useEffect(() => { setPos(50); }, [resetKey, before, after]);
  useLayoutEffect(() => {
    const el = wrap.current; if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el); window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    setNat(null);
    const im = new Image();
    im.onload = () => setNat({ w: im.naturalWidth, h: im.naturalHeight });
    im.src = after;
  }, [after]);
  useEffect(() => { setSize(nat ? fitStage(box.w, box.h, nat.w, nat.h) : null); }, [box, nat]);

  const line = Math.max(1, 2 / zoom);
  return (
    <div className={className} data-testid="before-after">
      <div ref={wrap} className="relative w-full h-full min-h-0">
        <ZoomView className="absolute inset-0" resetKey={`${resetKey ?? ''}${before}${after}`} onZoom={setZoom}
          actualScale={() => (nat && size && size.w ? nat.w / size.w : null)}>
          {size && size.w > 0 && (
            <div className="relative shrink-0 select-none" style={{ width: size.w, height: size.h }} data-testid="ba-stage" data-stage-w={size.w} data-stage-h={size.h}>
              <img ref={afterImg} src={after} alt={afterLabel} draggable={false} className="absolute inset-0 w-full h-full object-contain" data-testid="ba-after" />
              <img src={before} alt={beforeLabel} draggable={false} className="absolute inset-0 w-full h-full object-contain" data-testid="ba-before" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
              <div className="absolute top-0 bottom-0 bg-[#36C8FF] pointer-events-none" style={{ left: `calc(${pos}% - ${line / 2}px)`, width: line }} aria-hidden />
            </div>
          )}
        </ZoomView>
        <span className="absolute left-16 top-4 z-10 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-ink pointer-events-none">{beforeLabel}</span>
        <span className="absolute right-4 top-4 z-10 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-semibold text-ink pointer-events-none">{afterLabel}</span>
        <div className="absolute left-1/2 -translate-x-1/2 bottom-3 z-10 w-[min(420px,40%)]" onPointerDown={e => e.stopPropagation()}>
          <input type="range" min={0} max={100} step={0.5} value={pos} onChange={e => setPos(Number(e.target.value))} aria-label="Slide between before and after" className="w-full accent-accent" data-testid="ba-slider" />
        </div>
      </div>
    </div>
  );
};
