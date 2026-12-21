import React, { useEffect, useState } from 'react';
import { Button, ProgressBar } from '../ui';
import { useStudio, type GenState } from '../../state/StudioContext';

const STAGE: Record<string, string> = { queued: 'Waiting for the engine…', 'loading-model': 'Loading the image model…', loading: 'Loading…', sampling: 'Drawing', decoding: 'Finishing the picture…' };
const fmt = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.round(s)}s`);

/** Percent, step and time left for the picture being drawn. Used in the chat and in the gallery panel. */
export const GenProgress: React.FC<{ gen: GenState; onCancel: () => void; compact?: boolean }> = ({ gen, onCancel, compact }) => {
  const { models } = useStudio();
  const modelName = models.find((m) => m.id === gen.modelId)?.name;   // the image model that is really drawing
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const sampling = gen.stage === 'sampling' && gen.total;
  const pct = sampling ? Math.round(((gen.step || 0) / (gen.total || 1)) * 100) : gen.stage === 'decoding' ? 98 : gen.stage === 'loading-model' ? 6 : 3;
  const elapsed = gen.startedAt ? (now - gen.startedAt) / 1000 : 0;
  return (
    <div className="space-y-1.5" role="status" aria-live="polite" data-testid="gen-progress">
      {modelName && <div className="truncate text-[11px] text-dim" data-testid="gen-model">Image model: <span className="font-semibold text-ink">{modelName}</span></div>}
      <div className="flex items-center gap-2 text-xs">
        <span className="font-semibold text-ink">{STAGE[gen.stage] || 'Working…'}{sampling ? ` step ${gen.step || 0} / ${gen.total}` : ''}</span>
        <span className="grow" />
        <span className="font-mono text-accent" data-testid="gen-percent">{sampling ? `${pct}%` : ''}</span>
        {!compact && <Button size="sm" variant="warn" onClick={onCancel}>Stop</Button>}
      </div>
      <ProgressBar percent={pct} busy={!sampling} />
      <div className="text-[11px] text-faint">{fmt(elapsed)}{sampling && gen.etaSeconds != null ? ` · about ${fmt(gen.etaSeconds)} left` : ''}</div>
    </div>
  );
};
