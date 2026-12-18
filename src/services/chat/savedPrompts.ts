/** Prompts the owner starred in the Prompt tab. Kept on this computer (browser storage of the app); the app works without it. */
const KEY = 'prompt-tab-saved-v1';
export interface SavedPrompt { id: string; prompt: string; negative: string; at: string }
export function loadSaved(): SavedPrompt[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.prompt === 'string') : []; } catch { return []; }
}
export function storeSaved(list: SavedPrompt[]): void { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch { /* storage unavailable: the list just lives until the page closes */ } }
export function addSaved(list: SavedPrompt[], prompt: string, negative: string): SavedPrompt[] {
  const p = prompt.trim();
  if (!p || list.some((x) => x.prompt === p)) return list;
  return [{ id: Math.random().toString(36).slice(2, 10), prompt: p, negative, at: new Date().toISOString() }, ...list].slice(0, 200);
}
export const STYLES = ['Photo', 'Cinematic', 'Anime', 'Watercolor', '3D render', 'Flat poster', 'Minimal', 'Neon'];
export const QUICK_REFINE = [
  { label: 'Shorter', text: 'Make the prompt shorter and keep only what matters.' },
  { label: 'More detail', text: 'Add more detail about the light, camera and materials.' },
  { label: 'Add title text', text: 'Add a big readable title in the picture. Ask me for the exact words if you need them.' },
  { label: 'Different style', text: 'Keep the idea but give me the same prompt in a clearly different style.' },
  { label: '3 variations', text: 'Write three different variations of this idea as separate prompt cards (one card each).' },
];
