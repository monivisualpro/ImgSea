import React, { useState } from 'react';
import { studio } from '../../services/studio';
import { useStudio } from '../../state/StudioContext';
import { Button, Chip, ProgressBar, TransferPanel } from '../ui';
import type { ChatEngineStatus } from '../../types/chat';
import type { TransferProgress } from '../../types/studio';

/** Install, locate, pause or remove the chat engine (llama.cpp). Used in Settings ▸ Environment and in the Prompt tab's first-run panel. */
export const ChatEngineCard: React.FC<{ engine: ChatEngineStatus | null; progress: (TransferProgress & { type?: string }) | null; refresh: () => Promise<void> }> = ({ engine, progress, refresh }) => {
  const { toast } = useStudio();
  const [variant, setVariant] = useState('auto');
  if (!studio) return <div className="text-sm text-dim">The chat engine is available in the desktop app.</div>;
  const api = studio.chat;
  if (!engine) return <div className="text-sm text-dim">Loading…</div>;
  const installing = progress?.state === 'running';
  const paused = progress?.state === 'paused';
  const install = async () => {
    const r = await api.engineInstall({ variant });
    await refresh();
    if (r.ok) toast('Chat engine installed.', 'ok'); else if (!r.paused && r.error) toast(r.error, 'error');
  };
  return (
    <div className="space-y-3" data-testid="chat-engine-card">
      {engine.installed ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Chip tone="good">Installed</Chip><Chip tone="accent">{engine.installed.variantLabel}</Chip><Chip>{engine.installed.tag}</Chip>
          {!engine.installed.verified && <Chip tone="warn" title="The download page did not list a checksum, so the file could not be compared to one. The engine was still started once to check that it runs.">no checksum available</Chip>}
        </div>
      ) : engine.custom ? <div className="text-xs"><Chip tone="good">Using your own llama-server</Chip> <span className="text-dim break-all">{engine.custom}</span></div>
        : <div className="text-xs text-dim">Not installed. It is one download (llama.cpp, about 30–250 MB depending on the build); no Python.</div>}
      {engine.runtime.state === 'ready' && <div className="text-xs text-dim">A chat model is loaded in memory{engine.runtime.vision ? ' (can read pictures)' : ''}.</div>}
      {!engine.installed && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs text-dim" htmlFor="chat-variant">Build</label>
          <select id="chat-variant" className="rounded-[10px] bg-[var(--bg-main)] border border-(color:--border-subtle) px-2 py-1.5 text-xs text-(color:--text-primary)" value={variant} onChange={(e) => setVariant(e.target.value)}>
            <option value="auto">Automatic (recommended)</option>
            {(engine.all && engine.all.length ? engine.all : engine.recommended).map((v) => <option key={v.id} value={v.id}>{v.label}{engine.recommended.some((r) => r.id === v.id) ? '' : ' (not detected on this PC)'}</option>)}
          </select>
          {installing ? <Button size="sm" variant="warn" onClick={() => void api.enginePause()}>Pause</Button> : <Button size="sm" variant="primary" onClick={() => void install()}>{paused ? 'Resume' : 'Install chat engine'}</Button>}
        </div>
      )}
      {(engine.all?.length ?? engine.recommended.length) === 0 && !engine.installed && <div className="text-xs text-[#FFB547]">No prebuilt chat engine is known for this system. Use "Locate llama-server" with your own build.</div>}
      {progress && (installing || paused || progress.state === 'error') && (
        <div className="space-y-1">
          <div className="text-xs text-dim">{progress.step === 'extract' ? 'Unpacking…' : progress.step === 'verify' ? 'Checking the engine starts…' : progress.step === 'resolve' ? 'Looking up the latest release…' : 'Downloading…'}</div>
          {progress.step === 'resolve' || progress.step === 'verify' ? <ProgressBar percent={0} busy /> : <TransferPanel p={progress} running={installing} />}
          {progress.note && <div className="text-[11px] text-[#FFB547]">{progress.note}</div>}
          {progress.state === 'error' && <div className="text-xs text-[#FF5C70]" role="alert">{progress.message}</div>}
        </div>
      )}
      {engine.root && (
        <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="chat-engine-folder">
          <span className="text-dim">Stored in</span><span className="break-all text-ink" data-testid="chat-engine-path">{engine.root}</span>
          <Button size="sm" onClick={() => void studio?.app.reveal(engine.root || '')}>Open folder</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={async () => { const r = await api.engineLocate(); if (r.ok) { toast('Using your llama-server.', 'ok'); await refresh(); } else if (r.error) toast(r.error, 'error'); }}>Locate llama-server…</Button>
        {engine.custom && <Button size="sm" onClick={async () => { await api.engineClearCustom(); await refresh(); }}>Stop using my own</Button>}
        {engine.installed && <Button size="sm" variant="danger" onClick={async () => { if (window.confirm('Remove the chat engine? You can install it again.')) { await api.engineRemove(); await refresh(); } }}>Remove</Button>}
      </div>
    </div>
  );
};
