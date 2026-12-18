import React, { useState } from 'react';
import { studio } from '../services/studio';
import { useStudio } from '../state/StudioContext';
import { Button, Field, Modal, cx, inputCls } from './ui';
import { formatBytes } from '../utils/format';
import type { LinkFile, LinkLookup, LinkPart } from '../types/studio';

const PART_LABEL: Record<string, string> = {
  diffusion: 'Diffusion model', model: 'Checkpoint (all in one)', vae: 'VAE', llm: 'Text encoder / LLM', llm_vision: 'Vision encoder (mmproj)',
  clip_l: 'CLIP-L', clip_g: 'CLIP-G', t5xxl: 'T5-XXL', tokenizer: 'Tokenizer file',
};
const PART_TIP: Record<string, string> = {
  diffusion: 'The main image model. Tick several files (for example Q4 and Q8) to choose on the download screen.',
  model: 'One file that holds everything (SDXL style). Use instead of the parts below.',
  vae: 'Turns the result into a picture.', llm: 'The language model that reads your prompt (Qwen, Mistral…).',
  llm_vision: 'Lets a vision-language encoder see pictures (needed by some edit models).', clip_l: 'FLUX / SD3 helper.', clip_g: 'SD3 helper.', t5xxl: 'FLUX / Chroma text encoder.', tokenizer: 'A tokenizer.json some models need.',
};
interface PartRow { id: number; part: LinkPart; url: string; busy: boolean; err: string; info: Extract<LinkLookup, { ok: true }> | null; files: LinkFile[]; picked: number[]; def: number }

