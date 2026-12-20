// Base building: placing and removing pieces, finding which floors are indoors (so homes get roofs), and quick
// lists of the pieces other systems care about (wards, waystones, lights, fires).
import { PIECE } from '../data/pieces';
import { BIOMES } from '../data/biomes';
import type { Fx, PlayerState, Run, WorldState } from './types';
import { C, O, W, genAt, key, objAt, setSolidPiece, unkey } from './world';

setSolidPiece((id, enemy) => {
  const p = PIECE[id];
  return !!p && (p.solid || (enemy && !!p.door));
});

const bump = (o: Record<string, number>, k: string, n = 1): void => {
  o[k] = (o[k] ?? 0) + n;
};

export interface PieceIndex {
  wards: [number, number][];
  teles: [number, number][];
  lights: [number, number, number, string][];
  fires: [number, number][];
  beds: [number, number][];
  counts: Record<string, number>;
  total: number;
}

let idxRev = -1;
let idxSeed = -1;
let idx: PieceIndex = { wards: [], teles: [], lights: [], fires: [], beds: [], counts: {}, total: 0 };
export function pieceIndex(w: WorldState): PieceIndex {
  if (w.rev === idxRev && w.seed === idxSeed) return idx;
  const out: PieceIndex = { wards: [], teles: [], lights: [], fires: [], beds: [], counts: {}, total: 0 };
  for (const k in w.pieces) {
    const id = w.pieces[k]!.id;
    const def = PIECE[id];
    if (!def) continue;
    const [x, y] = unkey(k);
    out.counts[id] = (out.counts[id] ?? 0) + 1;
    out.total++;
    if (id === 'ward') out.wards.push([x, y]);
    if (id === 'tele') out.teles.push([x, y]);
    if (id === 'campfire') out.fires.push([x, y]);
    if (id === 'bed') out.beds.push([x, y]);
    if (def.light) out.lights.push([x, y, def.light[0], def.light[1]]);
  }
  for (const k in w.floors) {
    out.counts[w.floors[k]!] = (out.counts[w.floors[k]!] ?? 0) + 1;
    out.total++;
  }
  idxRev = w.rev;
  idxSeed = w.seed;
  idx = out;
  return out;
}

export interface Rooms {
  /** floor tiles that are indoors */
  inside: Set<string>;
  /** every tile a roof covers (indoor floors and the walls around them), with its room number */
  roof: Map<string, number>;
  count: number;
}

let roomRev = -1;
let roomSeed = -1;
let roomVal: Rooms = { inside: new Set(), roof: new Map(), count: 0 };
/** a room is a patch of floor completely ringed by walls and doors */
export function rooms(w: WorldState): Rooms {
  if (w.rev === roomRev && w.seed === roomSeed) return roomVal;
  const out: Rooms = { inside: new Set(), roof: new Map(), count: 0 };
  const isWall = (k: string): boolean => !!PIECE[w.pieces[k]?.id ?? '']?.wall;
  const isFloor = (k: string): boolean => !!w.floors[k] && w.floors[k] !== 'floorPath' && !isWall(k);
  const seen = new Set<string>();
  for (const k0 in w.floors) {
    if (seen.has(k0) || !isFloor(k0)) continue;
    const tiles: string[] = [];
    const stack = [k0];
    seen.add(k0);
    let closed = true;
    while (stack.length) {
      const k = stack.pop()!;
      tiles.push(k);
      if (tiles.length > 600) closed = false;
      const [x, y] = unkey(k);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nk = key(x + dx, y + dy);
        if (isWall(nk)) continue;
        if (!isFloor(nk)) {
          closed = false;
          continue;
        }
        if (!seen.has(nk)) {
          seen.add(nk);
          stack.push(nk);
        }
      }
    }
    if (!closed) continue;
    const n = out.count++;
    for (const k of tiles) {
      out.inside.add(k);
      out.roof.set(k, n);
      const [x, y] = unkey(k);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nk = key(x + dx, y + dy);
        if (isWall(nk)) out.roof.set(nk, n);
      }
    }
  }
  roomRev = w.rev;
  roomSeed = w.seed;
  roomVal = out;
  return out;
}

