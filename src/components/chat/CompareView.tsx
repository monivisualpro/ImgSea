import React, { useEffect } from 'react';
import { imageUrl } from '../../services/studio';
import { BeforeAfter } from '../BeforeAfter';

/** Before / after wipe of two generated pictures, both kept in one aligned frame, with zoom (wheel) and pan (middle button). */
export const CompareView: React.FC<{ a: string; b: string; onClose: () => void }> = ({ a, b, onClose }) => {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col" role="dialog" aria-label="Compare two pictures" data-testid="compare-view">
      <div className="flex items-center gap-2 p-3"><button onClick={onClose} className="w-9 h-9 rounded-full bg-black/60 text-white text-lg" aria-label="Close">×</button><span className="text-sm text-ink">Compare: left is the earlier picture, right is the newer one. Wheel zooms, middle mouse button moves.</span></div>
      <BeforeAfter className="grow min-h-0" before={imageUrl(a, 'image')} after={imageUrl(b, 'image')} beforeLabel="Earlier" afterLabel="Newer" resetKey={`${a}|${b}`} />
    </div>
  );
};
