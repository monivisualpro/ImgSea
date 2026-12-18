import React from 'react';

/** Small, safe renderer for chat text: paragraphs, **bold**, `code` and ``` blocks. Never injects HTML. */
const inline = (s: string, key: string): React.ReactNode[] =>
  s.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean).map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <strong key={`${key}${i}`} className="font-semibold text-ink">{p.slice(2, -2)}</strong>;
    if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <code key={`${key}${i}`} className="px-1 py-0.5 rounded bg-[var(--bg-main)] text-accent text-[0.92em]">{p.slice(1, -1)}</code>;
    return <React.Fragment key={`${key}${i}`}>{p}</React.Fragment>;
  });

export const MessageText: React.FC<{ text: string }> = ({ text }) => {
  const blocks = text.split(/```[a-z-]*\r?\n?/i);
  return (
    <div className="space-y-2 text-sm leading-relaxed text-ink break-words" dir="auto">
      {blocks.map((b, i) => (i % 2 === 1
        ? <pre key={i} className="rounded-[10px] bg-[var(--bg-main)] border border-(color:--border-subtle) p-3 text-xs overflow-auto whitespace-pre-wrap" dir="auto">{b.trim()}</pre>
        : b.trim().split(/\n{2,}/).filter(Boolean).map((para, j) => (
          <p key={`${i}-${j}`} className="whitespace-pre-wrap">{para.split('\n').map((line, k) => <React.Fragment key={k}>{k > 0 && <br />}{inline(line, `${i}${j}${k}`)}</React.Fragment>)}</p>
        ))))}
    </div>
  );
};
