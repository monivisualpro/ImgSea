import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ModelBuilder } from '../components/ModelBuilder';
import { studio } from '../services/studio';
import { useStudio } from '../state/StudioContext';
import { Button, Card, Chip, Modal, TransferPanel, cx, inputCls, Field } from '../components/ui';
import { formatBytes } from '../utils/format';
import type { CatalogModel, Choices, InspectResult } from '../types/studio';


/** Licence and usage details of one model: what you may do with it, the conditions, and how to get good results. */
const LicenseInfo: React.FC<{ m: CatalogModel; open?: boolean }> = ({ m, open }) => (
  <details open={open} className="rounded-[12px] bg-inset border border-line/70 p-3 text-[11px] leading-relaxed text-dim" data-testid="license-info">
    <summary className="cursor-pointer font-semibold text-ink">Licence &amp; usage: {m.license.name} · {m.license.commercial ? 'commercial use OK' : 'non-commercial only'}</summary>
    <div className="space-y-2 pt-2">
      {m.license.summary && <div><b className="text-ink">What you may do: </b>{m.license.summary}</div>}
      {m.license.conditions && m.license.conditions.length > 0 && <div><b className="text-ink">Conditions</b><ul className="list-disc pl-4 space-y-0.5">{m.license.conditions.map(c => <li key={c}>{c}</li>)}</ul></div>}
      {m.usage && <div><b className="text-ink">How to use it: </b>{m.usage}</div>}
      {m.contentNote && <div className="text-[#FFB547]">{m.contentNote}</div>}
      {m.minEngineBuild ? <div className="text-[#FFB547]" data-testid="engine-needed">Needs image engine build {m.minEngineBuild} or newer (Settings: engine channel "Latest", then Install engine).</div> : null}
      <div className="flex gap-3 pt-0.5">
        {m.license.url && <a href={m.license.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">Read the licence</a>}
        {m.license.source && <a href={m.license.source} target="_blank" rel="noreferrer" className="text-accent hover:underline">Model page</a>}
      </div>
    </div>
  </details>
);

const fitTone = { great: 'good', ok: 'accent', slow: 'warn', no: 'bad' } as const;

function defaultGB(m: CatalogModel, choices: Choices = {}): number {
  let sum = 0;
  for (const [key, c] of Object.entries(m.components)) {
    if (c.optional && choices.optional && choices.optional[key] === false) continue;
    if (c.quants && c.quants.length) {
      const id = (choices.quants && choices.quants[key]) || c.default;
      sum += (c.quants.find(q => q.id === id) || c.quants[0]).gb;
    } else sum += c.gb || 0;
  }
  return sum;
}

/* --------------------------------- download dialog --------------------------------- */

const DownloadDialog: React.FC<{ model: CatalogModel | null; onClose: () => void; onStart: (m: CatalogModel, c: Choices) => void }> = ({ model, onClose, onStart }) => {
  const [info, setInfo] = useState<InspectResult | null>(null);
  const [choices, setChoices] = useState<Choices>({});
  const [loading, setLoading] = useState(false);
  const [understood, setUnderstood] = useState(false);

  useEffect(() => {
    if (!model || !studio) return;
    setInfo(null); setUnderstood(false);
    const start: Choices = { quants: model.choices?.quants || {}, optional: model.choices?.optional || {} };
    setChoices(start);
    setLoading(true);
    void studio.models.inspect({ modelId: model.id, choices: start }).then(r => { setInfo(r); setLoading(false); });
  }, [model]);

  if (!model) return null;
  const set = (patch: Choices) => {
    const next: Choices = { quants: { ...(choices.quants || {}), ...(patch.quants || {}) }, optional: { ...(choices.optional || {}), ...(patch.optional || {}) } };
    setChoices(next);
    if (studio) void studio.models.inspect({ modelId: model.id, choices: next }).then(setInfo);
  };
  const totalGB = info?.plan ? info.plan.totalGB : defaultGB(model, choices);
  const needsAck = Boolean(model.contentNote);
  const gated = info?.problems.find(p => p.code === 'gated');

  return (
    <Modal open={Boolean(model)} onClose={onClose} title={`Download ${model.name}`} wide>
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          <Chip tone={model.license.commercial ? 'good' : 'warn'}>{model.license.name}{model.license.commercial ? ' · commercial use OK' : ' · non-commercial'}</Chip>
          <Chip tone={fitTone[model.fit.level]} title={model.fit.detail}>{model.fit.label}</Chip>
          <Chip>needs ≥ {model.hardware.minVramGB} GB GPU · {model.hardware.minRamGB} GB RAM</Chip>
        </div>
        {model.contentNote && <div className="rounded-[12px] border border-[#FFB547]/30 bg-[#FFB547]/[0.06] p-3 text-ink">{model.contentNote}</div>}
        <LicenseInfo m={model} open />

        {loading && <div className="text-dim">Reading the repositories on Hugging Face…</div>}
        {info?.problems.map(p => (
          <div key={p.repo} className="rounded-[12px] border border-[#FF5C70]/30 bg-[#FF5C70]/[0.06] p-3 text-ink">
            <b>{p.repo}</b>: {p.message}
            {p.code === 'gated' && <div className="pt-2"><Button size="sm" onClick={() => void studio?.app.openExternal(`https://huggingface.co/${p.repo}`)}>Open the licence page</Button></div>}
          </div>
        ))}
        {info?.planError && (
          <div className="rounded-[12px] border border-[#FF5C70]/30 bg-[#FF5C70]/[0.06] p-3 text-ink space-y-1">
            <div>{info.planError.message}</div>
            {info.planError.available.length > 0 && <div className="text-dim">Files found there: {info.planError.available.slice(0, 8).join(', ')}</div>}
          </div>
        )}

        {info && Object.entries(info.options).map(([key, c]) => (
          <div key={key} className="rounded-[14px] bg-inset border border-line/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-ink">{c.label}</div>
              {c.optional && (
                <label className="flex items-center gap-1.5 text-dim"><input type="checkbox" className="accent-accent" checked={choices.optional?.[key] !== false} onChange={e => set({ optional: { [key]: e.target.checked } })} />Include</label>
              )}
            </div>
            {c.fixed ? (
              <div className="text-dim">{(c.gb || 0).toFixed(2)} GB{c.available === false ? ' — not found in the repository' : ''}</div>
            ) : (
              <div className="grid gap-1.5">
                {c.options.map(o => {
                  const active = (choices.quants?.[key] || c.default) === o.id;
                  return (
                    <label key={o.id} className={cx('flex items-center gap-3 rounded-[10px] border px-3 py-2 cursor-pointer', active ? 'border-accent/50 bg-accent/5' : 'border-line/70', o.available === false && 'opacity-40 cursor-not-allowed')}>
                      <input type="radio" name={`${model.id}-${key}`} className="accent-accent" disabled={o.available === false} checked={active} onChange={() => set({ quants: { [key]: o.id } })} />
                      <span className="font-mono text-ink w-16">{o.id}</span>
                      <span className="text-dim w-16">{o.gb.toFixed(1)} GB</span>
                      <span className="text-faint flex-1">{o.available === false ? 'not in the repository' : o.note}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {needsAck && (
          <label className="flex items-start gap-2 text-ink"><input type="checkbox" className="accent-accent mt-0.5" checked={understood} onChange={e => setUnderstood(e.target.checked)} />I understand and I will follow the law and the model's licence.</label>
        )}

        <div className="flex items-center justify-between pt-1">
          <div className="text-dim">
            {(info?.reuse?.bytes || 0) > 0
              ? <>New download: <b className="text-ink">{Math.max(0, totalGB - info!.reuse!.bytes / 1e9).toFixed(1)} GB</b> · {(info!.reuse!.bytes / 1e9).toFixed(1)} GB is already on your disk from another model and is reused (no second copy)</>
              : <>Total download: <b className="text-ink">{totalGB.toFixed(1)} GB</b></>}
            {' '}· resumable, files already on disk are kept{gated ? ' · needs a Hugging Face token' : ''}</div>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={loading || !info?.plan || (needsAck && !understood)} onClick={() => { onStart(model, choices); onClose(); }}>Download</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};

/* --------------------------------- custom model dialog --------------------------------- */

import { LinkImportForm } from '../components/LinkImportForm';

const CustomDialog: React.FC<{ open: boolean; onClose: () => void; onAdded: () => void }> = ({ open, onClose, onAdded }) => {
  const { toast } = useStudio();
  const [name, setName] = useState('My model');
  const [src, setSrc] = useState<'files' | 'link'>('files');
  const [type, setType] = useState<'single' | 'split'>('single');
  const [mode, setMode] = useState<'copy' | 'move' | 'link'>('copy');
  const [files, setFiles] = useState<Record<string, string>>({});
  const [edits, setEdits] = useState(false);
  const [maxRefs, setMaxRefs] = useState(3);
  const [busy, setBusy] = useState<{ done: number; total: number; name: string } | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const isBusy = !!busy;
  useEffect(() => { if (isBusy) cancelRef.current?.focus(); }, [isBusy]);
  const [err, setErr] = useState('');
  useEffect(() => studio?.models.onImportProgress?.((p) => setBusy({ done: p.done, total: p.total, name: p.name })), []);
  const pick = async (key: string) => { const p = await studio?.app.selectModelFile(key); if (p) setFiles(f => ({ ...f, [key]: p })); };
  const fields: [string, string, string][] = type === 'single'
    ? [['model', 'Checkpoint (.safetensors / .ckpt / .gguf)', 'One file that holds everything.']]
    : [['diffusion', 'Diffusion model (.gguf / .safetensors)', 'The main image model. Required.'], ['vae', 'VAE', 'Optional. Turns the result into a picture.'], ['llm', 'Text encoder / LLM', 'Optional. For example Qwen3 or Qwen2.5 (.gguf).'], ['llm_vision', 'Vision encoder', 'Optional. For models that also read pictures.'], ['clip_l', 'CLIP-L', 'Optional. Used by SD3, SDXL and FLUX.1 style models.'], ['clip_g', 'CLIP-G', 'Optional. Used by SDXL and SD3.'], ['t5xxl', 'T5-XXL', 'Optional. Used by FLUX.1, SD3, Chroma.'], ['tokenizer', 'Tokenizer file', 'Optional. Only for models whose page says they need one. GGUF text encoders already contain theirs.']];
  const required = type === 'single' ? ['model'] : ['diffusion'];
  const ok = required.every(k => files[k]) && !busy;
  const modes: [typeof mode, string, string][] = [['copy', 'Copy into the shared folders', 'Safest. Your original files stay where they are.'], ['move', 'Move into the shared folders', 'Saves disk space. The original is removed only after the copy is checked.'], ['link', 'Keep files where they are', 'Nothing is copied. Do not move or rename the files later.']];
  const go = async () => {
    setErr(''); setBusy({ done: 0, total: 1, name: '' });
    const r = await studio!.models.importFiles({ name, files, mode, edit: edits, maxRefs });
    setBusy(null);
    if (r.ok) { toast(`Model added${r.reusedBytes ? ` (${(r.reusedBytes / 1e9).toFixed(1)} GB were already there and reused)` : ''}.`, 'ok'); onAdded(); onClose(); setFiles({}); }
    else setErr(r.error || 'Could not add the model.');
  };
  return (
    <Modal open={open} onClose={() => { if (!busy) onClose(); }} title="Add my own model">
      <div className="space-y-3 text-xs" data-testid="import-dialog">
        <div role="radiogroup" aria-label="Where the model comes from" className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-inset border border-line/70">
          {([['files', 'Files on this computer'], ['link', 'From a link']] as const).map(([id, l]) => (
            <button key={id} type="button" role="radio" aria-checked={src === id} disabled={Boolean(busy)} onClick={() => setSrc(id)} data-testid={`src-${id}`} className={cx('h-8 rounded-[9px] text-xs font-medium', src === id ? 'bg-accent/20 text-ink' : 'text-dim hover:text-ink')}>{l}</button>
          ))}
        </div>
        {src === 'link' ? <LinkImportForm onAdded={() => { onAdded(); onClose(); }} /> : (<>
        <div className="text-dim">Use model files you already have, for example from Hugging Face. The app puts each part in the right shared folder (diffusion_models, vae, text_encoders…). Any model the engine supports works (FLUX, SDXL, SD 1.x/3.x, Z-Image, Chroma and more).</div>
        <Field label="Name"><input value={name} onChange={e => setName(e.target.value)} className={inputCls} /></Field>
        <div className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-inset border border-line/70">
          {([['single', 'One file'], ['split', 'Separate parts']] as const).map(([id, l]) => <button key={id} disabled={Boolean(busy)} onClick={() => { setType(id); setFiles({}); }} className={cx('py-1.5 rounded-[8px] font-semibold', type === id ? 'bg-raised text-accent' : 'text-faint')}>{l}</button>)}
        </div>
        {fields.map(([key, label, tip]) => (
          <Field key={key} label={label}>
            <div className="flex gap-2"><div className={cx(inputCls, 'flex-1 truncate text-dim')} title={files[key]}>{files[key] || 'No file chosen'}</div>
              <Button size="sm" disabled={Boolean(busy)} onClick={() => void pick(key)}>Browse…</Button>
              {files[key] && <Button size="sm" disabled={Boolean(busy)} aria-label={`Clear ${label}`} onClick={() => setFiles(f => { const n = { ...f }; delete n[key]; return n; })}>Clear</Button>}</div>
            <div className="text-[11px] text-faint pt-0.5">{tip}</div>
          </Field>
        ))}
        <label className="flex items-start gap-2 rounded-[10px] border border-line/70 px-3 py-2 cursor-pointer" data-testid="import-edit-row">
          <input type="checkbox" checked={edits} disabled={Boolean(busy)} onChange={e => setEdits(e.target.checked)} data-testid="import-edit" className="mt-0.5 accent-accent" />
          <span><b className="text-ink">This model edits pictures by instruction</b><br /><span className="text-faint">Tick for editing models such as Qwen-Image Edit or FLUX.2 klein. Image to Image then offers "Edit by instruction". For Qwen-Image Edit also add its vision encoder (mmproj) under Separate parts.</span>
            {edits && <span className="flex items-center gap-2 pt-1 text-dim">Pictures it accepts at once <input type="number" min={1} max={10} value={maxRefs} onChange={e => setMaxRefs(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} aria-label="Pictures it accepts at once" data-testid="import-maxrefs" className={cx(inputCls, 'w-16 py-1')} /></span>}</span>
        </label>
        <div role="radiogroup" aria-label="How to add the files" className="space-y-1">
          {modes.map(([id, l, tip]) => (
            <label key={id} className={cx('flex items-start gap-2 rounded-[10px] border px-3 py-2 cursor-pointer', mode === id ? 'border-[#36C8FF] bg-[#36C8FF]/10' : 'border-line/70')}>
              <input type="radio" name="import-mode" checked={mode === id} disabled={Boolean(busy)} onChange={() => setMode(id)} data-testid={`import-${id}`} className="mt-0.5 accent-accent" />
              <span><b className="text-ink">{l}</b><br /><span className="text-faint">{tip}</span></span>
            </label>
          ))}
        </div>
        <div className="sticky bottom-0 -mx-1 px-1 pt-2 pb-1 bg-[var(--bg-panel)] border-t border-line/60 space-y-2" data-testid="import-footer">
          {busy && <div role="status" className="space-y-1" data-testid="import-progress"><div className="h-2 rounded-full bg-inset overflow-hidden"><div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.round((busy.done / Math.max(1, busy.total)) * 100))}%` }} /></div><div className="text-faint">{busy.name ? `Copying ${busy.name}… ` : 'Checking files… '}{Math.round((busy.done / Math.max(1, busy.total)) * 100)}%</div></div>}
          {err && <div role="alert" className="text-[#FF8A8A]" data-testid="import-error">{err}</div>}
          <div className="flex justify-end gap-2 pt-1">
            {busy ? <button ref={cancelRef} type="button" className="px-3 py-1.5 rounded-lg border border-line bg-inset hover:bg-line/40" onClick={() => void studio?.models.importCancel()}>Cancel import</button> : <Button onClick={onClose}>Cancel</Button>}
            <Button variant="primary" disabled={!ok} onClick={() => void go()} data-testid="import-add">Add</Button>
          </div>
        </div>
        </>)}
      </div>
    </Modal>
  );
};

/* ------------------------------------- page ------------------------------------- */

import { UpscalerModels } from '../components/UpscaleDialog';
import { useUpscalers } from '../state/useUpscalers';
import { useVision } from '../state/useVision';
import { ModelCard as VisionCard } from '../components/editor/AiToolsDock';
import { useChatSetup } from '../state/useChatSetup';
import { ChatModelGrid } from '../components/chat/ChatModelGrid';

export const ModelsPage: React.FC = () => {
  const { models, refreshModels, downloads, toast, settings, setPage } = useStudio();
  const [filter, setFilter] = useState<'all' | 'installed' | 'fits' | 'commercial'>('all');
  const [dialog, setDialog] = useState<CatalogModel | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [disk, setDisk] = useState<{ bytes: number; path: string } | null>(null);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const upscalers = useUpscalers();
  const vision = useVision();
  const chatSetup = useChatSetup();

  useEffect(() => { if (studio) void studio.models.disk().then(setDisk); }, [models]);
  const [cprob, setCprob] = useState<{ folder: string; rejected: { file: string; id?: string; problems: string[] }[] } | null>(null);
  useEffect(() => { if (studio?.models.catalogProblems) void studio.models.catalogProblems().then(setCprob).catch(() => setCprob(null)); }, [models]);
  const [lay, setLay] = useState<{ pending: number; savedBytes: number; movedBytes: number; models: number; canUndo: boolean } | null>(null);
  const [layBusy, setLayBusy] = useState<string | null>(null);
  const loadLay = () => { if (studio?.models.layoutState) void studio.models.layoutState().then(setLay).catch(() => setLay(null)); };
  useEffect(loadLay, [models]);
  useEffect(() => studio?.models.onLayoutProgress?.((p) => setLayBusy(`Moving files… ${p.done} of ${p.total}`)), []);
  const organise = async () => {
    if (!lay || !window.confirm(`Move ${lay.pending} model files from ${lay.models} models into shared folders (diffusion_models, vae, text_encoders, llm…)?\n\nFiles that two models both have are kept once${lay.savedBytes ? ` (frees ${(lay.savedBytes / 1e9).toFixed(1)} GB)` : ''}. Nothing is downloaded. You can undo this afterwards. Models that are loaded will be unloaded first.`)) return;
    setLayBusy('Moving files…');
    const r = await studio!.models.layoutApply(); setLayBusy(null);
    toast(r.ok ? `Done: ${r.done} files organised.` : (r.error || 'Could not organise the models.'), r.ok ? 'ok' : 'error'); loadLay(); await refreshModels();
  };
  const undoLay = async () => {
    if (!window.confirm('Put the files back into one folder per model?')) return;
    setLayBusy('Putting files back…'); const r = await studio!.models.layoutUndo(); setLayBusy(null);
    toast(r.ok ? `Restored ${r.restored} files.` : (r.error || 'Could not undo.'), r.ok ? 'ok' : 'error'); loadLay(); await refreshModels();
  };

  // Models the owner already has on disk: found by file name, marked installed where they are (nothing is copied or moved).
  const [findBusy, setFindBusy] = useState(false);
  const [found, setFound] = useState<{ folder?: string; scanned: number; unfinished: number; list: { id: string; name: string; files: string[] }[] } | null>(null);
  useEffect(() => {
    if (!studio?.models.adoptAuto) return;
    let alive = true;
    void studio.models.adoptAuto().then(async r => {
      if (alive && r.ok && r.adopted && r.adopted.length) { toast(`Found ${r.adopted.length} model${r.adopted.length > 1 ? 's' : ''} you already have: ${r.adopted.map(a => a.name).join(', ')}.`, 'ok'); await refreshModels(); }
    }).catch(() => { /* the button below still works */ });
    return () => { alive = false; };
  }, []);  // eslint-disable-line react-hooks/exhaustive-deps
  const findModels = async () => {
    const folder = await studio!.app.selectFolder();
    if (!folder) return;
    setFindBusy(true);
    const r = await studio!.models.adoptPreview({ folder });
    setFindBusy(false);
    if (!r.ok) { toast(r.error || 'Could not look through that folder.', 'error'); return; }
    setFound({ folder, scanned: r.scanned || 0, unfinished: (r.unfinished || []).length, list: r.found || [] });
  };
  const useFound = async () => {
    if (!found) return;
    setFindBusy(true);
    const r = await studio!.models.adoptApply({ folder: found.folder, ids: found.list.map(f => f.id) });
    setFindBusy(false); setFound(null);
    toast(r.ok ? `${(r.adopted || []).length} model${(r.adopted || []).length === 1 ? '' : 's'} added. Your files were not moved.` : (r.error || 'Could not add them.'), r.ok ? 'ok' : 'error');
    await refreshModels();
  };

  const shown = useMemo(() => models.filter(m => (
    filter === 'installed' ? m.state === 'installed' : filter === 'fits' ? m.fit.level === 'great' || m.fit.level === 'ok' : filter === 'commercial' ? m.license.commercial : true
  )), [models, filter]);

  const start = async (m: CatalogModel, choices: Choices) => {
    setBusy(b => ({ ...b, [m.id]: true }));
    const r = await studio!.models.download({ modelId: m.id, choices });
    setBusy(b => ({ ...b, [m.id]: false }));
    await refreshModels();
    if (r.ok) toast(`${m.name} is ready.`, 'ok');
    else if (!r.paused) toast(r.error || 'Download failed.', 'error');
  };

  const remove = async (m: CatalogModel) => {
    if (!window.confirm(m.adopted ? `Remove ${m.name} from the list? Your model files stay where they are; this only forgets them.` : `Delete ${m.name} from your computer? You can download it again later.`)) return;
    await (m.custom ? studio!.models.removeCustom(m.id) : studio!.models.remove(m.id));
    await refreshModels();
  };

  return (
    <div className="h-full overflow-auto p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-ink">Models</h1>
          <div className="text-xs text-dim pt-1">Pick the model that fits your PC. Downloads are fast (several connections), verified, and resume where they stopped.</div>
        </div>
        <div className="flex items-center gap-2">
          {disk && <span className="text-[11px] text-faint">{formatBytes(disk.bytes)} used · <button className="hover:text-accent underline" onClick={() => void studio?.app.reveal(disk.path)}>open folder</button></span>}
          <Button size="sm" data-testid="find-models" disabled={findBusy} title="Look through a folder for models you already downloaded and use them where they are (nothing is copied or moved)" onClick={() => void findModels()}>{findBusy ? 'Looking…' : 'Find models I already have'}</Button>
          <Button size="sm" data-testid="open-builder" title="Build a model from separate parts, each from its own link, with licence and tags" onClick={() => setBuilderOpen(true)}>+ Build a model from parts</Button>
          <Button size="sm" onClick={() => setCustomOpen(true)}>+ Add my own model</Button>
          <Button size="sm" data-testid="open-catalog-folder" title="Drop a .json model description here to add a downloadable model without an app update" onClick={() => void studio?.models.openCatalogFolder?.()}>Model descriptions folder</Button>
        </div>
      </div>

      {cprob && Array.isArray(cprob.rejected) && cprob.rejected.length > 0 && (
        <div role="alert" className="rounded-[14px] border border-[#FF8A8A]/50 bg-raised/50 px-4 py-3 text-xs text-dim space-y-1" data-testid="catalog-problems">
          <div><b className="text-ink">{cprob.rejected.length} model description{cprob.rejected.length > 1 ? 's' : ''} in <code>catalog.d</code> {cprob.rejected.length > 1 ? 'were' : 'was'} ignored:</b></div>
          {cprob.rejected.map((r, i) => <div key={i}><code>{r.file}</code>{r.id ? <> ({r.id})</> : null}: {r.problems.join('; ')}</div>)}
        </div>
      )}
      {found && (
        <div role="region" aria-label="Models found" className="rounded-[14px] border border-accent/40 bg-raised/50 px-4 py-3 text-xs text-dim space-y-2" data-testid="found-box">
          {found.list.length ? <>
            <div><b className="text-ink">Found {found.list.length} model{found.list.length > 1 ? 's' : ''}</b> in <code>{found.folder}</code> (looked at {found.scanned} files). They will be used where they are: nothing is copied, moved or deleted.</div>
            <ul className="space-y-0.5">{found.list.map(f => <li key={f.id} data-testid={`found-${f.id}`}><b className="text-ink">{f.name}</b> <span className="text-faint">· {f.files.length} files</span></li>)}</ul>
          </> : <div data-testid="found-none"><b className="text-ink">No new models found</b> in <code>{found.folder}</code> (looked at {found.scanned} files). Models are recognised by their file name, for example <code>flux2-vae.safetensors</code> or <code>Qwen3-4B-Q4_K_M.gguf</code>. If yours has another name, use <b>+ Add my own model</b>.{found.unfinished ? <> {found.unfinished} model{found.unfinished > 1 ? 's have' : ' has'} an unfinished download; open its card and press Download to finish it.</> : null}</div>}
          <div className="flex gap-2">
            {found.list.length > 0 && <Button size="sm" variant="primary" data-testid="found-use" disabled={findBusy} onClick={() => void useFound()}>Use {found.list.length > 1 ? 'them' : 'it'}</Button>}
            <Button size="sm" data-testid="found-close" onClick={() => setFound(null)}>{found.list.length ? 'Not now' : 'Close'}</Button>
          </div>
        </div>
      )}
      {lay && (lay.pending > 0 || lay.canUndo) && (
        <div className="rounded-[14px] border border-line bg-raised/50 px-4 py-3 flex flex-wrap items-center gap-3 text-xs text-dim" data-testid="layout-banner">
          <span className="grow min-w-[240px]">{lay.pending > 0
            ? <><b className="text-ink">Shared folders.</b> {lay.pending} files in {lay.models} model folders can move into ComfyUI-style folders (<code>diffusion_models</code>, <code>vae</code>, <code>text_encoders</code>, <code>llm</code>). {lay.savedBytes > 0 ? <>Duplicates are kept once: frees <b className="text-ink">{(lay.savedBytes / 1e9).toFixed(1)} GB</b>. </> : null}New downloads already go there.</>
            : <><b className="text-ink">Shared folders are on.</b> Models share their files in <code>diffusion_models</code>, <code>vae</code>, <code>text_encoders</code> and <code>llm</code>.</>}</span>
          {layBusy ? <span className="text-accent" role="status">{layBusy}</span> : <>
            {lay.pending > 0 && <Button size="sm" variant="primary" data-testid="layout-apply" onClick={() => void organise()}>Organise now</Button>}
            {lay.canUndo && <Button size="sm" data-testid="layout-undo" onClick={() => void undoLay()}>Undo</Button>}
          </>}
        </div>
      )}

      {settings && !settings.hasToken && <div className="text-[11px] text-faint">Some repositories need a free Hugging Face token. Add it in <button className="text-accent hover:underline" onClick={() => setPage('settings')}>Environment</button> if a download says it needs permission.</div>}

      <div className="flex gap-1.5">
        {([['all', 'All'], ['installed', 'Installed'], ['fits', 'Fits my PC'], ['commercial', 'Commercial OK']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setFilter(id)} className={cx('px-3 py-1.5 rounded-full text-xs font-semibold border', filter === id ? 'bg-accent/10 border-accent/40 text-accent' : 'bg-raised border-line text-dim')}>{label}</button>
        ))}
      </div>

      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))' }}>
        {shown.map(m => {
          const p = downloads[m.id];
          const active = (busy[m.id] || m.downloading) && p && p.status === 'downloading';
          return (
            <Card key={m.id} className="p-5 space-y-3 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-ink">{m.name}</div>
                  <div className="text-[11px] text-faint">{m.vendor}</div>
                </div>
                {m.state === 'installed' ? <Chip tone="good">Installed</Chip> : m.state === 'partial' ? <Chip tone="warn">Incomplete</Chip> : <Chip>~{defaultGB(m).toFixed(1)} GB</Chip>}
              </div>
              <div className="text-xs text-dim leading-relaxed">{m.tagline}</div>
              <div className="flex flex-wrap gap-1.5">
                {m.badges.map(b => <Chip key={b} tone={b === 'Recommended' ? 'accent' : 'neutral'}>{b}</Chip>)}
                <Chip tone={m.license.commercial ? 'good' : 'warn'}>{m.license.name}</Chip>
                {m.tasks.includes('edit') && <Chip tone="accent">Image editing</Chip>}
                <Chip tone={fitTone[m.fit.level]} title={m.fit.detail}>{m.fit.label}</Chip>
              </div>
              <LicenseInfo m={m} />
              {m.state === 'partial' && !active && <div className="text-[11px] text-[#FFB547]">Some parts are missing or unfinished ({m.missing.slice(0, 2).join(', ')}{m.missing.length > 2 ? '…' : ''}). Press Download to finish — finished files are kept.</div>}
              {active && p && <TransferPanel p={p} running />}
              {p && p.status === 'error' && !active && <div className="text-[11px] text-[#FF5C70]">{p.error}</div>}
              <div className="flex gap-2 mt-auto pt-1">
                {active ? (
                  <Button size="sm" variant="warn" onClick={() => void studio?.models.pause(m.id)}>Pause</Button>
                ) : m.state === 'installed' ? (
                  <>
                    <Button size="sm" variant="primary" onClick={() => setPage('create')}>Use</Button>
                    {!m.custom && <Button size="sm" onClick={() => setDialog(m)}>Change version</Button>}
                    {m.custom && <label className="flex items-center gap-1.5 text-[11px] text-dim cursor-pointer" title="Turn on if this model can edit pictures from an instruction (Qwen-Image Edit, FLUX.2 klein…)"><input type="checkbox" className="accent-accent" checked={m.tasks.includes('edit')} data-testid={`edit-toggle-${m.id}`} onChange={async e => { await studio!.models.updateCustom({ id: m.id, edit: e.target.checked, maxRefs: m.maxRefs ?? 3 }); await refreshModels(); toast(e.target.checked ? 'Edit by instruction is now on for this model.' : 'Edit by instruction is off.', 'ok'); }} />Edits by instruction</label>}
                    <Button size="sm" variant="danger" onClick={() => void remove(m)}>Delete</Button>
                  </>
                ) : m.custom ? (
                  <Button size="sm" variant="danger" onClick={() => void remove(m)}>Remove</Button>
                ) : (
                  <>
                    <Button size="sm" variant="primary" onClick={() => setDialog(m)}>{m.state === 'partial' ? 'Finish download' : 'Download'}</Button>
                    {m.state === 'partial' && <Button size="sm" variant="danger" onClick={() => void remove(m)}>Delete</Button>}
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <div className="space-y-2 pt-2" data-testid="chat-models-section">
        <div>
          <h2 className="text-base font-bold text-ink">Chat models (Prompt tab)</h2>
          <div className="text-xs text-dim">Language models that write and improve your prompts. Models you already downloaded for FLUX.2, Z-Image or Qwen Edit show up here by themselves. The chat engine that runs them is in Settings ▸ Environment.</div>
        </div>
        <ChatModelGrid ready={chatSetup.ready} recommended={chatSetup.recommended} progress={chatSetup.modelProgress} refresh={chatSetup.refresh} />
      </div>

      <div className="space-y-2 pt-2">
        <div>
          <h2 className="text-base font-bold text-ink">Upscalers</h2>
          <div className="text-xs text-dim">Make any image 2×–8× larger and sharper. They run on the same engine as your image models, so there is nothing else to install. Open an image in the Gallery and press Upscale.</div>
        </div>
        <UpscalerModels api={upscalers} />
      </div>

      <div className="space-y-2 pt-2" data-testid="editor-helpers">
        <div>
          <h2 className="text-base font-bold text-ink">Editor AI helpers</h2>
          <div className="text-xs text-dim">Small models used by the Edit tab for object selection and background removal. They run on this computer. They also download automatically the first time you use those tools, so this is optional.</div>
        </div>
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {vision.models.map(m => <VisionCard key={m.id} m={m} v={vision} />)}
        </div>
      </div>

      <DownloadDialog model={dialog} onClose={() => setDialog(null)} onStart={(m, c) => void start(m, c)} />
      <ModelBuilder open={builderOpen} onClose={() => setBuilderOpen(false)} onAdded={() => void refreshModels()} />
      <CustomDialog open={customOpen} onClose={() => setCustomOpen(false)} onAdded={() => void refreshModels()} />
    </div>
  );
};
