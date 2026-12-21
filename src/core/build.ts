// Base building: placing and removing pieces, finding which floors are indoors (so homes get roofs), and quick
// lists of the pieces other systems care about (wards, waystones, lights, fires).
import { B } from '../data/balance';
import { PIECE } from '../data/pieces';
import { BIOMES } from '../data/biomes';
import { HOST, econOf, isSplit, knowsPiece, mayUse, pay, stoneList } from './camp';
import { canSpend, roomFor, spend, storeUsed } from './pack';
import { priceFloor } from './price';
import type { Fx, PlayerState, Run, WorldState } from './types';
import { NODE, O, W, blocked, genAt, key, objAt, setSolidPiece, unkey } from './world';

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
/** a room is a patch of floor completely ringed by walls and doors (a bed, chest or torch put down on bare ground
 *  inside counts as floor: the room is still a room) */
export function rooms(w: WorldState): Rooms {
  if (w.rev === roomRev && w.seed === roomSeed) return roomVal;
  const out: Rooms = { inside: new Set(), roof: new Map(), count: 0 };
  const isWall = (k: string): boolean => !!PIECE[w.pieces[k]?.id ?? '']?.wall;
  const isFloor = (k: string): boolean => !isWall(k) && ((!!w.floors[k] && w.floors[k] !== 'floorPath') || !!w.pieces[k]);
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
  if (!knowsPiece(run, p.id, id)) return 'You have not found what this needs yet.';
  if (x < 1 || y < 1 || x >= W - 1 || y >= W - 1) return 'Too far.';
  if (Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) > 9) return 'Too far away.';
  for (const s of stoneList(run)) if (Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y) < 3.2) return 'Too close to the Soulstone.';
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
  if (def.max && ownCount(run, p.id, id) >= def.max) return `Only ${def.max} can exist.`;
  const ec = econOf(run, p.id);
  // from the backpack and storage chests nearby
  const pc0 = pieceCost(run, id, p.id);
  if (!canSpend(run, p, pc0.mats)) return 'Not enough materials.';
  if (pc0.souls && ec.souls < pc0.souls) return 'Not enough souls.';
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
  const ec = econOf(run, p.id);
  const cost = pieceCost(run, id, p.id);
  if (cost.souls && !pay(ec, cost.souls)) return false;
  spend(run, p, cost.mats);
  const k = key(x, y);
  if (def.layer === 'floor') run.world.floors[k] = id;
  else run.world.pieces[k] = { id, hp: def.hp, ...(id === 'planter' ? { d: run.t } : {}), o: p.id };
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
  // in an own-camps world only the builder and their guild may take a piece down. The materials it cost go into the
  // remover's backpack (so there must be room), its souls back to its builder; a storage chest must be empty first.
  if (pc && !mayUse(run, p.id, pc)) return false;
  if (pc && storeUsed(run, k) > 0) {
    fx.push({ t: 'toast', msg: 'Empty the chest first.', p: p.id });
    return false;
  }
  const back0 = pieceCost(run, id);
  if (def && !roomFor(run, p, back0.mats)) {
    fx.push({ t: 'toast', msg: 'Your backpack is too full to take it down.', p: p.id });
    return false;
  }
  const back = econOf(run, pc ? (pc.o ?? HOST) : p.id);
  if (pc) {
    delete run.world.pieces[k];
    if (run.world.store) delete run.world.store[k];
  }
  else {
    // a floor over water can't be pulled out from under someone
    delete run.world.floors[k];
  }
  if (def) {
    for (const m in back0.mats) p.mats[m] = (p.mats[m] ?? 0) + back0.mats[m]!;
    // only its listed souls come back (what it cost in minutes of income is spent, so nothing is made by building
    // cheap and taking down dear)
    if (def.souls) back.souls += Math.round(def.souls * B.cost.souls);
  }
  run.world.rev++;
  bump(p.stats, 'removed');
  fx.push({ t: 'sfx', n: 'remove', x, y });
  return true;
}

