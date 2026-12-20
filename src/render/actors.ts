// People, creatures and item icons. Creatures are drawn from their data (body shape + four colours) at their real
// size, so a boss is a smooth big drawing rather than a small one blown up.
import type { EnemyDef } from '../data/enemies';
import { MAT } from '../data/biomes';
import { BASE } from '../data/items';
import { Pen, cached, flipped, silhouette, type Sprite } from './pen';
import { mix, tint } from './pixel';
import { TIER_COL } from './sprites';

/** a pen that draws in "units" (1 unit = s pixels) so one drawing works at any size */
class U {
  constructor(private p: Pen, private s: number, private ox = 1, private oy = 1) {}
  e(cx: number, cy: number, rx: number, ry: number, c: string): void {
    this.p.ell((cx + this.ox) * this.s, (cy + this.oy) * this.s, rx * this.s, ry * this.s, c);
  }
  r(x: number, y: number, w: number, h: number, c: string): void {
    this.p.rect((x + this.ox) * this.s, (y + this.oy) * this.s, Math.max(1, w * this.s), Math.max(1, h * this.s), c);
  }
  t(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: string): void {
    const s = this.s;
    this.p.tri((ax + this.ox) * s, (ay + this.oy) * s, (bx + this.ox) * s, (by + this.oy) * s, (cx + this.ox) * s, (cy + this.oy) * s, c);
  }
  /** a line as thick as one unit */
  l(x0: number, y0: number, x1: number, y1: number, c: string, w = 1): void {
    const s = this.s;
    const th = Math.max(1, Math.round(w * s));
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * s));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      this.p.rect((x + this.ox) * s - th / 2, (y + this.oy) * s - th / 2, th, th, c);
    }
  }
  /** an eye: one unit square with a bright centre when big */
  eye(x: number, y: number, c: string): void {
    this.r(x, y, 1, 1, c);
    if (this.s >= 2) this.p.rect((x + this.ox) * this.s, (y + this.oy) * this.s, 1, 1, '#ffffff');
  }
}

const INK = '#1a1020';

