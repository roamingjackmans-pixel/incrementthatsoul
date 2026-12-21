// Sprites for the world: trees, rocks, ruins, the Soulstone, and every buildable piece. Drawn in code, cached.
import { BIOMES, type BiomePal } from '../data/biomes';
import { Pen, cached, hashN, type Sprite } from './pen';
import { mix, tint } from './pixel';

export const TIER_COL = ['#8d8f98', '#d9824a', '#b6bcc8', '#cfe0ff', '#6fd6ff', '#ff6a2a', '#a24cf0', '#f3d7ff'];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ nature

export function treeSprite(biome: number, v: number, blight = false): Sprite {
  const bd = BIOMES[biome]!;
  const kind = blight ? 'dead' : bd.tree;
  return cached(`tree:${biome}:${v % 4}:${blight ? 1 : 0}`, () => {
    const pal: BiomePal = blight ? BIOMES[5]!.pal : bd.pal;
    const p = new Pen(34, 44);
    const x = 17;
    const y = 41;
    const r = rng(biome * 31 + v);
    if (kind === 'round' || kind === 'willow') {
      p.rect(x - 2, y - 10, 4, 10, pal.trunk);
      p.rect(x - 2, y - 10, 1, 10, pal.trunkD);
      p.rect(x + 1, y - 10, 1, 10, pal.trunkD);
      p.rect(x - 3, y - 1, 6, 1, pal.trunkD);
      const off = (v % 4) - 1.5;
      const bl: [number, number, number, number][] = [[off * 0.6, -22, 9, 8], [-7, -16 + off * 0.5, 7, 6], [7, -16 - off * 0.5, 7, 6], [0, -13, 9, 5]];
      const fruity = biome === 0 && v % 4 === 1;
      const blossom = biome === 0 && v % 4 === 3;
      const L = blossom ? { o: '#6e2445', d: '#c9507f', m: '#f08bb0', l: '#ffc6dc' } : { o: pal.leafO, d: pal.leafD, m: pal.leafM, l: pal.leafL };
      for (const b of bl) p.ell(x + b[0], y + b[1], b[2] + 1, b[3] + 1, L.o);
      for (const b of bl) p.ell(x + b[0], y + b[1], b[2], b[3], L.d);
      for (const b of bl) p.ell(x + b[0] - 1, y + b[1] - 1.5, b[2] - 1.5, b[3] - 1.5, L.m);
      for (const b of bl.slice(0, 2)) p.ell(x + b[0] - 2.5, y + b[1] - 3, b[2] - 4.5, b[3] - 4.5, L.l);
      for (let i = 0; i < 14; i++) {
        const a = r() * 6.28;
        const d = r() * 8;
        p.px(x + Math.cos(a) * d, y - 18 + Math.sin(a) * d * 0.8, r() < 0.5 ? L.l : L.d);
      }
      if (fruity) for (let i = 0; i < 5; i++) p.px(x + (r() - 0.5) * 14, y - 16 + (r() - 0.5) * 9, '#ff5a4a');
      if (kind === 'willow') for (let i = -9; i <= 9; i += 3) {
        const len = 6 + Math.floor(r() * 7);
        for (let j = 0; j < len; j++) p.px(x + i + (j > len / 2 ? 1 : 0), y - 13 + j, j % 2 ? L.m : L.d);
      }
    } else if (kind === 'pine') {
      p.rect(x - 1, y - 6, 3, 6, pal.trunk);
      p.px(x - 1, y - 3, pal.trunkD);
      for (let k = 0; k < 4; k++) {
        const w = 10 - k * 2;
        const ty = y - 6 - k * 6;
        p.tri(x + 0.5, ty - 9, x - w + 0.5, ty + 1, x + w + 0.5, ty + 1, pal.leafO);
        p.tri(x + 0.5, ty - 8, x - w + 2, ty, x + w - 1, ty, pal.leafD);
        p.tri(x - 0.5, ty - 7, x - w + 3, ty - 1, x + 1, ty - 1, pal.leafM);
        if (biome === 3) p.tri(x, ty - 8, x - w * 0.5, ty - 4, x + w * 0.4, ty - 4, pal.leafL);
      }
    } else {
      const c = pal.trunkD;
      const h = pal.trunk;
      p.rect(x - 2, y - 14, 4, 14, c);
      p.rect(x - 1, y - 14, 1, 14, h);
      p.line(x, y - 13, x - 9, y - 24, c);
      p.line(x - 5, y - 19, x - 11, y - 18, c);
      p.line(x, y - 14, x + 7, y - 27, c);
      p.line(x + 4, y - 21, x + 11, y - 23, c);
      p.line(x, y - 14, x - 1, y - 30 - (v % 3), c);
      p.line(x - 1, y - 25, x - 5, y - 31, c);
      p.line(x + 7, y - 27, x + 6, y - 33, c);
      p.rect(x - 3, y - 1, 7, 1, c);
      if (kind === 'char') for (let i = 0; i < 5; i++) p.px(x - 6 + r() * 14, y - 30 + r() * 16, i % 2 ? '#ff7a1a' : '#ffd26a');
    }
    return p.sprite(x, y);
  });
}

export function rockSprite(biome: number, v: number, ore: boolean, blight = false): Sprite {
  return cached(`rock:${biome}:${v % 3}:${ore ? 1 : 0}:${blight ? 1 : 0}`, () => {
    const pal = BIOMES[blight ? 5 : biome]!.pal;
    const op = BIOMES[biome]!.pal;
    const p = new Pen(18, 16);
    const x = 9;
    const y = 14;
    const w = 5 + (v % 3);
    p.ell(x, y - 5, w, 5, pal.rockD);
    p.ell(x - 1, y - 6, w - 1, 4, pal.rock);
    p.ell(x - 2, y - 7, w - 3, 2, pal.rockL);
    p.px(x + 2, y - 3, pal.rockD);
    p.px(x - 3, y - 4, pal.rockD);
    if (ore) {
      const r = rng(v + 5);
      for (let i = 0; i < 5; i++) {
        const ox = x - 4 + Math.floor(r() * 8);
        const oy = y - 8 + Math.floor(r() * 6);
        p.rect(ox, oy, 2, 2, op.ore);
        p.px(ox, oy, op.oreL);
      }
      p.tri(x + 2, y - 8, x + 5, y - 8, x + 4, y - 13, op.ore);
      p.px(x + 4, y - 12, op.oreL);
    }
    p.outline(tint(pal.rockD, -0.45));
    return p.sprite(x, y);
  });
}

const HERB_C = ['#ff5a4a', '#9be0c0', '#d7c4ff', '#bfe9ff', '#ff8a3a', '#8a4cc0'];
export function bushSprite(biome: number, v: number): Sprite {
  return cached(`bush:${biome}:${v % 2}`, () => {
    const pal = BIOMES[biome]!.pal;
    const p = new Pen(16, 14);
    p.ell(8, 8, 6, 4.5, pal.leafD);
    p.ell(7, 7, 5, 3.5, pal.leafM);
    p.ell(6, 6, 2.5, 1.5, pal.leafL);
    const c = HERB_C[biome]!;
    for (const [bx, by] of v % 2 ? [[4, 7], [9, 6], [11, 9], [7, 10]] : [[5, 9], [8, 6], [11, 8]]) {
      p.px(bx!, by!, c);
      p.px(bx!, by! - 1, tint(c, 0.4));
    }
    p.outline(pal.leafO);
    return p.sprite(8, 13);
  });
}

