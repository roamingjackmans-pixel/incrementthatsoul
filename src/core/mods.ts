// Adds up everything that changes a number: upgrades, Path ranks, Pacts, ascension levels, achievements, fallen
// bosses, lit shrines, freed people, Comfort, difficulty, and each player's gear.
import { B, tierPow } from '../data/balance';
import { BIOMES } from '../data/biomes';
import { DIFFS, ECHO, PACT, PATH, UPGRADE, type Eff } from '../data/economy';
import { AFFIX, BASE, QUALITY, WEAPONS, type Stat, type WeaponDef } from '../data/items';
import { PIECE } from '../data/pieces';
import { econOf, isSplit, ownerOf, stoneAt } from './camp';
import { heldWeapon } from './pack';
import type { Econ, Item, PlayerState, Run } from './types';
import { unkey } from './world';

export interface Mods {
  genMul: Record<string, number>;
  syn: { a: string; b: string; v: number }[];
  genAll: number;
  clickMul: number;
  clickSps: number;
  /** multiplies the whole of every strike (the Path of Might) */
  strikeAll: number;
  soulAll: number;
  killSouls: number;
  /** above 0: souls from kills also crack the Soulstone, as if freed from it (Blood Tithe) */
  killStone: number;
  dmg: number;
  hp: number;
  luck: number;
  qcap: number;
  craftCost: number;
  gather: number;
  hunt: number;
  potion: number;
  achMul: number;
  autoStrike: number;
  startSouls: number;
  startGen: number;
  startTool: number;
  heir: number;
  echo: number;
  shop: number;
  comfortMul: number;
  speed: number;
  stam: number;
  pathCost: number;
  cleanMul: number;
  comfort: number;
  key: string;
}

/** modifiers that add; every other one multiplies */
const ADD = new Set(['killStone', 'clickSps', 'luck', 'qcap', 'achMul', 'autoStrike', 'startSouls', 'startGen', 'startTool', 'heir', 'comfortMul']);

function blank(): Mods {
  return {
    genMul: {}, syn: [], genAll: 1, clickMul: 1, clickSps: 0, strikeAll: 1, soulAll: 1, killSouls: 1, killStone: 0, dmg: 1, hp: 1, luck: 0, qcap: 0, craftCost: 1, gather: 1, hunt: 1, potion: 1,
    achMul: 1, autoStrike: 0, startSouls: 0, startGen: 0, startTool: 0, heir: 0, echo: 1, shop: 1, comfortMul: 1, speed: 1, stam: 1, pathCost: 1, cleanMul: 1, comfort: 0, key: '',
  };
}

function apply(m: Mods, e: Eff, times = 1): void {
  if (e.k === 'genMul') {
    m.genMul[e.id!] = (m.genMul[e.id!] ?? 1) * Math.pow(e.v, times);
    return;
  }
  if (e.k === 'syn') {
    m.syn.push({ a: e.id!, b: e.id2!, v: e.v });
    return;
  }
  const o = m as unknown as Record<string, number>;
  if (!(e.k in o)) return;
  if (ADD.has(e.k)) o[e.k] = o[e.k]! + e.v * times;
  else o[e.k] = o[e.k]! * Math.pow(e.v, times);
}

/** Path ranks are stored in run.ups as `@might`, `@legion`, `@craft`, one entry per rank, in the order bought */
export function pathRank(ec: Econ, id: string): number {
  let n = 0;
  const tag = '@' + id;
  for (const u of ec.ups) if (u === tag) n++;
  return n;
}

const comfortCache = new Map<string, number>();
let comfortKey = '';
/** distinct cosy things within 14 steps of a Soulstone (the host's, or the given camp's) */
export function comfort(run: Run, ec: Econ = run): number {
  const { x: C0, y: C1 } = stoneAt(run, ec);
  const ck = `${run.world.seed}|${run.world.rev}`;
  if (ck !== comfortKey) {
    comfortKey = ck;
    comfortCache.clear();
  }
  const hit = comfortCache.get(`${C0},${C1}`);
  if (hit !== undefined) return hit;
  const seen = new Set<string>();
  for (const k in run.world.pieces) {
    const p = PIECE[run.world.pieces[k]!.id];
    if (!p?.comfort) continue;
    const [x, y] = unkey(k);
    if (Math.abs(x - C0) <= 14 && Math.abs(y - C1) <= 14) seen.add(p.id);
  }
  for (const k in run.world.floors) {
    const p = PIECE[run.world.floors[k]!];
    if (!p?.comfort) continue;
    const [x, y] = unkey(k);
    if (Math.abs(x - C0) <= 14 && Math.abs(y - C1) <= 14) seen.add(p.id);
  }
  const v = Math.min(B.comfort.max, seen.size);
  comfortCache.set(`${C0},${C1}`, v);
  return v;
}

