// The heroes, drawn from their Look (src/data/looks.ts) at the world's own pixel size: 18 x 26, feet at (9, 25),
// mirrored about the line x = 9 (column c mirrors to 17 - c). Armour recolours the clothes; a helmet hides the top of
// the hair but not what hangs below it, and horns poke through.
import type { Look } from '../core/types';
import { hexOf, lookCode } from '../data/looks';
import { Pen, cached, type Sprite } from './pen';
import { mix, tint } from './pixel';
import { TIER_COL } from './sprites';

const INK = '#1a1020';
const W = 18;
const H = 26;
const BOOT = '#2a1d14';
const BELT = '#6b4226';
const GOLD = '#ffd84a';
const WOOD = '#8a5a32';
const BRASS = '#c9a24a';
const WRAP = ['#efe6d4', '#cdbf9f'] as const;

/** dir 0 side (facing right; the renderer mirrors it), 1 toward you, 2 away, 3 as 1 · frame 0 stand, 1/2 walk, 3 roll ·
 *  armour tiers (-1 = none) recolour the clothes */
export function heroSprite(look: Look, dir: number, frame: number, chest: number, helm: number, legs: number): Sprite {
  const d = dir === 3 ? 1 : dir;
  return cached(`hero:${lookCode(look)}:${d}:${frame}:${chest}:${helm}:${legs}`, () => drawHero(look, d, frame, chest, helm, legs));
}

/** the mirror column of a run of w columns starting at x */
const M = (x: number, w = 1): number => W - x - w;

