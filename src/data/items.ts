// Gear: seven weapon kinds, two off-hands, three armour pieces, trinkets and charms, each in eight tiers. Every
// crafted piece rolls a quality, each of its stats, and (from Fine up) extra affixes.
import type { Slot } from '../core/types';
import { GEAR_TIERS, TIER_NAMES, tierPow } from './balance';

export type Stat =
  | 'dmg' | 'armor' | 'hp' | 'crit' | 'critd' | 'haste' | 'speed' | 'ls' | 'regen' | 'stam' | 'thorns'
  | 'click' | 'gen' | 'luck' | 'find' | 'gather' | 'cdr' | 'light';

export const STAT_NAME: Record<Stat, string> = {
  dmg: 'Damage', armor: 'Armour', hp: 'Health', crit: 'Crit chance', critd: 'Crit damage', haste: 'Attack speed', speed: 'Move speed',
  ls: 'Life steal', regen: 'Health regen', stam: 'Stamina', thorns: 'Thorns', click: 'Soulstone strike', gen: 'Auto-breakers',
  luck: 'Crafting luck', find: 'Souls from kills', gather: 'Gathering', cdr: 'Skill cooldown', light: 'Light',
};
/** stats shown as a percentage */
export const PCT: Partial<Record<Stat, 1>> = { crit: 1, critd: 1, haste: 1, speed: 1, ls: 1, click: 1, gen: 1, find: 1, gather: 1, cdr: 1 };

export type WeaponKind = 'fist' | 'sword' | 'axe' | 'spear' | 'dagger' | 'hammer' | 'bow' | 'staff';

export interface WeaponDef {
  kind: WeaponKind;
  name: string;
  /** damage multiplier, swings a second, reach in tiles, arc in radians (0 = projectile) */
  dm: number;
  rate: number;
  reach: number;
  arc: number;
  /** projectile speed for bows and staffs */
  proj?: number;
  pierce?: number;
  skill: { name: string; desc: string; cd: number };
  crit?: number;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  fist: { kind: 'fist', name: 'Fists', dm: 1, rate: 2.6, reach: 1.25, arc: 1.5, skill: { name: 'Haymaker', desc: 'One big punch that knocks enemies back.', cd: 5 } },
  sword: { kind: 'sword', name: 'Sword', dm: 1, rate: 2.2, reach: 1.8, arc: 2, skill: { name: 'Whirl', desc: 'Spin and hit everything around you twice as hard.', cd: 6 } },
  axe: { kind: 'axe', name: 'Battleaxe', dm: 1.55, rate: 1.35, reach: 1.7, arc: 1.8, skill: { name: 'Cleave', desc: 'Throw a spinning axe that cuts through a line of enemies.', cd: 7 } },
  spear: { kind: 'spear', name: 'Spear', dm: 1.1, rate: 1.9, reach: 2.8, arc: 0.55, skill: { name: 'Lunge', desc: 'Dash forward through enemies.', cd: 5 } },
  dagger: { kind: 'dagger', name: 'Dagger', dm: 0.58, rate: 4.2, reach: 1.35, arc: 1.4, crit: 15, skill: { name: 'Flurry', desc: 'Six quick stabs, each a likely crit.', cd: 6 } },
  hammer: { kind: 'hammer', name: 'Warhammer', dm: 2.3, rate: 0.9, reach: 1.9, arc: 6.3, skill: { name: 'Quake', desc: 'Slam the ground: a wide shock that stuns.', cd: 9 } },
  bow: { kind: 'bow', name: 'Bow', dm: 0.95, rate: 1.8, reach: 11, arc: 0, proj: 16, skill: { name: 'Volley', desc: 'Loose five arrows in a fan.', cd: 6 } },
  staff: { kind: 'staff', name: 'Staff', dm: 0.8, rate: 1.6, reach: 10, arc: 0, proj: 11, pierce: 3, skill: { name: 'Nova', desc: 'A ring of bolts bursts out of you.', cd: 8 } },
};

