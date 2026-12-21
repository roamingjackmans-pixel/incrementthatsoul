// The character maker's choices (Look, src/core/types.ts). Pure data plus helpers: a sanitizer for saves and co-op
// peers, a short code for the relay and sprite caches, a seeded random pick, and the eight older preset looks.
import type { Look } from '../core/types';

export interface Opt {
  id: string;
  label: string;
  /** colour lists only */
  hex?: string;
}
export type LookKey = keyof Look;
export interface Part {
  key: LookKey;
  label: string;
  group: 'Body' | 'Face' | 'Hair' | 'Clothes' | 'Extras';
  opts: Opt[];
  /** shown as colour swatches */
  swatch?: 1;
}

const o = (id: string, label: string, hex?: string): Opt => (hex ? { id, label, hex } : { id, label });

export const SKINS: Opt[] = [
  o('porcelain', 'Porcelain', '#ffe0c4'), o('fair', 'Fair', '#f6cda6'), o('peach', 'Peach', '#f3c59a'), o('warm', 'Warm', '#e2b08a'),
  o('olive', 'Olive', '#c9a06a'), o('tan', 'Tan', '#c98f66'), o('bronze', 'Bronze', '#b97a52'), o('brown', 'Brown', '#8a5a3c'),
  o('deep', 'Deep', '#5e3a24'), o('ashen', 'Ashen', '#b8b4ac'), o('frost', 'Frost blue', '#a8c4e0'), o('moss', 'Moss green', '#8ab06a'),
  o('ember', 'Ember red', '#c8705a'), o('ghost', 'Ghost lilac', '#d9cfee'),
];
export const HAIR_COLS: Opt[] = [
  o('black', 'Black', '#1c1418'), o('night', 'Night', '#2a2230'), o('dark', 'Dark brown', '#5a3a24'), o('chestnut', 'Chestnut', '#8a4b2a'),
  o('ginger', 'Ginger', '#d6562a'), o('honey', 'Honey', '#e6b93a'), o('flax', 'Flax', '#e8d898'), o('white', 'White', '#f3ead2'),
  o('grey', 'Grey', '#8a8a92'), o('pink', 'Pink', '#ff9ac1'), o('teal', 'Teal', '#2a9a94'), o('violet', 'Violet', '#7a3ab0'),
  o('blue', 'Blue', '#3a6ad0'), o('green', 'Green', '#4a9a3a'),
];
export const EYE_COLS: Opt[] = [
  o('brown', 'Brown', '#5a3a22'), o('hazel', 'Hazel', '#8a6a2a'), o('blue', 'Blue', '#3a7ad0'), o('green', 'Green', '#3a9a4a'),
  o('grey', 'Grey', '#8a93a0'), o('amber', 'Amber', '#e0a02a'), o('violet', 'Violet', '#a060f0'), o('red', 'Red', '#e83a3a'),
  o('pale', 'Pale', '#e8f4ff'),
];
export const CLOTHS: Opt[] = [
  o('blue', 'Blue', '#3f7fd6'), o('red', 'Red', '#c2513f'), o('green', 'Green', '#4a9a5a'), o('orange', 'Orange', '#d98a3a'),
  o('purple', 'Purple', '#7a5ac8'), o('teal', 'Teal', '#2f8f8a'), o('grey', 'Grey', '#8a8f9a'), o('navy', 'Navy', '#3a4a8a'),
  o('linen', 'Linen', '#d9c59a'), o('black', 'Black', '#2e2a36'), o('white', 'White', '#e4e2ea'), o('rose', 'Rose', '#c84a8a'),
  o('brown', 'Brown', '#8a6a3a'), o('mustard', 'Mustard', '#d6b23a'), o('wine', 'Wine', '#6a1e2a'),
];
export const PANTS: Opt[] = [
  o('brown', 'Brown', '#4a3a2c'), o('black', 'Black', '#2a2a34'), o('denim', 'Denim', '#3a4a6a'), o('khaki', 'Khaki', '#7a6a42'),
  o('green', 'Green', '#3a5a3a'), o('red', 'Red', '#6a2a2a'), o('grey', 'Grey', '#6a6e78'), o('linen', 'Linen', '#c9b58a'),
  o('plum', 'Plum', '#4a2a5a'),
];

