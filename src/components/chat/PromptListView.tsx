import React, { useMemo, useState } from 'react';
import { Copy, Download, Search } from 'lucide-react';
import { Button } from '../ui';

/** Many prompts from one Plan answer: scrollable, searchable, copy one or all, save as a text file, keep writing when cut off. */
export const PromptListView: React.FC<{ prompts: string[]; start: number; cut: boolean; disabled?: boolean; onKeepWriting: () => void; onUse: (text: string) => void }> = ({ prompts, start, cut, disabled, onKeepWriting, onUse }) => {
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState('');
  const rows = useMemo(() => prompts.map((t, i) => ({ n: start + i, t })).filter(r => !q.trim() || r.t.toLowerCase().includes(q.trim().toLowerCase())), [prompts, start, q]);
  const copy = async (text: string, tag: string) => { try { await navigator.clipboard.writeText(text); setCopied(tag); setTimeout(() => setCopied(''), 1500); } catch { /* clipboard blocked */ } };
  const all = () => prompts.map((t, i) => `${start + i}. ${t}`).join('\n');
  const save = () => {
    const url = URL.createObjectURL(new Blob([prompts.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `prompts-${start}-${start + prompts.length - 1}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <div className="rounded-[14px] border border-(color:--border-subtle) bg-[#0D1626]" data-testid="prompt-list">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-(color:--border-subtle)">
        <b className="text-sm text-ink" data-testid="prompt-list-count">{prompts.length} prompts</b>
        <span className="text-[11px] text-faint">#{start} to #{start + prompts.length - 1}</span>
        <label className="ml-auto flex items-center gap-1 rounded-full bg-raised px-2 h-7 text-xs text-dim"><Search size={12} aria-hidden /><input aria-label="Search these prompts" value={q} onChange={e => setQ(e.target.value)} placeholder="Search" className="bg-transparent outline-none w-28 text-ink placeholder:text-faint" /></label>
        <Button size="sm" onClick={() => void copy(all(), 'all')} data-testid="prompt-list-copy"><Copy size={12} aria-hidden /> {copied === 'all' ? 'Copied' : 'Copy all'}</Button>
        <Button size="sm" onClick={save} data-testid="prompt-list-save"><Download size={12} aria-hidden /> Save .txt</Button>
      </div>
      <ol className="max-h-[420px] overflow-auto divide-y divide-line/40" tabIndex={0} aria-label="Prompt list">
        {rows.map(r => (
          <li key={r.n} className="flex gap-2 px-3 py-2 text-[13px] text-ink group">
            <span className="w-8 shrink-0 text-right tabular-nums text-faint">{r.n}</span>
            <span className="flex-1 min-w-0 break-words">{r.t}</span>
            <span className="shrink-0 flex gap-1 opacity-60 group-hover:opacity-100 group-focus-within:opacity-100">
              <button type="button" className="px-2 h-6 rounded-full text-[11px] border border-line text-dim hover:text-ink" onClick={() => void copy(r.t, String(r.n))} aria-label={`Copy prompt ${r.n}`}>{copied === String(r.n) ? 'Copied' : 'Copy'}</button>
              <button type="button" className="px-2 h-6 rounded-full text-[11px] border border-line text-dim hover:text-ink" onClick={() => onUse(r.t)} aria-label={`Use prompt ${r.n} in the message box`}>Use</button>
            </span>
          </li>
        ))}
        {!rows.length && <li className="px-3 py-4 text-xs text-faint">No prompt matches that search.</li>}
      </ol>
      {cut && (
        <div className="flex items-center gap-3 px-3 py-2 border-t border-(color:--border-subtle) text-xs text-dim" data-testid="prompt-list-cut">
          The answer stopped here (the chat model reached its length limit).
          <Button size="sm" variant="primary" disabled={disabled} onClick={onKeepWriting} data-testid="prompt-list-more">Keep writing</Button>
        </div>
      )}
    </div>
  );
};
