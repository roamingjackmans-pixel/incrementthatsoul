// Universes: starting one, fleeing one (ascension), and the Echoes that carry over.
import { B } from '../data/balance';
import { DIFFS, ECHO, ECHOES, GENS, type EchoDef } from '../data/economy';
import { BASE } from '../data/items';
import { PRESETS, asLook } from '../data/looks';
import { itemPower, modsOf } from './mods';
import { ensureCamp, isSplit } from './camp';
import { giveTools, heldWeapon } from './pack';
import { hash32 } from './rng';
import { newPlayer } from './sim';
import { SLOTS, type Item, type Look, type PlayerState, type Profile, type Run, type Settings } from './types';
import { newWorld } from './world';

export const PROFILE_VERSION = 4;
export const RUN_VERSION = 4;

export const DEFAULT_SETTINGS: Settings = { music: 0.5, sfx: 0.7, shake: true, motion: true, numbers: true, zoom: 0, light: true, assist: true, hints: true };

export function newProfile(): Profile {
  return {
    v: PROFILE_VERSION, updated: 0, salt: 0, name: 'Wanderer', look: { ...PRESETS[0]! }, run: null, echoes: 0, echoTotal: 0, echo: {}, universes: 0, wins: {}, shattered: 0, ach: {}, life: {}, heir: [], seen: {}, fog: {},
    settings: { ...DEFAULT_SETTINGS }, diff: 4, split: 0, totals: { runs: 0, sec: 0 },
  };
}

export function newRun(o: { seed: number; universe: number; diff: number; echo: Record<string, number>; achN: number; hostId: string; name: string; look: Look | number; heir?: Item[] }): Run {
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
    // a weapon goes on the hand bar (in hand), other pieces are worn
    if (slot === 'weapon' && p.bar.includes(null)) {
      const i = p.bar.indexOf(null);
      p.bar[i] = { k: 'item', it: copy };
      if (!p.bar.some((h, j) => j < i && h?.k === 'item')) p.hand = i;
    } else if (slot && slot !== 'weapon' && slot !== 'tool' && !p.eq[slot]) p.eq[slot] = copy;
    else p.bag.push(copy);
  }
  return run;
}

/** someone joins: a newcomer gets the look they bring; someone coming back keeps the one they made in this world */
export function addPlayer(run: Run, id: string, name: string, look: Look | number): PlayerState {
  const old = run.players[id];
  if (old) {
    old.on = old.wait ? 0 : 1;
    old.name = name;
    return old;
  }
  const p = newPlayer(id, name, asLook(look));
  run.players[id] = p;
  // a starting axe and pickaxe (Tool Memory) go on the new player's hand bar
  if (!isSplit(run)) {
    const st = Math.min(6, modsOf(run).startTool);
    giveTools(run, p, st, st);
  }
  // an own-camps world: a newcomer gets a camp of their own (a Soulstone on the next free site, with the same
  // starting gifts the host's camp had) and starts beside it. Someone coming back keeps theirs.
  const camp = ensureCamp(run, id);
  if (camp) {
    if (!camp.earned && !camp.ups.length) {
      const m = modsOf(run, camp);
      if (m.startSouls > 0) camp.souls = 500 * Math.pow(B.tree.pockets.v, m.startSouls - 1);
      if (m.startGen > 0) for (const g of GENS.slice(0, 4)) camp.gens[g.id] = m.startGen;
      if (m.startTool > 0) camp.axe = camp.pick = Math.min(6, m.startTool);
    }
    const st = Math.min(6, modsOf(run, camp).startTool);
    giveTools(run, p, st, st);
    p.x = camp.x + 0.5;
    p.y = camp.y + 4.5;
    return p;
  }
  // late joiners stand in a ring around the spawn point
  const n = Object.keys(run.players).length - 1;
  p.x += Math.cos(n * 1.6) * (n ? 1.4 : 0);
  p.y += Math.sin(n * 1.6) * (n ? 1.4 : 0);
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
  // what is worn, and the weapon in hand (or else the best one on the hand bar)
  const worn = SLOTS.map((s) => p.eq[s]).filter((x): x is Item => !!x);
  const bar = (p.bar ?? []).map((h) => (h?.k === 'item' ? h.it : null)).filter((x): x is Item => !!x && BASE[x.b]?.slot === 'weapon');
  const hand = heldWeapon(p) ?? bar.sort((a, b) => itemPower(b) - itemPower(a))[0];
  if (hand && !worn.includes(hand)) worn.push(hand);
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
  // each save has its own salt, so two saves (or two players) never grow the same world
  const s = seed ?? hash32((Math.imul(profile.salt >>> 0, 2246822519) ^ Math.imul(profile.totals.runs + 1, 2654435761) ^ Math.imul(universe, 97)) >>> 0);
  const run = newRun({ seed: s, universe, diff: profile.diff, echo: profile.echo, achN: Object.keys(profile.ach).length, hostId, name: profile.name, look: profile.look, heir: profile.heir });
  // how friends share this world is chosen when it starts and never changes
  run.split = profile.split ? 1 : 0;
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
