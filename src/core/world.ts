// The procedural world. Everything here is a pure function of the universe's seed: land, water, trees, rocks, ore,
// and the points of interest (lairs, shrines, villages, camps, ruins, graveyards). The saved world only holds what
// players changed (harvested nodes, floors, pieces, opened chests).
import { B } from '../data/balance';
import { BIOMES } from '../data/biomes';
import type { WorldState } from './types';

export const W = B.world.size;
export const C = W / 2;
export const CH = 32;

/** object kinds on a tile */
export const O = {
  none: 0, tree: 1, rock: 2, ore: 3, bush: 4, ruin: 5, chest: 6, note: 7, grave: 8, swing: 9, shrine: 10, altar: 11, spirit: 12, hut: 13, block: 14, well: 15, bones: 16, crate: 17, omen: 18, den: 19,
} as const;
/** kinds that stop movement */
const SOLID = new Set<number>([O.tree, O.rock, O.ore, O.ruin, O.chest, O.grave, O.swing, O.shrine, O.hut, O.block, O.well, O.crate, O.omen]);
/** kinds players can harvest */
export const NODE = new Set<number>([O.tree, O.rock, O.ore, O.bush]);

/** where guests' Soulstones stand in an own-camps world: a ring of sites a short walk from the host's stone (taken in
 *  order, so camps sit side by side). Every world has a clearing at each, whatever kind of world it is. */
export const CAMP_SITES: readonly [number, number][] = Array.from({ length: 6 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 3 + Math.PI / 6;
  return [C + Math.round(Math.cos(a) * B.world.campRing), C + Math.round(Math.sin(a) * B.world.campRing)] as [number, number];
});
const nearSite = (x: number, y: number, r: number): boolean => CAMP_SITES.some(([sx, sy]) => Math.abs(x - sx) <= r && Math.abs(y - sy) <= r && Math.hypot(x - sx, y - sy) <= r);

export const key = (x: number, y: number): string => String(y * W + x);
export const unkey = (k: string): [number, number] => {
  const n = Number(k);
  return [n % W, Math.floor(n / W)];
};

