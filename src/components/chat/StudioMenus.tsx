import React, { useEffect, useRef, useState } from 'react';
import { Button, inputCls } from '../ui';
import { LayoutTemplate, Palette as PaletteIcon, Brush } from 'lucide-react';
import { IconButton } from './IconButton';
import { type MyStyle } from '../../services/chat/studioKit';
import { STYLES } from '../../services/chat/savedPrompts';
export const pillCls = 'inline-flex items-center gap-1.5 rounded-full border border-(color:--border-subtle) bg-transparent px-3 py-2 text-xs text-dim hover:text-ink hover:bg-raised disabled:opacity-40';
import { PALETTES, TEMPLATES, isHex, type Template } from '../../services/chat/studioKit';

const usePopover = () => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return { open, setOpen, box };
};

/** Guided starters: fill a few boxes and the chat gets a complete request. */
export const TemplatesButton: React.FC<{ onUse: (text: string) => void; disabled?: boolean }> = ({ onUse, disabled }) => {
  const { open, setOpen, box } = usePopover();
  const [tpl, setTpl] = useState<Template | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  const missing = tpl ? tpl.fields.some((f) => !f.optional && !(vals[f.key] || '').trim()) : true;
  return (
    <div className="relative" ref={box}>
      <IconButton label="Templates: guided starters" side="above" onClick={() => setOpen(!open)} expanded={open} disabled={disabled} active={open} testId="templates-button"><LayoutTemplate size={17} aria-hidden /></IconButton>
      {open && (
        <div className="absolute bottom-full mb-2 left-0 z-30 w-[320px] rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-3 shadow-xl space-y-2" role="dialog" aria-label="Templates" data-testid="templates-menu">
          {!tpl && TEMPLATES.map((t) => <button key={t.id} className="block w-full text-left rounded-[10px] px-2.5 py-2 hover:bg-raised" onClick={() => { setTpl(t); setVals({}); }}><div className="text-xs font-semibold text-ink">{t.label}</div><div className="text-[11px] text-faint">{t.hint}</div></button>)}
          {tpl && (
            <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (missing) return; onUse(tpl.build(vals)); setOpen(false); setTpl(null); }}>
              <div className="flex items-center"><span className="text-xs font-semibold text-ink grow">{tpl.label}</span><button type="button" className="text-[11px] text-faint hover:text-ink" onClick={() => setTpl(null)}>Back</button></div>
              {tpl.fields.map((f) => (<label key={f.key} className="block text-[11px] text-faint">{f.label}{f.optional ? ' (optional)' : ''}<input className={`${inputCls} mt-1`} placeholder={f.placeholder} value={vals[f.key] || ''} onChange={(e) => setVals({ ...vals, [f.key]: e.target.value })} /></label>))}
              <Button size="sm" variant="primary" type="submit" disabled={missing} data-testid="template-use">Put in the message box</Button>
            </form>)}
        </div>)}
    </div>
  );
};

/** Colour palette that is passed to the chat as a note. */
export const PaletteButton: React.FC<{ value: string[]; onChange: (c: string[]) => void; disabled?: boolean }> = ({ value, onChange, disabled }) => {
  const { open, setOpen, box } = usePopover();
  const [hex, setHex] = useState('#');
  return (
    <div className="relative" ref={box}>
      <IconButton label={value.length ? `Colour palette (${value.length} colours)` : 'Colour palette'} side="above" onClick={() => setOpen(!open)} expanded={open} disabled={disabled} tone={value.length ? 'cyan' : 'plain'} active={open} testId="palette-button"><PaletteIcon size={17} aria-hidden /></IconButton>
      {open && (
        <div className="absolute bottom-full mb-2 left-0 z-30 w-[300px] rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-3 shadow-xl space-y-2" role="dialog" aria-label="Colour palette" data-testid="palette-menu">
          {PALETTES.map((p) => { const on = p.colors.join() === value.join(); return (
            <button key={p.id} aria-pressed={on} className={`flex items-center gap-2 w-full rounded-[10px] px-2.5 py-1.5 text-xs ${on ? 'bg-raised text-ink' : 'text-dim hover:bg-raised'}`} onClick={() => onChange(on ? [] : p.colors)}>
              <span className="flex" aria-hidden>{p.colors.map((c) => <i key={c} className="w-4 h-4 rounded-full -ml-1 first:ml-0 border border-black/40" style={{ background: c }} />)}</span>{p.name}
            </button>); })}
          <div className="flex gap-1.5"><input className={inputCls} aria-label="Add a colour (hex)" placeholder="#RRGGBB" value={hex} onChange={(e) => setHex(e.target.value)} />
            <Button size="sm" disabled={!isHex(hex) || value.length >= 6} onClick={() => { onChange([...value, hex.trim().toUpperCase()]); setHex('#'); }}>Add</Button></div>
          {value.length > 0 && <Button size="sm" onClick={() => onChange([])}>Clear palette</Button>}
        </div>)}
    </div>
  );
};