/** every choice in the maker, in its order (the relay code depends on this order: add new options at the end) */
export const PARTS: Part[] = [
  { key: 'body', label: 'Body', group: 'Body', opts: [o('m', 'Masculine'), o('f', 'Feminine')] },
  { key: 'build', label: 'Build', group: 'Body', opts: [o('mid', 'Average'), o('slim', 'Slim'), o('broad', 'Broad')] },
  { key: 'height', label: 'Height', group: 'Body', opts: [o('mid', 'Average'), o('short', 'Short'), o('tall', 'Tall')] },
  { key: 'skin', label: 'Skin', group: 'Body', opts: SKINS, swatch: 1 },
  { key: 'ears', label: 'Ears', group: 'Body', opts: [o('round', 'Round'), o('elf', 'Pointed'), o('long', 'Long and pointed'), o('cat', 'Cat ears'), o('horns', 'Little horns')] },
  { key: 'arm', label: 'Left arm', group: 'Extras', opts: [o('none', 'Arm'), o('hook', 'Hook hand'), o('wood', 'Wooden arm'), o('clock', 'Clockwork arm'), o('wrap', 'Bandaged'), o('ink', 'Tattooed'), o('tied', 'Tied sleeve')] },
  { key: 'leg', label: 'Right leg', group: 'Extras', opts: [o('none', 'Leg'), o('peg', 'Peg leg'), o('clock', 'Clockwork leg'), o('wrap', 'Bandaged')] },
  { key: 'eyes', label: 'Eyes', group: 'Face', opts: [o('dot', 'Beady'), o('bright', 'Bright'), o('squint', 'Squint'), o('sleepy', 'Sleepy'), o('glow', 'Glowing'), o('hollow', 'Hollow')] },
  { key: 'eyeCol', label: 'Eye colour', group: 'Face', opts: EYE_COLS, swatch: 1 },
  { key: 'brows', label: 'Brows', group: 'Face', opts: [o('none', 'None'), o('plain', 'Plain'), o('bushy', 'Bushy'), o('cross', 'Cross'), o('worried', 'Worried'), o('mono', 'Monobrow')] },
  { key: 'nose', label: 'Nose', group: 'Face', opts: [o('button', 'Button'), o('big', 'Big'), o('long', 'Long'), o('red', 'Red'), o('tiny', 'Hardly there')] },
  { key: 'mouth', label: 'Mouth', group: 'Face', opts: [o('plain', 'Plain'), o('smile', 'Smile'), o('none', 'Quiet'), o('gasp', 'Gasp'), o('fangs', 'Toothy grin')] },
  { key: 'mark', label: 'Face mark', group: 'Face', opts: [o('none', 'None'), o('freckles', 'Freckles'), o('rosy', 'Rosy cheeks'), o('scar', 'Scar'), o('patch', 'Eyepatch'), o('paint', 'War paint'), o('rune', 'Cheek rune'), o('stitch', 'Stitches')] },
  { key: 'hair', label: 'Hair', group: 'Hair', opts: [o('short', 'Short'), o('messy', 'Messy'), o('slick', 'Slicked'), o('curly', 'Curly'), o('spiky', 'Spiky'), o('long', 'Long'), o('pony', 'Ponytail'), o('braids', 'Braids'), o('bun', 'Bun'), o('mohawk', 'Mohawk'), o('afro', 'Afro'), o('bob', 'Bob'), o('pigtails', 'Pigtails'), o('bald', 'Bald')] },
  { key: 'hairCol', label: 'Hair colour', group: 'Hair', opts: HAIR_COLS, swatch: 1 },
  { key: 'beard', label: 'Beard', group: 'Hair', opts: [o('none', 'None'), o('stubble', 'Stubble'), o('tache', 'Moustache'), o('goatee', 'Goatee'), o('mutton', 'Mutton chops'), o('full', 'Full beard'), o('wizard', 'Wizard beard'), o('braid', 'Braided beard')] },
  { key: 'outfit', label: 'Outfit', group: 'Clothes', opts: [o('tunic', 'Tunic'), o('vest', 'Vest and shirt'), o('robe', 'Robe'), o('dress', 'Dress'), o('apron', 'Apron'), o('overalls', 'Overalls'), o('hoodie', 'Hoodie')] },
  { key: 'cloth', label: 'Outfit colour', group: 'Clothes', opts: CLOTHS, swatch: 1 },
  { key: 'pants', label: 'Trousers', group: 'Clothes', opts: PANTS, swatch: 1 },
  { key: 'extra', label: 'Extra', group: 'Extras', opts: [o('none', 'None'), o('scarf', 'Scarf'), o('cape', 'Cape'), o('flower', 'Flower'), o('bandana', 'Bandana'), o('glasses', 'Glasses'), o('earrings', 'Earrings'), o('satchel', 'Satchel')] },
];
export const PART: Record<string, Part> = Object.fromEntries(PARTS.map((p) => [p.key, p]));
export const LOOK_GROUPS = ['Body', 'Face', 'Hair', 'Clothes', 'Extras'] as const;

