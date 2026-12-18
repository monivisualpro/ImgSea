import React, { useState } from 'react';
import { studio } from '../services/studio';
import { useStudio } from '../state/StudioContext';
import { Button, Field, cx, inputCls } from './ui';
import { formatBytes } from '../utils/format';
import type { LinkFile, LinkLookup, LinkPart } from '../types/studio';

const PARTS: [LinkPart, string][] = [
  ['skip', 'Do not use'], ['diffusion', 'Diffusion model'], ['model', 'Checkpoint (all in one)'], ['vae', 'VAE'], ['llm', 'Text encoder / LLM'], ['llm_vision', 'Vision encoder'],
  ['clip_l', 'CLIP-L'], ['clip_g', 'CLIP-G'], ['t5xxl', 'T5-XXL'], ['tokenizer', 'Tokenizer file'], ['lora', 'LoRA (not a model)'],
];

/** Paste a Hugging Face / GitHub / direct link: see its files, pick the parts, add it to the model manager, then use its Download button. */
export const LinkImportForm: React.FC<{ onAdded: () => void }> = ({ onAdded }) => {
  const { toast, refreshModels } = useStudio();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState<Extract<LinkLookup, { ok: true }> | null>(null);
  const [files, setFiles] = useState<LinkFile[]>([]);
  const [name, setName] = useState('');
  const [edits, setEdits] = useState(false);
  const [maxRefs, setMaxRefs] = useState(3);

  const look = async () => {
    setErr(''); setInfo(null); setBusy(true);
    try {
      const r = await studio!.models.linkLookup(url.trim());
      if (!r.ok) { setErr(r.error); return; }
      setInfo(r); setName(r.title);
      // start with the files most likely needed: the first main model, one of each helper part; the rest unticked
      const taken = new Set<string>(); let main = false;
      setFiles(r.files.map(f => {
        const isMain = f.part === 'diffusion' || f.part === 'model';
        const use = f.part !== 'lora' && (isMain ? !main : !taken.has(f.part));
        if (use) { if (isMain) main = true; taken.add(f.part); }
        return { ...f, part: use ? f.part : 'skip' };
      }));
    } finally { setBusy(false); }
  };
  const setPart = (i: number, part: LinkPart) => setFiles(fs => fs.map((f, j) => (j === i ? { ...f, part } : f)));
  const chosen = files.filter(f => f.part !== 'skip');
  const total = chosen.reduce((n, f) => n + f.size, 0);
  const dup = chosen.some((f, i) => chosen.findIndex(g => g.part === f.part) !== i);
  const hasMain = chosen.some(f => f.part === 'diffusion' || f.part === 'model');
  const add = async () => {
    if (!info) return; setBusy(true); setErr('');
    const r = await studio!.models.linkAdd({ name: name.trim() || info.title, source: info.source, page: info.page, repo: info.repo, files: chosen, edit: edits, maxRefs });
    setBusy(false);
    if (!r.ok) { setErr(r.error || 'Could not add it.'); return; }
    await refreshModels();
    toast('Added to your models. Press Download on its card to get the files.', 'ok');
    onAdded();
  };
  return (
    <div className="space-y-3" data-testid="link-form">
      <div className="text-dim">Paste a link from <b>Hugging Face</b>, <b>GitHub</b> (repository or release) or a direct file address. The model is added to the Models page, where its <b>Download</b> button fetches the files with several fast connections, a progress bar and resume.</div>
      <Field label="Link">
        <div className="flex gap-2">
          <input value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && url.trim() && !busy) void look(); }} placeholder="https://huggingface.co/owner/model" className={cx(inputCls, 'flex-1')} aria-label="Model link" data-testid="link-url" />
          <Button disabled={!url.trim() || busy} onClick={() => void look()} data-testid="link-lookup">{busy && !info ? 'Looking…' : 'Look up'}</Button>
        </div>
      </Field>
      {err && <div role="alert" className="text-[#FF8A8A]" data-testid="link-error">{err}</div>}
      {info && (
        <div className="space-y-3" data-testid="link-result">
          <div className="text-faint">Found {files.length} model file{files.length === 1 ? '' : 's'} on {info.source === 'huggingface' ? 'Hugging Face' : info.source === 'github' ? 'GitHub' : 'the web'}. Choose what each one is for. Untick what you do not need.</div>
          {info.note && <div className="text-[#FFB547]">{info.note}</div>}
          <Field label="Name"><input value={name} onChange={e => setName(e.target.value)} className={inputCls} data-testid="link-name" /></Field>
          <ul className="max-h-56 overflow-auto rounded-[10px] border border-line/70 divide-y divide-line/40" data-testid="link-files">
            {files.map((f, i) => (
              <li key={f.path + i} className="flex items-center gap-2 px-2 py-1.5">
                <span className="flex-1 min-w-0 truncate" title={f.path}><span className="text-ink">{f.path}</span> <span className="text-faint">{f.size ? formatBytes(f.size) : 'size shown when the download starts'}</span></span>
                <select value={f.part} onChange={e => setPart(i, e.target.value as LinkPart)} aria-label={`What ${f.path} is for`} className={cx(inputCls, 'w-44 py-1')} data-testid="link-part">
                  {PARTS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
                </select>
              </li>
            ))}
          </ul>
          <label className="flex items-start gap-2 rounded-[10px] border border-line/70 px-3 py-2 cursor-pointer">
            <input type="checkbox" checked={edits} onChange={e => setEdits(e.target.checked)} className="mt-0.5 accent-accent" data-testid="link-edit" />
            <span><b className="text-ink">This model edits pictures by instruction</b>{edits && <span className="flex items-center gap-2 pt-1 text-dim">Pictures it accepts at once <input type="number" min={1} max={10} value={maxRefs} onChange={e => setMaxRefs(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} aria-label="Pictures it accepts at once" className={cx(inputCls, 'w-16 py-1')} /></span>}</span>
          </label>
          {dup && <div className="text-[#FF8A8A]" role="alert">Two files have the same job. Each part can have only one file.</div>}
          {!hasMain && chosen.length > 0 && <div className="text-[#FFB547]">One file must be the main model: set it to "Diffusion model" or "Checkpoint".</div>}
          <div className="text-faint">Check the model's licence on its page before selling images: <button type="button" className="underline text-accent" onClick={() => void studio?.app.openExternal(info.page)}>open the page</button>.</div>
          <div className="flex items-center justify-end gap-3 pt-1 sticky bottom-0 bg-[var(--bg-panel)] border-t border-line/60 -mx-1 px-1 py-2">
            <span className="text-dim" data-testid="link-total">{chosen.length} file{chosen.length === 1 ? '' : 's'}{total ? `, ${formatBytes(total)}` : ''}</span>
            <Button variant="primary" disabled={busy || !chosen.length || dup || !hasMain} onClick={() => void add()} data-testid="link-add">Add to my models</Button>
          </div>
        </div>
      )}
    </div>
  );
};