/** the Echo levels as a short string (two trees with the same total must not share a cache entry) */
function echoKey(echo: Record<string, number>): string {
  let s = '';
  for (const id in echo) s += id + echo[id] + ',';
  return s;
}

const modsCache = new Map<string, Mods>();
/** every modifier for one camp (the host's, or in a shared world everyone's, by default) */
export function modsOf(run: Run, ec: Econ = run): Mods {
  const cf = comfort(run, ec);
  // what was bought only ever grows within a universe, so its length and newest entry stand for all of it
  const k = `${run.seed}|${ownerOf(run, ec)}|${ec.ups.length}:${ec.ups[ec.ups.length - 1] ?? ''}|${ec.pacts.join(',')}|${run.achN}|${Object.keys(run.bosses).length}|${Object.keys(run.shrines).length}|${run.freed}|${run.spirits}|${cf}|${run.diff}|${ec.clean}|${echoKey(run.echo)}`;
  const hit = modsCache.get(k);
  if (hit) return hit;
  const m = blank();
  m.key = k;
  for (const id of ec.ups) {
    if (id[0] === '@') continue;
    const u = UPGRADE[id];
    if (u) for (const e of u.eff) apply(m, e);
  }
  for (const pid of ['might', 'legion', 'craft']) {
    const r = pathRank(ec, pid);
    const def = PATH[pid]!;
    for (let i = 0; i < r && i < def.ranks.length; i++) for (const e of def.ranks[i]!.eff) apply(m, e);
  }
  for (const id of ec.pacts) for (const e of PACT[id]?.eff ?? []) apply(m, e);
  for (const id in run.echo) {
    const def = ECHO[id];
    const lvl = run.echo[id]!;
    if (def && lvl > 0) for (const e of def.eff) apply(m, e, lvl);
  }
  const d = DIFFS[run.diff] ?? DIFFS[4]!;
  m.comfort = cf;
  m.soulAll *= d.souls;
  m.soulAll *= 1 + run.achN * B.ach.souls * m.achMul;
  m.soulAll *= Math.pow(1.5, Object.keys(run.bosses).length);
  m.soulAll *= Math.pow(1.25, Object.keys(run.shrines).length);
  m.soulAll *= 1 + run.freed * 0.02 + run.spirits * 0.01;
  m.soulAll *= 1 + cf * B.comfort.per * m.comfortMul;
  m.dmg *= Math.pow(1.1, Object.keys(run.shrines).length);
  m.hunt /= d.hunt;
  if (ec.clean) m.soulAll *= B.stone.cleanMul * m.cleanMul;
  if (modsCache.size > 64) modsCache.clear();
  modsCache.set(k, m);
  return m;
}

// ------------------------------------------------------------------ gear

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** every stat a piece of gear gives, with its quality, rolls, affixes and temper counted */
export function itemStats(it: Item): [Stat, number][] {
  const base = BASE[it.b];
  if (!base) return [];
  const q = QUALITY[it.q] ?? QUALITY[1]!;
  const temper = 1 + B.gear.temperStep * it.l;
  const out: [Stat, number][] = base.stats.map(([s, v], i) => [s, v * q.mul * lerp(B.gear.rollLo, B.gear.rollHi, it.r[i] ?? 0.5) * temper]);
  for (const [id, roll] of it.a) {
    const a = AFFIX[id];
    if (a) out.push([a.stat, lerp(a.lo, a.hi, roll) * (a.scale ? tierPow(base.tier) : 1) * temper]);
  }
  return out;
}

/** one number to compare gear by */
export function itemPower(it: Item): number {
  const base = BASE[it.b];
  if (!base) return 0;
  const q = QUALITY[it.q] ?? QUALITY[1]!;
  const avg = it.r.length ? it.r.reduce((a, b) => a + b, 0) / it.r.length : 0.5;
  return Math.round(10 * tierPow(base.tier) * q.mul * lerp(B.gear.rollLo, B.gear.rollHi, avg) * (1 + B.gear.temperStep * it.l) * (1 + 0.06 * it.a.length));
}

