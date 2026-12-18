/** Pure helpers for the "Edit pictures" batch: many starting pictures, one shared instruction, optional per-picture instruction. */
import type { BatchRow } from './parse';

/** The instruction a picture is edited with: its own text if it has one, else the shared one, wrapped by the optional start/end text. */
export function instructionFor(row: Pick<BatchRow, 'prompt'>, shared: string, prefix = '', suffix = ''): string {
  const own = row.prompt.trim();
  return [prefix.trim(), own || shared.trim(), suffix.trim()].filter(Boolean).join(', ');
}

/** Why the batch cannot start yet, or '' when it can. */
export function picturesBlocker(rows: Pick<BatchRow, 'prompt' | 'status'>[], shared: string, hasPictures: (i: number) => boolean): string {
  const todo = rows.map((r, i) => ({ r, i })).filter(x => x.r.status === 'pending' || x.r.status === 'error');
  if (!todo.length) return rows.length ? '' : 'Add some pictures first.';
  const missing = todo.find(x => !hasPictures(x.i));
  if (missing) return `Picture ${missing.i + 1} is no longer loaded. Remove it and add it again.`;
  const blank = todo.find(x => !x.r.prompt.trim() && !shared.trim());
  if (blank) return 'Write what should change in the shared instruction (or give picture ' + (blank.i + 1) + ' its own).';
  return '';
}

/** Rows that were saved with a picture lose it on restart (pictures are not stored): drop them so no row waits for an image it does not have. */
export const dropPictureRows = (rows: BatchRow[]): BatchRow[] => rows.filter(r => !r.src);
