import React, { useEffect, useState } from 'react';
import { Copy, Download, Image as ImageIcon, LayoutTemplate, Brush, MoreHorizontal, Pencil, RefreshCw, Shuffle, SplitSquareHorizontal, Sparkles, Star, Wand2, ZoomIn } from 'lucide-react';
import { IconButton } from './IconButton';
import { Button, Chip, inputCls } from '../ui';
import { imageUrl } from '../../services/studio';
import type { PromptCard } from '../../types/chat';

export interface CardActions {
  onVary?: (c: PromptCard, kind: 'subtle' | 'strong' | 'enhance') => void;
  onCompare?: (a: string, b: string) => void;
  onDownloadAll?: (ids: string[]) => void;
  onFavorite?: (id: string) => void;
  isFavorite?: (id: string) => boolean;
  varyBlocked?: string;
  /** Plan mode: only chatting and prompt writing, nothing is drawn from here. */
  plan?: boolean;
  onUseAgent?: () => void;
  onRedraw?: (c: PromptCard) => void;
  onSave?: (c: PromptCard) => void;
  onOpenResult?: (ids: string[], index: number) => void;
  onAskResult?: (id: string) => void;
  onAreaResult?: (id: string) => void;
  canGenerate: string;       // empty = allowed; otherwise the reason it is not
  generating: boolean;
  onGenerate: (c: PromptCard) => void;
  onSend: (c: PromptCard, where: 'create' | 'thumbnail' | 'edit') => void;
  onChange: (c: PromptCard) => void;
}