/** what a piece really costs (its listed cost times B.cost): materials and souls. Taking it down gives this back. */
export function pieceCost(_run: Run, id: string, _who?: string | null): { mats: Record<string, number>; souls: number } {
  const def = PIECE[id];
  const mats: Record<string, number> = {};
  for (const m in def?.cost ?? {}) mats[m] = Math.ceil(def!.cost[m]! * B.cost.mats);
  if (!def) return { mats, souls: 0 };
  // the land it belongs to: the furthest land among its materials (wood3, bar3, herb3 ... are land 3's)
  let land = 0;
  for (const m in def.cost) {
    const d = /(\d+)$/.exec(m);
    if (d) land = Math.max(land, Number(d[1]));
  }
  const share = B.cost.piece[id] ?? (def.store !== undefined ? B.cost.piece.store : undefined) ?? B.cost.piece[def.cat] ?? 0;
  const floor = priceFloor(_run, _who, land, share!, true);
  return { mats, souls: Math.round(Math.max((def.souls ?? 0) * B.cost.souls, floor)) };
}

/** how many of a piece exist: in an own-camps world, how many this player built (limits are per camp) */
export function ownCount(run: Run, who: string, id: string): number {
  if (!isSplit(run)) return pieceIndex(run.world).counts[id] ?? 0;
  let n = 0;
  for (const k in run.world.pieces) {
    const pc = run.world.pieces[k]!;
    if (pc.id === id && (pc.o ?? HOST) === who) n++;
  }
  return n;
}

/** herbs a planter has ready */
export function planterReady(run: Run, x: number, y: number): { mat: string; n: number } {
  const pc = run.world.pieces[key(x, y)];
  if (!pc || pc.id !== 'planter') return { mat: 'herb0', n: 0 };
  const b = Math.min(5, genAt(run.world.seed, x, y).b);
  const since = run.t - (typeof pc.d === 'number' ? pc.d : run.t);
  return { mat: `herb${BIOMES[b]!.tier}`, n: Math.min(8, Math.floor(since / 75)) };
}

// ------------------------------------------------------------------ what built things keep out

/** a `gone` time far in the future: a node under a floor, a piece or inside a room never grows back */
export const SEALED = 1e12;
let sealRev = -1;
let sealSeed = -1;
/** no tree, rock, ore or bush stands (or regrows) under a floor or a piece, or anywhere inside a room. Runs when the
 *  world's buildings change (world.rev); what it clears stays cleared. */
export function sealNodes(w: WorldState): void {
  if (w.rev === sealRev && w.seed === sealSeed) return;
  sealRev = w.rev;
  sealSeed = w.seed;
  const seal = (k: string): void => {
    if (w.gone[k] === SEALED) return;
    const [x, y] = unkey(k);
    if (!NODE.has(genAt(w.seed, x, y).o)) return;
    w.gone[k] = SEALED;
    delete w.nhp[k];
  };
  for (const k in w.floors) seal(k);
  for (const k in w.pieces) seal(k);
  for (const k of rooms(w).inside) seal(k);
}

/** is this spot inside a closed room? */
export function indoors(w: WorldState, x: number, y: number): boolean {
  const r = rooms(w);
  return r.count > 0 && r.inside.has(key(Math.floor(x), Math.floor(y)));
}

/** the nearest spot an enemy may stand that is not inside a room (or the spot itself when it already is one) */
export function outsideSpot(w: WorldState, x: number, y: number, t: number, fly = false): [number, number] {
  if (!indoors(w, x, y)) return [x, y];
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  for (let r = 1; r <= 24; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const tx = fx + dx;
        const ty = fy + dy;
        if (indoors(w, tx, ty) || blocked(w, tx, ty, t, true, fly)) continue;
        return [tx + 0.5, ty + 0.5];
      }
  return [x, y];
}
