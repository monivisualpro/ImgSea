import { useEffect, useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import { activeLoras, addLora, clampStrength, loadLoras, loadSlots, MAX_ACTIVE, nameOf, saveLoras, saveSlots, type LoraEntry } from '../services/loras';
import { Button, cx } from './ui';

/** LoRA add-ons for the Create page. LoRAs only work with the model family they were trained for; the engine says so if they do not match. */
export const LoraPicker: React.FC<{ canPick: boolean; onChange: (l: { path: string; multiplier: number }[]) => void; pick: () => Promise<string | null>; found?: () => Promise<{ name: string; path: string }[]>; openFolder?: () => void; notify: (m: string) => void; modelName?: string;
  /** Ask the picker to switch a LoRA on (found by name) at a strength. A new `token` is a new request. */
  want?: { match: RegExp; strength: number; token: number; fallback?: RegExp };
  /** Tells the page which LoRAs are in the list (for example, whether the Multiple Angles LoRA is on). */
  onList?: (l: LoraEntry[]) => void;
  /** Names of every LoRA the user can choose (folder + added files). */
  onAvailable?: (names: string[]) => void }> = ({ canPick, onChange, pick, notify, modelName, found: listFound, openFolder, want, onList, onAvailable }) => {
  const [list, setList] = useState<LoraEntry[]>(() => loadLoras());
  const [slots, setSlots] = useState<string[]>(() => loadSlots());
  const [found, setFound] = useState<{ name: string; path: string }[]>([]);
  const bodyId = useId();
  const [open, setOpen] = useState<boolean>(() => { try { return localStorage.getItem('studio.lora-open') !== '0'; } catch { return true; } });
  const toggle = () => setOpen(o => { try { localStorage.setItem('studio.lora-open', o ? '0' : '1'); } catch { /* storage blocked */ } return !o; });
  const entryOf = (path: string) => list.find(e => e.path === path);
  const slotted = slots.map(p => (p ? entryOf(p) : undefined));
  const active = slotted.filter((e): e is LoraEntry => Boolean(e && e.on));
  useEffect(() => { saveLoras(list); saveSlots(slots); onChange(activeLoras(active)); onList?.(slotted.filter((e): e is LoraEntry => Boolean(e))); }, [list, slots]);   // eslint-disable-line react-hooks/exhaustive-deps
  const refreshFound = () => { if (listFound) void listFound().then(r => setFound(Array.isArray(r) ? r : [])).catch(() => setFound([])); };
  useEffect(refreshFound, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // every LoRA the user can choose: files in the loras folder + files added by hand
  const options = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of list) m.set(e.path, e.name);
    for (const f of found) if (!m.has(f.path)) m.set(f.path, nameOf(f.path));
    return [...m.entries()].map(([path, name]) => ({ path, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [list, found]);
  useEffect(() => { onAvailable?.(options.map(o => o.name)); }, [options]);   // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (i: number, path: string) => {
    if (path) setList(l => addLora(l, path));
    setSlots(sl => sl.map((p, k) => k === i ? path : p));
  };
  const patch = (path: string, p: Partial<LoraEntry>) => setList(l => l.map(e => e.path === path ? { ...e, ...p } : e));
  useEffect(() => {   // a page asked for a LoRA by name: put it into a slot, switch it on at the strength
    if (!want || !want.token) return;
    const place = (path: string) => {
      setList(l => addLora(l, path).map(e => e.path === path ? { ...e, on: true, strength: clampStrength(want.strength) } : e));
      setSlots(sl => sl.includes(path) ? sl : (() => { const k = sl.findIndex(p => !p); const n = [...sl]; n[k < 0 ? 0 : k] = path; return n; })());
    };
    const have = list.find(e => want.match.test(e.name)) ?? (want.fallback ? list.find(e => want.fallback!.test(e.name)) : undefined);
    if (have) { place(have.path); return; }
    if (!listFound) { notify('Add the LoRA file first.'); return; }
    void listFound().then(r => {
      const arr = Array.isArray(r) ? r : []; setFound(arr);   // the folder may have just gained a file (a download)
      const f = arr.find(x => want.match.test(x.name)) ?? (want.fallback ? arr.find(x => want.fallback!.test(x.name)) : undefined);
      if (!f) { notify('That LoRA is not in your loras folder yet. Put the .safetensors file there (button: Open loras folder).'); return; }
      place(f.path);
    }).catch(() => notify('Could not read the loras folder.'));
  }, [want?.token]);   // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => {
    try {
      const f = await pick(); if (!f) return; addLora([], f);
      setList(l => addLora(l, f));
      setSlots(sl => { if (sl.includes(f)) return sl; const k = sl.findIndex(p => !p); const n = [...sl]; n[k < 0 ? 0 : k] = f; return n; });
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not add the file.'); }
  };
  return (
    <div className="space-y-2" data-testid="lora-picker">
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId} data-testid="lora-toggle" className="w-full flex items-center gap-1.5 text-left rounded-[8px] hover:bg-raised/50 -mx-1 px-1 py-0.5">
        {open ? <ChevronDown size={14} className="text-dim" aria-hidden /> : <ChevronRight size={14} className="text-dim" aria-hidden />}
        <span className="text-xs font-semibold text-dim">LoRA add-ons</span>
        <span className="ml-auto min-w-0 truncate text-[11px] text-faint" data-testid="lora-summary">{active.length ? `${active.length} on: ${active.map(e => e.name).join(', ')}` : 'none on'} (max {MAX_ACTIVE})</span>
      </button>
      <div id={bodyId} hidden={!open} className="space-y-2" data-testid="lora-body">
      {options.length === 0 && <div className="text-[11px] text-faint" data-testid="lora-empty">No LoRA files yet. Put them in your loras folder or add one below, then choose it in a list.</div>}
      {slots.map((path, i) => {
        const e = path ? entryOf(path) : undefined;
        return (
          <div key={i} className="rounded-lg bg-raised/60 border border-line/60 p-2 space-y-1" data-testid="lora-slot">
            <div className="flex items-center gap-2">
              <input type="checkbox" aria-label={`Use LoRA ${i + 1}`} data-testid="lora-use" checked={Boolean(e?.on)} disabled={!e} onChange={ev => e && patch(e.path, { on: ev.target.checked })} />
              <select aria-label={`LoRA ${i + 1}`} data-testid="lora-select" value={path} onChange={ev => choose(i, ev.target.value)} className="flex-1 min-w-0 rounded-[8px] bg-inset border border-line px-2 py-1 text-xs text-ink" title={path || 'Choose a LoRA'}>
                <option value="">LoRA {i + 1}: none</option>
                {options.map(o => <option key={o.path} value={o.path} disabled={o.path !== path && slots.includes(o.path)}>{o.name}</option>)}
              </select>
              {path && <button aria-label={`Empty LoRA ${i + 1}`} title="Empty this slot (the file is not deleted)" className="text-dim hover:text-text" onClick={() => choose(i, '')}><X size={14} /></button>}
            </div>
            <div className="flex items-center gap-2">
              <input type="range" aria-label={`Strength of LoRA ${i + 1}`} data-testid="lora-strength" disabled={!e} min={-1} max={2} step={0.05} value={e?.strength ?? 1} onChange={ev => e && patch(e.path, { strength: clampStrength(ev.target.value) })} className={cx('flex-1', !e?.on && 'opacity-50')} />
              <span className="w-10 text-right text-[11px] font-mono text-dim">{(e?.strength ?? 1).toFixed(2)}</span>
            </div>
          </div>
        );
      })}
      <Button size="sm" disabled={!canPick} onClick={add} title={canPick ? 'Choose a LoRA file on this computer' : 'Open the desktop app to add LoRA files'}><Plus size={13} /> Add LoRA file…</Button>{openFolder && <Button size="sm" className="ml-2" data-testid="lora-open-folder" onClick={openFolder} title="Open the folder where LoRA files go. Files you paste there show up here.">Open loras folder</Button>}
      <div className="text-[10px] text-faint">A LoRA only works with the model family it was trained for{modelName ? ` (current: ${modelName})` : ''}. If it does not match, the engine reports an error. Check each LoRA's own licence. Not tested with the engine in this build.</div>
      </div>
    </div>
  );
};
