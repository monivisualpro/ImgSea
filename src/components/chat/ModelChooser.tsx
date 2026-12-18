import React, { useEffect, useState } from 'react';
import { Button, Modal } from '../ui';

export interface ChooserItem { id: string; name: string; note?: string }

/** "Choose Models": the prompt (chat) model on the left, the image model on the right. */
export const ModelChooser: React.FC<{ open: boolean; onClose: () => void; chat: ChooserItem[]; image: ChooserItem[]; chatId: string; imageId: string; onSave: (chatId: string, imageId: string) => void }> = ({ open, onClose, chat, image, chatId, imageId, onSave }) => {
  const [c, setC] = useState(chatId);
  const [i, setI] = useState(imageId);
  useEffect(() => { if (open) { setC(chatId); setI(imageId); } }, [open, chatId, imageId]);
  const list = (items: ChooserItem[], value: string, set: (v: string) => void, label: string, empty: string) => (
    <div role="radiogroup" aria-label={label} className="space-y-1.5">
      {items.map((m) => (
        <button key={m.id} role="radio" aria-checked={value === m.id} onClick={() => set(m.id)} data-testid={`pick-${m.id}`}
          className={`w-full text-left rounded-[14px] border px-3 py-2 text-xs ${value === m.id ? 'border-(color:--primary-blue) bg-[#247BFF]/15 text-ink font-semibold' : 'border-transparent text-dim hover:bg-raised hover:text-ink'}`}>
          {m.name}{m.note && <span className="block text-[11px] font-normal text-faint">{m.note}</span>}
        </button>))}
      {!items.length && <div className="text-xs text-faint px-1">{empty}</div>}
    </div>
  );
  return (
    <Modal open={open} onClose={onClose} title="Choose Models" wide>
      <div className="grid grid-cols-[1fr_1px_1fr] gap-4" data-testid="model-chooser">
        <div><div className="text-sm font-semibold text-ink mb-2">Prompt Models</div>{list(chat, c, setC, 'Prompt model', 'No chat model yet. Add one in Models ▸ Chat models.')}</div>
        <div className="bg-[var(--border-subtle)]" aria-hidden />
        <div><div className="text-sm font-semibold text-ink mb-2">Image Models</div>{list(image, i, setI, 'Image model', 'No image model downloaded yet. See Models.')}</div>
      </div>
      <div className="text-[11px] text-faint mt-3">Plan mode uses the prompt model. Agent mode uses both: the prompt model writes the instruction, the image model draws or edits.</div>
      <div className="flex justify-end mt-3"><Button variant="primary" onClick={() => { onSave(c, i); onClose(); }} data-testid="models-save">Save</Button></div>
    </Modal>
  );
};