// ------------------------------------------------------------------ points of interest

export function ruinSprite(biome: number, v: number): Sprite {
  return cached(`ruin:${biome}:${v & 3}`, () => {
    const pal = BIOMES[biome]!.pal;
    const p = new Pen(16, 24);
    const h = 14 + (v & 3) * 2;
    p.rect(1, 24 - h, 14, h, pal.rock);
    for (let y = 24 - h; y < 24; y += 4) {
      p.rect(1, y, 14, 1, pal.rockD);
      for (let x = (y / 4) % 2 ? 4 : 8; x < 15; x += 8) p.rect(x, y, 1, 4, pal.rockD);
    }
    p.rect(1, 24 - h, 14, 1, pal.rockL);
    p.px(3, 24 - h, pal.rock);
    p.rect(12, 24 - h, 3, 2, '#00000000');
    p.c.clearRect(12, 24 - h, 3, 2 + (v & 1) * 2);
    p.px(4, 20, pal.leafM);
    p.px(5, 21, pal.leafD);
    p.px(10, 17, pal.leafM);
    p.outline(tint(pal.rockD, -0.45));
    return p.sprite(8, 23);
  });
}

export function chestSprite(open: boolean): Sprite {
  return cached(`chest:${open ? 1 : 0}`, () => {
    const p = new Pen(14, 14);
    p.rect(1, 5, 12, 8, '#96602f');
    p.rect(1, 5, 12, 1, '#d49a5a');
    p.rect(1, 9, 12, 1, '#ffd84a');
    p.rect(6, 8, 2, 3, '#ffd84a');
    p.px(6, 10, '#a37a14');
    if (open) {
      p.rect(1, 1, 12, 4, '#6e4325');
      p.rect(2, 2, 10, 2, '#2a1810');
      p.px(4, 3, '#ffd84a');
      p.px(8, 2, '#d7a3ff');
    } else {
      p.rect(1, 3, 12, 3, '#b5793f');
      p.rect(1, 3, 12, 1, '#d49a5a');
    }
    p.outline('#3a2414');
    return p.sprite(7, 13);
  });
}

function simple(key: string, w: number, h: number, ax: number, ay: number, draw: (p: Pen) => void, outline?: string): Sprite {
  return cached(key, () => {
    const p = new Pen(w, h);
    draw(p);
    if (outline) p.outline(outline);
    return p.sprite(ax, ay);
  });
}

export const noteSprite = (): Sprite =>
  simple('note', 12, 10, 6, 9, (p) => {
    p.rect(2, 2, 8, 6, '#f3e6c4');
    p.rect(2, 2, 8, 1, '#fff6dc');
    p.rect(3, 4, 5, 1, '#8a6a4a');
    p.rect(3, 6, 4, 1, '#8a6a4a');
    p.px(9, 7, '#d4c08f');
  }, '#5a4630');

export const graveSprite = (small: boolean, v: number): Sprite =>
  simple(`grave:${small ? 1 : 0}:${v & 1}`, 14, 14, 7, 12, (p) => {
    p.ell(7, 12, 5, 1.6, '#4a3a30');
    const w = small ? 2 : 3;
    const h = small ? 5 : 8;
    p.rect(7 - w, 12 - h, w * 2, h, '#8a8896');
    p.rect(7 - w + 1, 11 - h, w * 2 - 2, 1, '#8a8896');
    p.rect(7 - w, 12 - h, 1, h, '#b3b1c2');
    p.rect(7 + w - 1, 12 - h, 1, h, '#5d5b69');
    p.px(7, 14 - h, '#3d3b47');
    p.rect(6, 15 - h, 2, 1, '#3d3b47');
    if (small) {
      p.px(7 + w + 1, 11, v & 1 ? '#ff9ac1' : '#ffd84a');
      p.px(7 + w + 1, 10, '#f3e9ff');
    }
  }, '#2a2832');

export const swingSprite = (): Sprite =>
  simple('swing', 24, 24, 12, 22, (p) => {
    p.rect(2, 3, 2, 19, '#6b4a32');
    p.rect(20, 3, 2, 19, '#6b4a32');
    p.rect(1, 2, 22, 2, '#8a6240');
    p.line(9, 4, 7, 15, '#b9b7c8');
    p.line(15, 4, 13, 15, '#b9b7c8');
    p.rect(6, 15, 8, 1, '#a8743f');
  }, '#2a1c14');

export function shrineSprite(biome: number, lit: boolean): Sprite {
  return simple(`shrine:${biome}:${lit ? 1 : 0}`, 20, 30, 10, 28, (p) => {
    const pal = BIOMES[biome]!.pal;
    p.rect(3, 22, 14, 6, pal.rockD);
    p.rect(4, 22, 12, 1, pal.rockL);
    p.rect(6, 8, 8, 14, pal.rock);
    p.rect(6, 8, 2, 14, pal.rockL);
    p.rect(12, 8, 2, 14, pal.rockD);
    p.rect(4, 6, 12, 3, pal.rockD);
    p.rect(4, 6, 12, 1, pal.rockL);
    const c = lit ? '#bff3ff' : '#4a4658';
    p.px(10, 12, c);
    p.rect(9, 14, 3, 1, c);
    p.px(10, 16, c);
    p.px(10, 18, c);
    if (lit) {
      p.ell(10, 3, 2.5, 3, '#7ff0ff');
      p.ell(10, 3.5, 1.2, 2, '#ffffff');
    } else p.rect(8, 5, 4, 1, '#2a2832');
  }, '#1c1a24');
}

/** an Omen Stone: a tall leaning standing stone carved with the land's beast-sign; it glows red until touched */
export function omenSprite(biome: number, used: boolean): Sprite {
  return simple(`omen:${biome}:${used ? 1 : 0}`, 22, 42, 11, 40, (p) => {
    const pal = BIOMES[biome]!.pal;
    // rubble at the foot
    p.ell(11, 37, 9, 3, pal.rockD);
    p.rect(3, 35, 3, 2, pal.rock);
    p.rect(16, 36, 3, 2, pal.rock);
    // the stone, narrowing to a broken top and leaning a little
    for (let y = 4; y < 37; y++) {
      const w = 3 + Math.min(4, (y - 4) / 5);
      const cx = 11 + (37 - y) * 0.06;
      p.rect(Math.round(cx - w), y, Math.round(w * 2), 1, pal.rock);
      p.px(Math.round(cx - w), y, pal.rockL);
      p.px(Math.round(cx + w) - 1, y, pal.rockD);
    }
    p.rect(9, 3, 4, 2, pal.rock);
    p.px(12, 2, pal.rockD);
    // moss and cracks
    p.rect(8, 30, 2, 4, pal.leafD);
    p.px(14, 22, pal.rockD);
    p.px(13, 23, pal.rockD);
    // the carved sign: an eye with three claw marks
    const c = used ? '#4a4050' : '#ff3a4a';
    const l = used ? '#5a5060' : '#ffb0b0';
    p.line(8, 14, 11, 12, c);
    p.line(12, 12, 15, 14, c);
    p.line(8, 14, 11, 16, c);
    p.line(12, 16, 15, 14, c);
    p.rect(11, 13, 2, 3, c);
    p.px(11, 13, l);
    for (let i = 0; i < 3; i++) p.line(9 + i * 2, 19, 10 + i * 2, 25, c);
    if (!used) {
      p.px(11, 9, '#ff6a6a');
      p.px(12, 8, '#ff9a9a');
    }
  }, '#1c1a24');
}

