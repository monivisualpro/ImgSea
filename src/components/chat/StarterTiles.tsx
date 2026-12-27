import React from 'react';
import { Eraser, Image as ImageIcon, LayoutTemplate, Layers, Palette, PersonStanding, ScanFace, Shirt, Sticker, Wand2, Package, Type } from 'lucide-react';
import { STARTERS, starterBlocked, type Starter } from '../../services/chat/starters';

const ICONS: Record<string, React.ReactNode> = {
  thumbnail: <LayoutTemplate size={18} />, poster: <Type size={18} />, product: <Package size={18} />, logo: <Palette size={18} />, sticker: <Sticker size={18} />, character: <PersonStanding size={18} />,
  restore: <ScanFace size={18} />, background: <ImageIcon size={18} />, outfit: <Shirt size={18} />, remove: <Eraser size={18} />, blend: <Layers size={18} />, figurine: <Wand2 size={18} />,
};

/** Starter ideas for the empty chat. Each tile fills the message box and the shape; tiles that need a picture open the picture chooser. */
export const StarterTiles: React.FC<{ tasks: string[] | undefined; hasImageModel: boolean; onUse: (s: Starter) => void }> = ({ tasks, hasImageModel, onUse }) => (
  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 text-left list-none p-0 m-0" aria-label="Starting points" data-testid="starter-tiles">
    {STARTERS.map((s) => {
      const why = starterBlocked(s, tasks, hasImageModel);
      return (
        <li key={s.id}><button type="button" data-testid={`starter-${s.id}`} aria-disabled={Boolean(why)} title={why || s.blurb}
          className={`w-full h-full rounded-[14px] border border-(color:--border-subtle) bg-[var(--bg-panel)] p-3 space-y-1 transition-colors ${why ? 'opacity-50 cursor-not-allowed' : 'hover:border-(color:--primary-blue)/60 hover:bg-raised'}`}
          onClick={() => { if (!why) onUse(s); }}>
          <span className="text-accent" aria-hidden>{ICONS[s.id]}</span>
          <span className="block text-xs font-semibold text-ink">{s.title}</span>
          <span className="block text-[11px] text-dim leading-snug">{why ? 'Needs an editing model' : s.blurb}</span>
        </button></li>
      );
    })}
  </ul>
);