function drawArch(u: U, d: EnemyDef, f: number, wind: boolean): void {
  const [M, D, L, A] = d.pal;
  const b = f ? 0.5 : 0;
  switch (d.arch) {
    case 'blob': {
      const sq = wind ? 1.25 : f ? 1.1 : 1;
      u.e(8, 15 - 5 / sq, 6 * sq, 5 / sq, D);
      u.e(8, 14.6 - 5 / sq, 5.4 * sq, 4.4 / sq, M);
      u.e(6, 13 - 6 / sq, 2.2, 1.4, L);
      u.eye(5.5, 15 - 5 / sq, INK);
      u.eye(9.5, 15 - 5 / sq, INK);
      u.r(6, 9.6, 0.6, 0.6, A);
      break;
    }
    case 'quad': {
      const lg = f ? 1 : 0;
      for (const [x, o] of [[3.5, lg], [5.5, 1 - lg], [9.5, lg], [11.5, 1 - lg]] as const) u.r(x, 11.5, 1.4, 3.5 - o, D);
      u.e(7.5, 10, 5.5, 3.2, D);
      u.e(7.5, 9.6, 5, 2.7, M);
      u.e(6.5, 8.6, 3, 1.2, L);
      u.e(12.6, 8.6 + (wind ? 1 : 0), 2.8, 2.5, M);
      u.t(11, 6.6, 12.4, 4.6, 12.8, 6.8, D);
      u.t(13, 6.6, 14.4, 4.8, 14.6, 7, D);
      u.r(14.6, 9, 1.4, 1.2, L);
      u.eye(13.2, 7.8, A);
      u.l(2, 9, 0.6, 7.4 + b, D);
      if (d.boss) for (const x of [4, 6.5, 9]) u.t(x, 7.4, x + 1.6, 7.4, x + 0.8, 4.6, L);
      break;
    }
    case 'biped': {
      const lg = f ? 1 : 0;
      u.r(5.4, 12.5, 1.8, 2.5 - lg, D);
      u.r(8.8, 12.5 , 1.8, 1.5 + lg, D);
      u.r(4.6, 7.5, 6.8, 5.4, M);
      u.r(4.6, 11.6, 6.8, 1, D);
      u.r(3.6, 8 + (wind ? -2 : 0), 1.2, 3.6, L);
      u.r(11.2, 8 + (wind ? -2 : 0), 1.2, 3.6, L);
      u.e(8, 4.6, 3.4, 3.3, L);
      u.e(8, 3.2, 3.6, 2.2, D);
      u.eye(6.3, 4.6, A);
      u.eye(9, 4.6, A);
      break;
    }
    case 'bat': {
      const up = f ? -3 : 2;
      u.t(8, 8, 1, 8 + up, 3.5, 10.5, D);
      u.t(8, 8, 15, 8 + up, 12.5, 10.5, D);
      u.t(8, 8, 2.4, 8 + up * 0.8, 5, 9.6, M);
      u.t(8, 8, 13.6, 8 + up * 0.8, 11, 9.6, M);
      u.e(8, 8.6, 2.4, 2.6, M);
      u.e(8, 7.2, 2, 1.8, L);
      u.t(6.4, 6, 7, 4.6, 7.6, 6.2, D);
      u.t(8.4, 6.2, 9, 4.6, 9.6, 6, D);
      u.eye(6.8, 7.4, A);
      u.eye(8.6, 7.4, A);
      break;
    }
    case 'plant': {
      const sw = f ? 0.7 : -0.3;
      u.l(8, 15, 8 + sw * 0.5, 9, D, 1.2);
      u.e(5.4, 14, 2.6, 1.2, L);
      u.e(10.6, 14, 2.6, 1.2, L);
      u.e(8 + sw, 6.6, 4.2, 3.8, D);
      u.e(8 + sw, 6.3, 3.6, 3.2, M);
      u.e(6.8 + sw, 5, 1.6, 1, L);
      u.e(8.6 + sw, 7.4 + (wind ? 0.6 : 0), wind ? 2.2 : 1.6, wind ? 1.8 : 0.9, A);
      u.eye(6.2 + sw, 5.6, INK);
      u.eye(9.6 + sw, 5.6, INK);
      break;
    }
    case 'ghost': {
      u.e(8, 6.5, 5, 5, D);
      u.r(3, 6.5, 10, 6.5, D);
      u.e(8, 6.3, 4.3, 4.3, M);
      u.r(3.7, 6.4, 8.6, 6, M);
      for (let i = 0; i < 4; i++) u.t(3 + i * 2.5, 12.4, 5.5 + i * 2.5, 12.4, 4.25 + i * 2.5 + (f ? 0.6 : -0.6), 15, i % 2 === f ? M : D);
      u.e(6.4, 4.4, 1.6, 1, L);
      u.e(6, 7, 1.2, wind ? 1.9 : 1.4, A);
      u.e(10, 7, 1.2, wind ? 1.9 : 1.4, A);
      if (wind) u.e(8, 10, 1.3, 1.5, INK);
      break;
    }
    case 'spider': {
      for (let i = 0; i < 4; i++) {
        const y = 8.5 + i * 1.3;
        const k = (i + f) % 2 ? 1 : 0;
        u.l(5.6, y, 2.4, y - 2 + i * 0.9 - k, D, 0.8);
        u.l(2.4, y - 2 + i * 0.9 - k, 1, y + 1.4 + i * 0.6, D, 0.8);
        u.l(10.4, y, 13.6, y - 2 + i * 0.9 - (1 - k), D, 0.8);
        u.l(13.6, y - 2 + i * 0.9 - (1 - k), 15, y + 1.4 + i * 0.6, D, 0.8);
      }
      u.e(8, 8.4, 4, 3.6, D);
      u.e(8, 8, 3.4, 3, M);
      u.e(7, 6.8, 1.6, 1, L);
      u.e(8, 12.6, 2.6, 2.2, M);
      for (const [x, y] of [[6.6, 12.4], [8.8, 12.4], [7.2, 13.6], [8.2, 13.6]] as const) u.r(x, y, 0.7, 0.7, A);
      if (d.boss) u.t(6.6, 7.6, 9.4, 7.6, 8, 10.4, A);
      break;
    }
    case 'golem': {
      const lg = f ? 0.6 : 0;
      u.r(4.4, 12, 2.8, 3 - lg, D);
      u.r(8.8, 12, 2.8, 2.4 + lg, D);
      u.e(8, 8.6, 5.6, 4.6, D);
      u.e(8, 8.2, 5, 4, M);
      u.e(6.4, 6.6, 2.4, 1.4, L);
      u.e(1.8, 9 + (wind ? -3 : b), 1.9, 3, M);
      u.e(14.2, 9 + (wind ? -3 : b), 1.9, 3, M);
      u.e(1.8, 11.4 + (wind ? -6 : b), 1.6, 1.4, D);
      u.e(14.2, 11.4 + (wind ? -6 : b), 1.6, 1.4, D);
      u.e(8, 3.4, 2.8, 2.4, M);
      u.e(7.4, 2.8, 1.6, 1, L);
      u.eye(6.6, 3.2, A);
      u.eye(8.6, 3.2, A);
      u.r(6.6, 9, 0.8, 0.8, A);
      u.r(9, 7.4, 0.8, 0.8, A);
      if (d.boss) {
        u.t(5.4, 1.6, 6.6, 1.6, 5.2, -0.6, L);
        u.t(9.4, 1.6, 10.6, 1.6, 10.8, -0.6, L);
      }
      break;
    }
    case 'serpent': {
      for (let i = 0; i < 7; i++) {
        const x = 2 + i * 1.7;
        const y = 12 + Math.sin(i * 1.1 + (f ? 1.5 : 0)) * 1.4;
        u.e(x, y, 1.7 - i * 0.05, 1.5, i % 2 ? M : D);
      }
      u.e(13.6, 10.6 + (wind ? -1.5 : 0), 2.2, 1.9, M);
      u.e(13, 10 + (wind ? -1.5 : 0), 1.2, 0.8, L);
      u.eye(14, 10 + (wind ? -1.5 : 0), A);
      break;
    }
    case 'caster': {
      u.t(8, 1.4, 2.4, 15, 13.6, 15, D);
      u.t(8, 2.4, 3.6, 14.4, 12.4, 14.4, M);
      u.t(8, 4, 5.6, 14, 7.6, 14, L);
      u.e(8, 4.6, 3.2, 3.2, D);
      u.e(8, 5.2, 2.2, 2, INK);
      u.eye(6.8, 4.8, A);
      u.eye(8.6, 4.8, A);
      u.l(13.6, 15, 13.6, 3 + (wind ? -1.5 : 0), L, 0.7);
      u.e(13.6, 2.2 + (wind ? -1.5 : 0), wind ? 1.9 : 1.3, wind ? 1.9 : 1.3, A);
      if (d.boss) {
        u.e(8, 12.4 + b, 1.4, 1.8, L);
        u.r(7.6, 10.2, 0.8, 1.2, L);
      }
      break;
    }
    case 'king': {
      // Mister Hush: very tall and thin, in a long grey nightgown and a floppy striped nightcap with a bell that never
      // rings; a smooth white face with no mouth, one long finger held to where his lips should be, and a long blade
      const lift = wind ? -4.5 : 0;
      const lw = lift * 0.4;
      const FACE = '#efeae0';
      // the gown, and its ragged hem stirring as he walks
      u.t(8, 3.6, 3.2, 15, 12.8, 15, D);
      u.t(8, 4.2, 4, 14.6, 12, 14.6, M);
      u.t(8, 5.6, 7, 14.2, 8.6, 14.2, L);
      for (let i = 0; i < 5; i++) u.t(3.2 + i * 1.92, 15, 5.1 + i * 1.92, 15, 4.15 + i * 1.92, 16.5 - (i % 2 === f ? 0.6 : 0), D);
      u.e(8, 6.2, 2.7, 1.3, M);
      // the blade arm: a long thin blade held point-up, raised high to strike
      u.e(11.4, 8.6 + lw, 1.1, 1.6, D);
      u.l(11.9, 10.4 + lw, 12.2, 8.6 + lw, '#3a2e1c', 0.6);
      u.r(11.4, 8.4 + lw, 1.6, 0.5, '#8a8f9c');
      u.l(12.3, 8.4 + lw, 13.6, -1.2 + lift, '#d7dbe6', 0.55);
      u.l(12.5, 8.2 + lw, 13.7, -1 + lift, '#ffffff', 0.2);
      // the face: smooth and white, two pinprick red eyes, no mouth at all
      u.e(8.2, 3.7, 2.1, 2.6, FACE);
      u.e(7.5, 2.9, 0.9, 0.8, '#ffffff');
      u.r(6.9, 3.1, 0.75, 0.75, A);
      u.r(8.9, 3.1, 0.75, 0.75, A);
      // the nightcap, flopping back past his ear, striped, with its little bell
      u.r(5.9, 0.9, 4.7, 1, L);
      u.t(5.9, 1.2, 10.6, 1.2, 7.6, -1.9, D);
      u.t(6.7, -1.3, 8.4, -1.9, 3.4, 2.4, D);
      u.l(6.4, 0.2, 9.6, 0.2, L, 0.45);
      u.l(5.4, 0, 6.6, -0.9, L, 0.45);
      u.e(3.3, 2.9, 0.75, 0.75, '#d9b23a');
      u.r(3, 3.2, 0.6, 0.3, '#5a4416');
      // shh: the other arm comes up, one long pale finger across where his lips should be
      u.l(5.2, 7.8, 7.7, 6.5, M, 1);
      u.e(8.3, 6.1, 0.95, 0.8, FACE);
      u.l(7.95, 5.8, 7.95, 3.9, '#4a4454', 0.22);
      u.l(8.75, 5.8, 8.75, 3.9, '#4a4454', 0.22);
      u.r(8.05, 3.8, 0.6, 2.2, '#e4ddd0');
      break;
    }
  }
}

