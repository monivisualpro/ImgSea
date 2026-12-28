import React from 'react';
import { ExternalLink, Download, ShieldCheck, ShieldAlert, RotateCw, X } from 'lucide-react';
import { Button } from './ui';
import { formatBytes } from '../utils/format';
import type { UpdateCheck, UpdateInstallState } from '../types/studio';

type Newer = Extract<UpdateCheck, { ok: true }>;
const BADGE: Record<string, { text: string; cls: string }> = {
  verified: { text: 'Checksum verified', cls: 'text-[#4ADE80] border-[#4ADE80]/50' },
  manual: { text: 'Check it yourself', cls: 'text-[#FFB547] border-[#FFB547]/50' },
  unavailable: { text: 'No checksum published', cls: 'text-dim border-line/70' },
};

/** In-app download, checksum check and install: only offered when the update has a published SHA-256 (the main process enforces it too). */
const InAppInstall: React.FC<{ info: Newer }> = ({ info }) => {
  const api = window.studio?.app;
  const [st, setSt] = React.useState<UpdateInstallState>({ state: 'idle' });
  const [err, setErr] = React.useState('');
  React.useEffect(() => {
    if (!api?.installStatus) return;
    void api.installStatus().then(setSt).catch(() => {});
    return api.onInstallProgress?.((p) => setSt(p));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);   // once: the bridge object is not guaranteed to keep its identity between renders
  if (!api?.installStart || info.portable || !info.asset || info.conflict || info.asset.checksumStatus === 'unavailable' || !info.asset.sha256) return null;
  const busy = st.state === 'downloading' || st.state === 'verifying' || st.state === 'retrying';
  return (
    <div className="space-y-1.5 rounded-[10px] border border-line/60 bg-inset/40 p-2" data-testid="update-inapp">
      {st.state === 'ready' || st.state === 'installing' ? (
        <>
          <div className="flex items-center gap-1.5 text-[#4ADE80]" data-testid="update-ready"><ShieldCheck size={13} /> Downloaded and checksum verified. Ready to install.</div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" data-testid="update-install" disabled={st.state === 'installing'} onClick={async () => { setErr(''); const r = await api.installNow(); if (!r.ok) setErr(r.error || 'Could not start the installer.'); }}><RotateCw size={13} /> Install and restart</Button>
            <span className="self-center text-faint">or keep working: it stays ready until you choose.</span>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" data-testid="update-inapp-start" disabled={busy} onClick={async () => { setErr(''); const r = await api.installStart(); if (!r.ok) setErr(r.error || 'Could not start the download.'); }}><Download size={13} /> {st.state === 'error' || st.state === 'cancelled' ? 'Try the download again' : 'Download in the app'}</Button>
          {busy && <Button size="sm" data-testid="update-inapp-cancel" onClick={() => void api.installCancel()}><X size={13} /> Cancel</Button>}
        </div>
      )}
      {busy && (
        <div data-testid="update-inapp-progress" role="status">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-inset"><div className="h-full bg-accent" style={{ width: `${st.percent ?? 0}%` }} /></div>
          <div className="mt-1">{st.state === 'retrying' ? `The connection dropped. Trying again in ${st.retryIn ?? 0} s (attempt ${st.attempt ?? 1}).` : st.state === 'verifying' ? 'Checking the checksum…' : `${st.percent ?? 0}% · ${formatBytes(st.downloaded ?? 0)}${st.total ? ` of ${formatBytes(st.total)}` : ''}${st.speed ? ` · ${formatBytes(st.speed)}/s` : ''}`}</div>
        </div>
      )}
      {(err || st.state === 'error') && <div className="text-[#FF7B7B]" role="alert" data-testid="update-inapp-error">{err || st.error}</div>}
      <div className="text-faint">The file is saved in your temporary folder, checked against the published SHA-256, and only started when you press Install.</div>
    </div>
  );
};

/** What an update is, in plain text: version, date, notes, file, checksum, and the three safe actions. The app never downloads anything itself. */
export const UpdateDetails: React.FC<{ info: Newer; onOpen: (url: string) => void; onSkip?: () => void }> = ({ info, onOpen, onSkip }) => {
  const a = info.asset;
  const b = a ? BADGE[a.checksumStatus] : null;
  return (
    <div className="space-y-2 text-xs text-dim" data-testid="update-new">
      <div className="text-ink font-semibold text-sm">Update available: v{info.latest}{info.prerelease ? ' (pre-release)' : ''}</div>
      <div>{info.date ? `Released ${info.date}. ` : ''}You have v{info.current}.</div>
      {info.notes && <pre className="whitespace-pre-wrap font-sans max-h-48 overflow-auto rounded-[10px] border border-line/60 bg-inset/50 p-2 text-dim" data-testid="update-notes">{info.notes}</pre>}
      {a && (
        <div className="space-y-1" data-testid="update-file">
          <div><span className="text-ink">{a.fileName || 'Installer'}</span>{a.sizeBytes ? ` · ${formatBytes(a.sizeBytes)}` : ''}{a.arch && a.arch !== 'unknown' ? ` · ${a.arch}` : ''}</div>
          {b && <div className="flex items-center gap-1.5 flex-wrap"><span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${b.cls}`} data-testid="update-badge">{a.checksumStatus === 'verified' ? <ShieldCheck size={12} /> : <ShieldAlert size={12} />}{b.text}</span>{a.sha256 && <code className="break-all text-[10px] text-faint select-all" data-testid="update-sha">SHA-256 {a.sha256}</code>}</div>}
        </div>
      )}
      {info.conflict && <div className="text-[#FFB547]" role="alert" data-testid="update-conflict">{info.warning}</div>}
      {info.portable && (
        <div className="rounded-[10px] border border-accent/40 bg-inset/40 p-2 text-ink" data-testid="update-portable">
          You are using the portable version, so it is not installed for you. {a ? 'Download the new portable file, unzip it, and replace the old folder (your pictures and settings are not inside the program folder).' : 'No portable file is listed for this release, so open the download page.'}
        </div>
      )}
      <InAppInstall info={info} />
      {!info.portable && a && !info.conflict && (a.checksumStatus === 'unavailable' || !a.sha256) && (
        <div className="text-[#FFB547]" data-testid="update-no-auto">This release has no published checksum (SHA256SUMS), so the app cannot download it by itself. Use "Download in browser".</div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {a ? <Button size="sm" variant="primary" data-testid="update-download" onClick={() => onOpen(a.url)}><Download size={13} /> {info.portable ? 'Download portable ZIP' : 'Download in browser'}</Button>
          : info.releasePage ? <Button size="sm" variant="primary" data-testid="update-download" onClick={() => onOpen(info.releasePage)}><Download size={13} /> Open the download page</Button> : null}
        {info.releasePage && <Button size="sm" data-testid="update-page" onClick={() => onOpen(info.releasePage)}><ExternalLink size={13} /> View Release Notes</Button>}
        {onSkip && <Button size="sm" data-testid="update-skip" onClick={onSkip}>Skip this version</Button>}
      </div>
      {!a && <div data-testid="update-nofile">No direct file for this computer is listed, so the release page is used.</div>}
      <div className="text-faint">Nothing is installed without your click. "Download in browser" opens the link in your browser instead.</div>
    </div>
  );
};