/** a mini-boss den: a dark burrow mouth in a mound of the land's earth, gnawed bones at the lip and three claw
 *  gouges over it; the burrow glows faintly in the land's ore colour while its keeper is home (`home`) */
export function denSprite(biome: number, home: boolean): Sprite {
  return simple(`den:${biome}:${home ? 1 : 0}`, 34, 24, 17, 20, (p) => {
    const pal = BIOMES[biome]!.pal;
    // the mound
    p.ell(17, 15, 16, 8, pal.dirtD);
    p.ell(17, 13, 14, 7, pal.dirt);
    p.ell(13, 10, 6, 3, pal.dirtL);
    // the burrow mouth
    p.ell(17, 15, 7, 5, '#120c10');
    p.ell(17, 16, 5, 3.4, home ? tint(pal.ore, -0.6) : '#07040a');
    if (home) {
      p.px(15, 15, pal.oreL);
      p.px(19, 15, pal.oreL);
    }
    // claw gouges above
    for (let i = 0; i < 3; i++) p.line(11 + i * 5, 5, 13 + i * 5, 10, pal.dirtD);
    // bones at the lip
    p.line(5, 20, 11, 18, '#e6dcc0');
    p.ell(5, 20, 1.2, 1.2, '#f3ead6');
    p.line(23, 19, 29, 21, '#e6dcc0');
    p.ell(29, 21, 1.2, 1.2, '#f3ead6');
    p.px(14, 21, '#d7ccb0');
  }, '#1c1a24');
}

export const altarSprite = (biome: number): Sprite =>
  simple(`altar:${biome}`, 32, 18, 16, 12, (p) => {
    const c = BIOMES[biome]!.pal.ore;
    p.ell(16, 9, 14, 7, '#2a2230');
    p.ell(16, 9, 12, 5.5, '#3a3044');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.28;
      p.px(16 + Math.cos(a) * 10, 9 + Math.sin(a) * 4.5, c);
    }
    p.line(10, 9, 22, 9, tint(c, -0.3));
    p.line(16, 6, 16, 12, tint(c, -0.3));
  });

export const hutSprite = (v: number): Sprite =>
  simple(`hut:${v & 3}`, 50, 46, 25, 44, (p) => {
    const roof = [['#c2513f', '#d7634a', '#8f3327', '#e8806a', '#5e1f18'], ['#4f7fa8', '#6a9bc4', '#33597a', '#8fbbe0', '#1f3a52'], ['#8a6a3a', '#a8864a', '#5e4624', '#c4a468', '#3a2a14'], ['#6a8a4a', '#86a85e', '#46602f', '#a6c87e', '#2a3a1c']][v & 3]!;
    const x = 1;
    const y = 2;
    p.rect(x + 4, y + 22, 40, 20, '#f0d9a6');
    for (let i = 0; i < 40; i += 6) p.rect(x + 4 + i, y + 22, 1, 20, '#d4b379');
    p.rect(x + 4, y + 22, 40, 2, '#b98c55');
    p.rect(x + 3, y + 22, 2, 20, '#6b4226');
    p.rect(x + 43, y + 22, 2, 20, '#6b4226');
    p.rect(x + 3, y + 39, 42, 3, '#9a9ca6');
    for (let r = 0; r < 23; r++) {
      const l = Math.round(x + 12 - r * 0.5);
      const w = Math.round(24 + r);
      const band = Math.floor(r / 4);
      for (let c = 0; c < w; c++) {
        let col = band % 2 ? roof[0]! : roof[1]!;
        if (r % 4 === 3) col = roof[2]!;
        else if ((c + band * 3) % 6 === 0) col = roof[2]!;
        else if (r % 4 === 0) col = roof[3]!;
        p.px(l + c, y + r, col);
      }
    }
    p.rect(x, y + 22, 48, 1, roof[4]!);
    p.rect(x + 20, y + 28, 9, 14, '#8a5630');
    p.rect(x + 24, y + 28, 1, 14, '#6e4325');
    p.px(x + 27, y + 35, '#ffd84a');
    for (const wx of [x + 8, x + 33]) {
      p.rect(wx, y + 27, 8, 8, '#4a2f1c');
      p.rect(wx + 1, y + 28, 6, 6, '#ffd772');
      p.rect(wx + 4, y + 28, 1, 6, '#4a2f1c');
      p.rect(wx + 1, y + 31, 6, 1, '#4a2f1c');
    }
    p.rect(x + 32, y + 1, 5, 9, '#8d8f98');
    p.rect(x + 32, y + 1, 5, 1, '#b6b8c2');
  }, '#3a2414');

export const wellSprite = (): Sprite =>
  simple('well', 18, 24, 9, 22, (p) => {
    p.ell(9, 18, 7, 4, '#7c7e88');
    p.ell(9, 17, 6, 3, '#9a9ca6');
    p.ell(9, 17, 4, 2, '#1f3a52');
    p.rect(2, 4, 2, 14, '#6b4226');
    p.rect(14, 4, 2, 14, '#6b4226');
    p.tri(9, 0, 0, 6, 18, 6, '#a8433a');
    p.rect(1, 5, 16, 1, '#7a2c26');
    p.line(9, 6, 9, 13, '#d4c08f');
  }, '#2a1c14');

export const bonesSprite = (v: number): Sprite =>
  simple(`bones:${v & 1}`, 14, 10, 7, 8, (p) => {
    p.line(2, 6, 9, 3, '#e6dcc0');
    p.line(4, 3, 11, 7, '#e6dcc0');
    if (v & 1) {
      p.ell(10, 3, 2, 2, '#f3ead2');
      p.px(9, 3, '#2a1d2e');
      p.px(11, 3, '#2a1d2e');
    }
  });

export const crateSprite = (): Sprite =>
  simple('crate', 14, 14, 7, 13, (p) => {
    p.rect(1, 2, 12, 11, '#b5793f');
    p.rect(1, 2, 12, 1, '#d49a5a');
    p.line(1, 2, 12, 12, '#7a4e2b');
    p.line(12, 2, 1, 12, '#7a4e2b');
    p.rect(1, 7, 12, 1, '#7a4e2b');
  }, '#3a2414');

