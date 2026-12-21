import React from 'react';
import { Boxes, ImageIcon, Images, Sparkles, Wand2, Type, Layers3, MessageSquareText, Cpu, Settings, Info, MemoryStick, PowerOff, Activity } from 'lucide-react';
import { useStudio, type Page } from '../../state/StudioContext';
import { ResourceMonitor } from '../ResourceMonitor';
import { cx } from '../ui';
import { UpdateDetails } from '../UpdateDetails';
import { studio } from '../../services/studio';

/** The five top-level areas: Prompt | Create | Edit | Gallery | Settings. Create and Settings each own a second row of tabs (see SubTabs). */
export type Area = 'prompt' | 'create' | 'editor' | 'gallery' | 'settings';
export const AREA_OF: Record<Page, Area> = { prompt: 'prompt', create: 'create', batch: 'create', design: 'create', editor: 'editor', gallery: 'gallery', models: 'settings', settings: 'settings', about: 'settings' };
const AREAS: { area: Area; label: string; icon: React.ReactNode; page: Page }[] = [
  { area: 'prompt', label: 'Prompt', icon: <MessageSquareText size={15} />, page: 'prompt' },
  { area: 'create', label: 'Create', icon: <Sparkles size={15} />, page: 'create' },
  { area: 'editor', label: 'Edit', icon: <Wand2 size={15} />, page: 'editor' },
  { area: 'gallery', label: 'Gallery', icon: <Images size={15} />, page: 'gallery' },
  { area: 'settings', label: 'Settings', icon: <Settings size={15} />, page: 'models' },
];

