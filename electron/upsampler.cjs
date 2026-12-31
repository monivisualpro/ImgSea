'use strict';
/**
 * Prompt upsampler (FLUX.3 Klein "pup", a Qwen3.5-9B fine-tune, Apache-2.0): turns a short request into the long caption the image model likes.
 * The text of the system prompts is the official system_prompts.json of the model (electron/data/flux-pup-system-prompts.json).
 * Only the two plain modes are used here: t2i (text only) and i2i (with reference pictures). Settings follow the model card:
 * greedy decoding, top_p 0.95, top_k 20, presence penalty 1.5 for t2i and 0 for edits, thinking off.
 */
const fs = require('fs');
const path = require('path');

const PROMPTS_FILE = path.join(__dirname, 'data', 'flux-pup-system-prompts.json');
const MAX_NEW_TOKENS = 3584;
let cache = null;

function loadPrompts(file = PROMPTS_FILE) {
  if (cache && file === PROMPTS_FILE) return cache;
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const k of ['t2i', 'i2i']) if (typeof j[k] !== 'string' || j[k].length < 200) throw new Error(`system_prompts.json has no "${k}" prompt.`);
  if (file === PROMPTS_FILE) cache = j;
  return j;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
/** "TARGET CANVAS: 16:9" line for a picture size, or '' when the size is unknown. */
function canvasLine(width, height) {
  const w = Math.round(Number(width)), h = Math.round(Number(height));
  if (!(w > 0 && h > 0)) return '';
  const g = gcd(w, h);
  let a = w / g, b = h / g;
  if (a > 64 || b > 64) { const f = Math.max(a, b) / 32; a = Math.max(1, Math.round(a / f)); b = Math.max(1, Math.round(b / f)); }
  return `TARGET CANVAS: ${a}:${b}`;
}

/** {mode, messages, params} for one upsampling request. images = data URLs of the reference pictures (edit mode). */
function buildRequest({ prompt, images = [], width, height }, prompts = loadPrompts()) {
  const text = String(prompt || '').trim();
  if (!text) throw new Error('Write a prompt first.');
  const pics = (images || []).filter((x) => typeof x === 'string' && x.startsWith('data:image/'));
  if (!pics.length) {
    const canvas = canvasLine(width, height);
    return {
      mode: 't2i',
      messages: [{ role: 'system', content: prompts.t2i }, { role: 'user', content: canvas ? `${canvas}\n${text}` : text }],
      params: { temperature: 0, top_p: 0.95, top_k: 20, min_p: 0, repeat_penalty: 1, presence_penalty: 1.5, max_tokens: MAX_NEW_TOKENS },
    };
  }
  return {
    mode: 'i2i',
    messages: [
      { role: 'system', content: prompts.i2i },
      { role: 'user', content: [
        ...pics.map((url) => ({ type: 'image_url', image_url: { url } })),
        { type: 'text', text: `Reference images follow in order (the first image, the second image, ...). User request: ${text} Output the caption.` },
      ] },
    ],
    params: { temperature: 0, top_p: 0.95, top_k: 20, min_p: 0, repeat_penalty: 1, presence_penalty: 0, max_tokens: MAX_NEW_TOKENS },
  };
}

/** The model should answer with the caption only; remove stray quotes / fences / a leading label if it did not. */
function cleanCaption(raw) {
  let t = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  t = t.replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
  t = t.replace(/^(caption|instruction)\s*:\s*/i, '');
  if (/^"[\s\S]*"$/.test(t) && !t.slice(1, -1).includes('"')) t = t.slice(1, -1).trim();
  return t;
}

module.exports = { loadPrompts, canvasLine, buildRequest, cleanCaption, MAX_NEW_TOKENS, PROMPTS_FILE };
