import React from 'react';

/** Round icon button. The name shows as a label when the mouse is over it or it has keyboard focus. */
export const IconButton: React.FC<{
  label: string; onClick?: () => void; active?: boolean; tone?: 'plain' | 'cyan' | 'good'; badge?: number | string; disabled?: boolean; pressed?: boolean; expanded?: boolean;
  testId?: string; children: React.ReactNode; side?: 'below' | 'above';
}> = ({ label, onClick, active, tone = 'plain', badge, disabled, pressed, expanded, testId, children, side = 'below' }) => {
  const toneCls = tone === 'cyan' ? 'text-[#36C8FF] bg-[#36C8FF]/15 border-[#36C8FF]/60' : tone === 'good' ? 'text-[#32D583] border-[#32D583]/40' : active ? 'text-ink bg-raised border-(color:--primary-blue)/60' : 'text-dim hover:text-ink hover:bg-raised border-(color:--border-subtle)';
  return (
    <span className="relative group inline-flex">
      <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} aria-pressed={pressed} aria-expanded={expanded} data-testid={testId}
        className={`w-9 h-9 rounded-full border inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${toneCls}`}>
        {children}
      </button>
      {badge !== undefined && badge !== 0 && <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#247BFF] text-white text-[10px] leading-4 text-center pointer-events-none" aria-hidden>{badge}</span>}
      <span role="presentation" className={`pointer-events-none absolute z-40 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-[#1B2A42] border border-(color:--border-subtle) px-2 py-1 text-[11px] text-ink opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity ${side === 'below' ? 'top-full mt-1.5' : 'bottom-full mb-1.5'}`}>{label}</span>
    </span>
  );
};