export function itemName(it: Item): string {
  const base = BASE[it.b];
  if (base?.tool) return base.name;
  const q = QUALITY[it.q] ?? QUALITY[1]!;
  const pre = it.a[0] ? AFFIX[it.a[0][0]]?.name + ' ' : '';
  return `${q.name} ${pre}${base?.name ?? it.b}${it.l ? ` +${it.l}` : ''}`;
}

export interface PStats {
  maxHp: number;
  maxSt: number;
  dmg: number;
  armor: number;
  crit: number;
  critd: number;
  rate: number;
  speed: number;
  ls: number;
  regen: number;
  thorns: number;
  click: number;
  gen: number;
  luck: number;
  find: number;
  gather: number;
  cdr: number;
  light: number;
  weapon: WeaponDef;
  wtier: number;
}

const statCache = new Map<string, { k: string; s: PStats }>();

export function playerStats(run: Run, p: PlayerState): PStats {
  const m = modsOf(run, econOf(run, p.id));
  // worn pieces always count; of the hand bar only the weapon in hand does
  const hand = heldWeapon(p);
  const worn: Item[] = [];
  for (const slot in p.eq) {
    const it = p.eq[slot as keyof typeof p.eq];
    if (it && slot !== 'weapon') worn.push(it);
  }
  if (hand) worn.push(hand);
  let k = m.key;
  // the base id too: a new universe numbers its items from 1 again, so a uid alone can name a different piece
  for (const it of worn) k += `|${it.b}.${it.uid}.${it.l}.${it.q}.${it.r.join(',')}.${it.a.map((a) => a.join(':')).join(',')}`;
  for (const f of p.food) k += '|' + f[0];
  const hit = statCache.get(p.id);
  if (hit && hit.k === k) return hit.s;
  const sum: Partial<Record<Stat, number>> = {};
  for (const it of worn) for (const [s, v] of itemStats(it)) sum[s] = (sum[s] ?? 0) + v;
  const g = (s: Stat): number => sum[s] ?? 0;
  const wb = hand ? BASE[hand.b] : null;
  const weapon = WEAPONS[wb?.weapon ?? 'fist'];
  let foodHp = 1;
  let foodRegen = 0;
  let fury = 1;
  let haste = 0;
  let luck = 0;
  for (const [id] of p.food) {
    if (id.startsWith('food')) {
      const t = Number(id.slice(4));
      foodHp = 1.2 + 0.08 * t;
      foodRegen = 0.5 * tierPow(t);
    } else if (id === 'elixirFury') fury = 1.5;
    else if (id === 'elixirHaste') haste = 20;
    else if (id === 'elixirLuck') luck = 40;
  }
  const s: PStats = {
    maxHp: Math.round((B.player.hp + g('hp')) * m.hp * foodHp),
    maxSt: Math.round((B.player.st + g('stam'))),
    dmg: (g('dmg') || B.player.fistDmg) * m.dmg * fury,
    armor: g('armor') * m.hp,
    crit: Math.min(75, 5 + g('crit') + (weapon.crit ?? 0)),
    critd: 50 + g('critd'),
    rate: weapon.rate * (1 + (g('haste') + haste) / 100),
    speed: B.player.speed * m.speed * (1 + (Math.min(40, g('speed')) + haste * 0.5) / 100),
    ls: Math.min(15, g('ls')),
    regen: (B.player.regen + g('regen') + foodRegen) * m.hp,
    thorns: g('thorns') * m.dmg,
    click: g('click'),
    gen: g('gen'),
    luck: g('luck') + m.luck + luck,
    find: g('find'),
    gather: m.gather * (1 + g('gather') / 100),
    cdr: Math.min(60, g('cdr')),
    light: g('light'),
    weapon,
    wtier: wb?.tier ?? 0,
  };
  statCache.set(p.id, { k, s });
  return s;
}

/** enemies of a land are a fifth weaker once its shrine is lit */
export function shrineWeak(run: Run, biome: number): number {
  return run.shrines[BIOMES[biome]?.id ?? ''] ? 0.8 : 1;
}

/** the best gen bonus from gear among players who are here (auto-breakers listen to whoever is home). In an own-camps
 *  world a camp listens only to its owner (pass the economy). */
export function teamGear(run: Run, ec: Econ = run): { gen: number; click: number } {
  let gen = 0;
  let click = 0;
  const own = isSplit(run) ? ownerOf(run, ec) : '';
  for (const id in run.players) {
    const p = run.players[id]!;
    if (!p.on || (own && id !== own)) continue;
    const s = playerStats(run, p);
    gen = Math.max(gen, s.gen);
    click = Math.max(click, s.click);
  }
  return { gen, click };
}
