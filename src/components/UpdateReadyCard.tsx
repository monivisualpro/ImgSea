import React from 'react';
import { RotateCw, ShieldCheck } from 'lucide-react';
import { Button } from './ui';
import type { UpdateInstallState } from '../types/studio';

/**
 * Appears once an update has been downloaded AND its SHA-256 matched (the main process only reports "ready" after that).
 * Nothing is installed and the app is never closed unless the person presses "Install and restart". "Later" hides the card
 * for this session; the Update button in the header stays, and the file stays ready.
 */
export const UpdateReadyCard: React.FC = () => {
  const [st, setSt] = React.useState<UpdateInstallState>({ state: 'idle' });
  const [later, setLater] = React.useState<string>('');   // the version the person postponed
  const [err, setErr] = React.useState('');
  React.useEffect(() => {
    const api = window.studio?.app;
    if (!api?.installStatus) return;
    void api.installStatus().then((s) => s && setSt(s)).catch(() => {});
    return api.onInstallProgress?.((p) => p && setSt(p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);   // once: the bridge object is not guaranteed to keep its identity between renders
  if ((st.state !== 'ready' && st.state !== 'installing') || !st.verified || later === (st.version || 'x')) return null;
  return (
    <div role="alertdialog" aria-labelledby="upd-ready-title" data-testid="update-ready-card"
      className="fixed bottom-4 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)] space-y-2 rounded-[12px] border border-accent/50 bg-panel p-3 text-xs text-ink shadow-xl">
      <div id="upd-ready-title" className="flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck size={15} className="text-[#4ADE80]" /> Update ready{st.version ? `: v${st.version}` : ''}</div>
      <div className="text-dim">The new version is downloaded and its checksum matches. Nothing changes until you choose.</div>
      {err && <div className="text-[#FF7B7B]" role="alert" data-testid="update-ready-error">{err}</div>}
      <div className="flex gap-2">
        <Button size="sm" variant="primary" data-testid="update-ready-install" disabled={st.state === 'installing'}
          onClick={async () => { setErr(''); const r = await window.studio?.app.installNow(); if (r && !r.ok) setErr(r.error || 'Could not start the installer.'); }}><RotateCw size={13} /> Install and restart</Button>
        <Button size="sm" data-testid="update-ready-later" onClick={() => setLater(st.version || 'x')}>Later</Button>
      </div>
    </div>
  );
};
