import React, { useEffect, useRef, useState } from 'react';
import { studio } from '../../services/studio';
import { Button, Field, Modal, inputCls } from '../ui';
import { useChatSetup } from '../../state/useChatSetup';
import { BATCH_SCHEMA, autoSkillIds, batchMessages, buildSystem, newId } from '../../services/chat/agent';
import { parsePromptList } from '../../services/chat/card';
import type { CatalogModel } from '../../types/studio';
import type { ChatSkill } from '../../types/chat';

/** Batch Prompt helper: one idea in, N different prompts out, written by the local chat model. The owner reviews and edits them before they join the list. */
export const ChatPromptWriter: React.FC<{ open: boolean; onClose: () => void; imageModel: CatalogModel | null; onAdd: (prompts: string[]) => void }> = ({ open, onClose, imageModel, onAdd }) => {
  const setup = useChatSetup();
  const [idea, setIdea] = useState('');
  const [count, setCount] = useState(20);
  const [modelId, setModelId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState('');
  const [list, setList] = useState<string[]>([]);
  const [skills, setSkills] = useState<ChatSkill[]>([]);
  const req = useRef('');
  const stopped = useRef(false);
  useEffect(() => { if (open && studio) void studio.chat.skillsList().then((s) => Array.isArray(s) && setSkills(s)); }, [open]);
  useEffect(() => { if (!modelId && setup.ready[0]) setModelId(setup.ready[0].id); }, [setup.ready, modelId]);
  if (!studio) return null;
  const api = studio.chat;
  const blocker = !setup.engine?.hasEngine ? 'Install the chat engine first (Prompt tab or Settings ▸ Environment).' : !setup.ready.length ? 'Choose or download a chat model first (Prompt tab).' : '';

  const write = async () => {
    setBusy(true); setError(''); setList([]);
    const reqId = newId(); req.current = reqId;
    const n = Math.max(1, Math.min(500, Math.round(count)));
    const system = buildSystem({ model: imageModel, skills, chosen: autoSkillIds(skills, imageModel), canSeePictures: false, hasPictures: false });
    const CHUNK = 20;   // small steps keep every answer inside the chat model's length limit; earlier prompts are listed so it does not repeat them
    const all: string[] = [];
    stopped.current = false;
    try {
      while (all.length < n && !stopped.current) {
        const ask = Math.min(CHUNK, n - all.length);
        setProgress(`Writing prompts… ${all.length} of ${n}`);
        const avoid = all.length ? `\n\nAlready written (do not repeat these ideas):\n${all.slice(-60).map((x, i) => `${i + 1}. ${x.slice(0, 70)}`).join('\n')}` : '';
        const msgs = batchMessages(system, idea.trim() + avoid, ask);
        const r = await api.complete({ reqId, modelId, messages: msgs, json: BATCH_SCHEMA(ask) as unknown as Record<string, unknown>, temperature: 0.9, maxTokens: Math.min(8000, ask * 160 + 300) });
        if (r.aborted) { if (all.length) setList(all); return; }
        if (!r.ok) { setError(r.error || 'The chat model did not answer.'); if (all.length) setList(all); return; }
        const got = parsePromptList(r.text || '', ask).filter((x) => !all.includes(x));
        if (!got.length) { setError(all.length ? `Stopped at ${all.length} prompts: the last answer could not be read.` : 'The answer could not be read as a list of prompts. Try again, or ask for fewer prompts.'); break; }
        all.push(...got); setList([...all]);
      }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); if (all.length) setList(all); } finally { setBusy(false); setProgress(''); req.current = ''; void setup.refresh(); }
  };

  return (
    <Modal open={open} onClose={() => { if (busy) { stopped.current = true; if (req.current) void api.cancel(req.current); } onClose(); }} title="Write prompts with chat" wide>
      <div className="space-y-3" data-testid="chat-writer">
        <p className="text-xs text-dim">Describe one idea. The local chat model writes different prompts for {imageModel ? imageModel.name : 'your image model'}. Nothing is drawn: you review them first, then add them to the list.</p>
        <Field label="Your idea"><textarea className={`${inputCls} min-h-[70px]`} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Cozy coffee shop photos for an Instagram feed" dir="auto" disabled={busy} /></Field>
        <div className="flex flex-wrap gap-3 items-end">
          <Field label="How many (1–500)"><input type="number" min={1} max={500} className={`${inputCls} w-24`} value={count} onChange={(e) => setCount(Number(e.target.value))} disabled={busy} /></Field>
          <Field label="Chat model">
            <select className={inputCls} value={modelId} onChange={(e) => setModelId(e.target.value)} disabled={busy} aria-label="Chat model">{setup.ready.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          </Field>
          {busy ? <Button variant="warn" onClick={() => { stopped.current = true; void api.cancel(req.current); }}>Stop</Button>
            : <Button variant="primary" disabled={!idea.trim() || Boolean(blocker)} onClick={() => void write()} title={blocker}>Write prompts</Button>}
        </div>
        {blocker && <div className="text-[11px] text-[#FFB547]">{blocker}</div>}
        {busy && <div className="text-xs text-dim" role="status" data-testid="writer-progress">{progress || 'Writing…'} The chat model may need a minute to load the first time.</div>}
        {error && <div className="text-xs text-[#FF5C70]" role="alert">{error}</div>}
        {list.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-ink font-semibold">{list.length} prompts (edit or remove before adding)</div>
            <ul className="space-y-1.5 max-h-[300px] overflow-auto" data-testid="writer-list">
              {list.map((p, i) => (
                <li key={i} className="flex gap-2 items-start">
                  <textarea className={`${inputCls} text-xs min-h-[48px]`} value={p} dir="auto" aria-label={`Prompt ${i + 1}`} onChange={(e) => setList((l) => l.map((x, j) => (j === i ? e.target.value : x)))} />
                  <button className="text-faint hover:text-[#FF5C70] text-sm px-1" aria-label={`Remove prompt ${i + 1}`} onClick={() => setList((l) => l.filter((_, j) => j !== i))}>✕</button>
                </li>))}
            </ul>
            <div className="flex gap-2"><Button variant="primary" onClick={() => { onAdd(list.map((x) => x.trim()).filter(Boolean)); setList([]); onClose(); }}>Add {list.length} to the list</Button><Button onClick={() => void write()}>Write again</Button></div>
          </div>
        )}
      </div>
    </Modal>
  );
};
