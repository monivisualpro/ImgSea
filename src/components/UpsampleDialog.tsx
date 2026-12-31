import React, { useCallback, useEffect, useRef, useState } from 'react';
import { studio } from '../services/studio';
import { Button, Modal } from './ui';

export interface UpsampleInput { prompt: string; images?: string[]; width?: number; height?: number }

/**
 * Shows what the prompt upsampler wrote before anything is drawn. The person can edit it, draw with it,
 * draw with their own words instead, or cancel.
 */
export const UpsampleDialog: React.FC<{ open: boolean; input: UpsampleInput | null; modelName?: string; modelId?: string; onUse: (text: string) => void; onOriginal: () => void; onClose: () => void }> = ({ open, input, modelName, modelId, onUse, onOriginal, onClose }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = useRef(0);

  const go = useCallback(async () => {
    if (!studio || !input) return;
    const id = ++run.current;
    setBusy(true); setError('');
    try {
      const r = await studio.chat.upsample({ modelId: modelId || undefined, prompt: input.prompt, images: input.images, width: input.width, height: input.height });
      if (id !== run.current) return;
      if (r.ok && r.text) setText(r.text); else if (!r.aborted) setError(r.error || 'The upsampler could not write a prompt.');
    } catch (e) { if (id === run.current) setError(e instanceof Error ? e.message : 'The upsampler could not write a prompt.'); }
    finally { if (id === run.current) setBusy(false); }
  }, [input, modelId]);

  useEffect(() => { if (open && input) { setText(''); void go(); } else run.current++; }, [open, input, go]);

  return (
    <Modal open={open} onClose={onClose} title="Prompt upsampler" wide>
      <div className="space-y-3" data-testid="upsample-dialog">
        <div className="text-xs text-dim leading-relaxed">{modelName ? `${modelName} ` : 'The upsampler '}rewrites your short request into the long description the picture model likes. Check it, change it if you want, then draw.</div>
        <div>
          <div className="text-[11px] font-semibold text-faint mb-1">Your prompt</div>
          <div className="text-xs text-ink rounded-[10px] border border-line/70 bg-inset p-2 max-h-24 overflow-auto" data-testid="upsample-original">{input?.prompt}</div>
        </div>
        <div>
          <div className="text-[11px] font-semibold text-faint mb-1">Expanded prompt</div>
          {busy ? (
            <div className="rounded-[10px] border border-line/70 bg-inset p-4 text-xs text-dim" role="status" data-testid="upsample-busy">Loading the upsampler and writing the prompt… the first time can take a minute.</div>
          ) : (
            <textarea value={text} onChange={e => setText(e.target.value)} rows={10} aria-label="Expanded prompt" data-testid="upsample-text" placeholder={error ? '' : 'Nothing yet.'} className="w-full rounded-[10px] border border-line bg-inset text-sm text-ink p-2 leading-relaxed" />
          )}
          {error && <div className="text-xs text-[#FF7A8A] mt-1" role="alert" data-testid="upsample-error">{error}</div>}
        </div>
        <div className="flex flex-wrap gap-2 justify-end">
          <Button size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" onClick={() => void go()} disabled={busy} data-testid="upsample-again">Write again</Button>
          <Button size="sm" onClick={onOriginal} disabled={busy} data-testid="upsample-original-go">Draw with my prompt</Button>
          <Button size="sm" variant="primary" onClick={() => onUse(text.trim())} disabled={busy || !text.trim()} data-testid="upsample-use">Draw with this</Button>
        </div>
      </div>
    </Modal>
  );
};