/** The prompt the assistant wrote: editable, with the actions that use it. */
export const PromptCardView: React.FC<{ card: PromptCard; results?: string[]; actions: CardActions; autoMode: boolean }> = ({ card, results, actions, autoMode }) => {
  const [prompt, setPrompt] = useState(card.prompt);
  const [negative, setNegative] = useState(card.negative);
  useEffect(() => { setPrompt(card.prompt); setNegative(card.negative); }, [card.prompt, card.negative]);
  const cur = (): PromptCard => ({ ...card, prompt, negative });
  const commit = () => { if (prompt !== card.prompt || negative !== card.negative) actions.onChange(cur()); };
  const has = Boolean(results && results.length > 0);
  const lastId = has ? results![results!.length - 1] : '';
  const busyVary = Boolean(actions.varyBlocked) || actions.generating;
  return (
    <div className="rounded-[14px] border border-(color:--primary-blue)/50 bg-[var(--bg-panel)] p-3 space-y-2.5" data-testid="prompt-card">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles size={14} className="text-accent" aria-hidden />
        <span className="text-sm font-semibold text-ink">{card.title}</span>
        {card.target === 'thumbnail' ? <Chip tone="accent">for Thumbnail Designer</Chip> : (
          <div className="flex rounded-[10px] border border-(color:--border-subtle) overflow-hidden text-[11px]" role="group" aria-label="What this prompt does" data-testid="card-target">
            <button aria-pressed={card.target !== 'edit'} className={`px-2 py-0.5 ${card.target !== 'edit' ? 'bg-raised text-accent font-semibold' : 'text-faint hover:text-ink'}`} onClick={() => actions.onChange({ ...cur(), target: 'create' })}>New picture</button>
            <button aria-pressed={card.target === 'edit'} className={`px-2 py-0.5 ${card.target === 'edit' ? 'bg-raised text-accent font-semibold' : 'text-faint hover:text-ink'}`} onClick={() => actions.onChange({ ...cur(), target: 'edit' })} title="Change the attached or previous picture instead of drawing a new one">Edit picture</button>
          </div>)}
        {card.width && card.height && <Chip>{card.width}×{card.height}</Chip>}
        {autoMode && <Chip tone="warn" title="Automatic mode: this card was sent to the image model without asking">automatic</Chip>}
      </div>

      {has && (
        <div className={results!.length === 1 ? 'flex' : 'grid grid-cols-2 gap-2'} data-testid="card-results">
          {results!.map((id, i) => (
            <div key={id} className="group relative inline-block max-w-full">
              <button onClick={() => actions.onOpenResult?.(results!, i)} aria-label="Open generated picture large" data-testid="result-thumb" title="Click to enlarge · drag into the message box to change it" className="block">
                <img src={imageUrl(id, results!.length > 2 ? 'thumb' : 'image')} alt="Generated result" draggable onDragStart={(e) => { e.dataTransfer.setData('application/x-studio-item', id); e.dataTransfer.effectAllowed = 'copy'; }} className="max-h-[420px] w-auto max-w-full rounded-[12px] border border-(color:--border-subtle) bg-black/30 object-contain" />
              </button>
              {actions.onFavorite && <button className={`absolute top-1.5 right-1.5 rounded-full bg-black/70 px-1.5 py-0.5 text-xs ${actions.isFavorite?.(id) ? 'text-[#FFB547]' : 'text-white opacity-0 group-hover:opacity-100 focus:opacity-100'}`} aria-pressed={Boolean(actions.isFavorite?.(id))} aria-label={actions.isFavorite?.(id) ? 'Remove from favourites' : 'Add to favourites'} data-testid="result-fav" onClick={() => actions.onFavorite?.(id)}>{actions.isFavorite?.(id) ? '★' : '☆'}</button>}
              {actions.onAskResult && <button className="absolute bottom-1.5 right-1.5 rounded-full bg-black/70 text-white text-[10px] px-2 py-1 opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => actions.onAskResult?.(id)} data-testid="result-ask">Change it…</button>}
            </div>))}
        </div>
      )}

      {has && !actions.plan && (
        <div className="flex flex-wrap items-center gap-1.5" role="toolbar" aria-label="What to do with this picture" data-testid="result-actions">
          {actions.onAskResult && <IconButton side="above" label="Change this picture (type what to change)" testId="act-change" onClick={() => actions.onAskResult?.(lastId)}><Wand2 size={16} aria-hidden /></IconButton>}
          {actions.onAreaResult && <IconButton side="above" label="Change an area (paint over it)" testId="act-area" onClick={() => actions.onAreaResult?.(lastId)}><Brush size={16} aria-hidden /></IconButton>}
          {actions.onVary && (<>
            <IconButton side="above" label="Vary (subtle)" testId="vary-subtle" disabled={busyVary} onClick={() => actions.onVary?.(cur(), 'subtle')}><Shuffle size={16} aria-hidden /></IconButton>
            <IconButton side="above" label="Vary (strong)" testId="vary-strong" disabled={busyVary} onClick={() => actions.onVary?.(cur(), 'strong')}><Shuffle size={16} strokeWidth={3} aria-hidden /></IconButton>
            <IconButton side="above" label="Enhance +detail (draw 1.5x larger)" testId="enhance" disabled={busyVary} onClick={() => actions.onVary?.(cur(), 'enhance')}><ZoomIn size={16} aria-hidden /></IconButton>
          </>)}
          {actions.onRedraw && <IconButton side="above" label="Draw again" testId="redraw" disabled={Boolean(actions.canGenerate) || actions.generating} onClick={() => actions.onRedraw?.(cur())}><RefreshCw size={16} aria-hidden /></IconButton>}
          {actions.onCompare && results!.length > 1 && <IconButton side="above" label="Compare last two" testId="compare" onClick={() => actions.onCompare?.(results![results!.length - 2], results![results!.length - 1])}><SplitSquareHorizontal size={16} aria-hidden /></IconButton>}
          {actions.onDownloadAll && <IconButton side="above" label="Download all" testId="download-all" onClick={() => actions.onDownloadAll?.(results!)}><Download size={16} aria-hidden /></IconButton>}
          {actions.onSave && <IconButton side="above" label="Save prompt" testId="save-prompt" onClick={() => actions.onSave?.(cur())}><Star size={16} aria-hidden /></IconButton>}
          <details className="relative" data-testid="card-more">
            <summary className="list-none w-9 h-9 rounded-full border border-(color:--border-subtle) inline-flex items-center justify-center text-dim hover:text-ink cursor-pointer" aria-label="More" title="More"><MoreHorizontal size={16} aria-hidden /></summary>
            <div className="absolute z-30 bottom-full mb-1 left-0 w-52 rounded-[12px] border border-(color:--border-subtle) bg-[#111D30] p-1 shadow-xl space-y-0.5">
              <button className="w-full text-left rounded-[8px] px-2 py-1.5 text-xs hover:bg-raised" onClick={() => actions.onSend(cur(), 'create')}>Open in Create</button>
              <button className="w-full text-left rounded-[8px] px-2 py-1.5 text-xs hover:bg-raised inline-flex items-center gap-1.5" onClick={() => actions.onSend(cur(), 'thumbnail')}><LayoutTemplate size={13} aria-hidden />Thumbnail Designer</button>
              <button className="w-full text-left rounded-[8px] px-2 py-1.5 text-xs hover:bg-raised inline-flex items-center gap-1.5" onClick={() => actions.onSend(cur(), 'edit')}><Pencil size={13} aria-hidden />Edit</button>
              <button className="w-full text-left rounded-[8px] px-2 py-1.5 text-xs hover:bg-raised inline-flex items-center gap-1.5" onClick={() => { void navigator.clipboard?.writeText(prompt); }}><Copy size={13} aria-hidden />Copy prompt</button>
            </div>
          </details>
        </div>
      )}

      <details className="rounded-[10px] border border-(color:--border-subtle) px-2.5 py-1.5" open={!has} data-testid="card-details">
        <summary className="cursor-pointer select-none text-[11px] text-faint">Prompt used (you can edit it)</summary>
        <div className="mt-2 space-y-2">
          <label className="block text-[11px] text-faint" htmlFor={`pc-${card.title}`}>Prompt</label>
          <textarea id={`pc-${card.title}`} className={`${inputCls} min-h-[96px] resize-y`} value={prompt} onChange={(e) => setPrompt(e.target.value)} onBlur={commit} dir="auto" />
          {(card.negative || negative) && (<>
            <label className="block text-[11px] text-faint">Negative prompt</label>
            <input className={inputCls} value={negative} onChange={(e) => setNegative(e.target.value)} onBlur={commit} dir="auto" aria-label="Negative prompt" />
          </>)}
          {card.notes && <div className="text-[11px] text-dim">{card.notes}</div>}
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-2">
        {actions.plan ? <Button size="sm" variant="primary" onClick={() => actions.onUseAgent?.()} data-testid="use-agent" title="Switch to Agent mode to draw this prompt">Draw it in Agent mode</Button> : <Button size="sm" variant="primary" disabled={Boolean(actions.canGenerate) || actions.generating} title={actions.canGenerate || 'Draw it now with the selected image model'} onClick={() => actions.onGenerate(cur())}><ImageIcon size={13} aria-hidden />{actions.generating ? 'Drawing…' : 'Generate here'}</Button>}
        {(!has || actions.plan) && (<>
          <Button size="sm" onClick={() => actions.onSend(cur(), 'create')}>Open in Create</Button>
          <Button size="sm" onClick={() => actions.onSend(cur(), 'thumbnail')}><LayoutTemplate size={13} aria-hidden />Thumbnail Designer</Button>
          <Button size="sm" onClick={() => actions.onSend(cur(), 'edit')}><Pencil size={13} aria-hidden />Edit</Button>
          <Button size="sm" onClick={() => { void navigator.clipboard?.writeText(prompt); }}><Copy size={13} aria-hidden />Copy</Button>
          {actions.onSave && <Button size="sm" onClick={() => actions.onSave?.(cur())} data-testid="save-prompt" title="Keep this prompt in your saved list">☆ Save prompt</Button>}
        </>)}
      </div>
      {!actions.plan && actions.canGenerate && <div className="text-[11px] text-[#FFB547]">{actions.canGenerate}</div>}
    </div>
  );
};