export interface CreatureSprite {
  s: Sprite;
  hurt: Sprite;
  /** facing left */
  sf: Sprite;
  hurtf: Sprite;
}

const creatures = new Map<string, CreatureSprite>();
/** frame 0/1 walk, 2 wind-up. Drawn facing right. */
export function creatureSprite(d: EnemyDef, frame: number, el = ''): CreatureSprite {
  const k = d.id + ':' + frame + ':' + el;
  let out = creatures.get(k);
  if (out) return out;
  const s = d.size;
  const pad = d.arch === 'king' ? 4 : 1;
  let p = new Pen(Math.ceil((16 + pad * 2) * s), Math.ceil((17 + pad * 2) * s));
  drawArch(new U(p, s, pad, pad), d, frame === 1 ? 1 : 0, frame === 2);
  if (d.arch === 'ghost') {
    const q = new Pen(p.cv.width, p.cv.height);
    q.c.globalAlpha = 0.86;
    q.c.drawImage(p.cv, 0, 0);
    q.c.globalAlpha = 1;
    p = q;
  }
  p.outline(el === 'big' ? '#a37a14' : el === 'fast' ? '#b0440e' : el === 'cursed' ? '#7a2cc0' : mix(d.pal[1], '#000000', 0.6));
  const spr = p.sprite(Math.round((8 + pad) * s), Math.round((15 + pad) * s));
  const hurt = silhouette(spr);
  out = { s: spr, hurt, sf: flipped(spr), hurtf: flipped(hurt) };
  creatures.set(k, out);
  return out;
}

