import React from 'react';
import { ExternalLink, Download, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Button } from './ui';
import { formatBytes } from '../utils/format';
import type { UpdateCheck } from '../types/studio';

type Newer = Extract<UpdateCheck, { ok: true }>;
const BADGE: Record<string, { text: string; cls: string }> = {
  verified: { text: 'Checksum verified', cls: 'text-[#4ADE80] border-[#4ADE80]/50' },
  manual: { text: 'Check it yourself', cls: 'text-[#FFB547] border-[#FFB547]/50' },
  unavailable: { text: 'No checksum published', cls: 'text-dim border-line/70' },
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
      <div className="flex flex-wrap gap-2 pt-1">
        {a ? <Button size="sm" variant="primary" data-testid="update-download" onClick={() => onOpen(a.url)}><Download size={13} /> Download Update</Button>
          : info.releasePage ? <Button size="sm" variant="primary" data-testid="update-download" onClick={() => onOpen(info.releasePage)}><Download size={13} /> Open the download page</Button> : null}
        {info.releasePage && <Button size="sm" data-testid="update-page" onClick={() => onOpen(info.releasePage)}><ExternalLink size={13} /> View Release Notes</Button>}
        {onSkip && <Button size="sm" data-testid="update-skip" onClick={onSkip}>Skip this version</Button>}
      </div>
      {!a && <div data-testid="update-nofile">No direct file for this computer is listed, so the release page is used.</div>}
      <div className="text-faint">The app never downloads or installs anything by itself: the link opens in your browser.</div>
    </div>
  );
};
