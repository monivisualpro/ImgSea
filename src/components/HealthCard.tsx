import React, { useState } from 'react';
import { studio } from '../services/studio';
import { Button, cx } from './ui';
import type { HealthItem, HealthReport } from '../types/studio';

const DOT: Record<string, string> = { ok: 'bg-[#3DDC97]', warn: 'bg-[#FFB547]', bad: 'bg-[#FF5C70]' };
const WORD: Record<string, string> = { ok: 'OK', warn: 'Check', bad: 'Problem' };

/** F5: read-only environment check. Fix buttons only jump to the screen that does the work. */
export const HealthCard: React.FC<{ onAction?: (a: NonNullable<HealthItem['action']>) => void }> = ({ onAction }) => {
  const [rep, setRep] = useState<HealthReport | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); try { setRep(await studio!.health.check()); } finally { setBusy(false); } };
  return (
    <div className="space-y-3" data-testid="health-card">
      <div className="flex items-center gap-3">
        <Button size="sm" variant="primary" disabled={!studio || busy} onClick={() => void run()} data-testid="health-run">{busy ? 'Checking…' : rep ? 'Check again' : 'Check my setup'}</Button>
        {rep && <span className="text-xs text-dim" data-testid="health-summary">{rep.level === 'ok' ? 'Everything looks fine.' : rep.level === 'warn' ? 'Works, with things worth a look.' : 'Something needs fixing.'}</span>}
        {!studio && <span className="text-[11px] text-faint">Open the desktop app to run the check.</span>}
      </div>
      {rep && (
        <ul className="space-y-1.5" data-testid="health-items">
          {rep.items.map(i => (
            <li key={i.id} className="flex items-start gap-2 text-xs" data-testid="health-item" data-level={i.level}>
              <span className={cx('mt-1 h-2 w-2 rounded-full shrink-0', DOT[i.level])} aria-hidden />
              <span className="flex-1"><span className="sr-only">{WORD[i.level]}: </span><b className="text-ink">{i.title}</b><br /><span className="text-faint">{i.detail}</span></span>
              {i.action && onAction && <Button size="sm" onClick={() => onAction(i.action!)}>{i.action.kind === 'install-variant' ? 'Install it' : 'Open'}</Button>}
            </li>
          ))}
        </ul>
      )}
      <div className="text-[11px] text-faint">Read-only: this check changes nothing on your computer.</div>
    </div>
  );
};
