import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Star } from 'lucide-react';
import { studio, imageUrl } from '../../services/studio';
import { useStudio } from '../../state/StudioContext';
import { GenProgress } from './GenProgress';
import type { GalleryItem } from '../../types/studio';

export const DRAG_ITEM = 'application/x-studio-item';
export const GALLERY_MIN = 240;
export const GALLERY_MAX = 800;
export const clampW = (w: number) => Math.max(GALLERY_MIN, Math.min(GALLERY_MAX, Math.round(w)));

/** Collapsible strip with every picture you generated. Click to open large, drag into the message box, or press + to attach. */
export const GalleryPanel: React.FC<{ onOpen: (items: GalleryItem[], index: number) => void; onAttach: (item: GalleryItem) => void; onItems: (items: GalleryItem[]) => void; width: number; onWidth: (w: number) => void }> = ({ onOpen, onAttach, onItems, width, onWidth }) => {
  const { gen, galleryVersion, cancelGeneration } = useStudio();
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [fav, setFav] = useState(false);
  const [q, setQ] = useState('');
  const load = useCallback(async () => {
    if (!studio) return;
    const r = await studio.gallery.list({ limit: 80, favorites: fav || undefined, query: q.trim() || undefined });
    if (r && Array.isArray(r.items)) { setItems(r.items); setTotal(typeof r.total === "number" ? r.total : r.items.length); onItems(r.items); }
  }, [fav, q, onItems]);
  useEffect(() => { const t = setTimeout(() => void load(), 150); return () => clearTimeout(t); }, [load, galleryVersion, gen.running]);
  return (
    <aside className="relative shrink-0 border-l border-(color:--border-subtle) bg-[var(--bg-panel)] flex flex-col" style={{ width }} aria-label="Gallery" data-testid="gallery-panel">
      <div role="separator" aria-orientation="vertical" aria-label="Drag to make the gallery wider or narrower (or use the left and right arrow keys)" aria-valuemin={GALLERY_MIN} aria-valuemax={GALLERY_MAX} aria-valuenow={width} tabIndex={0} data-testid="gallery-resize"
        className="absolute left-0 top-0 bottom-0 w-2 -ml-1 cursor-col-resize z-10 hover:bg-[#36C8FF]/40 focus-visible:bg-[#36C8FF]/60 touch-none"
        onPointerDown={(e) => { e.preventDefault(); const startX = e.clientX, startW = width; const move = (ev: PointerEvent) => onWidth(clampW(startW + (startX - ev.clientX))); const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); }}
        onKeyDown={(e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); onWidth(clampW(width + 40)); } else if (e.key === 'ArrowRight') { e.preventDefault(); onWidth(clampW(width - 40)); } }} />
      <div className="p-3 space-y-2">
        <div className="flex items-center gap-2"><span className="text-sm font-semibold text-ink grow">Gallery</span><span className="text-[11px] text-faint">{total} pictures</span>
          <button aria-pressed={fav} aria-label="Only favourites" title="Only favourites" onClick={() => setFav((v) => !v)} className={fav ? 'text-[#FFB547]' : 'text-faint hover:text-ink'}><Star size={15} fill={fav ? 'currentColor' : 'none'} /></button></div>
        <input className="w-full rounded-[10px] bg-[var(--bg-main)] border border-(color:--border-subtle) px-2.5 py-1.5 text-xs text-ink placeholder:text-faint" placeholder="Search prompts" aria-label="Search gallery" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="text-[10px] text-faint">Click to enlarge · drag a picture into the message box · + to attach</div>
      </div>
      <div className="grow overflow-auto px-3 pb-3">
        {gen.running && <div className="mb-2 rounded-[12px] border border-(color:--primary-blue)/40 p-2.5"><GenProgress gen={gen} onCancel={cancelGeneration} compact /></div>}
        <ul className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(112px,1fr))]" data-testid="gallery-grid">
          {items.map((it, i) => (
            <li key={it.id} className="group relative aspect-square rounded-[10px] overflow-hidden bg-[var(--bg-main)] border border-(color:--border-subtle)">
              <button className="absolute inset-0" onClick={() => onOpen(items, i)} aria-label={`Open picture: ${it.prompt.slice(0, 60)}`}>
                <img src={imageUrl(it.id, 'thumb')} alt="" draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG_ITEM, it.id); e.dataTransfer.effectAllowed = 'copy'; }} className="w-full h-full object-cover" loading="lazy" />
              </button>
              <button className="absolute bottom-1 right-1 opacity-0 group-hover:opacity-100 focus:opacity-100 rounded-full bg-black/70 text-white p-1.5" aria-label="Attach to the message" title="Attach to the message" onClick={() => onAttach(it)}><Plus size={13} /></button>
              {it.favorite && <Star size={11} className="absolute top-1 left-1 text-[#FFB547]" fill="currentColor" aria-label="Favourite" />}
            </li>
          ))}
        </ul>
        {!items.length && !gen.running && <div className="text-xs text-faint py-6 text-center">{q || fav ? 'No pictures match.' : 'Pictures you generate appear here.'}</div>}
      </div>
    </aside>
  );
};