// ------------------------------------------------------------------ the heroes

export const LOOKS: { name: string; skin: string; hair: string; tunic: string }[] = [
  { name: 'Wren', skin: '#f6cda6', hair: '#8a4b2a', tunic: '#3f7fd6' },
  { name: 'Marigold', skin: '#f3c59a', hair: '#e6b93a', tunic: '#c2513f' },
  { name: 'Ash', skin: '#c98f66', hair: '#2a2230', tunic: '#4a9a5a' },
  { name: 'Juniper', skin: '#8a5a3c', hair: '#1c1418', tunic: '#d98a3a' },
  { name: 'Pip', skin: '#ffe0c4', hair: '#d6562a', tunic: '#7a5ac8' },
  { name: 'Sorrel', skin: '#e2b08a', hair: '#f3ead2', tunic: '#2f8f8a' },
  { name: 'Bram', skin: '#b97a52', hair: '#5a3a24', tunic: '#8a8f9a' },
  { name: 'Lark', skin: '#f6d2b8', hair: '#ff9ac1', tunic: '#3a4a8a' },
];

/** dir 0 side, 1 toward you, 2 away · frame 0 stand, 1/2 walk, 3 roll · armour tiers (-1 = none) recolour the body */
export function heroSprite(look: number, dir: number, frame: number, chest: number, helm: number, legs: number): Sprite {
  return cached(`hero:${look}:${dir}:${frame}:${chest}:${helm}:${legs}`, () => {
    const L = LOOKS[look % LOOKS.length]!;
    const p = new Pen(16, 21);
    const tun = chest >= 0 ? TIER_COL[chest]! : L.tunic;
    const tunD = tint(tun, -0.3);
    const leg = legs >= 0 ? tint(TIER_COL[legs]!, -0.25) : '#4a3a2c';
    if (frame === 3) {
      // curled up, mid-roll
      p.ell(8, 14, 5, 4.6, tunD);
      p.ell(8, 13.6, 4.4, 4, tun);
      p.ell(6, 11.6, 2.6, 2.4, L.skin);
      p.ell(5.6, 10.6, 2.6, 1.6, L.hair);
      p.rect(9, 16, 3, 2, leg);
      p.outline(INK);
      return p.sprite(8, 20);
    }
    const a = frame === 1 ? 1 : 0;
    const b = frame === 2 ? 1 : 0;
    p.rect(5, 16, 2, 4 - a, leg);
    p.rect(9, 16, 2, 4 - b, leg);
    p.rect(5, 19 - a, 2, 1, '#2a1d14');
    p.rect(9, 19 - b, 2, 1, '#2a1d14');
    p.rect(4, 10, 8, 6, tun);
    p.rect(4, 15, 8, 1, tunD);
    p.rect(4, 13, 8, 1, '#6b4226');
    p.px(8, 13, '#ffd84a');
    p.rect(3, 11 + b, 1, 4, L.skin);
    p.rect(12, 11 + a, 1, 4, L.skin);
    p.rect(3, 10, 1, 1 + b, tun);
    p.rect(12, 10, 1, 1 + a, tun);
    p.ell(8, 6, 4.2, 4.2, L.skin);
    if (dir === 2) {
      p.ell(8, 5.4, 4.6, 4, L.hair);
      p.rect(4, 6, 8, 3, L.hair);
    } else {
      p.ell(8, 3.8, 4.6, 2.6, L.hair);
      p.rect(3, 4, 2, 4, L.hair);
      p.rect(11, 4, dir === 1 ? 2 : 1, dir === 1 ? 4 : 2, L.hair);
      if (dir === 0) {
        p.px(8, 7, INK);
        p.px(11, 7, INK);
        p.px(9, 6, '#ffffff');
      } else {
        p.px(6, 7, INK);
        p.px(9, 7, INK);
      }
      p.px(dir === 0 ? 10 : 7, 9, tint(L.skin, -0.25));
    }
    if (helm >= 0) {
      const hc = TIER_COL[helm]!;
      p.ell(8, 3.6, 4.8, 3, hc);
      p.rect(3, 4, 10, 2, hc);
      p.rect(3, 5, 10, 1, tint(hc, -0.3));
      p.px(6, 2, tint(hc, 0.4));
      p.px(7, 2, tint(hc, 0.4));
    }
    p.outline(INK);
    return p.sprite(8, 20);
  });
}