/** why a piece can't go here, or null when it can */
export function buildBlock(run: Run, p: PlayerState, id: string, x: number, y: number): string | null {
  const def = PIECE[id];
  if (!def) return 'Unknown piece.';
  if (def.boss && !run.bosses[def.boss]) return 'A boss still guards this secret.';
  if (x < 1 || y < 1 || x >= W - 1 || y >= W - 1) return 'Too far.';
  if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 9) return 'Too far away.';
  if (Math.hypot(x + 0.5 - C, y + 0.5 - C) < 3.2) return 'Too close to the Soulstone.';
  const g = genAt(run.world.seed, x, y);
  if (g.b >= 6) return 'Nothing can stand out there.';
  const k = key(x, y);
  const o = objAt(run.world, x, y, run.t);
  if (def.layer === 'floor') {
    if (run.world.floors[k]) return 'There is already a floor here.';
    if (o && o !== O.bush) return 'Something is in the way.';
  } else {
    if (g.g === 1 && !run.world.floors[k]) return 'Lay a floor over the water first.';
    if (run.world.pieces[k]) return 'Something is already built here.';
    if (o) return 'Something is in the way.';
    if (def.solid) {
      for (const pid in run.players) {
        const q = run.players[pid]!;
        if (q.on && Math.floor(q.x) === x && Math.floor(q.y) === y) return 'Someone is standing there.';
      }
    }
  }
  if (def.max && (pieceIndex(run.world).counts[id] ?? 0) >= def.max) return `Only ${def.max} can exist.`;
  for (const m in def.cost) if ((run.mats[m] ?? 0) < def.cost[m]!) return 'Not enough materials.';
  if (def.souls && run.souls < def.souls) return 'Not enough souls.';
  return null;
}

export function build(run: Run, p: PlayerState, id: string, x: number, y: number, fx: Fx[]): boolean {
  x = Math.floor(x);
  y = Math.floor(y);
  const why = buildBlock(run, p, id, x, y);
  if (why) {
    fx.push({ t: 'toast', msg: why, p: p.id });
    return false;
  }
  const def = PIECE[id]!;
  for (const m in def.cost) run.mats[m] = (run.mats[m] ?? 0) - def.cost[m]!;
  if (def.souls) run.souls -= def.souls;
  const k = key(x, y);
  if (def.layer === 'floor') run.world.floors[k] = id;
  else run.world.pieces[k] = { id, hp: def.hp, ...(id === 'planter' ? { d: run.t } : {}) };
  run.world.rev++;
  bump(p.stats, 'built');
  bump(p.stats, `b_${id}`);
  bump(run.stats, 'built');
  fx.push({ t: 'sfx', n: 'build', x, y });
  return true;
}

/** take a piece back (the object first, then the floor); everything it cost is returned */
export function removePiece(run: Run, p: PlayerState, x: number, y: number, fx: Fx[]): boolean {
  x = Math.floor(x);
  y = Math.floor(y);
  if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 9) return false;
  const k = key(x, y);
  const pc = run.world.pieces[k];
  const id = pc ? pc.id : run.world.floors[k];
  if (!id) return false;
  const def = PIECE[id];
  if (pc) delete run.world.pieces[k];
  else {
    // a floor over water can't be pulled out from under someone
    delete run.world.floors[k];
  }
  if (def) {
    for (const m in def.cost) run.mats[m] = (run.mats[m] ?? 0) + def.cost[m]!;
    if (def.souls) run.souls += def.souls;
  }
  run.world.rev++;
  bump(p.stats, 'removed');
  fx.push({ t: 'sfx', n: 'remove', x, y });
  return true;
}

/** herbs a planter has ready */
export function planterReady(run: Run, x: number, y: number): { mat: string; n: number } {
  const pc = run.world.pieces[key(x, y)];
  if (!pc || pc.id !== 'planter') return { mat: 'herb0', n: 0 };
  const b = Math.min(5, genAt(run.world.seed, x, y).b);
  const since = run.t - (typeof pc.d === 'number' ? pc.d : run.t);
  return { mat: `herb${BIOMES[b]!.tier}`, n: Math.min(8, Math.floor(since / 75)) };
}