export interface BaseDef {
  id: string;
  name: string;
  /** 'tool': an axe or pickaxe, carried on the hand bar like a weapon */
  slot: Slot | 'tool';
  tier: number;
  kind: string;
  /** [stat, value at Common with a middle roll] */
  stats: [Stat, number][];
  weapon?: WeaponKind;
  /** an axe or a pickaxe (tier = the tool tier, 1..6) */
  tool?: 'axe' | 'pick';
}

const W: [WeaponKind, string[]][] = [
  ['sword', ['Shortblade', 'Sword', 'Longsword', 'Moonblade', 'Rimeblade', 'Flamberge', 'Voidedge', 'Soulbrand']],
  ['axe', ['Hatchet', 'Axe', 'Battleaxe', 'Crescent Axe', 'Glacier Axe', 'Cinder Axe', 'Void Cleaver', 'Soulreaver']],
  ['spear', ['Pointed Stick', 'Spear', 'Pike', 'Moonlance', 'Icicle Pike', 'Ember Lance', 'Void Lance', 'Soulpiercer']],
  ['dagger', ['Shiv', 'Dirk', 'Stiletto', 'Moonfang', 'Frostbite', 'Emberfang', 'Voidfang', 'Soulneedle']],
  ['hammer', ['Club', 'Mallet', 'Maul', 'Moonhammer', 'Avalanche', 'Forgehammer', 'Voidbreaker', 'Soulcrusher']],
  ['bow', ['Short Bow', 'Bow', 'Longbow', 'Moonbow', 'Frostbow', 'Emberbow', 'Voidbow', 'Soulstring']],
  ['staff', ['Twig Wand', 'Staff', 'Runed Staff', 'Moonstaff', 'Frost Staff', 'Ember Staff', 'Void Staff', 'Soulspire']],
];

export const BASES: BaseDef[] = [];
for (let t = 0; t < GEAR_TIERS; t++) {
  const p = tierPow(t);
  const T = TIER_NAMES[t]!;
  for (const [kind, names] of W) BASES.push({ id: `${kind}${t}`, name: `${T} ${names[t]}`, slot: 'weapon', tier: t, kind, weapon: kind, stats: [['dmg', 6 * p * WEAPONS[kind].dm]] });
  BASES.push(
    { id: `shield${t}`, name: `${T} Shield`, slot: 'offhand', tier: t, kind: 'shield', stats: [['armor', 5 * p], ['hp', 8 * p]] },
    { id: `lantern${t}`, name: `${T} Lantern`, slot: 'offhand', tier: t, kind: 'lantern', stats: [['light', 2 + t * 0.5], ['find', 8 + t * 4], ['click', 6 + t * 4]] },
    { id: `helm${t}`, name: `${T} Helm`, slot: 'helm', tier: t, kind: 'helm', stats: [['armor', 4 * p], ['hp', 8 * p]] },
    { id: `chest${t}`, name: `${T} Cuirass`, slot: 'chest', tier: t, kind: 'chest', stats: [['armor', 7 * p], ['hp', 16 * p]] },
    { id: `legs${t}`, name: `${T} Greaves`, slot: 'legs', tier: t, kind: 'legs', stats: [['armor', 4 * p], ['hp', 10 * p], ['speed', 2 + t * 0.5]] },
    { id: `ring${t}`, name: `${T} Ring`, slot: 'trinket', tier: t, kind: 'ring', stats: [['crit', 4 + t], ['critd', 15 + t * 6], ['dmg', 1.2 * p]] },
    { id: `charm${t}`, name: `${T} Soul Charm`, slot: 'charm', tier: t, kind: 'charm', stats: [['click', 10 + t * 8], ['gen', 4 + t * 3], ['luck', 2 + t * 1.5]] },
  );
}
export const TOOL_NAMES = ['', 'Flint', 'Copper', 'Iron', 'Moonsilver', 'Frostite', 'Emberite'];
/** axes and pickaxes: items each player makes and carries (no stats, no quality; never dropped by creatures) */
export const TOOL_BASES: BaseDef[] = [];
for (let k = 1; k < TOOL_NAMES.length; k++)
  TOOL_BASES.push(
    { id: `axe_${k}`, name: `${TOOL_NAMES[k]} Wood Axe`, slot: 'tool', tier: k, kind: 'tool', tool: 'axe', stats: [] },
    { id: `pick_${k}`, name: `${TOOL_NAMES[k]} Pickaxe`, slot: 'tool', tier: k, kind: 'tool', tool: 'pick', stats: [] },
  );