/** the Soulstone: more cracks as it breaks (0..4); `clean` is the white stone that stands after it shatters */
export function stoneSprite(cracks: number, clean: boolean): Sprite {
  return cached(`stone:${cracks}:${clean ? 1 : 0}`, () => {
    const p = new Pen(52, 48);
    const x = 26;
    const y = 44;
    const [O, D, M, L, H] = clean ? ['#5d6f8a', '#b9c7dc', '#dfe8f4', '#f6faff', '#ffffff'] : ['#150d1f', '#2c213e', '#44345c', '#64507f', '#8b76a8'];
    const bl: [number, number, number, number][] = [[0, -13, 18, 13], [-11, -8, 9, 8], [12, -8, 9, 8], [3, -23, 10, 8], [-6, -19, 8, 7]];
    for (const b of bl) p.ell(x + b[0], y + b[1], b[2] + 1, b[3] + 1, O);
    for (const b of bl) p.ell(x + b[0], y + b[1], b[2], b[3], D);
    for (const b of bl) p.ell(x + b[0] - 1.5, y + b[1] - 2, b[2] - 2, b[3] - 2.5, M);
    p.ell(x - 5, y - 22, 5, 4, L);
    p.ell(x + 4, y - 26, 5, 3, L);
    p.ell(x - 10, y - 12, 4, 3, L);
    p.px(x - 7, y - 24, H);
    p.px(x - 6, y - 24, H);
    p.px(x + 3, y - 28, H);
    p.line(x - 17, y - 4, x - 10, y - 1, D);
    p.line(x + 8, y - 2, x + 18, y - 5, D);
    const cr = (bx: number, by: number, w: number, h: number, lean: number): void => {
      const [a, b, c] = clean ? ['#5d8fb8', '#9fd8f5', '#e6f8ff'] : ['#3a1466', '#a24cf0', '#d7a3ff'];
      p.tri(bx - w - 1, by + 1, bx + w + 1, by + 1, bx + lean, by - h - 1, a);
      p.tri(bx - w, by, bx + w, by, bx + lean, by - h, b);
      p.tri(bx - w, by, bx, by, bx + lean, by - h, c);
      p.px(bx + lean, by - h + 1, '#ffffff');
    };
    cr(x + 12, y - 17, 3, 10, 3);
    cr(x - 13, y - 13, 2.5, 8, -3);
    cr(x + 1, y - 29, 2.5, 7, 0);
    cr(x + 17, y - 6, 2, 5, 2);
    if (clean) {
      p.px(x - 3, y - 14, '#bff3ff');
      p.px(x + 6, y - 9, '#bff3ff');
      p.px(x - 9, y - 6, '#bff3ff');
      return p.sprite(x, y);
    }
    const G = '#c35cff';
    const Cc = '#fbe3ff';
    const segs: number[][] = [[-1, -21, -3, -15], [-3, -15, 2, -11], [2, -11, 0, -5], [0, -5, 4, -1], [-3, -15, -9, -12], [2, -11, 8, -12], [8, -12, 10, -8]];
    const more: number[][] = [[-9, -12, -14, -7], [10, -8, 15, -9], [2, -11, 5, -17], [5, -17, 9, -21], [-1, -21, -6, -25], [0, -5, -6, -3], [-14, -7, -16, -3], [9, -21, 12, -24], [-6, -3, -11, -2], [4, -1, 9, -2], [15, -9, 19, -7], [5, -17, 1, -24]];
    const all = segs.concat(more.slice(0, cracks * 3));
    for (const s of all) {
      p.line(x + s[0]! - 1, y + s[1]!, x + s[2]! - 1, y + s[3]!, G);
      p.line(x + s[0]!, y + s[1]!, x + s[2]!, y + s[3]!, Cc);
    }
    p.line(x - 9, y - 18, x - 6, y - 17, Cc);
    p.px(x - 9, y - 19, G);
    p.line(x + 5, y - 17, x + 8, y - 18, Cc);
    p.px(x + 8, y - 19, G);
    return p.sprite(x, y);
  });
}

// ------------------------------------------------------------------ ground tiles for floors and roofs

export function floorSprite(id: string, v: number): HTMLCanvasElement {
  return cached(`floor:${id}:${v & 3}`, () => {
    const p = new Pen(16, 16);
    if (id === 'floorWood') {
      p.rect(0, 0, 16, 16, '#c9965c');
      for (let y = 0; y < 16; y += 4) {
        p.rect(0, y + 3, 16, 1, '#8f6238');
        p.rect(((y / 4 + v) % 2 ? 5 : 11), y, 1, 3, '#a8763f');
        p.rect(0, y, 16, 1, '#dcae78');
      }
    } else if (id === 'floorStone') {
      p.rect(0, 0, 16, 16, '#a2a6b0');
      for (let y = 0; y < 16; y += 8) for (let x = 0; x < 16; x += 8) {
        const o = (y / 8) % 2 ? 4 : 0;
        p.rect((x + o) % 16, y, 7, 7, hashN(x + v, y) < 0.5 ? '#b4b8c2' : '#9498a2');
        p.rect((x + o) % 16, y, 7, 1, '#c8ccd6');
      }
    } else if (id === 'floorMoon') {
      p.rect(0, 0, 16, 16, '#8fa6d0');
      p.rect(1, 1, 14, 14, '#b9cdf2');
      p.rect(1, 1, 14, 1, '#e6f0ff');
      p.rect(7, 7, 2, 2, '#ffffff');
    } else {
      p.rect(0, 0, 16, 16, '#b9a888');
      for (let i = 0; i < 26; i++) p.px(Math.floor(hashN(i, v, 1) * 16), Math.floor(hashN(i, v, 2) * 16), i % 3 ? '#9a8a6c' : '#d4c4a4');
    }
    return p.sprite(0, 0);
  }).cv;
}

export function roofSprite(v: number): HTMLCanvasElement {
  return cached(`roof:${v & 1}`, () => {
    const p = new Pen(16, 16);
    for (let r = 0; r < 16; r++) {
      const band = Math.floor(r / 4) + (v & 1);
      for (let c = 0; c < 16; c++) {
        let col = band % 2 ? '#c2513f' : '#d7634a';
        if (r % 4 === 3) col = '#8f3327';
        else if ((c + band * 3) % 6 === 0) col = '#a83f31';
        else if (r % 4 === 0) col = '#e8806a';
        p.px(c, r, col);
      }
    }
    return p.sprite(0, 0);
  }).cv;
}

// ------------------------------------------------------------------ buildable pieces

const WOOD = { a: '#b98c55', l: '#e4bf85', d: '#7a5530', o: '#3a2414' };

function wall(p: Pen, face: string, top: string, dark: string, lines: 'plank' | 'brick' | 'plate'): void {
  p.rect(0, 2, 16, 8, top);
  p.rect(0, 2, 16, 1, tint(top, 0.25));
  p.rect(0, 10, 16, 14, face);
  p.rect(0, 10, 16, 1, dark);
  if (lines === 'plank') for (let x = 3; x < 16; x += 4) p.rect(x, 11, 1, 13, dark);
  else if (lines === 'brick') for (let y = 14; y < 24; y += 4) {
    p.rect(0, y, 16, 1, dark);
    for (let x = (y / 4) % 2 ? 3 : 9; x < 16; x += 8) p.rect(x, y - 3, 1, 3, dark);
  } else {
    p.rect(1, 12, 14, 11, tint(face, 0.12));
    for (const [x, y] of [[2, 13], [13, 13], [2, 21], [13, 21]]) p.px(x!, y!, dark);
  }
  p.rect(0, 23, 16, 1, tint(dark, -0.3));
}