/** small people in cutscenes and villages */
export function childSprite(v: number, ghost: boolean): Sprite {
  return cached(`child:${v & 3}:${ghost ? 1 : 0}`, () => {
    const p = new Pen(12, 15);
    const cols = [['#ff9ac1', '#8a4b2a'], ['#7fc8ff', '#e6b93a'], ['#ffd84a', '#2a2230'], ['#9ad765', '#d6562a']][v & 3]!;
    if (ghost) {
      p.ell(6, 5, 3.4, 3.4, '#e9fbff');
      p.rect(3, 5, 7, 6, '#cdefff');
      for (let i = 0; i < 3; i++) p.tri(3 + i * 2.4, 11, 5.4 + i * 2.4, 11, 4.2 + i * 2.4, 13.4, '#cdefff');
      p.px(5, 5, '#3a6f8a');
      p.px(7, 5, '#3a6f8a');
      const q = new Pen(12, 15);
      q.c.globalAlpha = 0.8;
      q.c.drawImage(p.cv, 0, 0);
      return q.sprite(6, 14);
    }
    p.rect(4, 11, 1, 3, '#4a3a2c');
    p.rect(7, 11, 1, 3, '#4a3a2c');
    p.rect(3, 7, 6, 5, cols[0]!);
    p.ell(6, 4, 3.2, 3.2, '#f6cda6');
    p.ell(6, 2.6, 3.4, 2, cols[1]!);
    p.px(5, 5, INK);
    p.px(7, 5, INK);
    p.outline(INK);
    return p.sprite(6, 14);
  });
}

