/**
 * Character sheet prompts: from one picture or one description to a sheet with several views of the same character.
 * Pure helpers (unit-tested). The wording is generic prompt craft, not tied to one model; a character-sheet LoRA's own trigger words go first.
 */
export const SHEET_VIEWS = [
  { id: 'turnaround', label: 'Turnaround (front, side, back)', text: 'a turnaround with full-body front view, side view and back view in a neutral standing pose' },
  { id: 'threeq', label: 'Three-quarter view', text: 'a three-quarter view' },
  { id: 'face', label: 'Face close-ups', text: 'close-up portraits of the face from the front and from the side' },
  { id: 'expressions', label: 'Expressions', text: 'a row of facial expressions (neutral, happy, sad, angry, surprised)' },
  { id: 'poses', label: 'Action poses', text: 'two or three dynamic action poses' },
  { id: 'details', label: 'Outfit and prop details', text: 'small detail close-ups of the outfit, accessories and props' },
  { id: 'palette', label: 'Colour palette', text: 'a colour palette strip with swatches taken from the character' },
] as const;
export type SheetView = (typeof SHEET_VIEWS)[number]['id'];
export const DEFAULT_VIEWS: SheetView[] = ['turnaround', 'face', 'expressions'];

export const SHEET_STYLES = [
  { id: 'keep', label: 'Keep the picture\'s style', text: '' },
  { id: 'anime', label: 'Anime / manga', text: 'clean anime character design style, crisp line art, flat cel shading' },
  { id: 'concept', label: 'Concept art', text: 'professional concept art character design sheet, painterly, high detail' },
  { id: 'realistic', label: 'Realistic', text: 'photorealistic character reference sheet, studio lighting' },
  { id: '3d', label: '3D render', text: '3D rendered character model sheet, soft studio lighting' },
  { id: 'cartoon', label: 'Cartoon', text: 'cartoon character model sheet, bold outlines, simple shapes' },
] as const;
export type SheetStyle = (typeof SHEET_STYLES)[number]['id'];

export const SHEET_BACKGROUNDS = [
  { id: 'white', label: 'Plain white', text: 'plain white background' },
  { id: 'grey', label: 'Plain light grey', text: 'plain light grey background' },
  { id: 'dark', label: 'Plain dark', text: 'plain dark background' },
] as const;
export type SheetBackground = (typeof SHEET_BACKGROUNDS)[number]['id'];

export interface SheetOptions {
  /** The character, in the user's words (may be empty when a picture is given). */
  subject: string;
  /** True when a reference picture goes to an editing model. */
  hasPicture: boolean;
  views: SheetView[];
  style: SheetStyle;
  background: SheetBackground;
  /** Trigger words of a character-sheet LoRA, placed first. */
  trigger?: string;
  /** Written labels are unreliable in most models, so the default is none. */
  labels?: boolean;
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function buildSheetPrompt(o: SheetOptions): string {
  const views = SHEET_VIEWS.filter(v => o.views.includes(v.id)).map(v => v.text);
  const style = SHEET_STYLES.find(s => s.id === o.style)?.text ?? '';
  const bg = SHEET_BACKGROUNDS.find(b => b.id === o.background)?.text ?? SHEET_BACKGROUNDS[0].text;
  const subject = o.subject.trim().replace(/[.\s]+$/, '');
  const parts: string[] = [];
  if (o.trigger?.trim()) parts.push(o.trigger.trim().replace(/[,\s]+$/, ''));
  if (o.hasPicture) {
    parts.push(`Create a character reference sheet of the character in the picture${subject ? ` (${subject})` : ''}. Keep exactly the same face, hairstyle, body proportions, outfit and colours in every view`);
  } else {
    parts.push(`Character reference sheet${subject ? ` of ${subject}` : ''}, the same character shown consistently in every view with identical face, hairstyle, body proportions, outfit and colours`);
  }
  parts.push(views.length ? `The sheet contains ${list(views)}` : 'The sheet shows the character from several angles');
  parts.push('arranged in a clean, evenly spaced layout, full body fully visible and not cropped');
  if (style) parts.push(style);
  parts.push(bg);
  parts.push(o.labels ? 'short neat labels under each view' : 'no text, no labels, no watermark');
  return parts.join(', ').replace(', The sheet', '. The sheet').replace(/\.\s*,/g, '.');
}

/** A LoRA made for character sheets, found by its file name. */
export const SHEET_LORA = /character.?sheet|model.?sheet|turn.?around|char.?sheet|character.?ref/i;
export const isSheetLora = (name: string) => SHEET_LORA.test(name);
/** Wide sheets need a wide canvas: the aspect to pick. */
export const SHEET_ASPECT = '3:2';
