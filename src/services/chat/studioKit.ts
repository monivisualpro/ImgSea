/** Palettes, guided templates and the owner's own styles for the Prompt tab. Stored on this computer; works without storage. */
export interface Palette { id: string; name: string; colors: string[] }
export const PALETTES: Palette[] = [
  { id: 'ocean', name: 'Ocean', colors: ['#0B3C5D', '#328CC1', '#D9B310', '#F4F7FA'] },
  { id: 'sunset', name: 'Sunset', colors: ['#FF5E5B', '#FFB347', '#6A0572', '#FFF1E0'] },
  { id: 'forest', name: 'Forest', colors: ['#1B4332', '#52B788', '#D8F3DC', '#B08968'] },
  { id: 'neon', name: 'Neon night', colors: ['#080F1C', '#247BFF', '#36C8FF', '#FF2E93'] },
  { id: 'mono', name: 'Black & white', colors: ['#000000', '#555555', '#CCCCCC', '#FFFFFF'] },
  { id: 'pastel', name: 'Soft pastel', colors: ['#FFD6E0', '#C1E1FF', '#D5F5E3', '#FFF5BA'] },
];
export const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s.trim());
export function paletteNote(colors: string[]): string { return colors.length ? `(Colour palette: ${colors.join(', ')})` : ''; }

export interface TemplateField { key: string; label: string; placeholder: string; optional?: boolean }
export interface Template { id: string; label: string; hint: string; fields: TemplateField[]; build: (v: Record<string, string>) => string }
const opt = (label: string, v?: string) => (v && v.trim() ? ` ${label}: ${v.trim()}.` : '');
export const TEMPLATES: Template[] = [
  { id: 'thumb', label: 'YouTube thumbnail', hint: 'Big readable title, strong subject, high contrast.', fields: [
    { key: 'topic', label: 'Video topic', placeholder: 'Learning Python in 30 days' }, { key: 'title', label: 'Exact title text', placeholder: '30 DAYS' }, { key: 'mood', label: 'Mood or colours', placeholder: 'bright, excited', optional: true }],
    build: (v) => `Write a prompt card for a 16:9 YouTube thumbnail about: ${v.topic}. The picture should leave clean space for the title text "${v.title}" (the title will be added later as a text layer).${opt('Mood', v.mood)}` },
  { id: 'poster', label: 'Poster', hint: 'Event or product poster with an empty title area.', fields: [
    { key: 'what', label: 'What is it for', placeholder: 'School science fair' }, { key: 'title', label: 'Exact title text', placeholder: 'Science Fair 2027' }, { key: 'style', label: 'Style', placeholder: 'flat illustration', optional: true }],
    build: (v) => `Write a prompt card for a portrait poster for: ${v.what}. Reserve a clean area for the title "${v.title}" and tell me the text will be added in the Thumbnail Designer.${opt('Style', v.style)}` },
  { id: 'product', label: 'Product close-up', hint: 'Studio product shot.', fields: [
    { key: 'product', label: 'Product', placeholder: 'a glass perfume bottle' }, { key: 'setting', label: 'Surface / background', placeholder: 'wet black stone, soft backlight', optional: true }],
    build: (v) => `Write a prompt card for a studio close-up photo of ${v.product}.${opt('Surface and background', v.setting)}` },
  { id: 'character', label: 'Character in a scene', hint: 'Keep one character, change the place.', fields: [
    { key: 'who', label: 'Character', placeholder: 'a young astronaut with a red helmet' }, { key: 'scene', label: 'Scene', placeholder: 'on a quiet red desert at dawn' }, { key: 'camera', label: 'Camera angle', placeholder: 'low angle, wide', optional: true }],
    build: (v) => `Write a prompt card for ${v.who} ${v.scene}.${opt('Camera', v.camera)}` },
  { id: 'logo', label: 'Logo idea', hint: 'Simple flat mark.', fields: [
    { key: 'name', label: 'Brand', placeholder: 'Moni Visual Pro' }, { key: 'idea', label: 'Idea or symbol', placeholder: 'a lens and a spark', optional: true }],
    build: (v) => `Write a prompt card for a simple flat vector-style logo mark for "${v.name}", no text in the picture.${opt('Idea', v.idea)}` },
];

const KEY = 'prompt-tab-styles-v1';
export interface MyStyle { name: string; text: string }
export function loadMyStyles(): MyStyle[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.name === 'string' && typeof x.text === 'string') : []; } catch { return []; }
}
export function storeMyStyles(l: MyStyle[]): void { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 30))); } catch { /* storage unavailable */ } }
export function addMyStyle(l: MyStyle[], name: string, text: string): MyStyle[] {
  const n = name.trim().slice(0, 24), t = text.trim().slice(0, 300);
  if (!n || !t || l.some((x) => x.name.toLowerCase() === n.toLowerCase())) return l;
  return [...l, { name: n, text: t }].slice(0, 30);
}
/** Size for a 1.5× "enhance" pass: multiples of 16, longest side at most 2048. */
export function enhanceSize(w: number, h: number, k = 1.5): { width: number; height: number } {
  const f = Math.min(k, 2048 / Math.max(w, h));
  const r = (x: number) => Math.max(256, Math.round((x * f) / 16) * 16);
  return { width: r(w), height: r(h) };
}
