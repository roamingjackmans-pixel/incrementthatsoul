// The map's fog: every 8×8 tiles is hidden until you have been near it. It is yours, not the world's (a friend
// joining your world starts with their own), kept in your save per world (Profile.fog) and drawn over the big map
// and the corner map. Nothing here touches the rules.
import { B } from '../data/balance';
import { stones } from '../core/economy';
import type { Profile, Run } from '../core/types';
import { W, fixedPois } from '../core/world';
import { makeCanvas } from '../render/pixel';

/** cells a side (one for every pixel of the big map) */
export const FOG_N = 256;
const STEP = W / FOG_N;
/** worlds whose fog a save keeps (the oldest is dropped) */
const KEEP = 6;
const HIDDEN = [16, 11, 26];

/** runs of hidden and seen cells, alternating and starting with hidden, in base 36 */
export function encodeFog(seen: Uint8Array): string {
  const out: string[] = [];
  let cur = 0;
  let n = 0;
  for (let i = 0; i < seen.length; i++) {
    const v = seen[i] ? 1 : 0;
    if (v === cur) n++;
    else {
      out.push(n.toString(36));
      cur = v;
      n = 1;
    }
  }
  out.push(n.toString(36));
  return out.join(',');
}

export function decodeFog(s: string | undefined, size = FOG_N * FOG_N): Uint8Array {
  const seen = new Uint8Array(size);
  if (!s) return seen;
  let i = 0;
  let v = 0;
  for (const part of s.split(',')) {
    const n = parseInt(part, 36);
    if (!(n >= 0)) break;
    if (v) seen.fill(1, i, Math.min(size, i + n));
    i += n;
    v ^= 1;
    if (i >= size) break;
  }
  return seen;
}

/** mark every cell within `r` tiles of (x, y) seen (telling `onNew` each new one); true when any was new */
export function revealCells(seen: Uint8Array, x: number, y: number, r: number, onNew?: (i: number) => void): boolean {
  let fresh = false;
  const c0 = Math.max(0, Math.floor((x - r) / STEP));
  const c1 = Math.min(FOG_N - 1, Math.floor((x + r) / STEP));
  const r0 = Math.max(0, Math.floor((y - r) / STEP));
  const r1 = Math.min(FOG_N - 1, Math.floor((y + r) / STEP));
  for (let cy = r0; cy <= r1; cy++)
    for (let cx = c0; cx <= c1; cx++) {
      const i = cy * FOG_N + cx;
      if (seen[i]) continue;
      // the cell's nearest point to (x, y)
      const dx = Math.max(cx * STEP - x, 0, x - (cx + 1) * STEP);
      const dy = Math.max(cy * STEP - y, 0, y - (cy + 1) * STEP);
      if (dx * dx + dy * dy > r * r) continue;
      seen[i] = 1;
      fresh = true;
      onNew?.(i);
    }
  return fresh;
}

const keyOf = (seed: number): string => `w${seed}`;

interface FogState {
  seed: number;
  seen: Uint8Array;
  mask: HTMLCanvasElement | null;
  /** cells seen since the mask was last painted */
  paint: number[];
  dirty: boolean;
  lastCell: number;
  saved: number;
}
let fog: FogState | null = null;

/** this world's fog, loaded from the save (a world with no fog yet starts seen around what you already know) */
function fogFor(profile: Profile, run: Run, me: string): FogState {
  const seed = run.world.seed;
  if (fog && fog.seed === seed) return fog;
  const saved = profile.fog?.[keyOf(seed)];
  const seen = decodeFog(saved);
  fog = { seed, seen, mask: null, paint: [], dirty: false, lastCell: -1, saved: 0 };
  if (saved === undefined) {
    // a world played before there was fog: the Soulstones, the places already found and your bed are known
    const r = B.world.sight;
    for (const so of stones(run)) revealCells(seen, so.x, so.y, r * 1.5);
    for (const p of fixedPois(seed)) if (run.flags['s_' + p.key]) revealCells(seen, p.x, p.y, r);
    const bed = run.players[me]?.bed;
    if (bed) revealCells(seen, bed[0], bed[1], r);
    fog.dirty = true;
  }
  return fog;
}

/** clear the fog around where you stand; writes it into the save every few seconds when it has changed */
export function revealFog(profile: Profile, run: Run, me: string, x: number, y: number, now: number): void {
  const f = fogFor(profile, run, me);
  const cell = Math.floor(y / STEP) * FOG_N + Math.floor(x / STEP);
  if (cell !== f.lastCell) {
    f.lastCell = cell;
    if (revealCells(f.seen, x, y, B.world.sight, (i) => f.paint.push(i))) f.dirty = true;
  }
  if (f.dirty && now - f.saved > 3000) {
    f.dirty = false;
    f.saved = now;
    const all = profile.fog ?? (profile.fog = {});
    delete all[keyOf(f.seed)];
    all[keyOf(f.seed)] = encodeFog(f.seen);
    const keys = Object.keys(all);
    for (let i = 0; i < keys.length - KEEP; i++) delete all[keys[i]!];
  }
}

/** the fog as a FOG_N-pixel canvas (hidden cells dark, seen ones clear), or null before this world's fog is loaded */
export function fogMask(seed: number): HTMLCanvasElement | null {
  if (!fog || fog.seed !== seed) return null;
  if (!fog.mask) {
    fog.mask = makeCanvas(FOG_N, FOG_N);
    const c = fog.mask.getContext('2d')!;
    const img = c.createImageData(FOG_N, FOG_N);
    for (let i = 0; i < fog.seen.length; i++) {
      if (fog.seen[i]) continue;
      const sh = ((i % FOG_N) + Math.floor(i / FOG_N)) % 2 ? 0.85 : 1;
      img.data[i * 4] = HIDDEN[0]! * sh;
      img.data[i * 4 + 1] = HIDDEN[1]! * sh;
      img.data[i * 4 + 2] = HIDDEN[2]! * sh;
      img.data[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    fog.paint = [];
  } else if (fog.paint.length) {
    const c = fog.mask.getContext('2d')!;
    for (const i of fog.paint) c.clearRect(i % FOG_N, Math.floor(i / FOG_N), 1, 1);
    fog.paint = [];
  }
  return fog.mask;
}

/** has any cell in the tile rectangle [x0, x1] × [y0, y1] been seen? (true before this world's fog is loaded) */
export function fogSeenRect(seed: number, x0: number, y0: number, x1: number, y1: number): boolean {
  if (!fog || fog.seed !== seed) return true;
  const c0 = Math.max(0, Math.floor(x0 / STEP));
  const c1 = Math.min(FOG_N - 1, Math.floor(x1 / STEP));
  const r0 = Math.max(0, Math.floor(y0 / STEP));
  const r1 = Math.min(FOG_N - 1, Math.floor(y1 / STEP));
  for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) if (fog.seen[cy * FOG_N + cx]) return true;
  return false;
}

/** draw the fog over a map canvas showing tiles [x0, x0 + span) × [y0, y0 + span) */
export function drawFog(c: CanvasRenderingContext2D, seed: number, x0: number, y0: number, span: number, size: number): void {
  const mask = fogMask(seed);
  if (!mask) return;
  const was = c.imageSmoothingEnabled;
  // soft edges: the mask is scaled up smoothly
  c.imageSmoothingEnabled = true;
  c.drawImage(mask, x0 / STEP, y0 / STEP, span / STEP, span / STEP, 0, 0, size, size);
  c.imageSmoothingEnabled = was;
}
