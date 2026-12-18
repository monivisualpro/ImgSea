import React from 'react';

export interface SlashItem { id: string; group: string; label: string; hint?: string; checked?: boolean; run: () => void }

/** The "/" menu above the message box: attach things, switch skills, reuse saved prompts. Keyboard handling lives in the text box. */
export const SlashMenu: React.FC<{ items: SlashItem[]; active: number; query: string; onPick: (i: SlashItem) => void; onHover: (n: number) => void }> = ({ items, active, query, onPick, onHover }) => {
  let last = '';
  return (
    <div className="absolute bottom-full left-0 right-0 mb-2 z-30 rounded-[16px] border border-(color:--border-subtle) bg-[var(--bg-panel)] shadow-2xl max-h-[320px] overflow-auto p-1.5" data-testid="slash-menu">
      <ul role="listbox" id="slash-list" aria-label="Add or choose">
        {items.map((it, n) => {
          const head = it.group !== last ? <li key={`g-${it.group}`} role="presentation" className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-faint">{it.group}</li> : null;
          last = it.group;
          return (
            <React.Fragment key={it.id}>
              {head}
              <li role="option" id={`slash-${n}`} aria-selected={n === active} onMouseEnter={() => onHover(n)} onMouseDown={(e) => { e.preventDefault(); onPick(it); }}
                className={`flex items-center gap-2 rounded-[10px] px-3 py-2 text-xs cursor-pointer ${n === active ? 'bg-raised text-ink' : 'text-dim'}`}>
                <span className="grow truncate">{it.label}</span>
                {it.hint && <span className="text-[10px] text-faint">{it.hint}</span>}
                {it.checked !== undefined && <span className={`text-[11px] ${it.checked ? 'text-[#36C8FF]' : 'text-faint'}`} aria-label={it.checked ? 'on' : 'off'}>{it.checked ? '✓ on' : 'off'}</span>}
              </li>
            </React.Fragment>
          );
        })}
      </ul>
      {!items.length && <div className="px-3 py-3 text-xs text-faint">Nothing matches "/{query}". Skill files and plugins are not available here; press Esc to type normally.</div>}
    </div>
  );
};
