import { useCallback, useEffect, useState } from 'react';
import { studio } from '../services/studio';
import type { ChatEngineStatus, ChatModelReady, ChatModelRecommended, ChatRuntime } from '../types/chat';
import type { TransferProgress } from '../types/studio';

/** Chat engine + chat models state, shared by the Prompt tab and Settings ▸ Environment. */
export function useChatSetup() {
  const [engine, setEngine] = useState<ChatEngineStatus | null>(null);
  const [ready, setReady] = useState<ChatModelReady[]>([]);
  const [recommended, setRecommended] = useState<ChatModelRecommended[]>([]);
  const [runtime, setRuntime] = useState<ChatRuntime>({ state: 'stopped', modelId: null, vision: false, busy: false, error: '' });
  const [engineProgress, setEngineProgress] = useState<(TransferProgress & { type?: string }) | null>(null);
  const [modelProgress, setModelProgress] = useState<Record<string, TransferProgress>>({});

  const refresh = useCallback(async () => {
    if (!studio) return;
    const [e, m] = await Promise.all([studio.chat.engineStatus(), studio.chat.models()]);
    if (e && !('error' in (e as object))) { setEngine(e); setRuntime(e.runtime); }
    if (m && Array.isArray(m.ready)) { setReady(m.ready); setRecommended(m.recommended); setRuntime(m.loaded); }
  }, []);

  useEffect(() => {
    if (!studio) return undefined;
    void refresh();
    const offs = [
      studio.chat.onRuntime((e) => setRuntime({ state: e.state, modelId: e.modelId, vision: e.vision ?? false, busy: e.busy ?? false, error: e.error ?? '' })),
      studio.chat.onEngineProgress((p) => { setEngineProgress(p as TransferProgress); if (p.state === 'done' || p.type === 'finished') void refresh(); }),
      studio.chat.onModelProgress((p) => { setModelProgress((cur) => ({ ...cur, [p.modelId]: p as unknown as TransferProgress })); if (p.status === 'done' || p.status === 'finished') void refresh(); }),
    ];
    return () => offs.forEach((o) => o());
  }, [refresh]);

  return { engine, ready, recommended, runtime, engineProgress, modelProgress, refresh };
}