const PIECE_DRAW: Record<string, { w: number; h: number; ax: number; ay: number; o?: string; d: (p: Pen) => void }> = {
  wallWood: { w: 16, h: 24, ax: 8, ay: 24, d: (p) => wall(p, WOOD.a, WOOD.l, WOOD.d, 'plank') },
  wallStone: { w: 16, h: 24, ax: 8, ay: 24, d: (p) => wall(p, '#9a9ca6', '#b6b8c2', '#6f717c', 'brick') },
  wallIron: { w: 16, h: 24, ax: 8, ay: 24, d: (p) => wall(p, '#7e8494', '#a6acbc', '#565c6c', 'plate') },
  wallVoid: { w: 16, h: 24, ax: 8, ay: 24, d: (p) => {
    wall(p, '#3d2a5a', '#5a3f84', '#241838', 'plate');
    p.px(8, 17, '#e6a6ff');
    p.rect(7, 18, 3, 1, '#c35cff');
  } },
  doorWood: { w: 16, h: 24, ax: 8, ay: 24, d: (p) => {
    p.rect(0, 2, 16, 4, WOOD.l);
    p.rect(0, 6, 3, 18, WOOD.d);
    p.rect(13, 6, 3, 18, WOOD.d);
    p.rect(3, 8, 10, 16, '#8a5630');
    p.rect(3, 8, 10, 1, '#a66c3f');
    p.rect(7, 8, 1, 16, '#6e4325');
    p.px(11, 16, '#ffd84a');
  } },
  gate: { w: 16, h: 24, ax: 8, ay: 24, d: (p) => {
    p.rect(0, 2, 16, 4, '#a6acbc');
    p.rect(0, 6, 3, 18, '#565c6c');
    p.rect(13, 6, 3, 18, '#565c6c');
    for (let x = 4; x < 13; x += 3) p.rect(x, 7, 1, 17, '#7e8494');
    p.rect(3, 12, 10, 1, '#7e8494');
    p.rect(3, 19, 10, 1, '#7e8494');
  } },
  fence: { w: 16, h: 12, ax: 8, ay: 12, d: (p) => {
    for (const x of [1, 7, 13]) {
      p.rect(x, 2, 2, 10, WOOD.a);
      p.px(x, 2, WOOD.l);
    }
    p.rect(0, 5, 16, 1, WOOD.l);
    p.rect(0, 8, 16, 1, WOOD.d);
  } },
  bench: { w: 18, h: 16, ax: 9, ay: 15, o: WOOD.o, d: (p) => {
    p.rect(1, 6, 16, 4, '#d9a865');
    p.rect(1, 6, 16, 1, '#f0c98a');
    p.rect(2, 10, 2, 5, '#6b4226');
    p.rect(14, 10, 2, 5, '#6b4226');
    p.rect(4, 12, 10, 1, '#6b4226');
    p.rect(4, 3, 1, 3, '#7a4e2b');
    p.rect(3, 2, 3, 2, '#b6b8c2');
    p.line(9, 4, 14, 4, '#cfd3da');
    p.px(15, 4, '#7a4e2b');
    p.px(11, 5, '#ff6f61');
  } },
  forge: { w: 20, h: 26, ax: 10, ay: 25, o: '#2a2230', d: (p) => {
    p.rect(2, 10, 16, 15, '#7c7e88');
    p.rect(2, 10, 16, 1, '#b6b8c2');
    for (let y = 14; y < 25; y += 4) p.rect(2, y, 16, 1, '#5b5d68');
    p.rect(6, 15, 8, 8, '#1c1210');
    p.ell(10, 20, 3, 3, '#ff7a1a');
    p.ell(10, 21, 2, 2, '#ffd26a');
    p.rect(7, 1, 6, 10, '#6b6d78');
    p.rect(7, 1, 6, 1, '#9a9ca6');
  } },
  pot: { w: 18, h: 20, ax: 9, ay: 19, o: '#1c1a24', d: (p) => {
    p.ell(9, 12, 7, 6, '#3a3c48');
    p.ell(8, 11, 5, 4, '#565866');
    p.ell(9, 7, 6, 2.5, '#2a2c36');
    p.ell(9, 7, 5, 1.8, '#63d06a');
    p.px(7, 6, '#b4f59a');
    p.px(11, 4, '#b4f59a');
    p.px(8, 2, '#9bffb0');
    p.rect(3, 17, 2, 2, '#2a2c36');
    p.rect(13, 17, 2, 2, '#2a2c36');
  } },
  anvil: { w: 20, h: 18, ax: 10, ay: 17, o: '#1a1024', d: (p) => {
    p.rect(3, 4, 14, 4, '#6a4c96');
    p.rect(3, 4, 14, 1, '#a88ad6');
    p.tri(17, 4, 20, 5, 17, 8, '#6a4c96');
    p.rect(7, 8, 6, 4, '#4a3270');
    p.rect(4, 12, 12, 4, '#5a4084');
    p.rect(4, 12, 12, 1, '#8a6cc0');
    p.px(9, 5, '#fbe3ff');
    p.px(11, 6, '#e6a6ff');
  } },
  campfire: { w: 18, h: 18, ax: 9, ay: 14, d: (p) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.28;
      p.rect(9 + Math.cos(a) * 6 - 1, 12 + Math.sin(a) * 2.6 - 1, 2, 2, i % 2 ? '#9a9ca6' : '#7c7e88');
    }
    p.line(5, 12, 13, 10, '#5a3a20');
    p.line(5, 10, 13, 12, '#7a4e2b');
  } },
  torch: { w: 8, h: 20, ax: 4, ay: 19, d: (p) => {
    p.rect(3, 7, 2, 12, '#6b4226');
    p.rect(2, 5, 4, 2, '#3d2414');
  } },
  lamp: { w: 10, h: 24, ax: 5, ay: 23, o: '#1c1a24', d: (p) => {
    p.rect(4, 9, 2, 14, '#565c6c');
    p.rect(2, 21, 6, 2, '#565c6c');
    p.rect(2, 2, 6, 7, '#7e8494');
    p.rect(3, 3, 4, 5, '#e6a6ff');
    p.rect(4, 4, 2, 3, '#ffffff');
  } },
  bed: { w: 16, h: 22, ax: 8, ay: 21, o: WOOD.o, d: (p) => {
    p.rect(1, 2, 14, 19, WOOD.a);
    p.rect(2, 3, 12, 5, '#f6f0e0');
    p.rect(3, 4, 10, 3, '#ffffff');
    p.rect(2, 8, 12, 12, '#c2513f');
    p.rect(2, 8, 12, 2, '#e8806a');
    p.rect(2, 14, 12, 1, '#8f3327');
  } },
  chest: { w: 14, h: 14, ax: 7, ay: 13, o: WOOD.o, d: (p) => {
    p.rect(1, 2, 12, 11, '#96602f');
    p.rect(1, 2, 12, 4, '#b5793f');
    p.rect(1, 2, 12, 1, '#d49a5a');
    p.rect(1, 7, 12, 1, '#c9ccd6');
    p.rect(6, 6, 2, 3, '#c9ccd6');
  } },
  tele: { w: 24, h: 26, ax: 12, ay: 21, d: (p) => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.28;
      const sx = 12 + Math.cos(a) * 10;
      const sy = 20 + Math.sin(a) * 4;
      p.rect(sx - 1, sy - 1, 3, 2, i % 2 ? '#77758a' : '#5a586c');
      p.px(sx, sy - 1, '#a7a5bd');
    }
    p.ell(12, 20, 7, 2.6, '#16324a');
    p.ell(12, 20, 5, 1.8, '#2f8fb8');
    p.ell(12, 19.5, 2.5, 1, '#b7f3ff');
    p.rect(1, 3, 3, 16, '#5a586c');
    p.rect(20, 3, 3, 16, '#5a586c');
    p.rect(1, 3, 1, 16, '#8f8da6');
    p.rect(20, 3, 1, 16, '#8f8da6');
    for (const [x, y] of [[2, 8], [2, 13], [21, 6], [21, 15]]) p.px(x!, y!, '#7ff0ff');
  } },
  ward: { w: 12, h: 28, ax: 6, ay: 27, o: '#1c2a20', d: (p) => {
    p.rect(3, 6, 6, 21, '#6b5a3a');
    p.rect(3, 6, 2, 21, '#8a7448');
    p.rect(2, 2, 8, 6, '#8a7448');
    p.px(4, 4, '#7fffc8');
    p.px(7, 4, '#7fffc8');
    p.rect(4, 6, 4, 1, '#3a2e1c');
    p.rect(1, 12, 10, 2, '#5b4a30');
    p.px(4, 16, '#7fffc8');
    p.px(7, 19, '#7fffc8');
    p.px(5, 22, '#7fffc8');
  } },
  planter: { w: 16, h: 14, ax: 8, ay: 13, o: WOOD.o, d: (p) => {
    p.rect(1, 6, 14, 7, WOOD.a);
    p.rect(1, 6, 14, 1, WOOD.l);
    p.rect(2, 5, 12, 2, '#5e4630');
    for (const x of [4, 8, 12]) {
      p.px(x, 4, '#3f8f45');
      p.px(x - 1, 3, '#5fb35a');
      p.px(x + 1, 3, '#5fb35a');
      p.px(x, 2, '#7fcf5e');
    }
  } },
  rift: { w: 34, h: 40, ax: 17, ay: 37, d: (p) => {
    p.ell(17, 36, 14, 3, '#2a2c3a');
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI + (i / 20) * Math.PI;
      const x = 17 + Math.cos(a) * 13;
      const y = 22 + Math.sin(a) * 18;
      p.rect(x - 2, y - 2, 4, 4, i % 2 ? '#77758a' : '#5a586c');
    }
    p.rect(2, 20, 4, 16, '#5a586c');
    p.rect(28, 20, 4, 16, '#5a586c');
    p.ell(17, 22, 9, 13, '#0d1a3a');
    p.ell(17, 22, 7, 11, '#1f4a8a');
    p.ell(16, 21, 4.5, 8, '#4f9ae0');
    p.ell(16, 20, 2, 4, '#bfe9ff');
    p.px(12, 14, '#ffffff');
    p.px(21, 26, '#ffffff');
  } },
  cannon: { w: 34, h: 30, ax: 17, ay: 28, o: '#1a1024', d: (p) => {
    p.rect(6, 20, 22, 6, '#4a3270');
    p.rect(6, 20, 22, 1, '#8a6cc0');
    p.ell(9, 26, 3, 3, '#2a2040');
    p.ell(25, 26, 3, 3, '#2a2040');
    p.tri(8, 20, 30, 2, 34, 8, '#6a4c96');
    p.tri(8, 20, 18, 20, 32, 6, '#5a4084');
    p.ell(31, 5, 3, 3, '#e6a6ff');
    p.ell(31, 5, 1.5, 1.5, '#ffffff');
    p.ell(11, 18, 5, 4, '#7a5ca6');
    p.px(11, 17, '#fbe3ff');
  } },
  table: { w: 18, h: 14, ax: 9, ay: 13, o: WOOD.o, d: (p) => {
    p.rect(1, 3, 16, 5, '#d9a865');
    p.rect(1, 3, 16, 1, '#f0c98a');
    p.rect(2, 8, 2, 5, WOOD.d);
    p.rect(14, 8, 2, 5, WOOD.d);
    p.ell(6, 4, 2, 1, '#c2513f');
    p.rect(10, 2, 2, 3, '#f6f0e0');
  } },
  chair: { w: 10, h: 16, ax: 5, ay: 15, o: WOOD.o, d: (p) => {
    p.rect(2, 2, 6, 7, WOOD.a);
    p.rect(2, 2, 6, 1, WOOD.l);
    p.rect(2, 9, 6, 2, '#d9a865');
    p.rect(2, 11, 1, 4, WOOD.d);
    p.rect(7, 11, 1, 4, WOOD.d);
  } },
  rug: { w: 16, h: 12, ax: 8, ay: 12, d: (p) => {
    p.ell(8, 6, 7, 5, '#a8433a');
    p.ell(8, 6, 5.5, 3.6, '#d7634a');
    p.ell(8, 6, 3, 2, '#f0c98a');
  } },
  banner: { w: 10, h: 26, ax: 5, ay: 25, o: '#2a1c14', d: (p) => {
    p.rect(4, 1, 1, 24, '#6b4226');
    p.rect(5, 2, 4, 12, '#6a4c96');
    p.tri(5, 14, 9, 14, 7, 17, '#6a4c96');
    p.px(7, 7, '#e6a6ff');
    p.rect(6, 6, 3, 1, '#c35cff');
  } },
  shelf: { w: 16, h: 24, ax: 8, ay: 23, o: WOOD.o, d: (p) => {
    p.rect(1, 2, 14, 21, WOOD.d);
    for (const y of [4, 10, 16]) {
      p.rect(2, y, 12, 5, '#3a2414');
      for (let x = 2; x < 13; x += 2) p.rect(x, y + 1, 2, 4, ['#c2513f', '#4f7fa8', '#6a8a4a', '#d9a865', '#6a4c96'][(x + y) % 5]!);
    }
  } },
  flowers: { w: 10, h: 14, ax: 5, ay: 13, o: '#3a2414', d: (p) => {
    p.rect(2, 8, 6, 5, '#b5653f');
    p.rect(1, 7, 8, 2, '#d7804f');
    p.rect(4, 4, 1, 3, '#3f8f45');
    p.px(4, 3, '#ff9ac1');
    p.px(3, 2, '#ffd84a');
    p.px(6, 3, '#b79bff');
    p.px(6, 5, '#3f8f45');
  } },
  well: { w: 18, h: 24, ax: 9, ay: 22, d: (p) => p.c.drawImage(wellSprite().cv, 0, 0) },
  statue: { w: 14, h: 28, ax: 7, ay: 27, o: '#2a2832', d: (p) => {
    p.rect(2, 22, 10, 5, '#7c7e88');
    p.rect(2, 22, 10, 1, '#b6b8c2');
    p.rect(4, 10, 6, 12, '#9a9ca6');
    p.rect(4, 10, 2, 12, '#b6b8c2');
    p.ell(7, 7, 3, 3, '#9a9ca6');
    p.tri(7, 13, 5, 18, 9, 18, '#a24cf0');
    p.px(7, 15, '#fbe3ff');
  } },
  maptable: { w: 18, h: 16, ax: 9, ay: 15, o: WOOD.o, d: (p) => {
    // a table with a chart spread on it, a candle and an inkpot
    p.rect(1, 7, 16, 3, '#b8854f');
    p.rect(1, 7, 16, 1, '#d9a865');
    p.rect(2, 10, 2, 5, '#6b4226');
    p.rect(14, 10, 2, 5, '#6b4226');
    p.rect(4, 12, 10, 1, '#6b4226');
    p.rect(3, 3, 11, 5, '#efdcae');
    p.rect(3, 3, 11, 1, '#fff1cc');
    p.rect(4, 5, 3, 2, '#7fbf6a');
    p.rect(8, 4, 2, 3, '#6aa0d8');
    p.rect(11, 5, 2, 1, '#7fbf6a');
    p.line(5, 4, 12, 6, '#a2462e');
    p.px(12, 6, '#d23a2a');
    p.rect(15, 4, 1, 3, '#f4e6c8');
    p.px(15, 3, '#ffd84a');
    p.rect(1, 5, 2, 2, '#2c2440');
  } },
  mirror: { w: 14, h: 24, ax: 7, ay: 23, o: WOOD.o, d: (p) => {
    p.rect(2, 20, 10, 3, WOOD.a);
    p.rect(2, 20, 10, 1, WOOD.l);
    p.ell(7, 10, 5.5, 8.6, WOOD.d);
    p.ell(7, 10, 4.3, 7.4, '#a9c6dc');
    p.ell(7.6, 11.4, 3.2, 5.4, '#8fb0ca');
    p.line(4, 7, 7, 3, '#f4fbff');
    p.px(5, 9, '#f4fbff');
    p.px(9, 15, '#d8ecfa');
    p.px(7, 1, '#ffd84a');
  } },
  toybox: { w: 14, h: 14, ax: 7, ay: 13, o: WOOD.o, d: (p) => {
    p.rect(1, 5, 12, 8, '#4f7fa8');
    p.rect(1, 5, 12, 1, '#8fbbe0');
    p.ell(4, 4, 2, 2, '#c98a4a');
    p.px(3, 3, '#2a1d2e');
    p.px(5, 3, '#2a1d2e');
    p.rect(8, 2, 3, 3, '#ffd84a');
    p.px(9, 7, '#ffffff');
    p.rect(8, 8, 3, 1, '#ffffff');
  } },
  trophy: { w: 14, h: 22, ax: 7, ay: 21, o: WOOD.o, d: (p) => {
    p.rect(3, 12, 8, 9, WOOD.a);
    p.rect(3, 12, 8, 1, WOOD.l);
    p.tri(3, 4, 11, 4, 7, 11, '#ffd84a');
    p.rect(6, 10, 2, 2, '#a37a14');
    p.px(5, 5, '#fff6c8');
  } },
  scarecrow: { w: 18, h: 28, ax: 9, ay: 27, o: '#2a1c14', d: (p) => {
    p.rect(8, 6, 2, 21, '#6b4226');
    p.rect(1, 11, 16, 2, '#6b4226');
    p.rect(5, 10, 8, 9, '#8a5a3a');
    p.ell(9, 5, 3.5, 3.5, '#e6d08f');
    p.px(8, 5, '#2a1d2e');
    p.px(10, 5, '#2a1d2e');
    p.tri(9, -1, 4, 3, 14, 3, '#5a4630');
  } },
  bell: { w: 16, h: 28, ax: 8, ay: 27, o: '#1c1a24', d: (p) => {
    p.rect(2, 4, 2, 23, '#4a3a2c');
    p.rect(12, 4, 2, 23, '#4a3a2c');
    p.rect(1, 3, 14, 2, '#5e4a38');
    p.ell(8, 12, 4, 5, '#b9c7e6');
    p.rect(4, 14, 8, 3, '#b9c7e6');
    p.rect(3, 17, 10, 1, '#8fa0c4');
    p.px(6, 10, '#ffffff');
  } },
};