export function hash2(seed: number, x: number, y: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
const sm = (t: number): number => t * t * (3 - 2 * t);
export function vnoise(seed: number, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = sm(x - xi);
  const fy = sm(y - yi);
  const a = hash2(seed, xi, yi);
  const b = hash2(seed, xi + 1, yi);
  const c = hash2(seed, xi, yi + 1);
  const d = hash2(seed, xi + 1, yi + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** distance from the Soulstone after the borders are bent by noise */
export function ringDist(seed: number, x: number, y: number): number {
  const d = Math.hypot(x - C, y - C);
  return d + (vnoise(seed + 11, x / 90, y / 90) - 0.5) * 70 + (vnoise(seed + 12, x / 26, y / 26) - 0.5) * 16;
}

/** 0..5: which land; 6: the void beyond the world */
export function biomeAt(seed: number, x: number, y: number): number {
  const d = ringDist(seed, x, y);
  const r = B.world.rings;
  for (let i = 0; i < r.length; i++) if (d < r[i]!) return i;
  return 6;
}

export function waterAt(seed: number, x: number, y: number, biome: number): boolean {
  if (biome >= 6) return true;
  const dc = Math.hypot(x - C, y - C);
  if (dc < 34) return false;
  const n = vnoise(seed + 3, x / 44, y / 44) * 0.7 + vnoise(seed + 4, x / 15, y / 15) * 0.3;
  const fade = Math.min(1, (dc - 34) / 20);
  return n * fade > BIOMES[biome]!.water;
}

export interface Poi {
  key: string;
  t: 'lair' | 'shrine' | 'village' | 'camp' | 'ruin' | 'graves' | 'grove' | 'vein' | 'omen' | 'den';
  x: number;
  y: number;
  b: number;
  /** village index (they are taken in this order) */
  i?: number;
}

interface Chunk {
  ground: Uint8Array; // 0 land, 1 liquid, 2 shore
  biome: Uint8Array;
  obj: Uint8Array;
  vr: Uint8Array;
}

let cacheSeed = -1;
let chunks = new Map<number, Chunk>();
let fixed: Poi[] = [];
let cellCache = new Map<number, Poi[]>();

function useSeed(seed: number): void {
  if (seed === cacheSeed) return;
  cacheSeed = seed;
  chunks = new Map();
  cellCache = new Map();
  fixed = makeFixed(seed);
}

/** nearest dry tile to a point (so nothing important is placed in a lake) */
function dry(seed: number, x: number, y: number): [number, number] {
  for (let r = 0; r < 40; r += 2)
    for (let a = 0; a < 8; a++) {
      const px = Math.round(x + Math.cos(a * 0.785) * r);
      const py = Math.round(y + Math.sin(a * 0.785) * r);
      let ok = true;
      for (let dy = -3; dy <= 3 && ok; dy += 3) for (let dx = -3; dx <= 3 && ok; dx += 3) if (waterAt(seed, px + dx, py + dy, biomeAt(seed, px + dx, py + dy))) ok = false;
      if (ok) return [px, py];
    }
  return [Math.round(x), Math.round(y)];
}

function makeFixed(seed: number): Poi[] {
  const out: Poi[] = [];
  const rings = [0, ...B.world.rings];
  let vi = 0;
  for (let b = 0; b < 6; b++) {
    const r0 = rings[b]!;
    const r1 = rings[b + 1]!;
    const th = hash2(seed + 21, b, 7) * Math.PI * 2;
    const at = (frac: number, off: number): [number, number] => dry(seed, C + Math.cos(th + off) * (r0 + (r1 - r0) * frac), C + Math.sin(th + off) * (r0 + (r1 - r0) * frac));
    const [lx, ly] = at(b === 0 ? 0.72 : 0.6, 0);
    out.push({ key: `lair${b}`, t: 'lair', x: lx, y: ly, b });
    const [sx, sy] = at(0.4, 2.3);
    out.push({ key: `shrine${b}`, t: 'shrine', x: sx, y: sy, b });
    // two Omen Stones: touching one shows where this land's boss sleeps
    for (const [i, off] of [[0, 1.15], [1, 3.1]] as const) {
      const [ox, oy] = at(0.5, off);
      out.push({ key: `omen${b}_${i}`, t: 'omen', x: ox, y: oy, b });
    }
    // three or four mini-boss dens (the first close to the land's inner edge)
    const dens: [number, number][] = [[0.3, 0.6], [0.55, 1.7], [0.45, 2.75]];
    if (hash2(seed + 23, b, 9) < 0.5) dens.push([0.65, 4.9]);
    dens.forEach(([frac, off], i) => {
      const [dx, dy] = at(frac, off);
      out.push({ key: `den${b}_${i}`, t: 'den', x: dx, y: dy, b });
    });
    const offs = b === 0 ? [3.9, 5.2] : [4.4];
    for (const o of offs) {
      const [vx, vy] = at(b === 0 ? 0.5 : 0.35, o);
      out.push({ key: `village${vi}`, t: 'village', x: vx, y: vy, b, i: vi });
      vi++;
    }
  }
  return out;
}

const CELL = B.world.cell;
function cellPois(seed: number, cx: number, cy: number): Poi[] {
  const ck = cy * 4096 + cx;
  let list = cellCache.get(ck);
  if (list) return list;
  list = [];
  const h = hash2(seed + 31, cx, cy);
  const x0 = Math.floor(cx * CELL + 8 + hash2(seed + 32, cx, cy) * (CELL - 16));
  const y0 = Math.floor(cy * CELL + 8 + hash2(seed + 33, cx, cy) * (CELL - 16));
  const b = biomeAt(seed, x0, y0);
  if (b < 6 && Math.hypot(x0 - C, y0 - C) > 46 && h > 0.3) {
    const t: Poi['t'] = h < 0.52 ? 'camp' : h < 0.68 ? 'ruin' : h < 0.8 ? 'graves' : h < 0.91 ? 'grove' : 'vein';
    const [x, y] = dry(seed, x0, y0);
    let clash = false;
    for (const f of fixed) if (Math.hypot(f.x - x, f.y - y) < 22) clash = true;
    if (!clash && biomeAt(seed, x, y) < 6) list.push({ key: `${t}:${cx}:${cy}`, t, x, y, b: biomeAt(seed, x, y) });
  }
  if (cellCache.size > 4000) cellCache.clear();
  cellCache.set(ck, list);
  return list;
}

/** every point of interest within r tiles of a point */
export function poisNear(seed: number, x: number, y: number, r: number): Poi[] {
  useSeed(seed);
  const out: Poi[] = [];
  for (const f of fixed) if (Math.abs(f.x - x) <= r && Math.abs(f.y - y) <= r) out.push(f);
  const c0 = Math.floor((x - r) / CELL);
  const c1 = Math.floor((x + r) / CELL);
  const d0 = Math.floor((y - r) / CELL);
  const d1 = Math.floor((y + r) / CELL);
  for (let cy = d0; cy <= d1; cy++) for (let cx = c0; cx <= c1; cx++) for (const p of cellPois(seed, cx, cy)) if (Math.abs(p.x - x) <= r && Math.abs(p.y - y) <= r) out.push(p);
  return out;
}
/** the mini-boss dens (three or four per land), for the map */
export function denPois(seed: number): Poi[] {
  return fixedPois(seed).filter((p) => p.t === 'den');
}
/** the Omen Stones (two per land), for the map */
export function omenPois(seed: number): Poi[] {
  return fixedPois(seed).filter((p) => p.t === 'omen');
}
export function fixedPois(seed: number): Poi[] {
  useSeed(seed);
  return fixed;
}
export function poiByKey(seed: number, k: string): Poi | null {
  useSeed(seed);
  for (const f of fixed) if (f.key === k) return f;
  const m = /^(\w+):(-?\d+):(-?\d+)$/.exec(k);
  if (!m) return null;
  return cellPois(seed, Number(m[2]), Number(m[3])).find((p) => p.key === k) ?? null;
}

function stamp(seed: number, ch: Chunk, cx: number, cy: number, p: Poi): void {
  const X0 = cx * CH;
  const Y0 = cy * CH;
  const set = (x: number, y: number, o: number, v = 0): void => {
    const lx = x - X0;
    const ly = y - Y0;
    if (lx < 0 || ly < 0 || lx >= CH || ly >= CH) return;
    const i = ly * CH + lx;
    if (ch.ground[i] === 1) return;
    ch.obj[i] = o;
    ch.vr[i] = v;
  };
  const clear = (r: number): void => {
    for (let y = p.y - r; y <= p.y + r; y++) for (let x = p.x - r; x <= p.x + r; x++) if (Math.hypot(x - p.x, y - p.y) <= r + 0.3) set(x, y, O.none);
  };
  const hv = (n: number): number => hash2(seed + 41 + n, p.x, p.y);
  switch (p.t) {
    case 'lair':
      clear(11);
      for (let a = 0; a < 12; a++) set(Math.round(p.x + Math.cos(a * 0.5236) * 10), Math.round(p.y + Math.sin(a * 0.5236) * 10), a % 3 === 0 ? O.none : O.ruin, a);
      set(p.x, p.y, O.altar, p.b);
      for (let i = 0; i < 6; i++) set(Math.round(p.x + (hv(i) - 0.5) * 14), Math.round(p.y + (hv(i + 9) - 0.5) * 14), O.bones, i);
      set(p.x, p.y, O.altar, p.b);
      break;
    case 'shrine':
      clear(5);
      set(p.x, p.y, O.shrine, p.b);
      for (const [dx, dy] of [[-3, -2], [3, -2], [-3, 2], [3, 2]] as const) set(p.x + dx, p.y + dy, O.ruin, 1);
      break;
    case 'village': {
      clear(9);
      const huts: [number, number][] = [[-6, -4], [5, -5], [-5, 4], [6, 3]];
      huts.forEach(([dx, dy], i) => {
        for (let yy = -1; yy <= 0; yy++) for (let xx = -1; xx <= 1; xx++) set(p.x + dx + xx, p.y + dy + yy, O.block);
        set(p.x + dx, p.y + dy, O.hut, i);
      });
      set(p.x, p.y, O.well);
      set(p.x + 2, p.y + 5, O.swing);
      set(p.x - 2, p.y - 6, O.crate, 1);
      set(p.x + 1, p.y - 1, O.note, 3);
      break;
    }
    case 'omen':
      clear(3);
      set(p.x, p.y, O.omen, p.b);
      break;
    case 'den':
      // a trampled clearing ringed by bones and boulders; the burrow in the middle
      clear(6);
      for (let i = 0; i < 9; i++) set(Math.round(p.x + Math.cos(i * 0.698) * 5), Math.round(p.y + Math.sin(i * 0.698) * 5), i % 3 === 0 ? O.ruin : O.bones, i);
      set(p.x, p.y, O.den, p.b);
      break;
    case 'camp':
      clear(5);
      set(p.x, p.y, O.chest);
      set(p.x - 2, p.y + 1, O.crate);
      set(p.x + 2, p.y - 1, O.bones, 2);
      break;
    case 'ruin': {
      clear(5);
      for (let i = -4; i <= 4; i++) {
        if (hv(i + 20) > 0.3) set(p.x + i, p.y - 4, O.ruin, i & 3);
        if (hv(i + 30) > 0.4) set(p.x + i, p.y + 4, O.ruin, i & 3);
        if (hv(i + 40) > 0.4 && i !== 0) set(p.x - 4, p.y + i, O.ruin, i & 3);
        if (hv(i + 50) > 0.3) set(p.x + 4, p.y + i, O.ruin, i & 3);
      }
      set(p.x, p.y, O.chest);
      set(p.x + 1, p.y + 1, O.note, 1);
      break;
    }
    case 'graves':
      clear(5);
      for (let i = 0; i < 7; i++) set(p.x - 3 + i, p.y - 2 + (i % 2) * 3, O.grave, hv(i) < 0.6 ? 1 : 0);
      set(p.x, p.y + 3, O.swing);
      set(p.x, p.y, O.spirit);
      set(p.x + 3, p.y + 3, O.note, 2);
      break;
    case 'grove':
      for (let i = 0; i < 16; i++) set(Math.round(p.x + (hv(i) - 0.5) * 12), Math.round(p.y + (hv(i + 60) - 0.5) * 12), O.bush, i);
      set(p.x, p.y, O.note, 0);
      break;
    case 'vein':
      for (let i = 0; i < 12; i++) set(Math.round(p.x + (hv(i) - 0.5) * 9), Math.round(p.y + (hv(i + 70) - 0.5) * 9), O.ore, i);
      break;
  }
}

function makeChunk(seed: number, cx: number, cy: number): Chunk {
  const ch: Chunk = { ground: new Uint8Array(CH * CH), biome: new Uint8Array(CH * CH), obj: new Uint8Array(CH * CH), vr: new Uint8Array(CH * CH) };
  const X0 = cx * CH;
  const Y0 = cy * CH;
  const LR = B.world.lairTrees;
  const lairs = fixed.filter((p) => p.t === 'lair' && Math.abs(p.x - X0 - CH / 2) < CH / 2 + LR && Math.abs(p.y - Y0 - CH / 2) < CH / 2 + LR);
  for (let ly = 0; ly < CH; ly++)
    for (let lx = 0; lx < CH; lx++) {
      const x = X0 + lx;
      const y = Y0 + ly;
      const i = ly * CH + lx;
      const b = biomeAt(seed, x, y);
      ch.biome[i] = b;
      if (waterAt(seed, x, y, b)) {
        ch.ground[i] = 1;
        continue;
      }
      const shore = waterAt(seed, x + 1, y, biomeAt(seed, x + 1, y)) || waterAt(seed, x - 1, y, biomeAt(seed, x - 1, y)) || waterAt(seed, x, y + 1, biomeAt(seed, x, y + 1)) || waterAt(seed, x, y - 1, biomeAt(seed, x, y - 1));
      if (shore) {
        ch.ground[i] = 2;
        continue;
      }
      const bd = BIOMES[b]!;
      const dc = Math.hypot(x - C, y - C);
      if (dc < 9 || (dc < B.world.campRing + 8 && nearSite(x, y, 6))) continue;
      const open = dc < 30 ? (dc - 9) / 21 : 1;
      const h = hash2(seed + 7, x, y);
      ch.vr[i] = Math.floor(hash2(seed + 8, x, y) * 256);
      const forest = vnoise(seed + 5, x / 20, y / 20);
      const oreN = vnoise(seed + 6, x / 8, y / 8);
      const tree = bd.trees * (0.15 + 2.2 * forest * forest) * open;
      if (h < tree) {
        if (h < tree * B.world.trees || lairs.some((p) => Math.hypot(x - p.x, y - p.y) < LR)) ch.obj[i] = O.tree;
      } else if (h < tree + bd.rocks) ch.obj[i] = O.rock;
      else if (h < tree + bd.rocks + bd.ore * (oreN > 0.68 ? 9 : 0.25)) ch.obj[i] = O.ore;
      else if (h < tree + bd.rocks + bd.ore * 9 + bd.bush) ch.obj[i] = hash2(seed + 9, x, y) < 0.6 ? O.bush : O.none;
    }
  for (const p of poisNear(seed, X0 + CH / 2, Y0 + CH / 2, CH / 2 + 14)) stamp(seed, ch, cx, cy, p);
  return ch;
}

export function chunkAt(seed: number, cx: number, cy: number): Chunk {
  useSeed(seed);
  const k = cy * 256 + cx;
  let c = chunks.get(k);
  if (!c) {
    if (chunks.size > 900) chunks.clear();
    c = makeChunk(seed, cx, cy);
    chunks.set(k, c);
  }
  return c;
}

const EMPTY = { g: 1, b: 6, o: 0, v: 0 };
/** the generated tile, before anything players did: ground, biome, object, variant */
export function genAt(seed: number, x: number, y: number): { g: number; b: number; o: number; v: number } {
  if (x < 0 || y < 0 || x >= W || y >= W) return EMPTY;
  const ch = chunkAt(seed, x >> 5, y >> 5);
  const i = (y & 31) * CH + (x & 31);
  return { g: ch.ground[i]!, b: ch.biome[i]!, o: ch.obj[i]!, v: ch.vr[i]! };
}

/** the object on a tile right now (0 when it was harvested and has not regrown) */
export function objAt(w: WorldState, x: number, y: number, t: number): number {
  if (x < 0 || y < 0 || x >= W || y >= W) return 0;
  const ch = chunkAt(w.seed, x >> 5, y >> 5);
  const o = ch.obj[(y & 31) * CH + (x & 31)]!;
  if (!o) return 0;
  if (NODE.has(o)) {
    const g = w.gone[key(x, y)];
    if (g !== undefined && t - g < B.world.regrow) return 0;
  }
  return o;
}

export function isLand(seed: number, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= W || y >= W) return false;
  const ch = chunkAt(seed, x >> 5, y >> 5);
  return ch.ground[(y & 31) * CH + (x & 31)] !== 1;
}

/** pieces that stop movement: set by src/core/build.ts so this file needs no piece data */
let solidPiece: (id: string, enemy: boolean) => boolean = () => false;
export function setSolidPiece(fn: (id: string, enemy: boolean) => boolean): void {
  solidPiece = fn;
}

/** can something stand on this tile? Flying things only care about the edge of the world and walls. */
export function blocked(w: WorldState, x: number, y: number, t: number, enemy = false, fly = false): boolean {
  if (x < 0 || y < 0 || x >= W || y >= W) return true;
  const ch = chunkAt(w.seed, x >> 5, y >> 5);
  const i = (y & 31) * CH + (x & 31);
  if (ch.biome[i] === 6) return true;
  const k = key(x, y);
  const pc = w.pieces[k];
  if (pc && solidPiece(pc.id, enemy)) return true;
  if (fly) return false;
  if (ch.ground[i] === 1 && !w.floors[k]) return true;
  const o = ch.obj[i]!;
  if (!o || !SOLID.has(o)) return false;
  if (NODE.has(o)) {
    const g = w.gone[k];
    if (g !== undefined && t - g < B.world.regrow) return false;
  }
  return true;
}

/** move a circle, sliding along whatever it hits. Returns the new position and whether it was stopped. */
export function slide(w: WorldState, x: number, y: number, dx: number, dy: number, rad: number, t: number, enemy = false, fly = false): [number, number, boolean] {
  let hit = false;
  const free = (px: number, py: number): boolean => {
    const x0 = Math.floor(px - rad);
    const x1 = Math.floor(px + rad);
    const y0 = Math.floor(py - rad);
    const y1 = Math.floor(py + rad);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (blocked(w, tx, ty, t, enemy, fly)) return false;
    return true;
  };
  // long moves are taken in steps so nothing tunnels through a wall
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.4));
  const sx = dx / steps;
  const sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (sx && free(x + sx, y)) x += sx;
    else if (sx) hit = true;
    if (sy && free(x, y + sy)) y += sy;
    else if (sy) hit = true;
  }
  return [x, y, hit];
}

