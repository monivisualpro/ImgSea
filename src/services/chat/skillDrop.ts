/** Reads dropped skill files and folders (.skill, .zip, SKILL.md, a folder of skills) into {name, base64} items for the main process. */
const MAX_FILES = 400;
const MAX_BYTES = 40 * 1024 * 1024;

const toBase64 = async (f: File): Promise<string> => {
  const buf = new Uint8Array(await f.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
};

type Entry = { isFile: boolean; isDirectory: boolean; name: string; file?: (cb: (f: File) => void, err: (e: unknown) => void) => void; createReader?: () => { readEntries: (cb: (e: Entry[]) => void, err: (e: unknown) => void) => void } };

async function walk(entry: Entry, base: string, out: { name: string; file: File }[]): Promise<void> {
  if (out.length >= MAX_FILES || entry.name.startsWith('.')) return;
  if (entry.isFile && entry.file) {
    const f = await new Promise<File>((res, rej) => entry.file!(res, rej));
    out.push({ name: `${base}${entry.name}`, file: f });
  } else if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise<Entry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      for (const e of batch) await walk(e, `${base}${entry.name}/`, out);
    }
  }
}

export const isSkillLike = (name: string): boolean => /\.(skill|zip|md|markdown)$/i.test(name);

/** True when a drag carries something that looks like a skill (not only pictures). */
export function dragHasSkill(dt: DataTransfer): boolean {
  const items = [...dt.items];
  if (items.some((i) => i.kind === 'file' && !i.type.startsWith('image/'))) return true;
  return false;
}

export async function collectDropped(dt: DataTransfer): Promise<{ name: string; data: string }[]> {
  const found: { name: string; file: File }[] = [];
  const items = [...dt.items].filter((i) => i.kind === 'file');
  if (items.length && typeof items[0].webkitGetAsEntry === 'function') {
    const entries = items.map((i) => i.webkitGetAsEntry() as unknown as Entry | null).filter((e): e is Entry => Boolean(e));
    for (const e of entries) await walk(e, '', found);
  }
  if (!found.length) for (const f of [...dt.files]) found.push({ name: f.name, file: f });
  const out: { name: string; data: string }[] = [];
  let total = 0;
  for (const { name, file } of found) {
    if (!/\.(skill|zip|md|markdown|txt|json|ya?ml)$/i.test(name)) continue;
    total += file.size;
    if (total > MAX_BYTES) throw new Error('That is too much data for skills (over 40 MB).');
    out.push({ name, data: await toBase64(file) });
  }
  return out;
}
