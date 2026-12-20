// Universes: starting one, fleeing one (ascension), and the Echoes that carry over.
import { B } from '../data/balance';
import { DIFFS, ECHO, ECHOES, GENS, type EchoDef } from '../data/economy';
import { BASE } from '../data/items';
import { itemPower, modsOf } from './mods';
import { hash32 } from './rng';
import { newPlayer } from './sim';
import { SLOTS, type Item, type PlayerState, type Profile, type Run, type Settings } from './types';
import { newWorld } from './world';

export const PROFILE_VERSION = 1;
export const RUN_VERSION = 1;

export const DEFAULT_SETTINGS: Settings = { music: 0.5, sfx: 0.7, shake: true, motion: true, numbers: true, zoom: 0, light: true, assist: true, hints: true };

export function newProfile(): Profile {
  return {
    v: PROFILE_VERSION, updated: 0, name: 'Wanderer', look: 0, run: null, echoes: 0, echoTotal: 0, echo: {}, universes: 0, wins: {}, shattered: 0, ach: {}, life: {}, heir: [], seen: {},
    settings: { ...DEFAULT_SETTINGS }, diff: 4, totals: { runs: 0, sec: 0 },
  };
}

export function newRun(o: { seed: number; universe: number; diff: number; echo: Record<string, number>; achN: number; hostId: string; name: string; look: number; heir?: Item[] }): Run {
  const run: Run = {
    v: RUN_VERSION, seed: o.seed >>> 0, universe: o.universe, diff: o.diff, t: 0, souls: 0, earned: 0, stone: 0, clean: 0, gens: {}, ups: [], pacts: [], mats: {}, axe: 0, pick: 0, forge: 0, hunt: 0, king: 0, won: '',
    bosses: {}, shrines: {}, freed: 0, spirits: 0, raids: 0, ritual: 0, flags: {}, world: newWorld(o.seed >>> 0), players: {}, enemies: [], shots: [], nextId: 1, rng: {}, echo: { ...o.echo }, achN: o.achN, dayOff: B.day.len * 0.12, stats: {},
  };
  const m = modsOf(run);
  if (m.startSouls > 0) run.souls = 500 * Math.pow(B.tree.pockets.v, m.startSouls - 1);
  if (m.startGen > 0) for (const g of GENS.slice(0, 4)) run.gens[g.id] = m.startGen;
  if (m.startTool > 0) run.axe = run.pick = Math.min(6, m.startTool);
  const p = addPlayer(run, o.hostId, o.name, o.look);
  for (const it of o.heir ?? []) {
    const slot = BASE[it.b]?.slot;
    const copy: Item = { ...it, uid: run.nextId++, r: [...it.r], a: it.a.map((x) => [x[0], x[1]] as [string, number]) };
    if (slot && !p.eq[slot]) p.eq[slot] = copy;
    else p.bag.push(copy);
  }
  return run;
}

export function addPlayer(run: Run, id: string, name: string, look: number): PlayerState {
  const old = run.players[id];
  if (old) {
    old.on = 1;
    old.name = name;
    old.look = look;
    return old;
  }
  const p = newPlayer(id, name, look);
  // late joiners stand in a ring around the spawn point
  const n = Object.keys(run.players).length;
  p.x += Math.cos(n * 1.6) * (n ? 1.4 : 0);
  p.y += Math.sin(n * 1.6) * (n ? 1.4 : 0);
  run.players[id] = p;
  return p;
}

export type FleeHow = 'rift' | 'tear' | 'caught' | 'win';

/** Echoes this universe is worth right now */
export function echoGain(run: Run, how: FleeHow): number {
  if (run.earned < B.echo.base) return 0;
  const d = DIFFS[run.diff] ?? DIFFS[4]!;
  const base = B.echo.k * Math.pow(run.earned / B.echo.base, B.echo.pow) * (1 + B.echo.boss * Object.keys(run.bosses).length) * d.echo * modsOf(run).echo;
  const mul = how === 'caught' ? B.echo.caught : how === 'tear' ? 0.6 : how === 'win' ? B.echo.win : 1;
  return Math.floor(base * mul * (run.clean ? 1.5 : 1));
}

