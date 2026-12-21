// The map: one pixel for every 8×8 tiles, painted once per world, with markers drawn over it.
import { BIOMES } from '../data/biomes';
import { pieceIndex } from '../core/build';
import { lairKnown, mayUse, onMap } from '../core/camp';
import { stones } from '../core/economy';
import type { Run } from '../core/types';
import { B } from '../data/balance';
import { ENEMY } from '../data/enemies';
import { miniOf } from '../core/sim';
import { C, CH, O, W, blightEdge, chunkAt, fixedPois, key, mapAt } from '../core/world';
import { makeCanvas } from '../render/pixel';
import { drawFog, fogSeenRect } from './fog';

const N = 256;
const STEP = W / N;
let baseSeed = -1;
let base: HTMLCanvasElement | null = null;

function baseMap(seed: number): HTMLCanvasElement {
  if (base && baseSeed === seed) return base;
  base = makeCanvas(N, N);
  baseSeed = seed;
  const c = base.getContext('2d')!;
  const img = c.createImageData(N, N);
  const hex = (s: string): [number, number, number] => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const land = BIOMES.map((b) => hex(b.pal.g1));
  const water = BIOMES.map((b) => hex(b.pal.w1));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const m = mapAt(seed, x * STEP + STEP / 2, y * STEP + STEP / 2);
      const col = m === 6 ? [11, 7, 18] : m >= 8 ? water[m - 8]! : land[m]!;
      const i = (y * N + x) * 4;
      const sh = (x + y) % 2 ? 0.94 : 1;
      img.data[i] = col[0]! * sh;
      img.data[i + 1] = col[1]! * sh;
      img.data[i + 2] = col[2]! * sh;
      img.data[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  return base;
}

export interface MapMark {
  x: number;
  y: number;
  kind: 'stone' | 'me' | 'friend' | 'tele' | 'lair' | 'den' | 'shrine' | 'village' | 'king' | 'bed';
  label: string;
  done?: boolean;
}

export function mapMarks(run: Run, me: string): MapMark[] {
  const out: MapMark[] = [];
  // the Soulstones: the world's one, or in an own-camps world yours and your guild's
  for (const so of stones(run)) {
    if (run.split !== 1) {
      out.push({ x: so.x, y: so.y, kind: 'stone', label: so.clean ? 'The Clean Stone' : 'The Cursed Soulstone' });
      break;
    }
    if (so.id !== me && !onMap(run, me, so.id)) continue;
    const who = so.id === me ? 'Your' : `${run.players[so.id]?.name ?? 'A friend'}’s`;
    out.push({ x: so.x, y: so.y, kind: 'stone', label: `${who} ${so.clean ? 'Clean Stone' : 'Soulstone'}` });
  }
  for (const p of fixedPois(run.world.seed)) {
    // a lair shows once you have found it, or an Omen Stone showed it to you (or your guild)
    if (!run.flags['s_' + p.key] && !(p.t === 'lair' && lairKnown(run, me, Math.min(5, p.b)))) continue;
    const b = BIOMES[Math.min(5, p.b)]!;
    if (p.t === 'lair') out.push({ x: p.x, y: p.y, kind: 'lair', label: `Lair of the ${b.name} boss`, done: !!run.bosses[b.boss] });
    else if (p.t === 'shrine') out.push({ x: p.x, y: p.y, kind: 'shrine', label: `Shrine of ${b.name}`, done: !!run.shrines[b.id] });
    else if (p.t === 'village') out.push({ x: p.x, y: p.y, kind: 'village', label: 'Village' });
    else if (p.t === 'den') {
      // a mini-boss den: grey while its keeper is away (it comes back a day after it falls)
      const last = run.flags[`den_${p.key}`];
      const away = last !== undefined && run.t - last < B.mini.respawn;
      const mini = ENEMY[miniOf(Math.min(5, p.b)) ?? '']?.name ?? 'Mini-boss';
      out.push({ x: p.x, y: p.y, kind: 'den', label: away ? `${mini} den (back in ${Math.ceil((B.mini.respawn - (run.t - last!)) / 60)} min)` : `${mini} den`, done: away });
    }
  }
  for (const [x, y] of pieceIndex(run.world).teles) {
    const pc = run.world.pieces[key(x, y)];
    if (pc && !mayUse(run, me, pc)) continue;
    out.push({ x: x + 0.5, y: y + 0.5, kind: 'tele', label: 'Waystone' });
  }
  for (const e of run.enemies) if (e.k === 'king') out.push({ x: e.x, y: e.y, kind: 'king', label: 'Mister Hush' });
  for (const id in run.players) {
    const p = run.players[id]!;
    // in an own-camps world you see only yourself and your guild
    if (p.on && (id === me || onMap(run, me, id))) out.push({ x: p.x, y: p.y, kind: id === me ? 'me' : 'friend', label: p.name });
    if (id === me && p.bed) out.push({ x: p.bed[0] + 0.5, y: p.bed[1] + 0.5, kind: 'bed', label: 'Your bed' });
  }
  return out;
}

const COL: Record<MapMark['kind'], string> = { stone: '#e6a6ff', me: '#ffffff', friend: '#7fe0ff', tele: '#7ff0ff', lair: '#ff5a5a', den: '#ff9a3a', shrine: '#bff3ff', village: '#ffd84a', king: '#ff2a3a', bed: '#ff9ac1' };

/** at or under this many tiles across, the big map shows the real tiles (as the corner map does) */
export const DETAIL_SPAN = 600;

/** draw the map into a canvas. `view` = [centre x, centre y, tiles across]; the whole world when omitted. Returns
 *  false while close-up tiles are still being painted (a few each call, so zooming in never stalls a frame) */
export function drawMap(cv: HTMLCanvasElement, run: Run, me: string, time: number, view?: [number, number, number], only?: (m: MapMark) => boolean): boolean {
  const c = cv.getContext('2d')!;
  const size = cv.width;
  c.imageSmoothingEnabled = false;
  const span = view ? view[2] : W;
  const x0 = view ? view[0] - span / 2 : 0;
  const y0 = view ? view[1] - span / 2 : 0;
  c.fillStyle = '#0b0712';
  c.fillRect(0, 0, size, size);
  c.drawImage(baseMap(run.world.seed), x0 / STEP, y0 / STEP, span / STEP, span / STEP, 0, 0, size, size);
  const k = size / span;
  let done = true;
  if (span <= DETAIL_SPAN) {
    done = drawTiles(c, run.world.seed, x0, y0, span, size, 8);
    drawBuilt(c, run, x0, y0, span, k);
  }
  // where you have never been
  drawFog(c, run.world.seed, x0, y0, span, size);
  // the Hush creeping in
  const edge = blightEdge(run.hunt);
  c.strokeStyle = 'rgba(160,40,220,0.85)';
  c.lineWidth = Math.max(1, size / 130);
  c.beginPath();
  c.arc((C - x0) * k, (C - y0) * k, edge * k, 0, 6.283);
  c.stroke();
  c.fillStyle = 'rgba(40,10,60,0.4)';
  c.beginPath();
  c.rect(0, 0, size, size);
  c.arc((C - x0) * k, (C - y0) * k, edge * k, 0, 6.283, true);
  c.fill();
  const d = Math.max(2, Math.round(size / 70));
  for (const m of mapMarks(run, me)) {
    if (only && !only(m)) continue;
    const px = Math.round((m.x - x0) * k);
    const py = Math.round((m.y - y0) * k);
    if (px < -d || py < -d || px > size + d || py > size + d) continue;
    if (m.kind === 'king' && Math.floor(time * 3) % 2) continue;
    c.fillStyle = '#1a1020';
    c.fillRect(px - d, py - d, d * 2, d * 2);
    c.fillStyle = m.done ? '#6a6a6a' : COL[m.kind];
    c.fillRect(px - d + 1, py - d + 1, d * 2 - 2, d * 2 - 2);
  }
  return done;
}

/** the world point under the mouse on a map canvas showing `view` (the whole world when omitted) */
export function mapPoint(cv: HTMLCanvasElement, e: { clientX: number; clientY: number }, view?: [number, number, number]): [number, number] {
  const r = cv.getBoundingClientRect();
  const span = view ? view[2] : W;
  const x0 = view ? view[0] - span / 2 : 0;
  const y0 = view ? view[1] - span / 2 : 0;
  return [x0 + ((e.clientX - r.left) / r.width) * span, y0 + ((e.clientY - r.top) / r.height) * span];
}

/** the marker nearest a point on a map canvas (for clicks), within about 14 screen pixels */
export function markAt(cv: HTMLCanvasElement, e: MouseEvent, run: Run, me: string, only?: (m: MapMark) => boolean, view?: [number, number, number]): MapMark | null {
  const [x, y] = mapPoint(cv, e, view);
  let best: MapMark | null = null;
  let bd = (14 / Math.max(1, cv.getBoundingClientRect().width)) * (view ? view[2] : W);
  for (const m of mapMarks(run, me)) {
    if (only && !only(m)) continue;
    const dd = Math.hypot(m.x - x, m.y - y);
    if (dd < bd) {
      bd = dd;
      best = m;
    }
  }
  return best;
}

// ---- the corner map: real tiles near you, 2 tiles to a pixel. Each 32-tile chunk is painted once into a 16 px
// tile and kept; new chunks are painted a few at a time so walking into new land never stalls a frame.

const MINI_CH = 16;
const miniTiles = new Map<string, HTMLCanvasElement>();
let miniSeed = -1;
let miniPal: { g: number[]; w: number[]; t: number[]; r: number[]; d: number[] }[] = [];

function paintChunk(seed: number, cx: number, cy: number): HTMLCanvasElement {
  const cv = makeCanvas(MINI_CH, MINI_CH);
  const c = cv.getContext('2d')!;
  const img = c.createImageData(MINI_CH, MINI_CH);
  const ch = chunkAt(seed, cx, cy);
  for (let py = 0; py < MINI_CH; py++)
    for (let px = 0; px < MINI_CH; px++) {
      const k = py * 2 * CH + px * 2;
      const b = ch.biome[k]!;
      const pal = miniPal[Math.min(5, b)];
      const o = ch.obj[k]!;
      const g = ch.ground[k]!;
      const col = b >= 6 || !pal ? [11, 7, 18] : g === 1 ? pal.w : o === O.tree ? pal.t : o === O.rock || o === O.ore || o === O.ruin ? pal.r : g === 2 ? pal.d : pal.g;
      const i = (py * MINI_CH + px) * 4;
      img.data[i] = col[0]!;
      img.data[i + 1] = col[1]!;
      img.data[i + 2] = col[2]!;
      img.data[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  return cv;
}

/** paint the real tiles of [x0, x0 + span)² into a map canvas `size` pixels across, from the kept chunk tiles. New ones
 *  are painted for at most `budget` ms (the rest next time: returns false); chunks the fog hides wholly are skipped */
function drawTiles(c: CanvasRenderingContext2D, seed: number, x0: number, y0: number, span: number, size: number, budget: number): boolean {
  if (seed !== miniSeed) {
    miniSeed = seed;
    miniTiles.clear();
    const hex = (s: string): number[] => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    miniPal = BIOMES.map((b) => ({ g: hex(b.pal.g1), w: hex(b.pal.w1), t: hex(b.pal.leafD), r: hex(b.pal.rockD), d: hex(b.pal.dirt) }));
  }
  const k = size / span;
  const start = performance.now();
  let done = true;
  for (let ty = Math.floor(y0 / CH); ty <= Math.floor((y0 + span) / CH); ty++)
    for (let tx = Math.floor(x0 / CH); tx <= Math.floor((x0 + span) / CH); tx++) {
      if (tx < 0 || ty < 0 || tx * CH >= W || ty * CH >= W) continue;
      // a margin of a fog cell: the fog's soft edge shows a little of what is just past it
      if (!fogSeenRect(seed, tx * CH - 8, ty * CH - 8, (tx + 1) * CH + 8, (ty + 1) * CH + 8)) continue;
      const key2 = tx + ':' + ty;
      let tile = miniTiles.get(key2);
      if (!tile) {
        if (performance.now() - start > budget) {
          done = false;
          continue;
        }
        if (miniTiles.size > 900) miniTiles.clear();
        tile = paintChunk(seed, tx, ty);
        miniTiles.set(key2, tile);
      }
      c.drawImage(tile, (tx * CH - x0) * k, (ty * CH - y0) * k, CH * k + 0.5, CH * k + 0.5);
    }
  return done;
}

/** what people built, a dot a tile */
function drawBuilt(c: CanvasRenderingContext2D, run: Run, x0: number, y0: number, span: number, k: number): void {
  c.fillStyle = '#c08a50';
  const pk = Math.max(1, Math.round(k));
  const mark = (kk: string): void => {
    const n = Number(kk);
    const x = n % W;
    const y = (n - x) / W;
    if (x < x0 || y < y0 || x > x0 + span || y > y0 + span) return;
    c.fillRect(Math.floor((x - x0) * k), Math.floor((y - y0) * k), pk, pk);
  };
  for (const kk in run.world.floors) mark(kk);
  for (const kk in run.world.pieces) mark(kk);
}

/** the corner map: 120 tiles around you */
export function drawMini(cv: HTMLCanvasElement, run: Run, me: string, time: number, cx: number, cy: number): void {
  const seed = run.world.seed;
  const c = cv.getContext('2d')!;
  const size = cv.width;
  const span = 120;
  const k = size / span;
  const x0 = cx - span / 2;
  const y0 = cy - span / 2;
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#0b0712';
  c.fillRect(0, 0, size, size);
  drawTiles(c, seed, x0, y0, span, size, 3);
  drawBuilt(c, run, x0, y0, span, k);
  drawFog(c, seed, x0, y0, span, size);
  const edge = blightEdge(run.hunt);
  if (Math.hypot(cx - C, cy - C) + span > edge) {
    c.strokeStyle = 'rgba(160,40,220,0.85)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc((C - x0) * k, (C - y0) * k, edge * k, 0, 6.283);
    c.stroke();
  }
  for (const m of mapMarks(run, me)) {
    let px = (m.x - x0) * k;
    let py = (m.y - y0) * k;
    const off = px < 0 || py < 0 || px > size || py > size;
    if (off && m.kind !== 'stone' && m.kind !== 'king') continue;
    if (m.kind === 'king' && Math.floor(time * 3) % 2) continue;
    px = Math.max(3, Math.min(size - 3, px));
    py = Math.max(3, Math.min(size - 3, py));
    const d = m.kind === 'me' ? 3 : 2.5;
    c.fillStyle = '#1a1020';
    c.fillRect(Math.round(px - d - 1), Math.round(py - d - 1), Math.round(d * 2 + 2), Math.round(d * 2 + 2));
    c.fillStyle = m.done ? '#6a6a6a' : COL[m.kind];
    c.fillRect(Math.round(px - d), Math.round(py - d), Math.round(d * 2), Math.round(d * 2));
  }
}
