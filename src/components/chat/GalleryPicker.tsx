import React, { useEffect, useState } from 'react';
import { Button, Modal } from '../ui';
import { studio, imageUrl } from '../../services/studio';
import type { GalleryItem } from '../../types/studio';

/** Pick pictures from the gallery to attach to the message. */
export const GalleryPicker: React.FC<{ open: boolean; onClose: () => void; onPick: (items: GalleryItem[]) => void; limit: number }> = ({ open, onClose, onPick, limit }) => {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState('');
  useEffect(() => { if (open) setSel([]); }, [open]);
  useEffect(() => {
    if (!open || !studio) return undefined;
    const t = setTimeout(() => { void studio!.gallery.list({ limit: 120, query: q.trim() || undefined }).then((r) => { if (r && Array.isArray(r.items)) setItems(r.items); }); }, 150);
    return () => clearTimeout(t);
  }, [open, q]);
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= limit ? s : [...s, id]));
  return (
    <Modal open={open} onClose={onClose} title="Add from gallery" wide>
      <input className="w-full rounded-[10px] bg-[var(--bg-main)] border border-(color:--border-subtle) px-3 py-2 text-xs text-ink placeholder:text-faint mb-3" placeholder="Search prompts" aria-label="Search gallery" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2 max-h-[52vh] overflow-auto" data-testid="gallery-picker-grid">
        {items.map((it) => (
          <li key={it.id}>
            <button aria-pressed={sel.includes(it.id)} aria-label={`Picture: ${it.prompt.slice(0, 60)}`} onClick={() => toggle(it.id)} className={`relative block w-full aspect-square rounded-[10px] overflow-hidden border-2 ${sel.includes(it.id) ? 'border-[#36C8FF]' : 'border-transparent'}`}>
              <img src={imageUrl(it.id, 'thumb')} alt="" className="w-full h-full object-cover" loading="lazy" />
              {sel.includes(it.id) && <span className="absolute top-1 right-1 rounded-full bg-[#36C8FF] text-[#080F1C] text-[10px] font-bold w-5 h-5 inline-flex items-center justify-center" aria-hidden>{sel.indexOf(it.id) + 1}</span>}
            </button>
          </li>))}
      </ul>
      {!items.length && <div className="text-xs text-faint py-6 text-center">No pictures yet.</div>}
      <div className="flex items-center gap-2 mt-3"><span className="text-[11px] text-faint grow">Up to {limit} pictures</span><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!sel.length} onClick={() => { onPick(sel.map((id) => items.find((x) => x.id === id)).filter((x): x is GalleryItem => Boolean(x))); onClose(); }} data-testid="gallery-picker-attach">Attach {sel.length || ''}</Button></div>
    </Modal>
  );
};