export const echoCost = (def: EchoDef, lvl: number): number => Math.ceil(def.cost * Math.pow(def.grow, lvl));

export function echoOpen(p: Profile, def: EchoDef): boolean {
  if (def.universes && p.universes < def.universes) return false;
  if (def.req && !(p.echo[def.req] ?? 0)) return false;
  return true;
}

export function buyEcho(p: Profile, id: string): boolean {
  const def = ECHO[id];
  if (!def || !echoOpen(p, def)) return false;
  const lvl = p.echo[id] ?? 0;
  if (lvl >= def.max) return false;
  const cost = echoCost(def, lvl);
  if (p.echoes < cost) return false;
  p.echoes -= cost;
  p.echo[id] = lvl + 1;
  return true;
}

/** take back every Echo spent (free: trying a different build is part of the fun) */
export function respecEcho(p: Profile): void {
  for (const def of ECHOES) {
    const lvl = p.echo[def.id] ?? 0;
    for (let i = 0; i < lvl; i++) p.echoes += echoCost(def, i);
  }
  p.echo = {};
}

/** the pieces the host is wearing that travel on, best first */
export function pickHeirlooms(run: Run, p: PlayerState): Item[] {
  const n = modsOf(run).heir;
  if (n <= 0) return [];
  const worn = SLOTS.map((s) => p.eq[s]).filter((x): x is Item => !!x);
  worn.sort((a, b) => (BASE[b.b]?.slot === 'weapon' ? 1e18 : 0) + itemPower(b) - ((BASE[a.b]?.slot === 'weapon' ? 1e18 : 0) + itemPower(a)));
  return worn.slice(0, n);
}

/** leave this universe: bank its Echoes and keep the heirlooms. The next universe starts with startUniverse. */
export function flee(profile: Profile, hostId: string, how: FleeHow): number {
  const run = profile.run;
  if (!run) return 0;
  const gain = echoGain(run, how);
  profile.echoes += gain;
  profile.echoTotal += gain;
  profile.universes++;
  profile.totals.runs++;
  const host = run.players[hostId];
  profile.heir = host ? pickHeirlooms(run, host) : [];
  profile.life.fled = (profile.life.fled ?? 0) + 1;
  if (how === 'caught') profile.life.caught = (profile.life.caught ?? 0) + 1;
  if (gain > 0 && how !== 'caught' && (profile.life.fleeSec === undefined || run.t < profile.life.fleeSec)) profile.life.fleeSec = run.t;
  if (gain > (profile.life.bestEcho ?? 0)) profile.life.bestEcho = gain;
  profile.seen[`u${run.universe}`] = 1;
  profile.run = null;
  return gain;
}

export function startUniverse(profile: Profile, hostId: string, universe: number, seed?: number): Run {
  const s = seed ?? hash32(((profile.totals.runs + 1) * 2654435761 + universe * 97 + (profile.updated & 0xffff)) >>> 0);
  const run = newRun({ seed: s, universe, diff: profile.diff, echo: profile.echo, achN: Object.keys(profile.ach).length, hostId, name: profile.name, look: profile.look, heir: profile.heir });
  profile.heir = [];
  profile.run = run;
  return run;
}

/** record a win: a win on a harder difficulty also counts for every easier one */
export function recordWin(profile: Profile, run: Run): void {
  const cur = profile.wins[run.won] ?? 0;
  if (run.diff + 1 > cur) profile.wins[run.won] = run.diff + 1;
  profile.life.wins = (profile.life.wins ?? 0) + 1;
  if (profile.life.winSec === undefined || profile.totals.sec < profile.life.winSec) profile.life.winSec = profile.totals.sec;
  if (profile.life.winU === undefined || run.universe < profile.life.winU) profile.life.winU = run.universe;
  if (profile.life.winT === undefined || run.t < profile.life.winT) profile.life.winT = run.t;
}
