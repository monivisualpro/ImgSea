import type { PromptCard } from '../../types/chat';

/** Removes <think>…</think> blocks (also an unfinished one while streaming). */
export function stripThink(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').replace(/<think>[\s\S]*$/i, '').trimStart();
}

const clamp = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined);
const size = (v: unknown): number | undefined => { const n = clamp(v, 256, 2048); return n === undefined ? undefined : Math.round(n / 16) * 16; };

/** Checks and cleans one card object coming from the model. Returns null when it has no usable prompt. */
export function validateCard(raw: unknown): PromptCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const prompt = typeof o.prompt === 'string' ? o.prompt.trim().slice(0, 4000) : '';
  if (!prompt) return null;
  const t = String(o.target || 'create').toLowerCase();
  const target: PromptCard['target'] = t === 'edit' ? 'edit' : t === 'thumbnail' || t === 'poster' ? 'thumbnail' : 'create';
  const steps = clamp(o.steps, 1, 100);
  return {
    title: (typeof o.title === 'string' ? o.title.trim() : '').slice(0, 80) || 'Prompt',
    prompt, negative: typeof o.negative === 'string' ? o.negative.trim().slice(0, 1000) : '', target,
    width: size(o.width), height: size(o.height), steps: steps === undefined ? undefined : Math.round(steps), cfg: clamp(o.cfg, 0, 20),
    notes: typeof o.notes === 'string' ? o.notes.trim().slice(0, 400) : undefined,
  };
}

const FENCE = /```(?:prompt-card|prompt_card|promptcard|json)?[ \t]*\r?\n([\s\S]*?)```/i;

/** Finds the first prompt card in an answer. `text` is the answer without the card block (and without think tags). */
export function extractCard(answer: string): { text: string; card: PromptCard | null } {
  const clean = stripThink(answer);
  const m = FENCE.exec(clean);
  if (!m) return { text: hideOpenFence(clean), card: null };
  let card: PromptCard | null = null;
  try { card = validateCard(JSON.parse(m[1].trim())); } catch { card = null; }
  if (!card) return { text: hideOpenFence(clean), card: null };
  return { text: (clean.slice(0, m.index) + clean.slice(m.index + m[0].length)).replace(/\n{3,}/g, '\n\n').trim(), card };
}

/** While streaming, a half-written code block should not flash on screen. */
function hideOpenFence(t: string): string {
  const i = t.lastIndexOf('```');
  if (i < 0) return t;
  const fences = (t.match(/```/g) || []).length;
  return fences % 2 === 1 ? t.slice(0, i).trimEnd() : t;
}

/** Parses the answer of the "write N prompts" request: {"prompts":[…]} (or a bare array). */
export function parsePromptList(text: string, max = 100): string[] {
  const clean = stripThink(text).replace(/^```(?:json)?\s*|```\s*$/gi, '').trim();
  let data: unknown;
  try { data = JSON.parse(clean); } catch {
    const m = /[\[{][\s\S]*[\]}]/.exec(clean);
    if (!m) return [];
    try { data = JSON.parse(m[0]); } catch { return []; }
  }
  const arr = Array.isArray(data) ? data : (data && typeof data === 'object' && Array.isArray((data as { prompts?: unknown }).prompts) ? (data as { prompts: unknown[] }).prompts : []);
  const out: string[] = [];
  for (const x of arr) {
    const s = typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x as { prompt?: unknown }).prompt === 'string' ? (x as { prompt: string }).prompt : '';
    const t = s.trim();
    if (t && !out.includes(t)) out.push(t.slice(0, 2000));
    if (out.length >= max) break;
  }
  return out;
}

/** A long list of prompts (Plan mode can write hundreds in one answer): one prompt per line inside a ```prompt-list block. */
const LIST_FENCE = /```prompt-list[ \t]*\r?\n([\s\S]*?)(```|$)/i;
export interface PromptListResult { text: string; list: string[]; start: number; open: boolean }
export function extractList(answer: string): PromptListResult {
  const clean = stripThink(answer);
  const m = LIST_FENCE.exec(clean);
  if (!m) return { text: clean, list: [], start: 1, open: false };
  const open = m[2] !== '```';
  let start = 0;
  const list: string[] = [];
  for (const raw of m[1].split(/\r?\n/)) {
    const line = /^\s*(?:(\d{1,4})[.):]\s+|[-*\u2022]\s+)?(.+?)\s*$/.exec(raw);
    if (!line || !line[2].trim()) continue;
    if (!list.length && line[1]) start = Number(line[1]);
    list.push(line[2].replace(/^["\u201c]|["\u201d]$/g, '').slice(0, 2000));
  }
  if (open && list.length) list.pop();   // the last line of a still-streaming or cut-off answer is probably unfinished
  const text = (clean.slice(0, m.index) + (open ? '' : clean.slice(m.index + m[0].length))).replace(/\n{3,}/g, '\n\n').trim();
  return { text, list, start: start || 1, open };
}

/** "write 120 prompts", "100+ ideas": the biggest number the owner asked for (0 when none), so the answer can be given enough room. */
export function askedCount(text: string): number {
  let best = 0;
  for (const m of text.matchAll(/\b(\d{2,4})\s*\+?\s*(?:different\s+|more\s+|image\s+|unique\s+)*(?:prompts?|ideas?|variations?|versions?)\b/gi)) best = Math.max(best, Number(m[1]));
  return Math.min(best, 1000);
}
