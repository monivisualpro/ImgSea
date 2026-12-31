import React from 'react';
import { studio } from '../../services/studio';
import { useStudio } from '../../state/StudioContext';
import { Button, Card, Chip, TransferPanel } from '../ui';
import type { ChatModelReady, ChatModelRecommended } from '../../types/chat';
import type { TransferProgress } from '../../types/studio';

const sizeOf = (m: ChatModelRecommended) => Object.values(m.components).reduce((s, c) => s + (c.quants?.find((q) => q.id === c.default)?.gb ?? c.gb ?? 0), 0);

const Info: React.FC<{ summary: string; children: React.ReactNode }> = ({ summary, children }) => (
  <details className="rounded-[12px] bg-inset border border-line/70 p-3 text-[11px] leading-relaxed text-dim" data-testid="chat-model-info">
    <summary className="cursor-pointer font-semibold text-ink">{summary}</summary>
    <div className="space-y-1.5 pt-2">{children}</div>
  </details>
);

/** Chat models as cards, the same style as the image models: models ready to use first, then recommended downloads. Used on the Models page. */
export const ChatModelGrid: React.FC<{ ready: ChatModelReady[]; recommended: ChatModelRecommended[]; progress: Record<string, TransferProgress>; refresh: () => Promise<void> }> = ({ ready, recommended, progress, refresh }) => {
  const { toast, setPage, settings, patchSettings } = useStudio();
  if (!studio) return null;
  const api = studio.chat;
  const download = async (id: string) => { const r = await api.modelDownload(id); await refresh(); if (!r.ok && !r.paused && r.error) toast(r.error, 'error'); };
  const todo = recommended.filter((m) => !m.installed);
  const recById = new Map(recommended.map((m) => [m.id, m]));
  return (
    <div className="space-y-3" data-testid="chat-model-grid">
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(380px, 1fr))' }}>
        {ready.map((m) => {
          const rec = recById.get(m.id);
          return (
            <div key={m.id} data-testid="chat-model-card" className="contents"><Card className="p-5 space-y-3 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div><div className="text-sm font-bold text-ink">{m.name}</div><div className="text-[11px] text-faint">{rec?.vendor || (m.source === 'reused' ? 'Text encoder of an image model' : m.source === 'local' ? 'Your own file' : '')}</div></div>
                <Chip tone="good">Ready · {m.gb} GB</Chip>
              </div>
              <div className="text-xs text-dim leading-relaxed">{rec?.tagline || m.note}</div>
              <div className="flex flex-wrap gap-1.5">
                <Chip tone={m.source === 'reused' ? 'accent' : 'neutral'}>{m.source === 'reused' ? 'Shared with an image model: no extra disk' : m.source === 'local' ? 'Your file' : 'Downloaded'}</Chip>
                {m.vision ? <Chip tone="good" title="Can read attached pictures">Sees pictures</Chip> : <Chip title="Text only: attached pictures are not seen by this model">Text only</Chip>}
                {m.moe && <span data-testid="chip-moe"><Chip tone="accent" title="Mixture of experts: only a few experts work on each word, so it is fast for its size. When the GPU memory is too small the app keeps the experts of some layers in normal RAM (it needs about as much RAM as the file size).">MoE</Chip></span>}
                {m.license && <Chip>{m.license}</Chip>}
              </div>
              <Info summary="Details">
                <div><b className="text-ink">File: </b><span className="break-all">{m.file}</span></div>
                {m.mmproj && <div><b className="text-ink">Picture reader: </b><span className="break-all">{m.mmproj}</span></div>}
                {rec?.hardware && <div><b className="text-ink">Memory: </b>about {rec.hardware.minVramGB} GB graphics memory or more, {rec.hardware.minRamGB} GB RAM.</div>}
                {rec?.license.url && <a href={rec.license.url} target="_blank" rel="noreferrer" className="text-accent hover:underline mr-3">Read the licence</a>}
                {rec?.license.source && <a href={rec.license.source} target="_blank" rel="noreferrer" className="text-accent hover:underline">Model page</a>}
                {m.source === 'reused' && <div>Used as the chat model with the same file the image model needs. Deleting that image model removes it here too.</div>}
              </Info>
              <div className="flex gap-2 mt-auto pt-1">
                <Button size="sm" variant="primary" onClick={() => setPage('prompt')}>Use in Prompt</Button>
                <Button size="sm" data-testid="use-as-upsampler" aria-pressed={settings?.upsamplerModelId === m.id} onClick={async () => { const on = settings?.upsamplerModelId === m.id; await patchSettings({ upsamplerModelId: on ? '' : m.id }); toast(on ? 'Prompt upsampler cleared.' : `${m.name} is now the prompt upsampler (Create tab switch).`, 'info'); }}>{settings?.upsamplerModelId === m.id ? 'Prompt upsampler ✓' : 'Use as prompt upsampler'}</Button>
                {m.source === 'local' && <Button size="sm" variant="danger" onClick={async () => { await api.modelRemoveLocal(m.id); await refresh(); }}>Forget</Button>}
                {m.source === 'download' && <Button size="sm" variant="danger" onClick={async () => { if (window.confirm(`Delete ${m.name} from your computer? You can download it again later.`)) { await api.modelRemove(m.id); await refresh(); } }}>Delete</Button>}
              </div>
            </Card></div>
          );
        })}
        {todo.map((m) => {
          const p = progress[m.id];
          const busy = m.downloading || p?.state === 'running' || p?.status === 'downloading';
          return (
            <div key={m.id} data-testid="chat-model-card" className="contents"><Card className="p-5 space-y-3 flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div><div className="text-sm font-bold text-ink">{m.name}</div><div className="text-[11px] text-faint">{m.vendor}</div></div>
                {m.state === 'partial' ? <Chip tone="warn">Incomplete</Chip> : <Chip>~{sizeOf(m).toFixed(1)} GB</Chip>}
              </div>
              <div className="text-xs text-dim leading-relaxed">{m.tagline}</div>
              <div className="flex flex-wrap gap-1.5">
                <Chip tone="accent">Recommended</Chip>
                {m.vision ? <Chip tone="good">Sees pictures</Chip> : <Chip>Text only</Chip>}
                <Chip tone={m.license.commercial === false ? 'warn' : 'good'}>{m.license.name}{m.license.commercial === false ? '' : ' · commercial use OK'}</Chip>
                {m.hardware && <Chip>needs ≥ {m.hardware.minVramGB} GB GPU · {m.hardware.minRamGB} GB RAM</Chip>}
              </div>
              <Info summary={`Licence & usage: ${m.license.name}`}>
                <div><b className="text-ink">What you may do: </b>Apache-2.0 allows personal and commercial use and changes; keep the licence notice if you share the model.</div>
                <div><b className="text-ink">Files: </b>{Object.values(m.components).map((c) => c.label).join(' + ')}. Downloaded from Hugging Face, resumable.</div>
                {m.license.url && <a href={m.license.url} target="_blank" rel="noreferrer" className="text-accent hover:underline mr-3">Read the licence</a>}
                {m.license.source && <a href={m.license.source} target="_blank" rel="noreferrer" className="text-accent hover:underline">Model page</a>}
              </Info>
              {busy && p && <TransferPanel p={p} running />}
              {p && p.status === 'error' && !busy && <div className="text-[11px] text-[#FF5C70]">{p.error}</div>}
              <div className="flex gap-2 mt-auto pt-1">
                {busy ? <Button size="sm" variant="warn" onClick={() => void api.modelPause(m.id)}>Pause</Button>
                  : <Button size="sm" variant="primary" onClick={() => void download(m.id)}>{m.state === 'partial' ? 'Finish download' : 'Download'}</Button>}
              </div>
            </Card></div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <Button size="sm" onClick={async () => { const r = await api.modelLocate(); if (r.ok) { toast('Model added.', 'ok'); await refresh(); } else if (r.error) toast(r.error, 'error'); }} data-testid="locate-chat-model">+ Locate a model file…</Button>
        <span className="text-[11px] text-faint">Any chat model in .gguf format (LM Studio, Ollama exports, Hugging Face). Optional second file for picture reading (mmproj).</span>
      </div>
    </div>
  );
};