function drawHero(L: Look, dir: number, frame: number, chest: number, helm: number, legs: number): Sprite {
  const p = new Pen(W, H);
  const yo = L.height === 'tall' ? -1 : L.height === 'short' ? 1 : 0;
  const R = (x: number, y: number, w: number, h: number, c: string): void => p.rect(x, y + yo, w, h, c);
  const E = (x: number, y: number, rx: number, ry: number, c: string): void => p.ell(x, y + yo, rx, ry, c);
  const X = (x: number, y: number, c: string): void => p.px(x, y + yo, c);
  const Tr = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: string): void => p.tri(ax, ay + yo, bx, by + yo, cx, cy + yo, c);
  const clear = (x: number, y: number): void => p.c.clearRect(x, y + yo, 1, 1);
  const both = (x: number, y: number, c: string): void => {
    X(x, y, c);
    X(M(x), y, c);
  };

  const skin = hexOf('skin', L.skin);
  const skinD = tint(skin, -0.22);
  const hair = hexOf('hairCol', L.hairCol);
  const hairD = tint(hair, -0.32);
  const own = hexOf('cloth', L.cloth);
  const cloth = chest >= 0 ? TIER_COL[chest]! : own;
  const clothD = tint(cloth, -0.3);
  const shirt = chest >= 0 ? tint(TIER_COL[chest]!, 0.35) : '#ece4d4';
  const pants = legs >= 0 ? tint(TIER_COL[legs]!, -0.25) : hexOf('pants', L.pants);
  const eyeC = hexOf('eyeCol', L.eyeCol);
  const hw = L.build === 'slim' ? 3 : L.build === 'broad' ? 5 : 4;
  const tx = 9 - hw;
  const tw = hw * 2;
  const aL = tx - 1;
  const aR = tx + tw;
  const fem = L.body === 'f';
  const hasHelm = helm >= 0;
  const side = dir === 0;
  const back = dir === 2;
  const capeC = tint(own, -0.42);

  // ---- curled up, mid-roll
  if (frame === 3) {
    p.ell(9, 19, 5, 4.6, clothD);
    p.ell(9, 18.6, 4.4, 4, cloth);
    p.ell(7, 16.6, 2.6, 2.4, skin);
    if (L.hair !== 'bald' || hasHelm) p.ell(6.6, 15.6, 2.6, 1.6, hasHelm ? TIER_COL[helm]! : hair);
    p.rect(10, 21, 3, 2, pants);
    p.outline(INK);
    return p.sprite(9, 25);
  }

  const a = frame === 1 ? 1 : 0;
  const b = frame === 2 ? 1 : 0;
  const T0 = 15; // first torso row (before the height shift)
  const legTop = 21 + yo;

  // ---- behind everything: a cape, the back of long hair in front view, a ponytail
  if (L.extra === 'cape' && !back) {
    if (side) {
      R(tx - 2, T0 + 1, 3, 6, capeC);
      R(tx - 3, T0 + 4, 2, 3, capeC);
    } else {
      R(tx - 2, T0 + 1, tw + 4, 5, capeC);
      R(tx - 3, T0 + 3, tw + 6, 3, capeC);
    }
  }
  if (!back && !side && L.hair === 'pony') R(14, 10, 1, 4, hair);
  if (side && L.hair === 'pony') {
    E(3.4, 12.6, 1.4, 2.6, hair);
    X(4, 10, hairD);
  }
  if (side && L.hair === 'pigtails') E(3.2, 12.4, 1.5, 2.4, hair);

  // ---- legs (the right one may be a peg, clockwork or bandaged)
  const leg = (x: number, lift: number, feat: string): void => {
    const bot = 24 - lift;
    if (feat === 'peg') {
      p.rect(x, legTop, 2, 1, pants);
      p.rect(x, legTop + 1, 1, bot - legTop, WOOD);
      p.px(x, bot, '#4a2e18');
      return;
    }
    p.rect(x, legTop, 2, bot - legTop, pants);
    if (feat === 'clock') {
      p.rect(x, legTop + 1, 2, bot - legTop - 1, BRASS);
      p.px(x + 1, legTop + 2, '#7a5a1a');
    } else if (feat === 'wrap') for (let y = legTop + 1; y < bot; y++) p.rect(x, y, 2, 1, WRAP[y & 1]!);
    p.rect(x, bot, 2, 1, BOOT);
  };
  leg(6, a, side ? 'none' : 'none');
  leg(10, b, L.leg);

  // ---- body and clothes
  const robe = L.outfit === 'robe';
  const dress = L.outfit === 'dress';
  const shirtBody = L.outfit === 'vest';
  R(tx, T0, tw, 6, shirtBody ? shirt : cloth);
  R(tx, T0 + 5, tw, 1, shirtBody ? tint(shirt, -0.2) : clothD);
  if (shirtBody) {
    R(tx, T0, hw - 1, 6, cloth);
    R(M(tx, hw - 1), T0, hw - 1, 6, cloth);
  }
  if (robe) {
    R(tx, T0, tw, 24 - (T0 + yo), cloth);
    R(tx - 1, 21, tw + 2, 3, cloth);
    R(tx - 1, 23, tw + 2, 1, clothD);
    R(tx, T0 + 3, tw, 1, tint(cloth, 0.3));
  } else if (dress) {
    R(tx, T0 + 3, tw, 1, tint(cloth, 0.3));
    R(tx, T0 + 4, tw, 2, cloth);
    R(tx - 1, T0 + 5, tw + 2, 2, cloth);
    R(tx - 1, T0 + 7, tw + 2, 1, clothD);
  } else if (L.outfit === 'overalls') {
    R(7, T0 + 2, 4, 4, pants);
    R(tx, T0 + 4, tw, 2, pants);
    for (const x of [7, 10]) {
      X(x, T0, pants);
      X(x, T0 + 1, pants);
    }
    X(7, T0 + 2, GOLD);
    X(10, T0 + 2, GOLD);
  } else if (L.outfit === 'hoodie') {
    R(7, T0 + 3, 4, 2, clothD);
    if (!back) {
      X(8, T0 + 1, '#f4f0e8');
      X(9, T0 + 1, '#f4f0e8');
    } else R(tx + 1, T0, tw - 2, 2, clothD);
  } else {
    R(tx, T0 + 3, tw, 1, BELT);
    if (!back) X(side ? 11 : 9, T0 + 3, GOLD);
    if (L.outfit === 'apron' && !back) {
      R(7, T0 + 1, 4, 6, '#efe6d4');
      R(7, T0 + 6, 4, 1, '#d8cdb6');
      X(7, T0, '#efe6d4');
      X(10, T0, '#efe6d4');
      X(9, T0 + 4, '#c8bca2');
    }
  }
  if (fem && !robe) {
    clear(tx, T0);
    clear(M(tx), T0);
    if (!dress) {
      p.c.clearRect(tx, T0 + 3 + yo, 1, 1);
      p.c.clearRect(M(tx), T0 + 3 + yo, 1, 1);
    }
  }
  if (L.extra === 'cape' && back) {
    R(tx - 1, T0, tw + 2, 8, capeC);
    R(tx - 1, T0, tw + 2, 1, tint(capeC, 0.25));
  }

  // ---- arms (the left one, on the right of the picture, may be a hook, wood, clockwork, bandaged, inked or gone)
  const sleeve = shirtBody ? shirt : cloth;
  const arm = (x: number, sw: number, feat: string): void => {
    if (feat === 'tied') {
      X(x, T0, sleeve);
      X(x, T0 + 1, tint(sleeve, -0.25));
      return;
    }
    const top = T0 + 1 + sw;
    if (robe) {
      R(x, T0, 1, 4 + sw, cloth);
      X(x, T0 + 4 + sw, skin);
    } else {
      R(x, T0, 1, 1 + sw, sleeve);
      R(x, top, 1, 4, skin);
    }
    if (feat === 'wood') {
      R(x, top, 1, 4, WOOD);
      X(x, top + 3, '#6a4022');
    } else if (feat === 'clock') {
      R(x, top, 1, 4, BRASS);
      X(x, top + 1, '#7a5a1a');
    } else if (feat === 'wrap') for (let i = 0; i < 4; i++) X(x, top + i, WRAP[i & 1]!);
    else if (feat === 'ink') {
      X(x, top + 1, '#2a3a7a');
      X(x, top + 3, '#2a3a7a');
    } else if (feat === 'hook') {
      X(x, top + 3, '#b8bcc8');
      X(x + 1, top + 3, '#b8bcc8');
      X(x + 1, top + 2, '#8a8f9a');
    }
  };
  arm(aL, b, 'none');
  arm(aR, a, L.arm);

  // ---- hair behind the head, then the head and ears
  const pre = (): void => {
    if (L.hair === 'afro' && (!hasHelm || true)) E(side ? 8.4 : 9, 9.4, 6.2, 5.4, hair);
    if (L.hair === 'long' && back) R(4, 11, 10, 7, hair);
  };
  pre();
  if (L.ears === 'round' || L.ears === 'elf' || L.ears === 'long') {
    if (!side) both(4, 12, skin);
  }
  E(9, 11, 4.2, 4.2, skin);
  if (side && L.ears !== 'cat' && L.ears !== 'horns') X(7, 12, skinD);

  // ---- the face (not from behind)
  const ex = side ? [9, 12] : [7, 10];
  const ey = 12;
  if (!back) {
    // marks under the eyes
    if (L.mark === 'freckles') for (const [x, y] of side ? [[10, 13], [11, 13], [9, 13]] : [[6, 13], [7, 13], [10, 13], [11, 13]]) X(x!, y!, tint(skin, -0.3));
    else if (L.mark === 'rosy') for (const x of side ? [10] : [6, 11]) X(x, 13, mix(skin, '#ff5a6a', 0.45));
    else if (L.mark === 'paint') R(side ? 8 : 5, ey, side ? 5 : 8, 1, '#c83a3a');
    else if (L.mark === 'rune') {
      X(side ? 10 : 11, 13, '#b878ff');
      X(side ? 11 : 12, 12, '#b878ff');
    }
    // eyes
    const dark = tint(eyeC, -0.5);
    for (const x of ex) {
      switch (L.eyes) {
        case 'bright':
          X(x, ey, eyeC);
          X(x + (x < 9 || side ? -1 : 1), ey, '#ffffff');
          break;
        case 'squint':
          R(x < 9 || side ? x - 1 : x, ey, 2, 1, INK);
          break;
        case 'sleepy':
          X(x, ey, dark);
          X(x, ey - 1, skinD);
          break;
        case 'glow':
          X(x, ey, tint(eyeC, 0.6));
          X(x, ey - 1, tint(eyeC, 0.25));
          break;
        case 'hollow':
          X(x, ey - 1, '#120a14');
          X(x, ey, tint(eyeC, 0.5));
          break;
        default:
          X(x, ey, dark);
      }
    }
    // nose
    const nC = L.nose === 'red' ? '#e0605a' : skinD;
    if (side) {
      if (L.nose !== 'tiny') X(13, 13, L.nose === 'red' ? nC : skin);
      if (L.nose === 'big') X(13, 12, skin);
      if (L.nose === 'long') X(14, 13, skin);
    } else if (L.nose === 'button') X(8, 13, skinD);
    else if (L.nose === 'big') {
      R(8, 13, 2, 1, tint(skin, -0.3));
      R(8, 12, 2, 1, tint(skin, -0.1));
    } else if (L.nose === 'long') {
      X(8, 12, tint(skin, -0.12));
      X(8, 13, tint(skin, -0.3));
    } else if (L.nose === 'red') R(8, 13, 2, 1, nC);
    // mouth (a beard over the chin hides it)
    const chin = L.beard === 'none' || L.beard === 'stubble' || L.beard === 'mutton';
    if (chin) {
      const mx = side ? 11 : 8;
      if (L.mouth === 'plain') X(mx, 14, tint(skin, -0.35));
      else if (L.mouth === 'smile') {
        X(mx, 14, '#b8404a');
        if (!side) X(9, 14, '#b8404a');
      } else if (L.mouth === 'gasp') X(mx, 14, '#3a1418');
      else if (L.mouth === 'fangs') {
        if (side) X(mx, 14, '#ffffff');
        else {
          X(7, 14, '#3a1418');
          X(8, 14, '#ffffff');
          X(9, 14, '#ffffff');
          X(10, 14, '#3a1418');
        }
      }
    }
    // beards
    const bx = side ? 2 : 0;
    switch (L.beard) {
      case 'stubble':
        for (const [x, y] of side ? [[10, 13], [10, 14], [11, 13]] : [[6, 13], [11, 13], [7, 14], [10, 14]]) X(x!, y!, mix(skin, hair, 0.45));
        break;
      case 'tache':
        if (side) {
          X(12, 14, hair);
          X(13, 14, hair);
        } else R(6, 14, 6, 1, hair);
        break;
      case 'goatee':
        if (side) {
          X(11, 14, hair);
          X(11, 15, hair);
        } else R(8, 14, 2, 2, hair);
        break;
      case 'mutton':
        if (side) R(9, 12, 1, 3, hair);
        else for (const [x, y] of [[5, 12], [5, 13], [6, 13], [6, 14]]) both(x!, y!, hair);
        break;
      case 'full':
      case 'wizard':
      case 'braid':
        if (side) {
          R(9, 12, 1, 3, hair);
          R(10, 14, 3, 1, hair);
          R(10, 15, 2, 1, hair);
          X(13, 14, hair);
        } else {
          both(5, 12, hair);
          both(5, 13, hair);
          both(6, 13, hair);
          R(6, 14, 6, 1, hair);
          R(7, 15, 4, 1, hairD);
        }
        if (L.beard === 'wizard') {
          R(7 + bx, 16, 2, 3, hair);
          X(8 + bx, 19, hair);
          X(7 + bx, 18, hairD);
        } else if (L.beard === 'braid') {
          R(8 + bx, 16, 1, 2, hair);
          X(8 + bx, 18, GOLD);
          X(8 + bx, 19, hairD);
        }
        break;
    }
  }

  // ---- hair
  const capOnly = (): void => E(9, 8.8, 4.6, 2.6, hair);
  const sides = (rows: number): void => {
    if (side) {
      R(4, 9, 2, rows + 1, hair);
      R(12, 9, 1, 2, hair);
    } else if (back) R(5, 11, 8, Math.max(3, rows), hair);
    else {
      R(4, 9, 2, rows, hair);
      R(12, 9, 2, rows, hair);
    }
  };
  const backHead = (): void => {
    if (back) E(9, 10.4, 4.6, 4, hair);
  };
  const top = !hasHelm;
  switch (L.hair) {
    case 'short':
      if (top) capOnly();
      backHead();
      sides(3);
      break;
    case 'messy':
      if (top) {
        capOnly();
        for (const [x, y] of [[7, 5], [10, 5], [13, 7], [4, 8]]) X(x!, y!, hair);
        if (!back && !side) X(8, 11, hair);
      }
      backHead();
      sides(3);
      break;
    case 'slick':
      if (top) {
        E(side ? 8.6 : 9, 9, 4.5, 2.2, hair);
        X(7, 7, tint(hair, 0.45));
        X(8, 7, tint(hair, 0.45));
      }
      backHead();
      if (side) R(4, 9, 1, 3, hair);
      else if (!back) {
        R(4, 9, 1, 2, hair);
        R(13, 9, 1, 2, hair);
      } else R(5, 11, 8, 2, hair);
      break;
    case 'curly':
      if (top || back) {
        const c: [number, number, number, number][] = [[5.5, 9.8, 1.7, 1.9], [7, 7.6, 1.9, 1.8], [9.5, 7, 2, 1.8], [11.6, 7.8, 1.9, 1.8], [12.8, 9.8, 1.7, 1.9]];
        if (!side) c.push([5, 11.6, 1.3, 1.4], [13, 11.6, 1.3, 1.4]);
        else c.push([5, 11.8, 1.6, 1.8]);
        if (back) c.push([9, 11, 4.2, 2.6], [7, 13, 1.8, 1.4], [11, 13, 1.8, 1.4]);
        for (const [x, y, rx, ry] of c) E(x, y, rx, ry, hair);
        for (const [x, y] of [[7, 8], [10, 7], [12, 9], [5, 10]]) X(x!, y!, hairD);
      } else sides(3);
      break;
    case 'spiky':
      if (top) {
        capOnly();
        Tr(4.5, 9, 5.5, 4, 8, 8, hair);
        Tr(7, 8, 9, 3, 11, 8, hair);
        Tr(10, 8, 12.5, 4, 13.5, 9, hair);
      }
      backHead();
      sides(3);
      break;
    case 'long':
      if (top) capOnly();
      backHead();
      if (side) R(4, 9, 3, 8, hair);
      else if (!back) {
        R(4, 9, 2, 8, hair);
        R(12, 9, 2, 8, hair);
        both(4, 16, hairD);
      }
      break;
    case 'pony':
      if (top) capOnly();
      backHead();
      sides(2);
      if (back) {
        R(8, 11, 2, 6, hair);
        X(8, 11, '#d8504a');
        X(9, 11, '#d8504a');
        X(8, 17, hairD);
      }
      break;
    case 'braids': {
      if (top) capOnly();
      backHead();
      sides(3);
      const cols = side ? [5] : back ? [6, 11] : [4, 13];
      for (const x of cols) {
        for (let y = 12; y < 17; y++) X(x, y, (y & 1) ? hair : hairD);
        X(x, 17, GOLD);
        X(x, 18, hair);
      }
      break;
    }
    case 'bun':
      if (top) {
        capOnly();
        E(side ? 7.6 : 9, side ? 6.2 : 5.6, 2.2, 1.8, hair);
        X(side ? 7 : 8, 5, tint(hair, 0.3));
      }
      backHead();
      sides(2);
      break;
    case 'mohawk':
      if (top) {
        E(9, 8.8, 4.4, 2.4, mix(skin, hair, 0.35));
        if (side) {
          E(8.6, 6.4, 4.2, 1.8, hair);
          X(6, 4, hair);
          X(9, 4, hair);
        } else {
          R(8, 3, 2, 8, hair);
          X(8, 2, hair);
        }
      }
      if (back) {
        E(9, 10.4, 4.4, 3.6, mix(skin, hair, 0.35));
        if (top) R(8, 3, 2, 11, hair);
      }
      break;
    case 'afro':
      if (top) E(side ? 8.6 : 9, 8.4, 4.4, 2.2, hair);
      if (back) E(9, 9.4, 6.2, 5.4, hair);
      for (const [x, y] of [[5, 7], [12, 6], [4, 11], [13, 12], [9, 5]]) X(side ? x! - 1 : x!, y!, hairD);
      break;
    case 'bob':
      if (top) capOnly();
      backHead();
      if (side) {
        R(4, 9, 3, 5, hair);
        R(12, 9, 1, 3, hair);
      } else if (back) R(4, 9, 10, 5, hair);
      else {
        R(4, 9, 2, 5, hair);
        R(12, 9, 2, 5, hair);
        if (top) R(5, 10, 8, 1, hair);
        both(4, 13, hairD);
      }
      break;
    case 'pigtails':
      if (top) capOnly();
      backHead();
      sides(2);
      if (!side) {
        E(2.6, 12.4, 1.5, 2.4, hair);
        E(15.4, 12.4, 1.5, 2.4, hair);
        both(4, 11, '#ff6a9a');
      } else X(4, 10, '#ff6a9a');
      break;
    case 'bald':
      if (!back && top) X(side ? 9 : 7, 8, tint(skin, 0.35));
      break;
  }

  // ---- ears that stick out
  if (L.ears === 'elf' || L.ears === 'long') {
    const pts = L.ears === 'long' ? [[3, 11], [2, 11], [1, 10]] : [[3, 11], [2, 10]];
    if (side) for (const [x, y] of L.ears === 'long' ? [[6, 11], [5, 10], [4, 9]] : [[6, 11], [5, 10]]) X(x!, y!, skin);
    else for (const [x, y] of pts) both(x!, y!, skin);
  }
  if (L.ears === 'cat' && !hasHelm) {
    if (side) {
      Tr(5.5, 8, 6.5, 4, 9, 7, hair);
      X(7, 6, '#ff9ab0');
    } else {
      Tr(4.5, 9, 5.5, 4, 8.5, 7, hair);
      Tr(13.5, 9, 12.5, 4, 9.5, 7, hair);
      if (!back) both(6, 6, '#ff9ab0');
    }
  }

  // ---- brows (over the fringe, so bushy ones read)
  if (!back && L.eyes !== 'sleepy') {
    const bc = tint(hair, -0.45);
    const pair = (fn: (x: number, out: number) => void): void => {
      for (const x of ex) fn(x, side ? -1 : x < 9 ? -1 : 1);
    };
    switch (L.brows) {
      case 'plain':
        pair((x, o) => {
          X(x, ey - 1, bc);
          X(x + o, ey - 1, bc);
        });
        break;
      case 'bushy':
        pair((x, o) => {
          X(x, ey - 1, bc);
          X(x + o, ey - 1, bc);
          X(x - o, ey - 1, bc);
          X(x, ey - 2, bc);
        });
        break;
      case 'cross':
        pair((x, o) => {
          X(x, ey - 1, bc);
          X(x + o, ey - 2, bc);
        });
        break;
      case 'worried':
        pair((x, o) => {
          X(x, ey - 2, bc);
          X(x + o, ey - 1, bc);
        });
        break;
      case 'mono':
        if (side) R(8, ey - 1, 5, 1, bc);
        else R(6, ey - 1, 6, 1, bc);
        break;
    }
    if (L.mark === 'scar') {
      const sx = side ? 11 : 7;
      X(sx, ey - 1, '#b8505a');
      X(sx, ey + 1, '#b8505a');
      X(sx - 1, ey + 2, '#b8505a');
    } else if (L.mark === 'patch') {
      if (side) {
        R(11, 11, 2, 2, INK);
        p.line(6, 9 + yo, 11, 11 + yo, INK);
      } else {
        p.line(5, 9 + yo, 10, 11 + yo, INK);
        X(12, 11, INK);
        X(13, 10, INK);
        R(10, 11, 2, 2, INK);
      }
    } else if (L.mark === 'stitch') {
      const s = side ? 10 : 11;
      X(s, 12, '#3a2a30');
      X(s, 13, '#3a2a30');
      X(s, 14, '#3a2a30');
      X(s - 1, 13, tint(skin, 0.3));
      X(s + 1, 13, tint(skin, 0.3));
    }
  }

  // ---- extras
  switch (L.extra) {
    case 'scarf':
      R(tx, T0, tw, 1, '#d8503a');
      if (side) {
        X(tx - 1, T0 + 1, '#b8402a');
        X(tx - 2, T0 + 2, '#b8402a');
      } else {
        X(back ? 8 : aR - 2, T0 + 1, '#b8402a');
        X(back ? 8 : aR - 2, T0 + 2, '#b8402a');
      }
      break;
    case 'flower':
      if (!hasHelm) {
        const [fx, fy] = side ? [7, 7] : back ? [6, 7] : [12, 8];
        for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) X(fx + dx!, fy + dy!, '#ff8ac8');
        X(fx, fy, '#ffe04a');
      }
      break;
    case 'bandana':
      if (!hasHelm) {
        R(4, 8, 10, 2, '#c83a3a');
        X(6, 8, '#ffffff');
        X(10, 9, '#ffffff');
        if (side) {
          X(3, 9, '#a82a2a');
          X(2, 10, '#a82a2a');
        } else if (back) {
          X(8, 10, '#a82a2a');
          X(9, 11, '#a82a2a');
        } else {
          X(14, 9, '#a82a2a');
          X(15, 10, '#a82a2a');
        }
      }
      break;
    case 'glasses':
      if (!back) {
        const fr = '#3a2a1a';
        const ln = '#d8eeff';
        if (side) {
          X(8, ey, fr);
          X(9, ey, ln);
          X(10, ey, fr);
          X(11, ey, fr);
          X(12, ey, ln);
          X(13, ey, fr);
        } else {
          for (const x of [6, 8, 9, 11]) X(x, ey, fr);
          X(7, ey, ln);
          X(10, ey, ln);
        }
      }
      break;
    case 'earrings':
      if (side) X(7, 13, GOLD);
      else both(4, 13, GOLD);
      break;
    case 'satchel':
      if (back) p.line(aR - 1, T0 + yo, tx, T0 + 4 + yo, BELT);
      else if (!side) p.line(tx, T0 + yo, aR - 1, T0 + 4 + yo, BELT);
      R(side ? tx - 1 : back ? tx - 1 : aR - 1, T0 + 3, 2, 3, WOOD);
      R(side ? tx - 1 : back ? tx - 1 : aR - 1, T0 + 3, 2, 1, '#6a4022');
      break;
  }

  // ---- helmet, then horns through it
  if (hasHelm) {
    const hc = TIER_COL[helm]!;
    E(9, 8.6, 4.8, 3, hc);
    R(4, 9, 10, 2, hc);
    R(4, 10, 10, 1, tint(hc, -0.3));
    X(7, 7, tint(hc, 0.4));
    X(8, 7, tint(hc, 0.4));
  }
  if (L.ears === 'horns') {
    const hn = '#ece0c4';
    const tip = '#8a7a6a';
    if (side) {
      Tr(6.5, 8, 5.5, 4, 9, 7, hn);
      X(6, 4, tip);
    } else {
      Tr(5.5, 8.5, 4, 4.5, 7.5, 7.5, hn);
      Tr(12.5, 8.5, 14, 4.5, 10.5, 7.5, hn);
      both(4, 5, tip);
    }
  }

  p.outline(INK);
  return p.sprite(9, 25);
}