// storage chests of each land: bigger, in that land's wood, banded with its metal
for (let t = 1; t < 6; t++) {
  const pal = BIOMES[t]!.pal;
  const band = TIER_COL[t]!;
  const w = 14 + t;
  const hh = 13 + Math.ceil(t / 2);
  PIECE_DRAW[`chest${t}`] = { w: w + 2, h: hh + 2, ax: (w + 2) >> 1, ay: hh + 1, o: '#2a1a10', d: (p) => {
    p.rect(1, 2, w, hh - 1, pal.trunk);
    p.rect(1, 2, w, 4, tint(pal.trunk, 0.18));
    p.rect(1, 2, w, 1, tint(pal.trunk, 0.4));
    p.rect(1, hh - 1, w, 1, pal.trunkD);
    // metal bands and corners
    p.rect(1, 7, w, 1, band);
    p.rect(3, 2, 1, hh - 1, band);
    p.rect(w - 2, 2, 1, hh - 1, band);
    p.rect((w >> 1), 6, 3, 4, band);
    p.px((w >> 1) + 1, 8, '#1a1010');
    if (t >= 3) p.rect(1, hh - 3, w, 1, band);
  } };
}

// ------------------------------------------------------------------ walls that join up

/** wall looks: face, top, dark, the face's pattern */
const WALL_LOOK: Record<string, [string, string, string, 'plank' | 'brick' | 'plate']> = {
  wallWood: [WOOD.a, WOOD.l, WOOD.d, 'plank'],
  wallStone: ['#9a9ca6', '#b6b8c2', '#6f717c', 'brick'],
  wallIron: ['#7e8494', '#a6acbc', '#565c6c', 'plate'],
  wallVoid: ['#3d2a5a', '#5a3f84', '#241838', 'plate'],
};
/** which neighbours a wall joins: north 1, east 2, south 4, west 8 (walls and doors) */
export const WALL_N = 1, WALL_E = 2, WALL_S = 4, WALL_W = 8;

