import { useEffect, useState } from 'react';
import { Download, Pause } from 'lucide-react';
import type { CameraLoraInfo, CameraLoraProgress } from '../types/studio';
import { Button } from './ui';

/** Downloads the camera LoRA that matches the chosen family into the loras folder (Hugging Face, resumable). */
export const CameraLoraGet: React.FC<{ family: 'qwen' | 'flux2'; haveFile: boolean; onReady: () => void }> = ({ family, haveFile, onReady }) => {
  const studio = window.studio;
  const [info, setInfo] = useState<CameraLoraInfo | null>(null);
  const [prog, setProg] = useState<CameraLoraProgress | null>(null);
  const [err, setErr] = useState('');
  const load = () => { if (!studio?.models.cameraLoras) return; void studio.models.cameraLoras().then(r => setInfo(r.items.find(i => i.id === family) ?? null)).catch(() => setInfo(null)); };
  useEffect(load, [family]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!studio?.models.onCameraLoraProgress) return;
    return studio.models.onCameraLoraProgress(p => { if (p.id === family) setProg(p); });
  }, [studio, family]);
  if (!studio?.models.cameraLoras || !info) return null;
  const busy = prog?.status === 'downloading' || prog?.status === 'verifying';
  if (haveFile || info.state === 'installed') return null;
  const mb = Math.round(info.approxBytes / 1e6);
  const start = async () => {
    setErr(''); setProg({ id: family, status: 'downloading', percent: 0 });
    const r = await studio.models.downloadCameraLora(family);
    if (r.ok) { setProg(null); load(); onReady(); } else if (!r.paused) { setErr(r.error || 'The download failed.'); setProg(null); } else setProg(null);
  };
  return (
    <div className="rounded-[10px] border border-line/70 bg-raised/40 p-2 space-y-1.5" data-testid="cam-get">
      <div className="text-[11px] text-dim leading-relaxed">The camera LoRA file is not on this computer yet: <b className="text-ink">{info.label}</b> ({info.license}, about {mb} MB). <span className="text-faint">{info.note}</span></div>
      <div className="flex items-center gap-2">
        {busy
          ? <Button size="sm" onClick={() => void studio.models.pauseCameraLora(family)} data-testid="cam-get-pause"><Pause size={13} /> Pause</Button>
          : <Button size="sm" variant="primary" onClick={() => void start()} data-testid="cam-get-btn"><Download size={13} /> {info.state === 'partial' ? 'Resume download' : `Download (${mb} MB)`}</Button>}
        {busy && <span className="text-[11px] text-dim" role="status" data-testid="cam-get-progress">{prog?.status === 'verifying' ? 'Checking the file…' : `${(prog?.percent ?? 0).toFixed(1)}%`}</span>}
      </div>
      {err && <div role="alert" className="text-[11px] text-[#FF8A8A]" data-testid="cam-get-error">{err}</div>}
    </div>
  );
};
