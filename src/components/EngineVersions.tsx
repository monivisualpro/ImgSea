import React, { useEffect, useState } from 'react';
import { studio } from '../services/studio';
import { useStudio } from '../state/StudioContext';
import { Button, Chip } from './ui';
import type { EngineBuild } from '../types/studio';

/** F4: engine builds installed side by side, with one-click switch (rollback) and remove for old ones. */
export const EngineVersions: React.FC<{ which: 'image' | 'chat'; refreshKey?: unknown; onChanged?: () => void }> = ({ which, refreshKey, onChanged }) => {
  const { toast } = useStudio();
  const [list, setList] = useState<EngineBuild[] | null>(null);
  const [busy, setBusy] = useState('');
  const load = () => studio?.engine.versions(which).then(r => setList(r.versions)).catch(() => setList([]));
  useEffect(() => { void load(); }, [which, refreshKey]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!list || list.length < 2) return null;   // nothing to choose between
  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => {
    const r = await fn(); setBusy('');
    if (r.ok) { toast(ok, 'ok'); await load(); onChanged?.(); } else toast(r.error || 'That did not work.', 'error');
  };
  return (
    <div className="rounded-[10px] bg-inset border border-line/70 p-3 space-y-2" data-testid={`engine-versions-${which}`}>
      <div className="text-xs font-semibold text-ink">Installed versions</div>
      <div className="text-[11px] text-dim">An older build is kept when you install a new one. If the new one misbehaves, switch back here. No download needed.</div>
      {list.map(v => (
        <div key={v.dir} className="flex items-center gap-2 text-xs" data-testid="engine-version-row">
          <span className="flex-1 min-w-0 truncate" title={v.dir}><b className="text-ink">{v.label}</b> <span className="text-faint">{v.tag}</span></span>
          {v.active ? <Chip tone="good">In use</Chip> : <>
            {!v.usable && <span className="text-[11px] text-[#FFB547]">incomplete</span>}
            <Button size="sm" disabled={!v.usable || Boolean(busy)} onClick={() => { setBusy(v.dir); void act(() => studio!.engine.activate({ which, dir: v.dir }), 'Switched. The engine starts with this version next time.'); }} data-testid="engine-version-use">Use this</Button>
            <Button size="sm" variant="danger" disabled={Boolean(busy)} onClick={() => { if (window.confirm('Delete this engine build from your computer?')) void act(() => studio!.engine.removeVersion({ which, dir: v.dir }), 'Removed.'); }}>Delete</Button>
          </>}
        </div>
      ))}
    </div>
  );
};