/** a wall drawn for the walls around it, so runs read as one wall: a horizontal run shows its face, a vertical run its
 *  top as a narrow strip, and corners, T joins and crossings each get a post of their own */
export function wallSprite(id: string, mask: number): Sprite {
  return cached(`wall:${id}:${mask}`, () => {
    const look = WALL_LOOK[id];
    if (!look) return pieceSprite(id);
    const [face, top, dark, lines] = look;
    const N = !!(mask & WALL_N), E = !!(mask & WALL_E), S = !!(mask & WALL_S), Wd = !!(mask & WALL_W);
    const vert = N || S;
    const p = new Pen(16, 24);
    const edge = tint(dark, -0.3);
    // the top: a post in the middle (running on up / down to the walls north and south), arms east and west
    const c0 = vert ? 4 : 0, c1 = vert ? 11 : 15;
    const wArm = Wd || !vert, eArm = E || !vert;
    const capTop = N ? 0 : 2;
    const capBot = S ? 23 : 9;
    p.rect(c0, capTop, c1 - c0 + 1, capBot - capTop + 1, top);
    if (wArm) p.rect(0, 2, c0, 8, top);
    if (eArm) p.rect(c1 + 1, 2, 15 - c1, 8, top);
    // a light lip along every top edge that faces north, a dark one along the sides of the vertical strip
    const lip = tint(top, 0.25);
    if (!N) p.rect(c0, 2, c1 - c0 + 1, 1, lip);
    if (wArm) p.rect(0, 2, c0, 1, lip);
    if (eArm) p.rect(c1 + 1, 2, 15 - c1, 1, lip);
    if (vert) {
      p.rect(c0, wArm ? 10 : capTop, 1, capBot - (wArm ? 10 : capTop) + 1, edge);
      p.rect(c1, eArm ? 10 : capTop, 1, capBot - (eArm ? 10 : capTop) + 1, edge);
      if (wArm && !Wd) p.rect(0, 2, 1, 8, edge);
      if (eArm && !E) p.rect(15, 2, 1, 8, edge);
      if (!wArm && N && capTop === 0) p.rect(c0, 0, 1, 2, edge);
      if (!eArm && N && capTop === 0) p.rect(c1, 0, 1, 2, edge);
      // planks across a timber wall's top
      if (lines === 'plank') for (let y = capTop + 3; y <= capBot; y += 4) p.rect(c0 + 1, y, c1 - c0 - 1, 1, tint(top, -0.12));
    } else {
      if (!Wd) p.rect(0, 2, 1, 8, edge);
      if (!E) p.rect(15, 2, 1, 8, edge);
    }
    // the face under every part of the top that ends here (not under a strip running on south)
    const faceCols: [number, number][] = [];
    if (wArm && c0 > 0) faceCols.push([0, c0 - 1]);
    if (!S) faceCols.push([c0, c1]);
    if (eArm && c1 < 15) faceCols.push([c1 + 1, 15]);
    for (const [a, b] of faceCols) {
      p.rect(a, 10, b - a + 1, 14, face);
      p.rect(a, 10, b - a + 1, 1, dark);
      for (let x = a; x <= b; x++) {
        if (lines === 'plank' && x % 4 === 3) p.rect(x, 11, 1, 13, dark);
        else if (lines === 'brick') for (let y = 14; y < 24; y += 4) {
          p.px(x, y, dark);
          if (x === ((y / 4) % 2 ? 3 : 9) || x === ((y / 4) % 2 ? 11 : 1)) p.rect(x, y - 3, 1, 3, dark);
        } else if (lines === 'plate' && x > a && x < b) p.rect(x, 12, 1, 11, tint(face, 0.12));
      }
      p.rect(a, 23, b - a + 1, 1, edge);
      if (a === 0 && !Wd) p.rect(0, 10, 1, 14, edge);
      if (b === 15 && !E) p.rect(15, 10, 1, 14, edge);
      // where a face meets the vertical strip, a shadowed seam
      if (vert && a > c1) p.rect(a, 10, 1, 14, edge);
      if (vert && b < c0) p.rect(b, 10, 1, 14, edge);
    }
    if (id === 'wallVoid' && !S) {
      p.px(8, 17, '#e6a6ff');
      p.rect(7, 18, 3, 1, '#c35cff');
    }
    // joins: a corner gets a post, a T a post with two studs, a crossing a post with a cross
    const arms = +N + +E + +S + +Wd;
    const turns = vert && (E || Wd);
    if (turns) {
      const py = 3;
      p.rect(5, py, 6, 6, tint(top, 0.18));
      p.rect(5, py, 6, 1, tint(top, 0.4));
      p.rect(5, py + 5, 6, 1, dark);
      p.rect(5, py, 1, 6, dark);
      p.rect(10, py, 1, 6, dark);
      if (arms === 3) {
        p.px(7, py + 2, dark);
        p.px(8, py + 3, dark);
      } else if (arms === 4) {
        p.rect(7, py + 1, 2, 4, dark);
        p.rect(6, py + 2, 4, 2, dark);
      }
    }
    return p.sprite(8, 24);
  });
}

