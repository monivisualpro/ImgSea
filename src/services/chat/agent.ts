import type { CatalogModel } from '../../types/studio';
import type { ChatMessage, ChatSkill } from '../../types/chat';

/** Skills that apply to this image model by themselves (listed for it, or for its family). */
export function autoSkillIds(skills: ChatSkill[], model: CatalogModel | null): string[] {
  if (!model) return [];
  return skills.filter((s) => s.models.includes(model.id) || (s.families.length > 0 && s.families.includes(model.family))).map((s) => s.id);
}

export const SKILL_BUDGET_CHARS = 16000;

/** The system message: the job, the card format, facts about the image model, then the chosen skills (within a size budget). */
export function buildSystem(o: { model: CatalogModel | null; skills: ChatSkill[]; chosen: string[]; extra?: string; canSeePictures: boolean; hasPictures: boolean; editing?: 'attached' | 'previous' | null; shape?: { ratio: string; width: number; height: number; count: number } }): string {
  const parts: string[] = [];
  parts.push('You are the prompt-writing assistant inside a local image studio. You talk with the owner, ask short questions only when something important is missing, and write prompts for their image model. Be concise. Never invent facts about the model; if a skill says something is not stated or unverified, say so.');
  parts.push('When you have a finished prompt, put it in ONE code block exactly like this (valid JSON, double quotes):\n```prompt-card\n{"title":"short name","prompt":"the full prompt","negative":"","target":"create","width":1024,"height":1024,"steps":null,"cfg":null,"notes":"one line, optional"}\n```\ntarget is "create" (new picture), "edit" (change an attached picture) or "thumbnail" (poster/thumbnail with text). Always leave steps and cfg as null: each image model uses its own saved settings. Write nothing after the block except an optional one-line tip.');
  parts.push('When the owner asks for SEVERAL prompts at once (2 or more, even hundreds), do not write prompt-card blocks. Write all of them in ONE code block like this:\n```prompt-list\n1. first complete prompt on one line\n2. second complete prompt on one line\n```\nOne prompt per line, numbered, no blank lines and no commentary inside the block. Make each prompt different and self-contained. Write the full number that was asked for and do not stop early. Put one short sentence before the block.');
  if (o.model) {
    const d = o.model.defaults;
    parts.push(`Image model selected: ${o.model.name} (${o.model.tasks.join(', ')}). Defaults: ${d.steps} steps, guidance ${d.cfg}, ${d.width}x${d.height}. Negative prompt ${d.negativePrompt ? 'is used' : 'is not used by this model'}.${o.model.usage ? ` Notes: ${o.model.usage}` : ''}`);
  } else parts.push('No image model is selected yet. Write a general prompt and ask which model they will use if it matters.');
  if (o.editing) parts.push(`EDIT REQUEST: the owner wants to CHANGE ${o.editing === 'attached' ? 'the picture they attached' : 'the last picture that was drawn'}, not to get a new one. Set "target":"edit" and leave width and height null (the size comes from the picture). Write the prompt as ONE short imperative instruction that names only the change, then what must stay the same, for example: "Add a closed laptop on the desk in front of the woman. Keep her face, clothes, the bookshelves and the lighting exactly as they are." Do NOT re-describe the whole picture, do not invent a new scene, and do not add colour palettes or styles unless the owner asked for them.`);
  if (o.shape) parts.push(`The owner chose the picture shape ${o.shape.ratio} (${o.shape.width}x${o.shape.height} px). Compose for that shape and put these numbers in the card's width and height. They want ${o.shape.count} picture(s) per prompt.`);
  if (o.hasPictures && !o.canSeePictures) parts.push('The owner attached pictures but this chat model cannot see pictures. Say so once, ask them to describe the picture, and note the picture can still be used as a reference by an image-edit model.');
  if (o.extra && o.extra.trim()) parts.push(`Owner instructions: ${o.extra.trim().slice(0, 4000)}`);
  const byId = new Map(o.skills.map((s) => [s.id, s]));
  let used = 0;
  const blocks: string[] = [];
  for (const id of o.chosen) {
    const s = byId.get(id);
    if (!s) continue;
    const head = `### Skill: ${s.name}${s.verified ? ` (${s.verified})` : ''}\n`;
    const room = SKILL_BUDGET_CHARS - used - head.length;
    if (room < 300) break;
    const body = s.body.length > room ? `${s.body.slice(0, room)}\n[…shortened]` : s.body;
    blocks.push(head + body);
    used += head.length + body.length;
  }
  // Reference files of the chosen skills go in last, only while there is room (they are the first thing to be cut).
  for (const id of o.chosen) {
    const s = byId.get(id);
    for (const r of s?.refs || []) {
      const head = `### ${s!.name} reference: ${r.name}\n`;
      const room = SKILL_BUDGET_CHARS - used - head.length;
      if (room < 400) break;
      const body = r.text.length > room ? `${r.text.slice(0, room)}\n[…shortened]` : r.text;
      blocks.push(head + body);
      used += head.length + body.length;
    }
  }
  if (blocks.length) parts.push(`Use these skills when they apply:\n\n${blocks.join('\n\n')}`);
  return parts.join('\n\n');
}