/** Lightbox for building a model out of separate parts, each from its own link, with licence, tags and editing info. */
export const ModelBuilder: React.FC<{ open: boolean; onClose: () => void; onAdded: () => void }> = ({ open, onClose, onAdded }) => {
  const { toast, refreshModels } = useStudio();
  const [name, setName] = useState('');
  const [page, setPage] = useState('');
  const [blurb, setBlurb] = useState('');
  const [licName, setLicName] = useState('');
  const [licUrl, setLicUrl] = useState('');
  const [comm, setComm] = useState<'yes' | 'no' | 'unsure'>('unsure');
  const [edit, setEdit] = useState(false);
  const [maxRefs, setMaxRefs] = useState(3);
  const [steps, setSteps] = useState('20');
  const [cfg, setCfg] = useState('5');
  const [tags, setTags] = useState('');
  const [rows, setRows] = useState<PartRow[]>([{ id: 1, part: 'diffusion', url: '', busy: false, err: '', info: null, files: [], picked: [], def: 0 }]);
  const [nextId, setNextId] = useState(2);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName(''); setPage(''); setBlurb(''); setLicName(''); setLicUrl(''); setComm('unsure'); setEdit(false); setMaxRefs(3); setSteps('20'); setCfg('5'); setTags(''); setErr('');
    setRows([{ id: nextId, part: 'diffusion', url: '', busy: false, err: '', info: null, files: [], picked: [], def: 0 }]); setNextId(n => n + 1);
  };
  const upd = (id: number, p: Partial<PartRow>) => setRows(rs => rs.map(r => (r.id === id ? { ...r, ...p } : r)));
  const used = new Set(rows.map(r => r.part));
  const addable = Object.keys(PART_LABEL).filter(k => !used.has(k as LinkPart) && !(k === 'model' && used.has('diffusion')) && !(k === 'diffusion' && used.has('model')));
  const look = async (r: PartRow) => {
    upd(r.id, { busy: true, err: '', info: null, files: [], picked: [] });
    const res = await studio!.models.linkLookup(r.url.trim());
    if (!res.ok) { upd(r.id, { busy: false, err: res.error }); return; }
    // only files of this part's kind are suggested first; everything else stays available below
    const files = [...res.files].sort((a, b) => Number(b.part === r.part) - Number(a.part === r.part) || a.path.localeCompare(b.path));
    const first = files.findIndex(f => f.part === r.part);
    upd(r.id, { busy: false, info: res, files, picked: first >= 0 ? [first] : [], def: first >= 0 ? first : 0 });
    if (!name.trim() && r.part === 'diffusion') setName(res.title);
    if (!page.trim() && r.part === 'diffusion') setPage(res.page);
  };
  const toggle = (r: PartRow, i: number) => {
    const has = r.picked.includes(i);
    const picked = has ? r.picked.filter(x => x !== i) : [...r.picked, i];
    upd(r.id, { picked, def: has && r.def === i ? (picked[0] ?? 0) : picked.length === 1 ? picked[0] : r.def });
  };
  const ready = rows.filter(r => r.info && r.picked.length);
  const hasMain = ready.some(r => r.part === 'diffusion' || r.part === 'model');
  const total = ready.reduce((n, r) => n + Math.max(...r.picked.map(i => r.files[i].size)), 0);
  const canAdd = name.trim().length > 0 && hasMain && !saving;

  const add = async () => {
    setErr(''); setSaving(true);
    const r = await studio!.models.linkBuild({
      name: name.trim(), page: page.trim() || undefined, blurb: blurb.trim() || undefined, edit, maxRefs, steps, cfg, tags: tags.split(',').map(t => t.trim()).filter(Boolean),
      license: { name: licName.trim() || undefined, url: licUrl.trim() || undefined, commercial: comm === 'yes' ? true : comm === 'no' ? false : null },
      parts: ready.map(x => ({ part: x.part, source: x.info!.source, repo: x.info!.repo, defaultIndex: Math.max(0, x.picked.indexOf(x.def)), choices: x.picked.map(i => ({ path: x.files[i].path, size: x.files[i].size, url: x.files[i].url })) })),
    });
    setSaving(false);
    if (!r.ok) { setErr(r.error || 'Could not add the model.'); return; }
    await refreshModels();
    toast('Added to your models. Press Download on its card to choose the quality and fetch the files.', 'ok');
    reset(); onAdded(); onClose();
  };

  return (
    <Modal open={open} onClose={() => { if (!saving) onClose(); }} title="Build a model from parts" wide>
      <div className="space-y-4 text-xs" data-testid="builder">
        <div className="text-dim">Pick each part of the model from its own link (they are often in different repositories), choose which quality files to offer, and describe the model. It then appears in Models with a Download button where you choose, for example, Q4 or Q8.</div>

        <section className="space-y-2" aria-label="Parts">
          <h3 className="text-sm font-bold text-ink">1. Parts</h3>
          {rows.map(r => (
            <div key={r.id} className="rounded-[12px] border border-line/70 p-3 space-y-2" data-testid={`part-${r.part}`}>
              <div className="flex items-center gap-2">
                <b className="text-ink">{PART_LABEL[r.part]}</b>
                {r.part === 'diffusion' || r.part === 'model' ? <span className="text-[#FFB547]">required</span> : <span className="text-faint">optional</span>}
                <span className="grow" />
                {rows.length > 1 && <Button size="sm" aria-label={`Remove part ${PART_LABEL[r.part]}`} onClick={() => setRows(rs => rs.filter(x => x.id !== r.id))}>Remove</Button>}
              </div>
              <div className="text-faint">{PART_TIP[r.part]}</div>
              <div className="flex gap-2">
                <input value={r.url} onChange={e => upd(r.id, { url: e.target.value })} onKeyDown={e => { if (e.key === 'Enter' && r.url.trim() && !r.busy) void look(r); }} placeholder="https://huggingface.co/owner/repository" aria-label={`Link for ${PART_LABEL[r.part]}`} className={cx(inputCls, 'flex-1')} data-testid="part-url" />
                <Button disabled={!r.url.trim() || r.busy} onClick={() => void look(r)} data-testid="part-lookup">{r.busy ? 'Looking…' : 'Look up'}</Button>
              </div>
              {r.err && <div role="alert" className="text-[#FF8A8A]" data-testid="part-error">{r.err}</div>}
              {r.info && (
                <div className="space-y-1">
                  <div className="text-faint">Tick the files to offer. {r.picked.length > 1 ? 'Choose which one is selected by default.' : 'Tick two or more (for example Q4 and Q8) to choose on the download screen.'}</div>
                  <ul className="max-h-44 overflow-auto rounded-[10px] border border-line/70 divide-y divide-line/40" data-testid="part-files">
                    {r.files.map((f, i) => (
                      <li key={f.path + i} className="flex items-center gap-2 px-2 py-1.5">
                        <input type="checkbox" className="accent-accent" checked={r.picked.includes(i)} onChange={() => toggle(r, i)} aria-label={`Offer ${f.path}`} data-testid="part-pick" />
                        <span className="flex-1 min-w-0 truncate" title={f.path}><span className="text-ink">{f.path}</span> <span className="text-faint">{f.size ? formatBytes(f.size) : 'size unknown'}</span></span>
                        {r.picked.length > 1 && r.picked.includes(i) && <label className="flex items-center gap-1 text-dim cursor-pointer"><input type="radio" name={`def-${r.id}`} className="accent-accent" checked={r.def === i} onChange={() => upd(r.id, { def: i })} data-testid="part-default" />default</label>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))}
          {addable.length > 0 && (
            <div className="flex items-center gap-2">
              <select aria-label="Add another part" className={cx(inputCls, 'w-64 py-1')} value="" data-testid="part-add" onChange={e => { const p = e.target.value as LinkPart; if (!p) return; setRows(rs => [...rs, { id: nextId, part: p, url: '', busy: false, err: '', info: null, files: [], picked: [], def: 0 }]); setNextId(n => n + 1); }}>
                <option value="">+ Add another part…</option>
                {addable.map(k => <option key={k} value={k}>{PART_LABEL[k]}</option>)}
              </select>
              <span className="text-faint">Files you already have on this computer: use <b>+ Add my own model</b>.</span>
            </div>
          )}
        </section>

        <section className="space-y-2" aria-label="About the model">
          <h3 className="text-sm font-bold text-ink">2. About the model</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Name"><input value={name} onChange={e => setName(e.target.value)} className={inputCls} data-testid="b-name" /></Field>
            <Field label="Model page link"><input value={page} onChange={e => setPage(e.target.value)} placeholder="https://huggingface.co/…" className={inputCls} data-testid="b-page" /></Field>
            <Field label="Licence name"><input value={licName} onChange={e => setLicName(e.target.value)} placeholder="Apache-2.0, FLUX.1 [dev] Non-Commercial…" className={inputCls} data-testid="b-licname" /></Field>
            <Field label="Licence link"><input value={licUrl} onChange={e => setLicUrl(e.target.value)} placeholder="https://…" className={inputCls} data-testid="b-licurl" /></Field>
          </div>
          <div role="radiogroup" aria-label="Commercial use" className="flex flex-wrap gap-2">
            {([['yes', 'Commercial use OK'], ['no', 'Non-commercial only'], ['unsure', 'Not sure yet']] as const).map(([id, l]) => (
              <label key={id} className={cx('flex items-center gap-1.5 rounded-full border px-3 py-1.5 cursor-pointer', comm === id ? 'border-[#36C8FF] bg-[#36C8FF]/10 text-ink' : 'border-line/70 text-dim')}>
                <input type="radio" name="b-comm" className="accent-accent" checked={comm === id} onChange={() => setComm(id)} data-testid={`b-comm-${id}`} />{l}
              </label>
            ))}
          </div>
          {comm === 'unsure' && <div className="text-faint">"Not sure" is saved as non-commercial until you have read the licence on the model page.</div>}
          <Field label="Short description (optional)"><input value={blurb} onChange={e => setBlurb(e.target.value)} className={inputCls} data-testid="b-blurb" /></Field>
          <label className="flex items-start gap-2 rounded-[10px] border border-line/70 px-3 py-2 cursor-pointer">
            <input type="checkbox" checked={edit} onChange={e => setEdit(e.target.checked)} className="mt-0.5 accent-accent" data-testid="b-edit" />
            <span><b className="text-ink">Edits pictures by instruction</b> <span className="text-faint">(Qwen-Image Edit, FLUX.2 klein…). Gives the model the Edit tag.</span>
              {edit && <span className="flex items-center gap-2 pt-1 text-dim">Pictures it accepts at once <input type="number" min={1} max={10} value={maxRefs} onChange={e => setMaxRefs(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} className={cx(inputCls, 'w-16 py-1')} /></span>}</span>
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            <Field label="Steps"><input type="number" min={1} max={150} value={steps} onChange={e => setSteps(e.target.value)} className={inputCls} data-testid="b-steps" /></Field>
            <Field label="Guidance (CFG)"><input type="number" min={0} max={30} step={0.1} value={cfg} onChange={e => setCfg(e.target.value)} className={inputCls} data-testid="b-cfg" /></Field>
            <Field label="Extra tags (comma separated)"><input value={tags} onChange={e => setTags(e.target.value)} placeholder="Fast, Poster, Text" className={inputCls} data-testid="b-tags" /></Field>
          </div>
        </section>

        <div className="sticky bottom-0 -mx-1 px-1 pt-2 pb-1 bg-[var(--bg-panel)] border-t border-line/60 space-y-2" data-testid="builder-footer">
          {!hasMain && ready.length > 0 && <div className="text-[#FFB547]">The main model is missing: look up the Diffusion model (or Checkpoint) part and tick a file.</div>}
          {err && <div role="alert" className="text-[#FF8A8A]" data-testid="builder-error">{err}</div>}
          <div className="flex items-center justify-end gap-3">
            <span className="text-dim" data-testid="builder-total">{ready.length} part{ready.length === 1 ? '' : 's'}{total ? `, up to ${formatBytes(total)}` : ''}</span>
            <Button onClick={onClose} disabled={saving}>Cancel</Button>
            <Button variant="primary" disabled={!canAdd} onClick={() => void add()} data-testid="builder-add">Add to my models</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