// ------------------------------------------------------------------ weapons in the hand

/** drawn pointing right from the grip at (2, h/2); the renderer turns it toward the aim */
export function weaponSprite(kind: string, tier: number): Sprite {
  return cached(`wpn:${kind}:${tier}`, () => {
    const c = TIER_COL[Math.max(0, tier)] ?? '#c9ccd6';
    const l = tint(c, 0.45);
    const d = tint(c, -0.35);
    const wood = '#7a4e2b';
    const p = new Pen(22, 11);
    switch (kind) {
      case 'sword':
        p.rect(0, 5, 3, 1, wood);
        p.rect(3, 3, 1, 5, '#ffd84a');
        p.rect(4, 4, 11, 3, c);
        p.rect(4, 4, 11, 1, l);
        p.tri(15, 4, 15, 7, 18, 5.5, c);
        break;
      case 'axe':
        p.rect(0, 5, 14, 1, wood);
        p.tri(10, 5, 16, 0, 16, 10, c);
        p.tri(10, 5, 15, 2, 15, 5, l);
        p.rect(16, 1, 1, 9, d);
        break;
      case 'spear':
        p.rect(0, 5, 17, 1, wood);
        p.tri(16, 3, 16, 8, 22, 5.5, c);
        p.px(18, 5, l);
        break;
      case 'dagger':
        p.rect(0, 5, 2, 1, wood);
        p.rect(2, 4, 1, 3, '#ffd84a');
        p.tri(3, 4, 3, 7, 10, 5.5, c);
        p.rect(3, 5, 5, 1, l);
        break;
      case 'hammer':
        p.rect(0, 5, 14, 1, wood);
        p.rect(12, 1, 6, 9, c);
        p.rect(12, 1, 6, 2, l);
        p.rect(12, 8, 6, 2, d);
        break;
      case 'bow':
        for (let i = 0; i <= 10; i++) p.px(6 + Math.round(Math.sin((i / 10) * Math.PI) * 4), i, i % 5 === 0 ? l : c);
        p.line(6, 0, 6, 10, '#e6dcc0');
        break;
      // a pickaxe (a tool held in hand)
      case 'pick':
        p.rect(0, 5, 14, 1, wood);
        p.line(11, 0, 17, 5, c);
        p.line(11, 10, 17, 5, c);
        p.line(12, 0, 17, 4, l);
        p.px(16, 5, d);
        break;
      case 'staff':
        p.rect(0, 5, 15, 1, wood);
        p.ell(17, 5.5, 3, 3, d);
        p.ell(17, 5.5, 2, 2, c);
        p.px(16, 4, '#ffffff');
        break;
      default:
        p.ell(3, 5.5, 2, 2, '#f6cda6');
    }
    p.outline(INK);
    return p.sprite(1, 5);
  });
}

// ------------------------------------------------------------------ icons (for the menus)