/** Turns stored messages into the engine's format. Pictures are sent only when the chat model can see them. */
export function toApiMessages(system: string, messages: ChatMessage[], canSee: boolean): unknown[] {
  const out: unknown[] = [{ role: 'system', content: system }];
  for (const m of messages) {
    if (m.error) continue;
    const text = m.role === 'assistant' && m.card ? `${m.content}\n\`\`\`prompt-card\n${JSON.stringify(m.card)}\n\`\`\``.trim() : m.content;
    if (m.role === 'user' && m.images.length && canSee) {
      out.push({ role: 'user', content: [{ type: 'text', text: text || 'Describe this picture.' }, ...m.images.map((url) => ({ type: 'image_url', image_url: { url } }))] });
    } else if (m.role === 'user' && m.images.length) {
      out.push({ role: 'user', content: `${text}\n[${m.images.length} picture(s) attached; this chat model cannot see pictures]`.trim() });
    } else out.push({ role: m.role, content: text });
  }
  return out;
}

/** Rough token count: about 3 characters per token for mixed text (a little pessimistic on purpose); a picture costs about 1500. */
export const IMAGE_TOKENS = 1500;
export function estimateTokens(messages: unknown[]): number {
  let n = 0;
  for (const m of messages as { content: unknown }[]) {
    if (typeof m.content === 'string') n += Math.ceil(m.content.length / 3) + 6;
    else if (Array.isArray(m.content)) for (const part of m.content as { type: string; text?: string }[]) n += part.type === 'image_url' ? IMAGE_TOKENS : Math.ceil((part.text || '').length / 3) + 6;
  }
  return n;
}

/**
 * Makes the conversation fit the chat model's memory (context): first drops pictures from older messages, then the oldest messages.
 * The system message and the newest message are always kept. `room` = context size minus the tokens reserved for the answer.
 */
export function fitToBudget(messages: unknown[], room: number): { messages: unknown[]; trimmed: boolean; fits: boolean } {
  let out = [...messages] as { role: string; content: unknown }[];
  let trimmed = false;
  const lastUser = out.map((m) => m.role).lastIndexOf('user');
  // 1. older pictures become a short note
  for (let i = 1; i < out.length && estimateTokens(out) > room; i++) {
    const m = out[i];
    if (i !== lastUser && Array.isArray(m.content) && m.content.some((c: { type: string }) => c.type === 'image_url')) {
      const text = (m.content as { type: string; text?: string }[]).filter((c) => c.type === 'text').map((c) => c.text).join(' ');
      out[i] = { ...m, content: `${text}\n[an earlier picture was attached here]`.trim() }; trimmed = true;
    }
  }
  // 2. oldest messages (never the system message, never the newest user message)
  for (;;) {
    if (estimateTokens(out) <= room) break;
    const lu = out.map((m) => m.role).lastIndexOf('user');
    if (out.length <= 2 || lu <= 1) break;
    out.splice(1, 1); trimmed = true;
  }
  while (out.length > 2 && out[1].role === 'assistant') { out.splice(1, 1); trimmed = true; }   // a chat must not start with the assistant
  return { messages: out, trimmed, fits: estimateTokens(out) <= room };
}

/** Plain-words version of the chat engine's errors. */
export function friendlyChatError(raw: string): string {
  const m = /request \((\d+) tokens\) exceeds the available context size \((\d+) tokens\)/.exec(raw);
  if (m) return `The chat ran out of memory space: this message needs about ${m[1]} tokens but the chat model has ${m[2]}. Raise "Context size" in the Prompt settings (try ${Number(m[2]) * 2}), or start a new chat, or attach fewer pictures.`;
  return raw;
}

export const BATCH_SCHEMA = (n: number) => ({
  type: 'json_schema',
  json_schema: { name: 'prompts', strict: true, schema: { type: 'object', properties: { prompts: { type: 'array', minItems: 1, maxItems: n, items: { type: 'string' } } }, required: ['prompts'], additionalProperties: false } },
});

/** Messages for "write N prompts from one idea". */
export function batchMessages(system: string, idea: string, n: number): unknown[] {
  return [
    { role: 'system', content: system },
    { role: 'user', content: `Write ${n} different, ready-to-use image prompts for this idea. Vary subject details, setting, light and composition, but keep the same theme. Each prompt is one self-contained paragraph for the selected model. Answer ONLY with JSON: {"prompts":["…","…"]}.\n\nIdea: ${idea}` },
  ];
}

export const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
