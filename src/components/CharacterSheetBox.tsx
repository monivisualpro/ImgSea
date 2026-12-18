import { useRef, useState } from 'react';
import { DEFAULT_VIEWS, SHEET_BACKGROUNDS, SHEET_STYLES, SHEET_VIEWS, buildSheetPrompt, type SheetBackground, type SheetStyle, type SheetView } from '../utils/characterSheet';
import { Button, cx } from './ui';

const TRIGGER_KEY = 'studio.sheet-trigger';
const sel = 'rounded-[8px] bg-raised border border-line px-1 py-1 text-[11px] text-ink w-full';

/** Create ▸ "Character sheet": one picture or one description in, a prompt for a whole character sheet out (and a wide canvas and your character-sheet LoRA). */
export const CharacterSheetBox: React.FC<{
  prompt: string; hasPicture: boolean; loraName: string | null;
  onWrite: (prompt: string) => void; onWide: () => void; onUseLora: () => void;
}> = ({ prompt, hasPicture, loraName, onWrite, onWide, onUseLora }) => {
  const [views, setViews] = useState<SheetView[]>(DEFAULT_VIEWS);
  const [style, setStyle] = useState<SheetStyle>('keep');
  const [bg, setBg] = useState<SheetBackground>('white');
  const [labels, setLabels] = useState(false);
  const [wide, setWide] = useState(true);
  const [useLora, setUseLora] = useState(true);
  const [trigger, setTrigger] = useState<string>(() => { try { return localStorage.getItem(TRIGGER_KEY) || ''; } catch { return ''; } });
  const lastOut = useRef(''); const subject = useRef('');
  const toggle = (v: SheetView) => setViews(x => (x.includes(v) ? x.filter(y => y !== v) : [...x, v]));
  const write = () => {
    if (prompt !== lastOut.current) subject.current = prompt;          // new words from the user: that is the character; otherwise rewrite from the same words
    const out = buildSheetPrompt({ subject: subject.current, hasPicture, views, style, background: bg, trigger: useLora ? trigger : '', labels });
    lastOut.current = out; onWrite(out);
    try { localStorage.setItem(TRIGGER_KEY, trigger); } catch { /* storage blocked */ }
    if (wide) onWide();
    if (useLora && loraName) onUseLora();
  };
  return (
    <details className="rounded-[12px] bg-inset border border-line/70 p-3" data-testid="sheet-box">
      <summary className="cursor-pointer text-xs font-semibold text-dim">Character sheet <span className="font-normal text-faint">(one picture or idea → front, side, back, faces…)</span></summary>
      <div className="pt-2 space-y-2.5">
        <div className="text-[11px] text-faint">{hasPicture ? 'Uses the picture you added: the character is kept in every view. Add a few words about it in the box above if you like.' : 'Describe the character in the box above (or add a picture in Image to Image ▸ Edit by instruction), then press the button.'}</div>
        <fieldset className="space-y-1"><legend className="text-[11px] text-dim">What the sheet shows</legend>
          <div className="grid grid-cols-1 gap-1">{SHEET_VIEWS.map(v => (
            <label key={v.id} className="flex items-center gap-2 text-[11px] text-ink"><input type="checkbox" data-testid={`sheet-view-${v.id}`} checked={views.includes(v.id)} onChange={() => toggle(v.id)} />{v.label}</label>))}</div>
        </fieldset>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[10px] text-faint space-y-0.5">Style<select className={sel} data-testid="sheet-style" value={style} onChange={e => setStyle(e.target.value as SheetStyle)}>{SHEET_STYLES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <label className="text-[10px] text-faint space-y-0.5">Background<select className={sel} data-testid="sheet-bg" value={bg} onChange={e => setBg(e.target.value as SheetBackground)}>{SHEET_BACKGROUNDS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
        </div>
        <label className="flex items-center gap-2 text-[11px] text-dim"><input type="checkbox" data-testid="sheet-wide" checked={wide} onChange={e => setWide(e.target.checked)} />Use a wide canvas (3:2) so no view is cropped</label>
        <label className="flex items-center gap-2 text-[11px] text-dim"><input type="checkbox" data-testid="sheet-labels" checked={labels} onChange={e => setLabels(e.target.checked)} />Ask for short labels (often misspelt; off is safer)</label>
        <div className="space-y-1">
          <label className="flex items-center gap-2 text-[11px] text-dim"><input type="checkbox" data-testid="sheet-uselora" checked={useLora} onChange={e => setUseLora(e.target.checked)} />Use my character-sheet LoRA</label>
          <div className="text-[11px]" data-testid="sheet-lora-status">{loraName ? <span className="text-[#32D583]">Found: {loraName}. It is switched on at 0.90 when you press the button.</span> : <span className="text-faint">No character-sheet LoRA found yet. Put it in your loras folder (a file name with "character sheet" or "turnaround") or choose it in the LoRA list below.</span>}</div>
          <input className="w-full rounded-[8px] bg-raised border border-line px-2 py-1 text-xs text-ink" data-testid="sheet-trigger" aria-label="LoRA trigger words" placeholder="LoRA trigger words, if its page lists any (placed first)" value={trigger} onChange={e => setTrigger(e.target.value)} disabled={!useLora} />
        </div>
        <Button size="sm" variant="primary" data-testid="sheet-write" onClick={write} className={cx('w-full')}>Write the character sheet prompt</Button>
      </div>
    </details>
  );
};