function gearIcon(p: Pen, kind: string, tier: number): void {
  const c = TIER_COL[tier] ?? '#c9ccd6';
  const l = tint(c, 0.45);
  const d = tint(c, -0.35);
  const wood = '#7a4e2b';
  switch (kind) {
    case 'sword':
      p.line(3, 12, 5, 10, wood);
      p.line(4, 9, 6, 11, '#ffd84a');
      for (let i = 0; i < 7; i++) {
        p.px(6 + i, 9 - i, c);
        p.px(7 + i, 9 - i, l);
        p.px(6 + i, 10 - i, d);
      }
      break;
    case 'axe':
      p.line(3, 13, 11, 5, wood);
      p.tri(8, 2, 14, 4, 12, 9, c);
      p.tri(9, 3, 13, 4, 11, 6, l);
      break;
    case 'spear':
      p.line(2, 13, 10, 5, wood);
      p.tri(9, 3, 13, 2, 12, 6, c);
      p.px(12, 3, l);
      break;
    case 'dagger':
      p.line(4, 11, 6, 9, wood);
      p.line(5, 8, 7, 10, '#ffd84a');
      p.tri(7, 8, 8, 9, 12, 3, c);
      p.px(10, 5, l);
      break;
    case 'hammer':
      p.line(3, 13, 9, 7, wood);
      p.rect(7, 2, 7, 6, c);
      p.rect(7, 2, 7, 2, l);
      p.rect(7, 7, 7, 1, d);
      break;
    case 'bow':
      for (let i = 0; i <= 12; i++) p.px(5 + Math.round(Math.sin((i / 12) * Math.PI) * 6), 2 + i, i % 4 === 0 ? l : c);
      p.line(5, 2, 5, 14, '#e6dcc0');
      p.line(3, 8, 12, 8, wood);
      break;
    case 'staff':
      p.line(4, 14, 10, 6, wood);
      p.ell(11, 4.5, 3, 3, d);
      p.ell(11, 4.5, 2, 2, c);
      p.px(10, 3, '#ffffff');
      break;
    case 'shield':
      p.tri(3, 3, 13, 3, 8, 14, d);
      p.rect(3, 2, 10, 5, d);
      p.tri(4, 4, 12, 4, 8, 12, c);
      p.rect(4, 3, 8, 3, c);
      p.rect(7, 3, 2, 8, l);
      break;
    case 'lantern':
      p.rect(6, 2, 4, 1, d);
      p.rect(5, 4, 6, 8, d);
      p.rect(6, 5, 4, 6, '#ffd772');
      p.rect(7, 6, 2, 3, '#ffffff');
      p.rect(5, 12, 6, 1, c);
      break;
    case 'helm':
      p.ell(8, 8, 5.5, 5, d);
      p.ell(8, 7.4, 4.6, 4.2, c);
      p.rect(3, 9, 10, 2, d);
      p.rect(7, 9, 2, 4, d);
      p.px(6, 5, l);
      p.px(7, 4, l);
      break;
    case 'chest':
      p.rect(3, 4, 10, 9, d);
      p.rect(4, 4, 8, 8, c);
      p.rect(1, 4, 3, 4, c);
      p.rect(12, 4, 3, 4, c);
      p.rect(6, 3, 4, 2, '#00000000');
      p.c.clearRect(6, 3, 4, 2);
      p.rect(5, 6, 2, 4, l);
      break;
    case 'legs':
      p.rect(4, 3, 8, 4, c);
      p.rect(4, 7, 3, 7, c);
      p.rect(9, 7, 3, 7, c);
      p.rect(4, 3, 8, 1, l);
      p.rect(4, 13, 3, 1, d);
      p.rect(9, 13, 3, 1, d);
      break;
    case 'ring':
      p.ell(8, 9, 4.5, 4.5, c);
      p.ell(8, 9, 2.6, 2.6, '#00000000');
      p.c.globalCompositeOperation = 'destination-out';
      p.ell(8, 9, 2.6, 2.6, '#000');
      p.c.globalCompositeOperation = 'source-over';
      p.rect(7, 2, 3, 3, l);
      p.px(8, 3, '#ffffff');
      break;
    default:
      // charm
      p.line(4, 2, 8, 7, '#e6dcc0');
      p.line(12, 2, 8, 7, '#e6dcc0');
      p.tri(8, 6, 4, 10, 12, 10, c);
      p.tri(4, 10, 12, 10, 8, 14, d);
      p.px(7, 9, l);
      p.px(8, 8, '#ffffff');
  }
}

