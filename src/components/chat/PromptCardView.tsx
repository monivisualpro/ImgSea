import React, { useEffect, useState } from 'react';
import { Copy, Image as ImageIcon, LayoutTemplate, Pencil, Sparkles } from 'lucide-react';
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
  return (
    <div className="rounded-[14px] border border-(color:--primary-blue)/50 bg-[var(--bg-panel)] p-3 space-y-2.5" data-testid="prompt-card">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles size={14} className="text-accent" aria-hidden />
        <span className="text-sm font-semibold text-ink">{card.title}</span>
        {card.target === 'thumbnail' ? <Chip tone="accent">for Thumbnail Designer</Chip> : (
          <div className="flex rounded-[10px] border border-(color:--border-subtle) overflow-hidden text-[11px]" role="group" aria-label="What this prompt does" data-testid="card-target">
            <button aria-pressed={card.target !== 'edit'} className={`px-2 py-0.5 ${card.target !== 'edit' ? 'bg-raised text-accent font-semibold' : 'text-faint hover:text-ink'}`} onClick={() => actions.onChange({ ...cur(), target: 'create' })}>New picture</button>
            <button aria-pressed={card.target === 'edit'} className={`px-2 py-0.5 ${card.target === 'edit' ? 'bg-raised text-accent font-semibold' : 'text-faint hover:text-ink'}`} onClick={() => actions.onChange({ ...cur(), target: 'edit' })} title="Change the attached (or last) picture instead of drawing a new one">Edit picture</button>
          </div>)}
        {card.width && card.height && <Chip>{card.width}×{card.height}</Chip>}
        {autoMode && <Chip tone="warn" title="Automatic mode: this card was sent to the image model without asking">automatic</Chip>}
      </div>
      <label className="block text-[11px] text-faint" htmlFor={`pc-${card.title}`}>Prompt (you can edit it)</label>
      <textarea id={`pc-${card.title}`} className={`${inputCls} min-h-[96px] resize-y`} value={prompt} onChange={(e) => setPrompt(e.target.value)} onBlur={commit} dir="auto" />
      {(card.negative || negative) && (<>
        <label className="block text-[11px] text-faint">Negative prompt</label>
        <input className={inputCls} value={negative} onChange={(e) => setNegative(e.target.value)} onBlur={commit} dir="auto" aria-label="Negative prompt" />
      </>)}
      {card.notes && <div className="text-[11px] text-dim">{card.notes}</div>}
      <div className="flex flex-wrap gap-2">
        {actions.plan ? <Button size="sm" variant="primary" onClick={() => actions.onUseAgent?.()} data-testid="use-agent" title="Switch to Agent mode to draw this prompt">Draw it in Agent mode</Button> : <Button size="sm" variant="primary" disabled={Boolean(actions.canGenerate) || actions.generating} title={actions.canGenerate || 'Draw it now with the selected image model'} onClick={() => actions.onGenerate(cur())}><ImageIcon size={13} aria-hidden />{actions.generating ? 'Drawing…' : 'Generate here'}</Button>}
        {!actions.plan && actions.onRedraw && results && results.length > 0 && <Button size="sm" disabled={Boolean(actions.canGenerate) || actions.generating} onClick={() => actions.onRedraw?.(cur())} data-testid="redraw" title="Draw this prompt again with a new random seed">Draw again</Button>}
        {!actions.plan && actions.onVary && results && results.length > 0 && (<>
          <Button size="sm" disabled={Boolean(actions.varyBlocked) || actions.generating} title={actions.varyBlocked || 'Redraw the last picture with small changes (image to image, low strength)'} onClick={() => actions.onVary?.(cur(), 'subtle')} data-testid="vary-subtle">Vary (subtle)</Button>
          <Button size="sm" disabled={Boolean(actions.varyBlocked) || actions.generating} title={actions.varyBlocked || 'Redraw the last picture with bigger changes'} onClick={() => actions.onVary?.(cur(), 'strong')} data-testid="vary-strong">Vary (strong)</Button>
          <Button size="sm" disabled={Boolean(actions.varyBlocked) || actions.generating} title={actions.varyBlocked || 'Draw the last picture again 1.5× larger with a light pass that adds detail'} onClick={() => actions.onVary?.(cur(), 'enhance')} data-testid="enhance">Enhance +detail</Button>
        </>)}
        {actions.onCompare && results && results.length > 1 && <Button size="sm" onClick={() => actions.onCompare?.(results[results.length - 2], results[results.length - 1])} data-testid="compare" title="Slide between the last two pictures">Compare last two</Button>}
        {actions.onDownloadAll && results && results.length > 0 && <Button size="sm" onClick={() => actions.onDownloadAll?.(results)} data-testid="download-all">Download all</Button>}
        {actions.onSave && <Button size="sm" onClick={() => actions.onSave?.(cur())} data-testid="save-prompt" title="Keep this prompt in your saved list">☆ Save prompt</Button>}
        <Button size="sm" onClick={() => actions.onSend(cur(), 'create')}>Open in Create</Button>
        <Button size="sm" onClick={() => actions.onSend(cur(), 'thumbnail')}><LayoutTemplate size={13} aria-hidden />Thumbnail Designer</Button>
        <Button size="sm" onClick={() => actions.onSend(cur(), 'edit')}><Pencil size={13} aria-hidden />Edit</Button>
        <Button size="sm" onClick={() => { void navigator.clipboard?.writeText(prompt); }}><Copy size={13} aria-hidden />Copy</Button>
      </div>
      {!actions.plan && actions.canGenerate && <div className="text-[11px] text-[#FFB547]">{actions.canGenerate}</div>}
      {results && results.length > 0 && (
        <div className="flex flex-wrap gap-2" data-testid="card-results">
          {results.map((id, i) => (
            <div key={id} className="group relative">
              <button onClick={() => actions.onOpenResult?.(results, i)} aria-label="Open generated picture large" data-testid="result-thumb" title="Click to enlarge · drag into the message box to change it">
                <img src={imageUrl(id, 'thumb')} alt="Generated result" draggable onDragStart={(e) => { e.dataTransfer.setData('application/x-studio-item', id); e.dataTransfer.effectAllowed = 'copy'; }} className="h-28 rounded-[10px] border border-(color:--border-subtle) group-hover:border-(color:--primary-blue)" />
              </button>
              {actions.onFavorite && <button className={`absolute top-1 right-1 rounded-full bg-black/70 px-1.5 py-0.5 text-xs ${actions.isFavorite?.(id) ? 'text-[#FFB547]' : 'text-white opacity-0 group-hover:opacity-100 focus:opacity-100'}`} aria-pressed={Boolean(actions.isFavorite?.(id))} aria-label="Favourite" onClick={() => actions.onFavorite?.(id)} data-testid="result-fav">{actions.isFavorite?.(id) ? '★' : '☆'}</button>}
              {actions.onAskResult && <button className="absolute bottom-1 right-1 rounded-full bg-black/70 text-white text-[10px] px-2 py-1 opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => actions.onAskResult?.(id)} data-testid="result-ask">Change it…</button>}
            </div>))}
        </div>
      )}
    </div>
  );
};
