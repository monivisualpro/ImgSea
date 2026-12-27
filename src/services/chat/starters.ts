import { RATIOS } from './ratio';

/** One tile on the empty Prompt screen: fills the message box (and the shape) so the first picture is one click away. */
export interface Starter {
  id: string;
  title: string;
  blurb: string;
  /** Text put in the message box. The person finishes the sentence. */
  text: string;
  /** Shape to select (an id from RATIOS), or empty to leave it alone. */
  ratio?: string;
  /** Needs a picture from the person: the picture chooser opens. */
  pictures?: 1 | 2;
  /** Needs an image model that edits pictures by instruction. */
  edit?: boolean;
}

export const STARTERS: Starter[] = [
  { id: 'thumbnail', title: 'Thumbnail', blurb: 'Video cover with a big title', ratio: '16:9', text: 'A YouTube thumbnail about ' },
  { id: 'poster', title: 'Poster with text', blurb: 'Exact title, clean layout', ratio: '2:3', text: 'A poster with the exact title "" about ' },
  { id: 'product', title: 'Product shot', blurb: 'Studio photo on a clean background', ratio: '1:1', text: 'A studio product photo of ' },
  { id: 'logo', title: 'Logo', blurb: 'Simple flat mark', ratio: '1:1', text: 'A simple flat logo for ' },
  { id: 'sticker', title: 'Sticker', blurb: 'Die-cut with white border', ratio: '1:1', text: 'A die-cut sticker with a thick white border showing ' },
  { id: 'character', title: 'Character sheet', blurb: 'Front, side and back views', ratio: '16:9', text: 'A character design sheet with front, side and back views of ' },
  { id: 'restore', title: 'Restore an old photo', blurb: 'Fix scratches and faded colour', text: 'Restore this old photo: remove scratches, creases and dust, fix the faded colours and keep every face unchanged.', pictures: 1, edit: true },
  { id: 'background', title: 'Change the background', blurb: 'Keep the subject, new scene', text: 'Keep the subject exactly as it is and change the background to ', pictures: 1, edit: true },
  { id: 'outfit', title: 'Change the outfit', blurb: 'Dress the person in another picture', text: 'Dress the person in image 1 in the outfit shown in image 2. Keep their face, pose and the background.', pictures: 2, edit: true },
  { id: 'remove', title: 'Remove something', blurb: 'Take an object out', text: 'Remove  from the picture and fill the space with a matching, natural background.', pictures: 1, edit: true },
  { id: 'blend', title: 'Blend two pictures', blurb: 'One natural picture from two', text: 'Blend image 1 and image 2 into one natural, coherent picture with consistent lighting, colour and perspective.', pictures: 2, edit: true },
  { id: 'figurine', title: 'Photo to figurine', blurb: 'Collectible on a desk', text: 'Turn the person in this photo into a collectible figurine standing on a desk, with a clear acrylic base and a small box behind it.', pictures: 1, edit: true },
];

/** Why a tile cannot be used with the chosen image model (empty = it can). */
export function starterBlocked(s: Starter, tasks: string[] | undefined, hasImageModel: boolean): string {
  if (!hasImageModel) return 'Choose an image model in the message box first.';
  if (s.edit && !(tasks || []).includes('edit')) return 'Needs an image model that edits pictures by instruction (for example Qwen-Image Edit or FLUX.2 klein). Choose one in the message box.';
  return '';
}

/** The shape id to select for a tile, only if it exists in the app's list of shapes. */
export const starterRatio = (s: Starter): string => (s.ratio && RATIOS.some((r) => r.id === s.ratio) ? s.ratio : '');
