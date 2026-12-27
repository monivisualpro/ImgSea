import React, { useEffect, useState } from 'react';
import { Brush } from 'lucide-react';
import type { CatalogModel } from '../../types/studio';
import { imageUrl } from '../../services/studio';
import { Field, Modal, Slider, inputCls } from '../ui';
import { RegionFill } from '../RegionFill';

const toDataUrl = async (url: string): Promise<string> => {
  const r = await fetch(url); const b = await r.blob();
  return await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = () => rej(new Error('read')); f.readAsDataURL(b); });
};

/**
 * "Change an area" from the chat: paint over the part of a result you want to change, say what should be there,
 * and only that part is redrawn. Uses the same code as Create ▸ Image to Image ▸ Change an area.
 */
export const AreaEditDialog: React.FC<{ pictureId: string | null; onClose: () => void; model: CatalogModel | undefined; blocker: string }> = ({ pictureId, onClose, model, blocker }) => {
  const [src, setSrc] = useState('');
  const [prompt, setPrompt] = useState('');
  const [strength, setStrength] = useState(0.7);
  const [err, setErr] = useState('');
  useEffect(() => {
    setSrc(''); setErr(''); setPrompt('');
    if (!pictureId) return undefined;
    let live = true;
    void toDataUrl(imageUrl(pictureId, 'image')).then((u) => { if (live) setSrc(u); }).catch(() => { if (live) setErr('That picture could not be opened.'); });
    return () => { live = false; };
  }, [pictureId]);
  return (
    <Modal open={Boolean(pictureId)} onClose={onClose} title="Change an area" wide>
      <div className="space-y-3" data-testid="area-dialog">
        <div className="flex items-center gap-2 text-xs text-dim"><Brush size={14} aria-hidden />Paint over the part to change, write what should be there, then press the blue button. The rest of the picture is kept.</div>
        <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
          <Field label="What should appear in the painted area?"><input className={inputCls} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="for example: a red leather sofa" dir="auto" data-testid="area-prompt" /></Field>
          <Field label="Strength" hint="Low stays close to what is there."><Slider value={strength} min={0.1} max={1} step={0.05} onChange={setStrength} format={(v) => v.toFixed(2)} /></Field>
        </div>
        {err && <div className="text-xs text-[#FF5C70]" role="alert">{err}</div>}
        {src ? <RegionFill image={src} kind="area" model={model} prompt={prompt} negative="" strength={strength} blocker={blocker} /> : !err && <div className="text-sm text-dim">Opening the picture…</div>}
      </div>
    </Modal>
  );
};