/** Style presets and the owner's own styles in one pop-up. */
export const StyleButton: React.FC<{ style: string; onStyle: (s: string) => void; mine: MyStyle[]; onAdd: (name: string, text: string) => boolean; disabled?: boolean }> = ({ style, onStyle, mine, onAdd, disabled }) => {
  const { open, setOpen, box } = usePopover();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const chip = (on: boolean) => `px-2.5 py-1 rounded-full text-[11px] border ${on ? 'bg-brand/25 border-(color:--primary-blue) text-ink' : 'border-(color:--border-subtle) text-dim hover:text-ink'}`;
  return (
    <div className="relative" ref={box}>
      <IconButton label={style ? `Style: ${style}` : 'Style'} side="above" onClick={() => setOpen(!open)} expanded={open} disabled={disabled} tone={style ? 'cyan' : 'plain'} active={open} testId="style-button"><Brush size={17} aria-hidden /></IconButton>
      {open && (
        <div className="absolute bottom-full mb-2 left-0 z-30 w-[340px] rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-3 shadow-xl space-y-2" role="dialog" aria-label="Style" data-testid="style-menu">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Style" data-testid="style-chips">
            {mine.map((st) => <button key={st.name} aria-pressed={style === st.name} title={st.text} className={chip(style === st.name)} onClick={() => onStyle(style === st.name ? '' : st.name)}>★ {st.name}</button>)}
            {STYLES.map((st) => <button key={st} aria-pressed={style === st} className={chip(style === st)} onClick={() => onStyle(style === st ? '' : st)}>{st}</button>)}
          </div>
          {!adding ? <button className="text-[11px] text-faint hover:text-ink" data-testid="add-style" onClick={() => setAdding(true)}>+ My style</button> : (
            <form className="space-y-1.5" data-testid="style-form" onSubmit={(e) => { e.preventDefault(); if (onAdd(name, text)) { setAdding(false); setName(''); setText(''); } }}>
              <input className={inputCls} placeholder="Name, e.g. Inky" aria-label="Style name" value={name} onChange={(e) => setName(e.target.value)} />
              <input className={inputCls} placeholder="Look in a few words, e.g. black ink, heavy lines" aria-label="Style description" value={text} onChange={(e) => setText(e.target.value)} />
              <div className="flex gap-2"><Button size="sm" variant="primary" type="submit">Add</Button><Button size="sm" type="button" onClick={() => setAdding(false)}>Cancel</Button></div>
            </form>)}
          {style && <Button size="sm" onClick={() => onStyle('')}>No style</Button>}
        </div>)}
    </div>
  );
};

/** The + button: add pictures, add skill files, choose skills. */
export const PlusMenu: React.FC<{ onPictures: () => void; onSkillFiles: () => void; onChooseSkills: () => void; skillCount: number; disabled?: boolean; picsFull?: boolean }> = ({ onPictures, onSkillFiles, onChooseSkills, skillCount, disabled, picsFull }) => {
  const { open, setOpen, box } = usePopover();
  const item = 'flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-xs text-ink hover:bg-raised disabled:opacity-40';
  return (
    <div className="relative" ref={box}>
      <IconButton label="Add pictures, files or skills (or type /)" side="above" onClick={() => setOpen(!open)} expanded={open} disabled={disabled} active={open} testId="plus-button"><span className="text-xl leading-none" aria-hidden>+</span></IconButton>
      {open && (
        <div className="absolute bottom-full mb-2 left-0 z-30 w-[290px] rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-1.5 shadow-xl" role="menu" data-testid="plus-menu">
          <button role="menuitem" className={item} disabled={picsFull} onClick={() => { setOpen(false); onPictures(); }} data-testid="plus-pictures">Add pictures or files<span className="ml-auto text-[10px] text-faint">{picsFull ? 'limit 6' : 'png, jpg, webp'}</span></button>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); onSkillFiles(); }} data-testid="plus-skillfiles">Add a skill file (.skill, SKILL.md)…</button>
          <button role="menuitem" className={item} onClick={() => { setOpen(false); onChooseSkills(); }} data-testid="plus-skills">Choose skills for this chat<span className="ml-auto text-[10px] text-faint">{skillCount} on</span></button>
          <div className="px-3 py-1.5 text-[10px] text-faint">You can also drop pictures or skill files anywhere on the chat.</div>
        </div>)}
    </div>
  );
};