export const BASE: Record<string, BaseDef> = Object.fromEntries([...BASES, ...TOOL_BASES].map((b) => [b.id, b]));

export const QUALITY = [
  { name: 'Crude', mul: 0.8, aff: 0, c: '#9a9088' },
  { name: 'Common', mul: 1, aff: 0, c: '#f4e6c8' },
  { name: 'Fine', mul: 1.16, aff: 1, c: '#7fe07a' },
  { name: 'Superior', mul: 1.34, aff: 1, c: '#6fb6ff' },
  { name: 'Epic', mul: 1.56, aff: 2, c: '#c38cff' },
  { name: 'Legendary', mul: 1.85, aff: 3, c: '#ffb04a' },
  { name: 'Mythic', mul: 2.3, aff: 4, c: '#ff5a7a' },
  { name: 'Ascendant', mul: 3, aff: 5, c: '#7ff6ff' },
] as const;
/** chance weights of each quality at luck 0 */
export const QUALITY_W = [30, 42, 18, 7, 2.2, 0.6, 0.15, 0.03];
/** each point of luck multiplies a quality's weight by this, per quality step */
export const LUCK_STEP = 0.012;

export interface AffixDef {
  id: string;
  name: string;
  stat: Stat;
  lo: number;
  hi: number;
  /** grows with gear tier (flat stats) */
  scale?: 1;
  slots?: Slot[];
}

export const AFFIXES: AffixDef[] = [
  { id: 'keen', name: 'Keen', stat: 'crit', lo: 3, hi: 9 },
  { id: 'cruel', name: 'Cruel', stat: 'critd', lo: 12, hi: 40 },
  { id: 'swift', name: 'Swift', stat: 'haste', lo: 4, hi: 14 },
  { id: 'fleet', name: 'Fleet', stat: 'speed', lo: 3, hi: 9 },
  { id: 'thirsty', name: 'Thirsting', stat: 'ls', lo: 1, hi: 4 },
  { id: 'hale', name: 'Hale', stat: 'hp', lo: 6, hi: 14, scale: 1 },
  { id: 'warded', name: 'Warded', stat: 'armor', lo: 2, hi: 5, scale: 1 },
  { id: 'savage', name: 'Savage', stat: 'dmg', lo: 0.8, hi: 2, scale: 1 },
  { id: 'mending', name: 'Mending', stat: 'regen', lo: 0.3, hi: 0.9, scale: 1 },
  { id: 'tireless', name: 'Tireless', stat: 'stam', lo: 8, hi: 24 },
  { id: 'thorned', name: 'Thorned', stat: 'thorns', lo: 1.5, hi: 4, scale: 1 },
  { id: 'striking', name: 'Stone-striking', stat: 'click', lo: 8, hi: 30 },
  { id: 'binding', name: 'Binding', stat: 'gen', lo: 3, hi: 10 },
  { id: 'lucky', name: 'Lucky', stat: 'luck', lo: 2, hi: 8 },
  { id: 'reaping', name: 'Reaping', stat: 'find', lo: 6, hi: 22 },
  { id: 'foraging', name: 'Foraging', stat: 'gather', lo: 6, hi: 20 },
  { id: 'focused', name: 'Focused', stat: 'cdr', lo: 4, hi: 12 },
];
export const AFFIX: Record<string, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));
