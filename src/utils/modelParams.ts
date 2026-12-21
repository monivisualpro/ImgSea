/**
 * Each image model remembers the steps / guidance / sampler the person last used with it in the Create tab.
 * The Prompt tab uses the same values for that model (and falls back to the model's own defaults), so a chat model
 * can no longer push "40 steps" onto every image model. Stored only in this browser profile (light convenience data).
 */
export interface ModelParams { steps?: number; cfg?: number; sampler?: string }
const KEY = 'imgsea.modelParams.v1';

function readAll(): Record<string, ModelParams> {
  try { const raw = window.localStorage.getItem(KEY); const o = raw ? JSON.parse(raw) : {}; return o && typeof o === 'object' ? o : {}; } catch { return {}; }
}
export function loadModelParams(modelId: string | undefined | null): ModelParams {
  if (!modelId) return {};
  const p = readAll()[modelId];
  if (!p || typeof p !== 'object') return {};
  const out: ModelParams = {};
  if (Number.isFinite(p.steps) && (p.steps as number) >= 1 && (p.steps as number) <= 200) out.steps = Math.round(p.steps as number);
  if (Number.isFinite(p.cfg) && (p.cfg as number) >= 0 && (p.cfg as number) <= 30) out.cfg = p.cfg as number;
  if (typeof p.sampler === 'string' && p.sampler.length > 0 && p.sampler.length < 60) out.sampler = p.sampler;
  return out;
}
export function saveModelParams(modelId: string | undefined | null, p: ModelParams): void {
  if (!modelId) return;
  try { const all = readAll(); all[modelId] = { steps: p.steps, cfg: p.cfg, sampler: p.sampler }; window.localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage can be blocked: the model defaults are used then */ }
}
/** The values to generate with: the person's saved Create-tab values for this model, else the model's own defaults. */
export function effectiveParams(modelId: string | undefined | null, d: { steps: number; cfg: number; sampler: string }): { steps: number; cfg: number; sampler: string } {
  const s = loadModelParams(modelId);
  return { steps: s.steps ?? d.steps, cfg: s.cfg ?? d.cfg, sampler: s.sampler ?? d.sampler };
}