/** Two icon buttons on the right of the header: free the GPU memory, or stop everything that holds a model. */
const MemoryButtons: React.FC = () => {
  const { toast, gen } = useStudio();
  const [busy, setBusy] = React.useState<'' | 'free' | 'all'>('');
  const [monOpen, setMonOpen] = React.useState(false);
  React.useEffect(() => {
    if (!monOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMonOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [monOpen]);
  const api = studio;
  if (!api) return null;
  const run = async (kind: 'free' | 'all') => {
    setBusy(kind);
    try {
      if (kind === 'free') {
        const r = await api.chat.freeVram();
        if (!r.ok) toast(r.error || 'Could not free the memory.', 'error'); else toast('The image model and the chat model were unloaded. They load again when you need them.', 'ok');
      } else {
        const r = await api.server.unloadAll();
        if (!r.ok) toast(r.error || 'Could not unload the models.', 'error'); else toast('Everything was stopped and all models were unloaded.', 'ok');
      }
    } catch (e) { toast(e instanceof Error ? e.message : 'Something went wrong.', 'error'); }
    finally { setBusy(''); }
  };
  const cls = 'group relative h-8 w-8 grid place-items-center rounded-md text-dim hover:text-ink hover:bg-raised border border-transparent hover:border-line-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50';
  const tip = 'pointer-events-none absolute top-[36px] right-0 z-50 whitespace-nowrap rounded-md bg-raised border border-line px-2 py-1 text-[11px] text-ink opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100';
  return (
    <div className="relative flex items-center gap-1" data-testid="memory-buttons">
      <button type="button" className={cls} aria-label="Resources" aria-expanded={monOpen} aria-haspopup="dialog" data-testid="resources-btn" onClick={() => setMonOpen((o) => !o)}>
        <Activity size={17} /><span role="tooltip" className={tip}>Resources: memory, GPU, CPU and limits</span>
      </button>
      {monOpen && (
        <div role="dialog" aria-label="Resources" data-testid="resources-popover" className="absolute right-0 top-[42px] z-50 w-[380px] max-w-[92vw] max-h-[80vh] overflow-auto rounded-[14px] border border-line bg-panel p-3 shadow-2xl">
          <ResourceMonitor />
        </div>
      )}
      <button type="button" className={cls} aria-label="Free VRAM" data-testid="free-vram-btn" disabled={busy !== '' || gen.running} onClick={() => void run('free')}>
        <MemoryStick size={17} /><span role="tooltip" className={tip}>{gen.running ? 'Free VRAM (wait: drawing)' : 'Free VRAM: unload the image and chat models'}</span>
      </button>
      <button type="button" className={cls} aria-label="Unload all models" data-testid="unload-all-btn" disabled={busy !== ''} onClick={() => void run('all')}>
        <PowerOff size={17} /><span role="tooltip" className={tip}>Unload all models (also stops a drawing in progress)</span>
      </button>
    </div>
  );
};

export const AppHeader: React.FC = () => {
  const { page, setPage, update, skipUpdate } = useStudio();
  const [upOpen, setUpOpen] = React.useState(false);
  React.useEffect(() => {
    if (!upOpen) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setUpOpen(false); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [upOpen]);
  const here = AREA_OF[page];
  return (
    <header className="h-[66px] shrink-0 bg-panel border-b border-line-soft px-3 flex items-center gap-3 select-none" data-testid="app-header">
      <div className="flex items-center pr-4 border-r border-line-soft h-11" data-testid="brand">
        <img src="./brand/imgsea-logo.png" alt="ImgSea, Local AI Image Studio" className="h-[50px] w-auto select-none" draggable={false} data-testid="brand-logo-img" />
      </div>
      <nav className="flex-1 flex justify-center min-w-0" aria-label="Main">
        <div role="tablist" className="flex items-center gap-1 p-1 rounded-xl bg-inset border border-line-soft overflow-x-auto">
          {AREAS.map(a => (
            <button key={a.area} role="tab" aria-selected={here === a.area} aria-label={a.label} title={a.label} onClick={() => setPage(a.page)}
              className={cx('flex items-center gap-2 px-4 h-8 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors',
                here === a.area ? 'bg-brand/25 text-ink ring-1 ring-brand/70 shadow-[inset_0_0_12px_rgba(36,123,255,0.25)]' : 'text-dim hover:text-ink hover:bg-raised')}>
              <span className={here === a.area ? 'text-accent' : ''}>{a.icon}</span><span className="hidden min-[900px]:inline">{a.label}</span>
            </button>
          ))}
        </div>
      </nav>
      <div className="min-w-[96px] xl:w-[190px] shrink-0 flex justify-end items-center gap-1.5 relative">
        <MemoryButtons />
        {update && (
          <>
            <button type="button" data-testid="update-pill" aria-expanded={upOpen} aria-haspopup="dialog" aria-label={`Update available: version ${update.latest}`} onClick={() => setUpOpen(o => !o)}
              className="h-8 px-3 rounded-md text-[13px] font-medium bg-[#1F5F8B]/70 text-[#DCE7F7] hover:bg-[#1F5F8B] border border-[#36C8FF]/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">Update</button>
            {upOpen && (
              <div role="dialog" aria-label="Update available" data-testid="update-popover" className="absolute right-0 top-[42px] z-50 w-[380px] max-w-[92vw] rounded-[14px] border border-line bg-panel shadow-2xl p-3 select-text" onKeyDown={e => { if (e.key === 'Escape') setUpOpen(false); }}>
                <UpdateDetails info={update} onOpen={u => void studio?.app.openExternal(u)} onSkip={() => { skipUpdate(update.latest); setUpOpen(false); }} />
              </div>
            )}
          </>
        )}
      </div>
    </header>
  );
};

type Sub = { key: string; label: string; icon: React.ReactNode; page: Page; create?: 't2i' | 'i2i' };
const CREATE_SUBS: Sub[] = [
  { key: 't2i', label: 'Text to Image', icon: <Type size={14} />, page: 'create', create: 't2i' },
  { key: 'i2i', label: 'Image to Image', icon: <Sparkles size={14} />, page: 'create', create: 'i2i' },
  { key: 'design', label: 'Thumbnail Designer', icon: <ImageIcon size={14} />, page: 'design' },
  { key: 'batch', label: 'Batch Prompt', icon: <Layers3 size={14} />, page: 'batch' },
];
const MODEL_SUBS: Sub[] = [
  { key: 'models', label: 'Models', icon: <Boxes size={14} />, page: 'models' },
  { key: 'env', label: 'Environment', icon: <Cpu size={14} />, page: 'settings' },
  { key: 'about', label: 'About', icon: <Info size={14} />, page: 'about' },
];

/** Second row of tabs for the Create and Settings areas. Shows nothing for the other areas. */
export const SubTabs: React.FC = () => {
  const { page, setPage, createTab, setCreateTab } = useStudio();
  const area = AREA_OF[page];
  const subs = area === 'create' ? CREATE_SUBS : area === 'settings' ? MODEL_SUBS : null;
  if (!subs) return null;
  const on = (s: Sub) => page === s.page && (!s.create || createTab === s.create);
  return (
    <div role="tablist" aria-label={area === 'create' ? 'Create modes' : 'Settings sections'} className="h-11 shrink-0 bg-panel border-b border-line-soft px-4 flex items-center gap-1.5" data-testid="sub-tabs">
      {subs.map(s => (
        <button key={s.key} role="tab" aria-selected={on(s)} onClick={() => { if (s.create) setCreateTab(s.create); setPage(s.page); }}
          className={cx('flex items-center gap-2 px-4 h-8 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors', on(s) ? 'bg-brand/25 text-ink ring-1 ring-brand/70' : 'text-dim hover:text-ink hover:bg-raised')}>
          <span className={on(s) ? 'text-accent' : ''}>{s.icon}</span>{s.label}
        </button>
      ))}
    </div>
  );
};