/** a door or gate in a wall running north-south: seen side-on, a narrow strip with its frame */
export function sideDoorSprite(id: string): Sprite {
  return cached(`sidedoor:${id}`, () => {
    const p = new Pen(16, 24);
    const gate = id === 'gate';
    const frame = gate ? '#565c6c' : WOOD.d;
    const leaf = gate ? '#7e8494' : '#8a5630';
    p.rect(4, 0, 8, 3, frame);
    p.rect(4, 21, 8, 3, frame);
    p.rect(5, 3, 6, 18, leaf);
    if (gate) for (let y = 5; y < 21; y += 3) p.rect(5, y, 6, 1, '#a6acbc');
    else {
      p.rect(5, 3, 1, 18, '#a66c3f');
      p.rect(8, 3, 1, 18, '#6e4325');
      p.px(10, 12, '#ffd84a');
    }
    p.rect(4, 3, 1, 18, frame);
    p.rect(11, 3, 1, 18, frame);
    return p.sprite(8, 24);
  });
}

export function pieceSprite(id: string): Sprite {
  return cached(`piece:${id}`, () => {
    const d = PIECE_DRAW[id];
    if (!d) {
      const p = new Pen(16, 16);
      p.rect(2, 2, 12, 12, '#ff00ff');
      return p.sprite(8, 16);
    }
    const p = new Pen(d.w, d.h);
    d.d(p);
    if (d.o) p.outline(d.o);
    return p.sprite(d.ax, d.ay);
  });
}

/** flames flicker: three frames */
export function flameSprite(frame: number, big: boolean): Sprite {
  return cached(`flame:${frame % 3}:${big ? 1 : 0}`, () => {
    const p = new Pen(12, 14);
    const f = frame % 3;
    const s = big ? 1 : 0.6;
    p.ell(6, 9 - f * 0.5, 3 * s + (f === 1 ? 0.5 : 0), 5 * s, '#ff7a1a');
    p.ell(6, 10 - f * 0.3, 2 * s, 3.5 * s, '#ffc23a');
    p.ell(6, 11, 1 * s, 2 * s, '#fff3b0');
    p.px(6 - 2 + f, 9 - 6 * s, '#ff7a1a');
    p.px(6 + 1 - f, 9 - 7 * s, '#ffc23a');
    return p.sprite(6, 13);
  });
}

export const shadowColor = (biome: number): string => mix(BIOMES[Math.min(5, biome)]!.pal.gd, '#000000', 0.55);
