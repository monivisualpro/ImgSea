import React, { useEffect } from 'react';
import { Button } from '../ui';
import { ZoomView } from '../ZoomView';

/** Viewer for pictures that are not in the gallery yet (the ones you attached): zoom, pan, save, send back to the chat. */
export const PictureViewer: React.FC<{ src: string; name?: string; onClose: () => void; onAsk: () => void; onEdit: () => void }> = ({ src, name = 'picture', onClose, onAsk, onEdit }) => {
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  const save = () => { const a = document.createElement('a'); a.href = src; a.download = `${name}.${src.startsWith('data:image/png') ? 'png' : 'jpg'}`; a.click(); };
  return (
    <div className="fixed inset-0 z-50 bg-black/90 flex flex-col" role="dialog" aria-label="Picture viewer" data-testid="picture-viewer">
      <div className="flex items-center gap-2 p-3">
        <button onClick={onClose} className="w-9 h-9 rounded-full bg-black/60 text-white text-lg" aria-label="Close">×</button>
        <span className="grow" />
        <Button size="sm" variant="primary" onClick={() => { onAsk(); onClose(); }}>Ask about this picture</Button>
        <Button size="sm" onClick={() => { onEdit(); onClose(); }}>Edit it</Button>
        <Button size="sm" onClick={save}>Save as…</Button>
      </div>
      <div className="grow relative min-h-0">
        <ZoomView className="absolute inset-0" resetKey={src.slice(-40)}>
          <img src={src} alt="Attached picture, large" draggable={false} style={{ maxWidth: 'calc(100% - 3rem)', maxHeight: 'calc(100% - 3rem)' }} className="object-contain rounded-[12px]" />
        </ZoomView>
      </div>
    </div>
  );
};
