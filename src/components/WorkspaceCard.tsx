import React, { useEffect, useState } from 'react';
import { studio } from '../services/studio';
import { useStudio } from '../state/StudioContext';
import { Button, cx, inputCls } from './ui';
import { formatBytes } from '../utils/format';
import type { WorkspaceInfo, WorkspacePart } from '../types/studio';

const FROM: Record<string, string> = { setting: 'set separately', workspace: 'in the workspace', default: 'default place' };

/** F3: one workspace folder for models, pictures, chats and engines. Copies, never deletes. */
export const WorkspaceCard: React.FC<{ onChanged?: () => void }> = ({ onChanged }) => {
  const { toast, refreshModels } = useStudio();
  const [info, setInfo] = useState<WorkspaceInfo | null>(null);
  const [dir, setDir] = useState('');
  const [preview, setPreview] = useState<{ parts: WorkspacePart[]; free: number | null } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string>('');
  const load = () => studio?.workspace.info().then(setInfo).catch(() => {});
  useEffect(() => { void load(); }, []);
  useEffect(() => studio?.workspace.onProgress?.((p) => setBusy(`Copying ${p.label} (${p.index + 1} of ${p.total})…`)), []);
  const choose = async () => {
    const d = await studio?.app.selectFolder(); if (!d) return;
    setDir(d); setErr(''); setPreview(null);
    const r = await studio!.workspace.preview(d);
    if (!r.ok) { setErr(r.error || 'This folder cannot be used.'); return; }
    setPreview({ parts: r.parts || [], free: r.freeBytes ?? null });
  };
  const apply = async (copy: boolean) => {
    setErr(''); setBusy(copy ? 'Copying…' : 'Switching…');
    const r = await studio!.workspace.apply({ dir, copy });
    setBusy('');
    if (!r.ok) { setErr(r.error || 'Could not switch.'); return; }
    setInfo(r.info || null); setPreview(null); setDir('');
    toast(copy ? 'Files copied and workspace switched. Your originals were not touched.' : 'Workspace switched.', 'ok');
    await refreshModels(); onChanged?.();
  };
  const clear = async () => {
    if (!window.confirm('Go back to the default folders? Nothing is deleted; files in the workspace stay where they are.')) return;
    const r = await studio!.workspace.clear(); if (r.ok) { setInfo(r.info || null); await refreshModels(); onChanged?.(); toast('Using the default folders again.', 'ok'); } else setErr(r.error || '');
  };
  const total = preview?.parts.reduce((n, p) => n + p.bytes, 0) ?? 0;
  const tooBig = preview && preview.free != null && total > preview.free;
  return (
    <div className="space-y-3" data-testid="workspace-card">
      <div className="text-[11px] text-dim">One folder for everything: <b>models</b>, <b>Output</b> (your pictures), <b>data/chats</b> and <b>runtime</b> (the engines). Folders you set one by one in Storage still win.</div>
      {info && (
        <div className="rounded-[10px] bg-inset border border-line/70 p-2 text-[11px] space-y-1" data-testid="workspace-paths">
          <div className="text-faint">{info.workspacePath ? <>Workspace: <b className="text-ink">{info.workspacePath}</b></> : 'No workspace folder chosen. The default places are used.'}{info.freeBytes != null ? <> · {formatBytes(info.freeBytes)} free</> : null}</div>
          {info.items.map(i => <div key={i.key} className="flex gap-2"><span className="w-32 shrink-0 text-faint">{i.label}</span><span className="flex-1 truncate text-dim" title={i.path}>{i.path}</span><span className="text-faint">{FROM[i.from]}</span></div>)}
        </div>
      )}
      <div className="flex gap-2 flex-wrap">
        <Button size="sm" disabled={Boolean(busy)} onClick={() => void choose()} data-testid="workspace-choose">Choose workspace folder…</Button>
        {info?.workspacePath && <Button size="sm" disabled={Boolean(busy)} onClick={() => void clear()}>Use default folders</Button>}
      </div>
      {dir && <div className={cx(inputCls, 'truncate text-dim')} title={dir}>{dir}</div>}
      {err && <div role="alert" className="text-[11px] text-[#FF8A8A]" data-testid="workspace-error">{err}</div>}
      {preview && (
        <div className="rounded-[10px] border border-line/70 p-3 space-y-2 text-[11px]" data-testid="workspace-preview">
          {preview.parts.length ? <>
            <div className="text-dim">These existing files can be copied into the workspace (originals stay where they are, so you can go back at any time):</div>
            {preview.parts.map(p => <div key={p.key} className="flex gap-2"><span className="w-32 shrink-0 text-ink">{p.label}</span><span className="flex-1 truncate text-faint" title={p.from}>{p.from}</span><span className="text-dim">{formatBytes(p.bytes)}</span></div>)}
            <div className="text-dim">Total {formatBytes(total)}{preview.free != null ? ` · ${formatBytes(preview.free)} free there` : ''}</div>
            {tooBig && <div className="text-[#FF8A8A]">Not enough free space for the copy. Choose a bigger drive, or switch without copying.</div>}
          </> : <div className="text-dim">Nothing to copy: the current folders are empty or already there.</div>}
          <div className="flex gap-2 pt-1">
            {preview.parts.length > 0 && <Button size="sm" variant="primary" disabled={Boolean(busy) || Boolean(tooBig)} onClick={() => void apply(true)} data-testid="workspace-copy">Copy my files, then switch</Button>}
            <Button size="sm" disabled={Boolean(busy)} onClick={() => void apply(false)} data-testid="workspace-switch">{preview.parts.length ? 'Switch without copying' : 'Use this folder'}</Button>
            <Button size="sm" disabled={Boolean(busy)} onClick={() => { setPreview(null); setDir(''); }}>Cancel</Button>
          </div>
          {preview.parts.length > 0 && <div className="text-faint">Switching without copying makes models and pictures look empty until you copy or move them yourself.</div>}
        </div>
      )}
      {busy && <div role="status" className="text-[11px] text-accent" data-testid="workspace-busy">{busy} Large model folders can take a long time. Keep the app open.</div>}
    </div>
  );
};
