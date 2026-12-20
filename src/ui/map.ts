// The map: one pixel for every 8×8 tiles, painted once per world, with markers drawn over it.
import { BIOMES } from '../data/biomes';
import { pieceIndex } from '../core/build';
import type { Run } from '../core/types';
import { C, O, W, blightEdge, fixedPois, genAt, key, mapAt } from '../core/world';
import { makeCanvas } from '../render/pixel';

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
  kind: 'stone' | 'me' | 'friend' | 'tele' | 'lair' | 'shrine' | 'village' | 'king' | 'bed';
  label: string;
  done?: boolean;
}

export function mapMarks(run: Run, me: string): MapMark[] {
  const out: MapMark[] = [{ x: C, y: C, kind: 'stone', label: run.clean ? 'The Clean Stone' : 'The Cursed Soulstone' }];
  for (const p of fixedPois(run.world.seed)) {
    if (!run.flags['s_' + p.key]) continue;
    const b = BIOMES[Math.min(5, p.b)]!;
    if (p.t === 'lair') out.push({ x: p.x, y: p.y, kind: 'lair', label: `Lair of the ${b.name} boss`, done: !!run.bosses[b.boss] });
    else if (p.t === 'shrine') out.push({ x: p.x, y: p.y, kind: 'shrine', label: `Shrine of ${b.name}`, done: !!run.shrines[b.id] });
    else if (p.t === 'village') out.push({ x: p.x, y: p.y, kind: 'village', label: 'Village' });
  }
  for (const [x, y] of pieceIndex(run.world).teles) out.push({ x: x + 0.5, y: y + 0.5, kind: 'tele', label: 'Waystone' });
  for (const e of run.enemies) if (e.k === 'king') out.push({ x: e.x, y: e.y, kind: 'king', label: 'The Hollow King' });
  for (const id in run.players) {
    const p = run.players[id]!;
    if (p.on) out.push({ x: p.x, y: p.y, kind: id === me ? 'me' : 'friend', label: p.name });
    if (id === me && p.bed) out.push({ x: p.bed[0] + 0.5, y: p.bed[1] + 0.5, kind: 'bed', label: 'Your bed' });
  }
  return out;
}

const COL: Record<MapMark['kind'], string> = { stone: '#e6a6ff', me: '#ffffff', friend: '#7fe0ff', tele: '#7ff0ff', lair: '#ff5a5a', shrine: '#bff3ff', village: '#ffd84a', king: '#ff2a3a', bed: '#ff9ac1' };

/** draw the map into a canvas. `view` = [centre x, centre y, tiles across]; the whole world when omitted */
export function drawMap(cv: HTMLCanvasElement, run: Run, me: string, time: number, view?: [number, number, number]): void {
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
  // the Hollow creeping in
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
    const px = Math.round((m.x - x0) * k);
    const py = Math.round((m.y - y0) * k);
    if (px < -d || py < -d || px > size + d || py > size + d) continue;
    if (m.kind === 'king' && Math.floor(time * 3) % 2) continue;
    c.fillStyle = '#1a1020';
    c.fillRect(px - d, py - d, d * 2, d * 2);
    c.fillStyle = m.done ? '#6a6a6a' : COL[m.kind];
    c.fillRect(px - d + 1, py - d + 1, d * 2 - 2, d * 2 - 2);
  }
}

/** the marker nearest a point on a whole-world map canvas (for clicks) */
export function markAt(cv: HTMLCanvasElement, e: MouseEvent, run: Run, me: string): MapMark | null {
  const r = cv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W;
  const y = ((e.clientY - r.top) / r.height) * W;
  let best: MapMark | null = null;
  let bd = 40;
  for (const m of mapMarks(run, me)) {
    const dd = Math.hypot(m.x - x, m.y - y);
    if (dd < bd) {
      bd = dd;
      best = m;
    }
  }
  return best;
}

// ---- the corner map: real tiles near you, 2 tiles to a pixel, repainted when you move far

const MINI = 112;
let miniCv: HTMLCanvasElement | null = null;
let miniAt = '';
let miniX = 0;
let miniY = 0;

function miniBase(run: Run, cx: number, cy: number): HTMLCanvasElement {
  const sx = Math.round(cx / 32) * 32;
  const sy = Math.round(cy / 32) * 32;
  const k = `${run.world.seed}:${sx}:${sy}:${run.world.rev}`;
  if (miniCv && miniAt === k) return miniCv;
  miniCv ??= makeCanvas(MINI, MINI);
  miniAt = k;
  miniX = sx - MINI;
  miniY = sy - MINI;
  const c = miniCv.getContext('2d')!;
  const img = c.createImageData(MINI, MINI);
  const hex = (s: string): number[] => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  const pals = BIOMES.map((b) => ({ g: hex(b.pal.g1), w: hex(b.pal.w1), t: hex(b.pal.leafD), r: hex(b.pal.rockD), d: hex(b.pal.dirt) }));
  const wood = hex('#b07a45');
  for (let py = 0; py < MINI; py++)
    for (let px = 0; px < MINI; px++) {
      const x = miniX + px * 2;
      const y = miniY + py * 2;
      const t = genAt(run.world.seed, x, y);
      const pal = pals[Math.min(5, t.b)];
      let col: number[];
      if (t.b >= 6 || !pal) col = [11, 7, 18];
      else if (run.world.pieces[key(x, y)] || run.world.floors[key(x, y)]) col = wood;
      else if (t.g === 1) col = pal.w;
      else if (t.o === O.tree) col = pal.t;
      else if (t.o === O.rock || t.o === O.ore || t.o === O.ruin) col = pal.r;
      else if (t.g === 2) col = pal.d;
      else col = pal.g;
      const i = (py * MINI + px) * 4;
      img.data[i] = col[0]!;
      img.data[i + 1] = col[1]!;
      img.data[i + 2] = col[2]!;
      img.data[i + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  return miniCv;
}

/** the corner map: 120 tiles around you */
export function drawMini(cv: HTMLCanvasElement, run: Run, me: string, time: number, cx: number, cy: number): void {
  const c = cv.getContext('2d')!;
  const size = cv.width;
  const span = 120;
  const base = miniBase(run, cx, cy);
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#0b0712';
  c.fillRect(0, 0, size, size);
  c.drawImage(base, (cx - span / 2 - miniX) / 2, (cy - span / 2 - miniY) / 2, span / 2, span / 2, 0, 0, size, size);
  const k = size / span;
  const x0 = cx - span / 2;
  const y0 = cy - span / 2;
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
