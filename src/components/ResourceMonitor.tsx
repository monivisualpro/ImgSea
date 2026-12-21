import React from 'react';
import { Activity, Cpu, HardDrive, MemoryStick, Gauge } from 'lucide-react';
import { useStudio } from '../state/StudioContext';
import { studio } from '../services/studio';
import { Slider } from './ui';
import type { SystemStats } from '../types/studio';

const gb = (mb: number) => `${(mb / 1024).toFixed(mb >= 10240 ? 0 : 1)} GB`;
const bytesGb = (b: number) => `${(b / 1024 ** 3).toFixed(b >= 10 * 1024 ** 3 ? 0 : 1)} GB`;

const Bar: React.FC<{ percent: number; label: string; tone?: 'ok' | 'warn' | 'bad' }> = ({ percent, label, tone }) => {
  const p = Math.max(0, Math.min(100, percent));
  const t = tone || (p >= 90 ? 'bad' : p >= 75 ? 'warn' : 'ok');
  const color = t === 'bad' ? '#FF5C70' : t === 'warn' ? '#FFB547' : '#36C8FF';
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)} className="h-1.5 w-full overflow-hidden rounded-full bg-inset">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${p}%`, background: color }} />
    </div>
  );
};
const Row: React.FC<{ icon: React.ReactNode; title: string; value: string; children?: React.ReactNode; testid?: string }> = ({ icon, title, value, children, testid }) => (
  <div className="space-y-1" data-testid={testid}>
    <div className="flex items-center gap-1.5 text-xs"><span className="text-accent">{icon}</span><span className="font-semibold text-ink">{title}</span><span className="grow" /><span className="font-mono text-dim" data-testid={testid ? `${testid}-value` : undefined}>{value}</span></div>
    {children}
  </div>
);

/** Live RAM / GPU / CPU / disk numbers, the models that are loaded, and the limits. Polls every 2 s only while open. */
export const ResourceMonitor: React.FC = () => {
  const { models, settings, patchSettings } = useStudio();
  const [st, setSt] = React.useState<SystemStats | null>(null);
  const [chatNames, setChatNames] = React.useState<Record<string, string>>({});
  const [err, setErr] = React.useState('');
  const api = studio;
  React.useEffect(() => {
    if (!api) return;
    let stop = false; let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      try { const s = await api.system.stats(); if (!stop && s) { setSt(s); setErr(''); } } catch { if (!stop) setErr('The numbers could not be read right now.'); }
      if (!stop) timer = setTimeout(tick, document.hidden ? 6000 : 2000);
    };
    void tick();
    void api.chat.models().then((r) => { if (!stop && r) setChatNames(Object.fromEntries(r.ready.map((m) => [m.id, m.name]))); }).catch(() => {});
    return () => { stop = true; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);   // once per opening: the bridge object does not keep its identity between renders
  if (!st) return <div className="p-3 text-xs text-dim" role="status" data-testid="res-loading">{err || 'Reading the numbers…'}</div>;
  const gpu = st.gpus[0];
  const vramTotalGB = gpu ? gpu.totalMB / 1024 : 0;
  const limit = settings?.vramLimitGB ?? st.limitGB ?? 0;
  const name = (p: SystemStats['procs'][number]) => p.kind === 'image' ? (models.find((m) => m.id === p.modelId)?.name || p.modelId || 'image model') : (chatNames[p.modelId || ''] || p.modelId || 'chat model');
  const appRam = st.procs.reduce((a, p) => a + (p.ramMB || 0), 0);
  const appVram = st.procs.reduce((a, p) => a + (p.vramMB || 0), 0);
  const ramPct = (st.ram.usedMB / st.ram.totalMB) * 100;
  return (
    <div className="space-y-3 text-xs" data-testid="resource-monitor">
      <div className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Activity size={15} className="text-accent" /> Resources <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full bg-[#4ADE80]" title="Live" /></div>

      <Row icon={<MemoryStick size={13} />} title="RAM" value={`${gb(st.ram.usedMB)} of ${gb(st.ram.totalMB)}`} testid="res-ram">
        <Bar percent={ramPct} label="RAM in use" />
        <div className="text-[11px] text-faint">ImgSea models: {appRam ? gb(appRam) : 'none loaded'} · free {gb(st.ram.freeMB)}</div>
      </Row>

      <Row icon={<Gauge size={13} />} title={gpu ? `GPU: ${gpu.name}` : 'GPU'} value={gpu && gpu.usedMB != null ? `${gb(gpu.usedMB)} of ${gb(gpu.totalMB)}` : 'no live numbers'} testid="res-gpu">
        {gpu && gpu.usedMB != null ? (
          <>
            <Bar percent={(gpu.usedMB / gpu.totalMB) * 100} label="GPU memory in use" />
            <div className="text-[11px] text-faint">Load {gpu.utilPercent ?? '?'}%{gpu.tempC != null ? ` · ${gpu.tempC} °C` : ''} · ImgSea models: {st.vramPerProcess ? (appVram ? gb(appVram) : 'none loaded') : 'not reported by the driver'} · free {gb(gpu.totalMB - gpu.usedMB)}</div>
          </>
        ) : <div className="text-[11px] text-faint" data-testid="res-gpu-none">Live GPU numbers need an NVIDIA card with its driver (nvidia-smi). On other cards the limit below still works, but usage cannot be shown here.</div>}
      </Row>

      <Row icon={<Cpu size={13} />} title="CPU" value={st.cpu.percent == null ? '…' : `${st.cpu.percent}%`} testid="res-cpu">
        <Bar percent={st.cpu.percent ?? 0} label="CPU busy" />
        <div className="text-[11px] text-faint">{st.cpu.cores} threads{st.cpu.model ? ` · ${st.cpu.model}` : ''}</div>
      </Row>

      <Row icon={<HardDrive size={13} />} title="Disk space free" value="" testid="res-disk">
        {st.disk.models && <div className="flex justify-between text-[11px]"><span className="text-faint">Models</span><span className="font-mono text-dim" data-testid="res-disk-models">{bytesGb(st.disk.models.freeBytes)} free of {bytesGb(st.disk.models.totalBytes)}</span></div>}
        {st.disk.outputs && <div className="flex justify-between text-[11px]"><span className="text-faint">Pictures</span><span className="font-mono text-dim">{bytesGb(st.disk.outputs.freeBytes)} free of {bytesGb(st.disk.outputs.totalBytes)}</span></div>}
      </Row>

      <div className="space-y-1" data-testid="res-loaded">
        <div className="text-xs font-semibold text-ink">Loaded now</div>
        {st.procs.length === 0 && <div className="text-[11px] text-faint" data-testid="res-none">No model is loaded.</div>}
        {st.procs.map((p) => (
          <div key={p.kind + p.pid} className="flex items-center gap-2 rounded-md bg-inset/50 px-2 py-1" data-testid={`res-proc-${p.kind}`}>
            <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] uppercase text-dim">{p.kind === 'image' ? 'Image' : 'Chat'}</span>
            <span className="min-w-0 grow truncate text-ink" title={name(p)}>{name(p)}</span>
            <span className="font-mono text-[11px] text-dim">{p.state}{p.ramMB ? ` · ${gb(p.ramMB)} RAM` : ''}{p.vramMB ? ` · ${gb(p.vramMB)} VRAM` : ''}</span>
          </div>
        ))}
      </div>

      <div className="space-y-2 rounded-[10px] border border-line/60 p-2" data-testid="res-limits">
        <div className="text-xs font-semibold text-ink">Limits</div>
        <div className="space-y-1">
          <div className="text-[11px] text-dim">GPU memory ImgSea may plan for{vramTotalGB ? ` (card has ${vramTotalGB.toFixed(0)} GB)` : ''}</div>
          <Slider label="GPU memory limit" value={limit} min={0} max={Math.max(2, Math.floor(vramTotalGB || 24))} step={0.5} onChange={(v) => void patchSettings({ vramLimitGB: v })} format={(v) => (v === 0 ? 'No limit' : `${v} GB`)} />
          <div className="text-[11px] text-faint" data-testid="res-limit-note">
            {limit > 0 && vramTotalGB ? `ImgSea plans for ${limit} GB and leaves ${Math.max(0, vramTotalGB - limit).toFixed(1)} GB for Windows and other programs. ` : 'No limit: models may use all of the GPU memory. '}
            A model that does not fit starts in low-memory mode; the chat model puts fewer layers on the GPU. Takes effect the next time a model loads (press Unload all to apply now).
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-[11px] text-dim">CPU threads the engines may use</div>
          <Slider label="CPU threads" value={settings?.threads ?? st.threads ?? 0} min={0} max={Math.max(2, st.cpu.cores)} step={1} onChange={(v) => void patchSettings({ threads: v })} format={(v) => (v === 0 ? 'Auto' : String(v))} />
        </div>
        <div className="text-[11px] text-faint">RAM cannot be capped by a program. To use less RAM, choose Low memory under Settings ▸ Environment or load fewer models.</div>
      </div>
    </div>
  );
};