function matIcon(p: Pen, id: string): void {
  const m = MAT[id];
  if (!m) {
    p.rect(4, 4, 8, 8, '#ff00ff');
    return;
  }
  const c = m.c;
  const d = m.c2;
  const l = tint(c, 0.4);
  switch (m.kind) {
    case 'wood':
      p.rect(2, 6, 12, 5, c);
      p.rect(2, 6, 12, 1, l);
      p.rect(2, 10, 12, 1, d);
      p.ell(13, 8.5, 1.6, 2.6, l);
      p.ell(13, 8.5, 0.8, 1.4, d);
      break;
    case 'stone':
      p.ell(8, 9, 5.5, 4.5, d);
      p.ell(7, 8, 4.5, 3.5, c);
      p.ell(6, 7, 2, 1.2, l);
      break;
    case 'ore':
      p.ell(8, 10, 5.5, 4, '#6d767c');
      p.ell(7.4, 9.4, 4.5, 3, '#9aa3a8');
      p.rect(5, 8, 2, 2, c);
      p.rect(9, 9, 2, 2, c);
      p.rect(7, 11, 2, 1, c);
      p.px(5, 8, l);
      p.px(9, 9, l);
      break;
    case 'bar':
      p.tri(3, 11, 6, 6, 6, 11, d);
      p.rect(6, 6, 6, 5, c);
      p.tri(12, 6, 14, 11, 12, 11, d);
      p.rect(3, 11, 11, 2, d);
      p.rect(6, 6, 6, 1, l);
      break;
    case 'herb':
      p.line(8, 14, 8, 7, '#3f8f45');
      p.ell(5.6, 10, 2, 1.2, '#5fb35a');
      p.ell(10.4, 9, 2, 1.2, '#5fb35a');
      p.ell(8, 5, 3, 3, c);
      p.ell(7.4, 4.4, 1.4, 1.4, l);
      break;
    case 'drop':
      p.ell(8, 9, 4.6, 4.6, d);
      p.ell(7.6, 8.6, 3.6, 3.6, c);
      p.ell(6.4, 7.2, 1.4, 1.2, l);
      break;
    case 'trophy':
      p.tri(3, 3, 13, 3, 8, 11, c);
      p.rect(2, 3, 2, 4, d);
      p.rect(12, 3, 2, 4, d);
      p.rect(7, 10, 2, 3, d);
      p.rect(5, 13, 6, 1, d);
      p.px(6, 5, l);
      break;
    case 'potion':
    case 'elixir':
      p.rect(7, 2, 2, 3, '#e6dcc0');
      p.rect(6, 2, 4, 1, '#8a6a4a');
      p.ell(8, 10, 4.6, 4.4, '#dfe8f4');
      p.ell(8, 10.6, 3.8, 3.4, c);
      p.ell(6.6, 9.4, 1.2, 1, l);
      break;
    case 'food':
      p.ell(8, 11, 6, 2.6, '#e6dcc0');
      p.ell(8, 9, 4.4, 3.4, d);
      p.ell(7.6, 8.4, 3.6, 2.6, c);
      p.px(6, 7, l);
      p.px(8, 3, '#ffffff');
      p.px(9, 5, '#ffffff');
      break;
    case 'relic':
      p.tri(8, 1, 3, 8, 13, 8, c);
      p.tri(3, 8, 13, 8, 8, 15, d);
      p.tri(8, 3, 6, 8, 8, 8, l);
      p.px(8, 8, '#ffffff');
      break;
    default:
      p.tri(8, 2, 4, 9, 12, 9, c);
      p.tri(4, 9, 12, 9, 8, 14, d);
      p.px(7, 6, l);
  }
}

const urls = new Map<string, string>();
/** an icon as an image address, for menu pictures. id is a material id, a gear base id, or 'souls' / 'echo' */
export function iconUrl(id: string): string {
  let u = urls.get(id);
  if (u) return u;
  const p = new Pen(16, 16);
  const base = BASE[id];
  if (base) gearIcon(p, base.kind, base.tier);
  else if (id === 'souls') {
    p.ell(8, 9, 4.4, 4.6, '#a24cf0');
    p.tri(5, 6, 11, 6, 8, 1, '#a24cf0');
    p.ell(7.4, 8.6, 3, 3.2, '#d7a3ff');
    p.ell(6.6, 7.6, 1.2, 1.2, '#ffffff');
  } else if (id === 'echo') {
    p.ell(8, 8, 6, 6, '#2f8fb8');
    p.ell(8, 8, 4, 4, '#0d1a3a');
    p.ell(8, 8, 2, 2, '#bfe9ff');
  } else if (id.startsWith('axe_') || id.startsWith('pick_')) {
    const t = Number(id.split('_')[1]);
    const c = TIER_COL[Math.max(0, t - 1)]!;
    p.line(3, 13, 11, 5, '#7a4e2b');
    if (id.startsWith('axe')) p.tri(8, 2, 14, 4, 12, 9, c);
    else {
      p.line(6, 3, 13, 10, c);
      p.line(7, 3, 13, 9, tint(c, 0.4));
      p.px(5, 3, c);
      p.px(13, 11, c);
    }
  } else matIcon(p, id);
  p.outline(INK);
  u = p.cv.toDataURL();
  urls.set(id, u);
  return u;
}

export function spriteUrl(key: string, s: Sprite): string {
  let u = urls.get(key);
  if (!u) {
    u = s.cv.toDataURL();
    urls.set(key, u);
  }
  return u;
}
