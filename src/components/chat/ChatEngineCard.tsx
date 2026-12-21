import React, { useEffect, useState } from 'react';
import { studio } from '../../services/studio';
import { useStudio } from '../../state/StudioContext';
import { Button, Chip, ProgressBar, TransferPanel } from '../ui';
import type { ChatEngineStatus, ChatApi } from '../../types/chat';
import type { TransferProgress } from '../../types/studio';

/** Install, locate, pause or remove the chat engine (llama.cpp). Used in Settings ▸ Environment and in the Prompt tab's first-run panel. */
const PAGE = 'https://github.com/ggml-org/llama.cpp/releases/latest';

export const ChatEngineCard: React.FC<{ engine: ChatEngineStatus | null; progress: (TransferProgress & { type?: string }) | null; refresh: () => Promise<void> }> = ({ engine, progress, refresh }) => {
  const { toast } = useStudio();
  const [variant, setVariant] = useState('auto');
  const [links, setLinks] = useState<Awaited<ReturnType<ChatApi['engineLinks']>> | null>(null);
  const [linksBusy, setLinksBusy] = useState(false);
  const loadLinks = async () => { if (!studio || linksBusy) return; setLinksBusy(true); try { setLinks(await studio.chat.engineLinks()); } catch { setLinks({ ok: false, page: PAGE, error: 'Could not look up the download links.', items: [] }); } finally { setLinksBusy(false); } };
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
      <details className="rounded-lg border border-edge bg-[#0C1628] px-3 py-2 text-xs" data-testid="chat-engine-manual" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open && !links) void loadLinks(); }}>
        <summary className="cursor-pointer select-none font-medium text-ink">Download by hand (latest version) and how to install it</summary>
        <div className="mt-2 space-y-3">
          <div className="text-dim">Prefer to download it yourself? Pick the build that matches your PC. Each button opens the download from the official llama.cpp release page{links?.tag ? <> (latest: <b className="text-ink" data-testid="manual-tag">{links.tag}</b>)</> : null}.</div>
          {linksBusy && <div className="text-dim">Looking up the newest release…</div>}
          {links && !links.ok && <div className="text-[#FFB547]" role="alert">{links.error}</div>}
          <div className="flex flex-wrap gap-2">
            {(links?.items || []).map((it) => (
              <div key={it.id} className="flex flex-col gap-1 rounded-lg border border-edge px-2 py-1.5" data-testid={`manual-${it.id}`}>
                <Button size="sm" variant={it.recommended ? 'primary' : undefined} title={it.detail || it.file} onClick={() => void studio?.app.openExternal(it.url)}>{it.label}{it.recommended ? ' (suits this PC)' : ''}</Button>
                {it.extra && <Button size="sm" title={it.extra.file} onClick={() => void studio?.app.openExternal(it.extra!.url)}>Also needed: CUDA runtime files</Button>}
                <span className="max-w-[16rem] break-all text-[10px] text-dim">{it.file}</span>
              </div>
            ))}
            <Button size="sm" data-testid="manual-page" onClick={() => void studio?.app.openExternal(links?.page || PAGE)}>Open the full release page</Button>
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-dim" data-testid="manual-steps">
            <li><b className="text-ink">NVIDIA card:</b> choose CUDA 12 (or CUDA 13 for very new drivers). Download the engine zip <i>and</i> the CUDA runtime zip. <b className="text-ink">Any other GPU (AMD, Intel, NVIDIA):</b> choose Vulkan. <b className="text-ink">No GPU:</b> choose CPU. Mac: Metal.</li>
            <li>Press <b className="text-ink">Open folder</b> above to open the chat engine folder{engine.root ? <> (<span className="break-all">{engine.root}</span>)</> : null}. Create a new folder inside it, for example <code>manual</code>.</li>
            <li>Right-click each downloaded zip and choose <b className="text-ink">Extract All</b> into that same folder, so the runtime files sit next to <code>llama-server</code>. On Linux/Mac use <code>tar -xzf file.tar.gz</code>.</li>
            <li>Come back here and press <b className="text-ink">Locate llama-server</b>. Choose <code>llama-server.exe</code> (or <code>llama-server</code>) from the folder you just filled.</li>
            <li>The card will say <b className="text-ink">Using your own llama-server</b>. Load a chat model in the Prompt tab to test it. To go back to the automatic engine press <b className="text-ink">Stop using my own</b>.</li>
          </ol>
          <div className="text-dim">Only download from the official page. The app never runs a file you have not located yourself.</div>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={async () => { const r = await api.engineLocate(); if (r.ok) { toast('Using your llama-server.', 'ok'); await refresh(); } else if (r.error) toast(r.error, 'error'); }}>Locate llama-server…</Button>
        {engine.custom && <Button size="sm" onClick={async () => { await api.engineClearCustom(); await refresh(); }}>Stop using my own</Button>}
        {engine.installed && <Button size="sm" variant="danger" onClick={async () => { if (window.confirm('Remove the chat engine? You can install it again.')) { await api.engineRemove(); await refresh(); } }}>Remove</Button>}
      </div>
    </div>
  );
};