/** day clock 0..1 and how dark it is 0..1 */
export function clock(t: number, off = 0): number {
  return (((t + off) % B.day.len) + B.day.len) % B.day.len / B.day.len;
}
export function darkness(c: number): number {
  const a = B.day.nightFrom;
  const b = B.day.nightTo;
  const e = 0.06;
  if (c < a - e || c > b + e) return 0;
  if (c < a) return (c - (a - e)) / e;
  if (c > b) return 1 - (c - b) / e;
  return 1;
}
export const isNight = (t: number, off = 0): boolean => {
  const c = clock(t, off);
  return c >= B.day.nightFrom && c <= B.day.nightTo;
};

/** where the Hush's inner edge is for a given hunt (it creeps toward the Soulstone) */
export function blightEdge(hunt: number): number {
  const [a, b] = B.hunt.blight;
  return a + (b - a) * Math.min(1, Math.max(0, hunt));
}
export function isBlighted(seed: number, x: number, y: number, hunt: number): boolean {
  return ringDist(seed, x, y) > blightEdge(hunt);
}

export function newWorld(seed: number): WorldState {
  return { seed, gone: {}, nhp: {}, floors: {}, pieces: {}, used: {}, rev: 1 };
}

/** for maps: the land at a tile (0..5), 6 for the void beyond the world, plus 8 when it is water */
export function mapAt(seed: number, x: number, y: number): number {
  const b = biomeAt(seed, x, y);
  if (b >= 6) return 6;
  return waterAt(seed, x, y, b) ? b + 8 : b;
}
