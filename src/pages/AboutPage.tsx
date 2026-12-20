import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { studio } from '../services/studio';
import { Button, Card } from '../components/ui';

const LINKS: { label: string; url: string }[] = [
  { label: 'Moni Visual Pro website', url: 'https://monivisualpro.web.app' },
  { label: 'ImgSea on GitHub', url: 'https://github.com/monivisualpro/ImgSea' },
  { label: 'Latest release and downloads', url: 'https://github.com/monivisualpro/ImgSea/releases/latest' },
];
const PARTS: [string, string][] = [
  ['Image engine', 'stable-diffusion.cpp (MIT). Draws the pictures on your graphics card or CPU. No Python needed.'],
  ['Chat engine', 'llama.cpp (MIT). Runs the local chat model of the Prompt tab.'],
  ['App', 'Electron, React, TypeScript, Vite and Tailwind.'],
];

/** Settings > About: who made the app, what it is, which version this is. Plain facts only. */
export const AboutPage: React.FC = () => {
  const [info, setInfo] = useState<{ version: string; platform: string; arch: string } | null>(null);
  useEffect(() => { void studio?.app.info().then(setInfo).catch(() => setInfo(null)); }, []);
  const open = (url: string) => { if (studio) void studio.app.openExternal(url); else window.open(url, '_blank', 'noopener,noreferrer'); };
  return (
    <div className="h-full overflow-y-auto" data-testid="about-page">
      <div className="max-w-[760px] mx-auto px-6 py-8 space-y-5">
        <h1 className="text-xl font-bold text-ink">About</h1>
        <Card className="p-5 flex items-center gap-4">
          <img src="./brand/imgsea-logo.png" alt="ImgSea, Local AI Image Studio" className="h-16 w-auto" draggable={false} />
          <div className="text-xs text-dim leading-relaxed">
            <div className="text-sm font-bold text-ink">ImgSea | Local AI Image Studio</div>
            <div data-testid="about-version">Version <b className="text-ink">{info?.version ?? '…'}</b>{info ? ` · ${info.platform} ${info.arch}` : ''}</div>
            <div>Developed by <b className="text-ink">Moni Visual Pro</b></div>
          </div>
        </Card>
        <Card className="p-5 space-y-2 text-xs text-dim leading-relaxed">
          <div className="text-sm font-bold text-ink">About Moni Visual Pro</div>
          <p>Moni Visual Pro builds software for creators. ImgSea is one of its apps. Visit the website to see the other software and to get help.</p>
        </Card>
        <Card className="p-5 space-y-2 text-xs text-dim leading-relaxed">
          <div className="text-sm font-bold text-ink">About this software</div>
          <p>ImgSea makes posters and YouTube thumbnails with correctly spelled text, edits pictures in a layered editor, and has a local chat model that writes prompts. Everything runs on your own computer. Your prompts and pictures stay here. The internet is used only to download models and engines, and to check for updates.</p>
          <ul className="space-y-1 pt-1">
            {PARTS.map(([k, v]) => <li key={k}><b className="text-ink">{k}:</b> {v}</li>)}
          </ul>
          <p className="pt-1">The app's own code is MIT licensed. AI models are not included and each keeps its own licence, shown on the Models page before you download.</p>
        </Card>
        <Card className="p-5 space-y-2">
          <div className="text-sm font-bold text-ink">Links</div>
          <div className="flex flex-wrap gap-2">
            {LINKS.map(l => <Button key={l.url} size="sm" data-testid="about-link" onClick={() => open(l.url)}>{l.label} <ExternalLink size={12} aria-hidden /></Button>)}
          </div>
        </Card>
      </div>
    </div>
  );
};