/** a colour by id from one of the colour lists */
export function hexOf(key: LookKey, id: string): string {
  const opts = PART[key]!.opts;
  return (opts.find((x) => x.id === id) ?? opts[0]!).hex ?? '#ff00ff';
}

const plain = (l: Partial<Look>): Look => {
  const out = {} as Look;
  for (const p of PARTS) out[p.key] = p.opts.some((x) => x.id === l[p.key]) ? l[p.key]! : p.opts[0]!.id;
  return out;
};

/** the eight looks from before the maker (older saves, villagers in scenes) */
export const PRESETS: Look[] = [
  plain({ skin: 'fair', hairCol: 'chestnut', cloth: 'blue' }),
  plain({ body: 'f', skin: 'peach', hairCol: 'honey', hair: 'pony', cloth: 'red' }),
  plain({ skin: 'tan', hairCol: 'night', hair: 'messy', cloth: 'green' }),
  plain({ body: 'f', skin: 'brown', hairCol: 'black', hair: 'curly', cloth: 'orange' }),
  plain({ skin: 'porcelain', hairCol: 'ginger', hair: 'spiky', cloth: 'purple', mark: 'freckles' }),
  plain({ body: 'f', skin: 'warm', hairCol: 'white', hair: 'long', cloth: 'teal' }),
  plain({ skin: 'bronze', hairCol: 'dark', beard: 'full', cloth: 'grey' }),
  plain({ body: 'f', skin: 'fair', hairCol: 'pink', hair: 'bob', cloth: 'navy' }),
];

/** any look-ish value (a saved object, an older preset number, a relay code) as a valid Look */
export function asLook(v: unknown): Look {
  if (typeof v === 'number') return { ...PRESETS[((v | 0) % 8 + 8) % 8]! };
  if (typeof v === 'string') return fromCode(v);
  if (v && typeof v === 'object') return plain(v as Partial<Look>);
  return { ...PRESETS[0]! };
}

/** a short code for the relay and sprite caches: one base-36 character per part (worked out every time: the maker
 *  edits a look in place) */
export function lookCode(l: Look): string {
  let c = '';
  for (const p of PARTS) c += Math.max(0, p.opts.findIndex((x) => x.id === l[p.key])).toString(36);
  return c;
}
export function fromCode(c: string): Look {
  const out = {} as Look;
  PARTS.forEach((p, i) => {
    const n = parseInt(c[i] ?? '0', 36);
    out[p.key] = (p.opts[Number.isFinite(n) ? n : 0] ?? p.opts[0]!).id;
  });
  return out;
}

/** a random person (the maker's dice). r() is any 0..1 source. Rarer picks stay rare so most rolls look ordinary. */
export function randomLook(r: () => number, body?: string): Look {
  const pick = (k: LookKey, from = 0, to?: number): string => {
    const l = PART[k]!.opts.slice(from, to);
    return l[Math.floor(r() * l.length)]!.id;
  };
  const rare = (k: LookKey, chance: number): string => (r() < chance ? pick(k, 1) : PART[k]!.opts[0]!.id);
  const b = body ?? pick('body');
  return {
    body: b,
    build: rare('build', 0.5),
    height: rare('height', 0.5),
    skin: r() < 0.15 ? pick('skin', 9) : pick('skin', 0, 9),
    ears: rare('ears', 0.25),
    arm: rare('arm', 0.12),
    leg: rare('leg', 0.08),
    eyes: rare('eyes', 0.5),
    eyeCol: r() < 0.15 ? pick('eyeCol', 5) : pick('eyeCol', 0, 5),
    brows: pick('brows'),
    nose: pick('nose'),
    mouth: pick('mouth', 0, 4),
    mark: rare('mark', 0.35),
    hair: pick('hair'),
    hairCol: r() < 0.2 ? pick('hairCol', 9) : pick('hairCol', 0, 9),
    beard: b === 'm' ? rare('beard', 0.45) : 'none',
    outfit: pick('outfit'),
    cloth: pick('cloth'),
    pants: pick('pants'),
    extra: rare('extra', 0.5),
  };
}
