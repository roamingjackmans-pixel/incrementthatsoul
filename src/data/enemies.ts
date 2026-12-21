// Enemies are data: a body shape, colours, stats relative to their land, and a list of telegraphed attacks.
// The simulation (src/core/sim.ts) only knows attack kinds, never an enemy id.

import { B } from './balance';

export type Arch = 'blob' | 'quad' | 'biped' | 'bat' | 'plant' | 'ghost' | 'spider' | 'golem' | 'serpent' | 'caster' | 'king';

/** Every aimed attack follows its target through the wind-up and only holds still for the last B.atk.lock seconds,
 *  aimed where the target is heading (B.atk.lead): walking aside does not get you out, a well-timed roll does. */
export interface Atk {
  /** melee: a swipe in front · slam: a circle at the target · shot: aimed projectiles · nova: a ring of projectiles ·
   *  charge: dash through · summon: call helpers · leap: jump to the target and slam · sweep: a wide wedge around
   *  itself · line: long lanes out from itself (a fan, or all the way round) · rain: blasts falling one after another
   *  on and around the target · wave: a shockwave ring that spreads out from itself (roll through it) */
  k: 'melee' | 'slam' | 'shot' | 'nova' | 'charge' | 'summon' | 'leap' | 'sweep' | 'line' | 'rain' | 'wave';
  /** seconds between uses */
  cd: number;
  /** used when the target is within this many tiles */
  range: number;
  /** wind-up (the telegraph) and recovery, seconds */
  wind: number;
  rec: number;
  /** hit radius, tiles (melee: reach past its body · line: length · wave: how far it spreads) */
  r: number;
  /** damage multiplier */
  dm: number;
  /** projectiles, lanes, or blasts */
  n?: number;
  /** radians a volley or fan of lanes spreads over (a full turn or more: evenly all the way round); rain: tiles */
  spread?: number;
  /** projectile, charge or shockwave speed, tiles a second */
  spd?: number;
  sum?: string;
  /** melee and sweep: the wedge's width, radians */
  arc?: number;
  /** line: lane width, tiles */
  w?: number;
  /** goes again this many more times in a row, winding up for `again` seconds before each */
  combo?: number;
  again?: number;
  /** only below this share of health (boss phases) */
  below?: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  arch: Arch;
  /** main, dark, light, accent (eyes / glow) */
  pal: [string, string, string, string];
  /** sprite size multiplier */
  size: number;
  hp: number;
  dmg: number;
  spd: number;
  souls: number;
  aggro: number;
  atks: Atk[];
  /** [material, chance, most] */
  drops: [string, number, number][];
  fly?: 1;
  /** glows in the dark */
  glow?: string;
  /** keeps its distance */
  kite?: 1;
  boss?: 1;
  /** a land's mini-boss: lives in a den (src/core/world.ts), comes back a day after it falls, and leaves a sigil (three
   *  of them summon the land's boss) to everyone near */
  mini?: 1;
  /** a person, not a monster: never attacks and cannot be hurt */
  npc?: 1;
  /** hit radius in tiles */
  rad?: number;
  /** land tier it belongs to (set below) */
  tier: number;
}

/** `combo` more goes in a row, each winding up for `again` seconds */
const rep = (combo: number, again: number): Partial<Atk> => (combo > 0 ? { combo, again } : {});
/** the big telegraphed attacks (the ones to roll out of) hit harder: B.atk.hit */
const H = B.atk.hit;
const melee = (dm = 1, cd = 1.2, wind = 0.45, r = 1.1, combo = 0): Atk => ({ k: 'melee', cd, range: 1.6, wind, rec: 0.35, r, dm: dm * H, ...rep(combo, 0.45) });
const slam = (dm = 1.4, cd = 4, wind = 0.9, r = 3, range = 5, combo = 0): Atk => ({ k: 'slam', cd, range, wind, rec: 0.6, r, dm: dm * H, ...rep(combo, 0.6) });
const shot = (dm = 0.8, cd = 2.2, n = 1, spread = 0, spd = 9, range = 9, combo = 0): Atk => ({ k: 'shot', cd, range, wind: 0.5, rec: 0.3, r: 0.42, dm, n, spread, spd, ...rep(combo, 0.35) });
const nova = (dm = 0.7, cd = 6, n = 10, spd = 7, combo = 0): Atk => ({ k: 'nova', cd, range: 7, wind: 0.8, rec: 0.5, r: 0.38, dm, n, spd, ...rep(combo, 0.38) });
const charge = (dm = 1.3, cd = 5, spd = 15, combo = 0): Atk => ({ k: 'charge', cd, range: 8, wind: 0.7, rec: 0.7, r: 1.2, dm: dm * H, spd, ...rep(combo, 0.6) });
const summon = (sum: string, n = 2, cd = 12): Atk => ({ k: 'summon', cd, range: 12, wind: 1, rec: 0.6, r: 0, dm: 0, n, sum });
const leap = (dm = 1.5, cd = 6, r = 2.8, combo = 0): Atk => ({ k: 'leap', cd, range: 9, wind: 0.8, rec: 0.7, r, dm: dm * H, ...rep(combo, 0.7) });
const sweep = (dm = 1.2, cd = 5, wind = 0.8, r = 4, arc = 3.4, combo = 0): Atk => ({ k: 'sweep', cd, range: r * 0.9, wind, rec: 0.6, r, dm: dm * H, arc, ...rep(combo, 0.6) });
const line = (dm = 1.2, cd = 5, wind = 0.9, len = 10, w = 2.2, n = 1, spread = 0): Atk => ({ k: 'line', cd, range: Math.min(12, len * 0.8), wind, rec: 0.6, r: len, w, dm: dm * H, n, spread });
const rain = (dm = 1, cd = 6, n = 5, r = 1.8, spread = 3, combo = 0): Atk => ({ k: 'rain', cd, range: 11, wind: 0.6, rec: 0.5, r, dm: dm * H, n, spread, ...rep(combo, 0.6) });
const wave = (dm = 0.9, cd = 6, r = 8, spd = 7, combo = 0): Atk => ({ k: 'wave', cd, range: r * 0.7, wind: 0.8, rec: 0.5, r, dm: dm * H, spd, ...rep(combo, 0.6) });
const phase = (a: Atk, below: number): Atk => ({ ...a, below });
/** all the way round */
const ROUND = 6.3;

type Row = Omit<EnemyDef, 'tier'>;
const land = (tier: number, rows: Row[]): EnemyDef[] => rows.map((r) => ({ ...r, tier }));
const a = (t: number): string => `dropA${t}`;
const b = (t: number): string => `dropB${t}`;

export const ENEMIES: EnemyDef[] = [
  ...land(0, [
    { id: 'slime', name: 'Dew Slime', arch: 'blob', pal: ['#63d06a', '#38a252', '#b4f59a', '#ffffff'], size: 1, hp: 1, dmg: 0.8, spd: 2.4, souls: 1, aggro: 7, atks: [leap(1, 4.5, 2.2), melee(1, 1.6, 0.5)], drops: [[a(0), 0.7, 2]] },
    { id: 'boar', name: 'Thistle Boar', arch: 'quad', pal: ['#9a6a45', '#6b452b', '#c9966a', '#fff3d0'], size: 1.1, hp: 1.5, dmg: 1.1, spd: 3.4, souls: 1.5, aggro: 8, atks: [charge(1.3, 4.5, 13, 1), melee(0.9, 1.3, 0.45)], drops: [[b(0), 0.8, 2]] },
    { id: 'sprout', name: 'Spitting Sprout', arch: 'plant', pal: ['#4aa54a', '#2f7a3c', '#9ad765', '#ff5a7a'], size: 1, hp: 0.8, dmg: 0.9, spd: 0, souls: 1.2, aggro: 9, atks: [shot(0.9, 2.4, 3, 0.45, 9), rain(0.8, 6, 3, 1.5, 2)], drops: [['herb0', 0.8, 2]] },
    { id: 'crow', name: 'Graveyard Crow', arch: 'bat', pal: ['#3a3550', '#1f1b30', '#5d5880', '#ffd84a'], size: 0.9, hp: 0.6, dmg: 0.8, spd: 4.6, souls: 1, aggro: 9, fly: 1, atks: [charge(1, 3.5, 13), melee(0.8, 1.1, 0.4)], drops: [[b(0), 0.4, 1]] },
    { id: 'wisp', name: 'Lost Wisp', arch: 'ghost', pal: ['#bfe9ff', '#7fb6d9', '#ffffff', '#3a6f8a'], size: 0.9, hp: 0.9, dmg: 1, spd: 3, souls: 2.2, aggro: 9, fly: 1, glow: '170,230,255', atks: [shot(1, 2.6, 2, 0.3, 8, 9, 1), nova(0.8, 5, 10, 6)], drops: [['shard', 0.25, 1]] },
    { id: 'bramblehide', name: 'Old Bramblehide', arch: 'quad', pal: ['#6b5a3a', '#40351f', '#9c8a5a', '#ff3a4a'], size: 2.4, hp: 1, dmg: 1, spd: 3, souls: 1, aggro: 14, boss: 1, rad: 1.1,
      atks: [charge(1.3, 5, 14, 2), slam(1.2, 6, 1, 3.4, 6, 1), sweep(1.1, 5, 0.8, 4.2, 3.4), phase(summon('boar', 2, 14), 0.6), phase(wave(0.8, 7, 9, 7, 1), 0.4), melee(1, 1.4, 0.5, 1.6)], drops: [['trophy0', 1, 1]] },
    { id: 'briarsow', name: 'Briar Sow', arch: 'quad', pal: ['#7a4a2e', '#4a2a18', '#b07a4a', '#9ad765'], size: 1.8, hp: 1, dmg: 1, spd: 3.2, souls: 1, aggro: 11, mini: 1, rad: 0.8, atks: [charge(1.4, 5, 14, 1), slam(1.2, 5, 0.9, 3, 3), rain(0.9, 7, 5, 1.6, 3), melee(1, 1.3, 0.5, 1.4)], drops: [[b(0), 1, 4], ['herb0', 0.6, 3]] },
  ]),
  ...land(1, [
    { id: 'wolf', name: 'Whisper Wolf', arch: 'quad', pal: ['#77808c', '#4a525e', '#aab3c0', '#ffe27a'], size: 1.1, hp: 1, dmg: 1.1, spd: 4.4, souls: 1.2, aggro: 10, atks: [leap(1.1, 4, 2.2), melee(1, 1, 0.45, 1, 1)], drops: [[a(1), 0.7, 2]] },
    { id: 'spider', name: 'Hush Spider', arch: 'spider', pal: ['#3d3347', '#221b2a', '#6a5a7a', '#ff4a5a'], size: 1, hp: 0.9, dmg: 0.9, spd: 3.6, souls: 1.2, aggro: 9, atks: [shot(0.8, 2.4, 3, 0.6, 9), rain(0.8, 6, 4, 1.4, 2.4), melee(1)], drops: [[b(1), 0.8, 2]] },
    { id: 'treant', name: 'Rootbound', arch: 'golem', pal: ['#5b4a30', '#3a2e1c', '#8a7448', '#9ad765'], size: 1.5, hp: 2.4, dmg: 1.5, spd: 1.8, souls: 2.4, aggro: 7, atks: [line(1.3, 4.5, 0.9, 9, 2.2, 3, 0.7), slam(1.4, 3.5, 1, 3.2, 3)], drops: [['wood1', 1, 4], ['herb1', 0.5, 2]] },
    { id: 'bandit', name: 'Hollow-eyed Woodsman', arch: 'biped', pal: ['#6d7a4a', '#3f4a33', '#b9a9a4', '#ff2a3a'], size: 1, hp: 1.2, dmg: 1.2, spd: 3.4, souls: 1.5, aggro: 9, atks: [melee(1.1, 1.1, 0.45, 1.1, 1), shot(0.8, 3.5, 3, 0.3, 12, 8, 1)], drops: [[a(1), 0.3, 1], [b(1), 0.3, 1], ['ore1', 0.3, 2]] },
    { id: 'shade', name: 'Whispering Shade', arch: 'ghost', pal: ['#4a3f6a', '#2a2344', '#7d70a8', '#e6a6ff'], size: 1, hp: 1, dmg: 1.2, spd: 3.6, souls: 2.4, aggro: 10, fly: 1, glow: '200,150,255', atks: [shot(1, 2.4, 3, 0.5, 7, 9, 1), wave(0.9, 6, 7, 6)], drops: [['shard', 0.35, 1]] },
    { id: 'weaver', name: 'Mother Weaver', arch: 'spider', pal: ['#2e2438', '#17111e', '#5a4a6e', '#ff2a4a'], size: 2.6, hp: 1, dmg: 1, spd: 3.2, souls: 1, aggro: 14, boss: 1, rad: 1.2,
      atks: [shot(0.8, 2.4, 5, 0.9, 9, 9, 1), leap(1.3, 5, 3.4, 1), line(1.2, 6, 0.9, 12, 2.4, 4, ROUND), summon('spider', 3, 12), phase(nova(0.7, 5, 16, 8, 2), 0.5), melee(1.1, 1.2, 0.45, 1.7)], drops: [['trophy1', 1, 1]] },
    { id: 'gloomstag', name: 'Gloom Stag', arch: 'quad', pal: ['#4a4038', '#2a2420', '#8a7a68', '#b0ffd0'], size: 1.9, hp: 1, dmg: 1, spd: 4, souls: 1, aggro: 12, mini: 1, rad: 0.85, glow: '170,255,210', atks: [charge(1.4, 4.5, 15, 1), leap(1.3, 6, 3), line(1.1, 6, 0.9, 10, 2.2, 3, 0.8), melee(1.1, 1.1, 0.45, 1.5)], drops: [[a(1), 1, 4], ['wood1', 0.8, 4]] },
  ]),
  ...land(2, [
    { id: 'ooze', name: 'Sorrow Ooze', arch: 'blob', pal: ['#5a6f4a', '#3a4a30', '#8aa070', '#d7ff9a'], size: 1.4, hp: 1.6, dmg: 1, spd: 2.2, souls: 1.4, aggro: 7, atks: [slam(1.1, 3.4, 0.8, 2.6, 2.5), wave(0.8, 6, 5, 5), melee(1)], drops: [[a(2), 0.8, 2]] },
    { id: 'drowned', name: 'The Drowned', arch: 'biped', pal: ['#5f7f78', '#3a524c', '#9fbfb6', '#bff3ff'], size: 1, hp: 1.2, dmg: 1.2, spd: 3, souls: 1.3, aggro: 9, atks: [melee(1.2, 1.2, 0.5, 1.2, 1), leap(1.1, 5, 2.2)], drops: [[b(2), 0.8, 2]] },
    { id: 'leech', name: 'Mire Leech', arch: 'serpent', pal: ['#6a3a4a', '#40202c', '#a8607a', '#ffd0d8'], size: 1, hp: 0.8, dmg: 1.3, spd: 4.4, souls: 1.1, aggro: 8, atks: [melee(1, 0.9, 0.38), charge(1.2, 4, 14, 1)], drops: [[a(2), 0.4, 1], ['herb2', 0.4, 1]] },
    { id: 'witch', name: 'Bell Witch', arch: 'caster', pal: ['#4a3a5a', '#2a2036', '#7d6a96', '#9bffb0'], size: 1.05, hp: 1, dmg: 1.2, spd: 2.8, souls: 2, aggro: 10, kite: 1, atks: [wave(0.8, 6, 7, 6, 1), rain(0.9, 5, 4, 1.6, 2.6), shot(1, 2.2, 1, 0, 9)], drops: [['herb2', 0.8, 3], ['shard', 0.3, 1]] },
    { id: 'bogwraith', name: 'Bog Wraith', arch: 'ghost', pal: ['#5f8a70', '#34503f', '#a6d6b6', '#eaffd0'], size: 1.1, hp: 1.1, dmg: 1.3, spd: 3.8, souls: 2.5, aggro: 10, fly: 1, glow: '150,255,190', atks: [charge(1.2, 4, 14, 1), shot(0.9, 3, 3, 0.5, 8, 9, 1)], drops: [['shard', 0.4, 1]] },
    { id: 'bellkeeper', name: 'The Bellkeeper', arch: 'caster', pal: ['#3d4a48', '#1f2a28', '#7f9a94', '#9bffb0'], size: 2.5, hp: 1, dmg: 1, spd: 2.6, souls: 1, aggro: 15, boss: 1, rad: 1.1,
      atks: [nova(0.8, 5, 18, 7, 2), slam(1.4, 4, 1.1, 3.8, 8, 2), rain(1, 6, 7, 1.8, 4), summon('drowned', 3, 13), shot(0.9, 2, 3, 0.4, 10), phase(wave(1, 5, 11, 7, 2), 0.4)], drops: [['trophy2', 1, 1]] },
    { id: 'mirehag', name: 'Mire Hag', arch: 'caster', pal: ['#4a5a3a', '#2a3420', '#8aa070', '#ffd84a'], size: 1.7, hp: 1, dmg: 1, spd: 2.8, souls: 1, aggro: 12, mini: 1, rad: 0.8, glow: '255,220,120', atks: [shot(0.8, 2.4, 3, 0.5, 9, 9, 1), rain(0.9, 6, 6, 1.6, 3.5), nova(0.7, 7, 12, 7, 1), summon('leech', 1, 18), melee(1.1, 1.2, 0.5, 1.4)], drops: [['herb2', 1, 4], [b(2), 0.8, 3]] },
  ]),
  ...land(3, [
    { id: 'frostwolf', name: 'Rime Wolf', arch: 'quad', pal: ['#c9dbe8', '#8ea6b8', '#ffffff', '#6fd6ff'], size: 1.15, hp: 1, dmg: 1.1, spd: 4.8, souls: 1.2, aggro: 11, atks: [leap(1.1, 3.6, 2, 1), melee(1, 0.9, 0.4, 1, 1)], drops: [[a(3), 0.8, 2]] },
    { id: 'icegolem', name: 'Glacier Warden', arch: 'golem', pal: ['#8ec8e6', '#5a94b4', '#d6f6ff', '#ffffff'], size: 1.7, hp: 2.8, dmg: 1.6, spd: 1.8, souls: 2.6, aggro: 8, atks: [slam(1.5, 3.4, 1, 3.4, 3.5, 1), line(1.2, 5, 0.9, 10, 2.2, 5, ROUND)], drops: [[b(3), 1, 3], ['ore3', 0.5, 2]] },
    { id: 'snowimp', name: 'Snow Imp', arch: 'biped', pal: ['#e6f0f6', '#a9bccc', '#ffffff', '#ff6a8a'], size: 0.85, hp: 0.7, dmg: 0.9, spd: 4, souls: 1, aggro: 10, kite: 1, atks: [shot(0.9, 1.8, 2, 0.2, 11, 9, 1), rain(0.8, 6, 3, 1.4, 2)], drops: [[b(3), 0.5, 1], ['herb3', 0.4, 1]] },
    { id: 'yeti', name: 'Hungry Yeti', arch: 'golem', pal: ['#f0f4f8', '#b8c6d4', '#ffffff', '#ff3a4a'], size: 1.8, hp: 2.6, dmg: 1.7, spd: 3, souls: 2.8, aggro: 10, atks: [charge(1.5, 5, 15, 1), slam(1.3, 4, 0.9, 3.2, 3, 1), sweep(1.3, 4, 0.7, 3.6, 3.6)], drops: [[a(3), 1, 3]] },
    { id: 'wendling', name: 'Wendling', arch: 'ghost', pal: ['#a8d6ee', '#6a9cc0', '#eafaff', '#ff2a3a'], size: 1.15, hp: 1.2, dmg: 1.4, spd: 4.2, souls: 2.6, aggro: 11, fly: 1, glow: '160,220,255', atks: [charge(1.3, 3.6, 14, 1), shot(1, 3, 3, 0.5, 9, 9, 1), wave(0.9, 7, 8, 7)], drops: [['shard', 0.45, 2]] },
    { id: 'hoarfather', name: 'The Hoarfather', arch: 'golem', pal: ['#b8d8ec', '#6a94b4', '#f2fbff', '#6ff0ff'], size: 3, hp: 1, dmg: 1, spd: 2.6, souls: 1, aggro: 15, boss: 1, rad: 1.4,
      atks: [slam(1.5, 3.6, 1, 4, 8, 2), charge(1.5, 6, 16, 2), line(1.2, 6, 0.9, 14, 2.6, 8, ROUND), nova(0.8, 5, 20, 8, 2), summon('snowimp', 4, 14), phase(leap(1.8, 5, 4.6, 2), 0.5), phase(rain(1, 5, 9, 2, 5), 0.3)], drops: [['trophy3', 1, 1]] },
    { id: 'rimehorn', name: 'Rimehorn', arch: 'golem', pal: ['#a8c8dc', '#6a8aa8', '#eaf6ff', '#3ab0ff'], size: 2.1, hp: 1, dmg: 1, spd: 2.6, souls: 1, aggro: 11, mini: 1, rad: 0.95, atks: [slam(1.4, 4, 1, 3.6, 4, 1), charge(1.4, 5, 15, 1), line(1.1, 6, 0.9, 10, 2.2, 4, ROUND), nova(0.7, 7, 10, 7, 1)], drops: [[a(3), 1, 4], ['ore3', 0.8, 4]] },
  ]),
  ...land(4, [
    { id: 'emberhound', name: 'Ember Hound', arch: 'quad', pal: ['#5a2a20', '#331511', '#ff7a1a', '#ffd26a'], size: 1.15, hp: 1, dmg: 1.2, spd: 5, souls: 1.2, aggro: 11, glow: '255,140,60', atks: [leap(1.2, 3.4, 2, 1), melee(1, 0.9, 0.4, 1, 1), shot(0.7, 5, 3, 0.4, 10, 6)], drops: [[a(4), 0.8, 2]] },
    { id: 'shambler', name: 'Ash Shambler', arch: 'biped', pal: ['#6a6260', '#3d3836', '#9a908c', '#ff7a1a'], size: 1.1, hp: 1.6, dmg: 1.3, spd: 2.8, souls: 1.4, aggro: 9, atks: [melee(1.3, 1.2, 0.5, 1.3, 2), slam(1.2, 5, 0.9, 2.8, 3)], drops: [[b(4), 0.6, 1], ['herb4', 0.4, 2]] },
    { id: 'magmaslime', name: 'Magma Slime', arch: 'blob', pal: ['#ff7a1a', '#c23a12', '#ffd26a', '#ffffff'], size: 1.3, hp: 1.4, dmg: 1.2, spd: 2.6, souls: 1.4, aggro: 8, glow: '255,130,40', atks: [slam(1.2, 3, 0.8, 2.8, 2.6, 1), wave(0.9, 6, 6, 6)], drops: [[b(4), 0.8, 2]] },
    { id: 'cindermage', name: 'Cinder Acolyte', arch: 'caster', pal: ['#5a1f1a', '#2f0f0c', '#a8483a', '#ffd26a'], size: 1.05, hp: 1, dmg: 1.3, spd: 3, souls: 2.2, aggro: 11, kite: 1, atks: [shot(1, 1.8, 3, 0.35, 11, 9, 2), rain(1, 5, 5, 1.8, 3.5)], drops: [['herb4', 0.6, 2], ['shard', 0.4, 2]] },
    { id: 'charwraith', name: 'Char Wraith', arch: 'ghost', pal: ['#3a2a28', '#1c1211', '#7a4a3a', '#ff7a1a'], size: 1.2, hp: 1.3, dmg: 1.5, spd: 4.4, souls: 2.8, aggro: 11, fly: 1, glow: '255,110,50', atks: [charge(1.3, 3.4, 15, 2), nova(0.8, 5, 12, 8, 1)], drops: [['shard', 0.5, 2]] },
    { id: 'matron', name: 'The Cinder Matron', arch: 'caster', pal: ['#4a1512', '#220806', '#c2513f', '#ffd26a'], size: 2.8, hp: 1, dmg: 1, spd: 3, souls: 1, aggro: 16, boss: 1, rad: 1.2,
      atks: [shot(0.9, 1.6, 7, 0.9, 11, 11, 1), rain(1, 5, 9, 2, 5), sweep(1.4, 4, 0.8, 5, 3.6), nova(0.8, 4.5, 24, 8, 2), summon('emberhound', 3, 13), phase(charge(1.7, 4, 18, 2), 0.5), phase(wave(1.2, 4, 12, 8, 3), 0.25)], drops: [['trophy4', 1, 1]] },
    { id: 'slagwyrm', name: 'Slag Wyrm', arch: 'serpent', pal: ['#3a2a28', '#1c1211', '#ff7a1a', '#ffd26a'], size: 2, hp: 1, dmg: 1, spd: 3.6, souls: 1, aggro: 12, mini: 1, rad: 0.9, glow: '255,130,40', atks: [charge(1.4, 4.5, 16, 1), line(1.2, 5, 0.9, 12, 2.6, 3, 0.9), shot(0.9, 2.4, 5, 0.7, 10), slam(1.3, 5, 0.9, 3, 3)], drops: [[b(4), 1, 4], ['ore4', 0.8, 4]] },
  ]),
  ...land(5, [
    { id: 'thrallknight', name: 'Thrall Knight', arch: 'biped', pal: ['#55526a', '#2e2c3d', '#8f8da6', '#ff2a3a'], size: 1.15, hp: 1.6, dmg: 1.3, spd: 3.6, souls: 1.5, aggro: 11, atks: [melee(1.3, 1, 0.42, 1.4, 2), charge(1.4, 5, 15, 1)], drops: [[a(5), 0.6, 2], ['ore5', 0.3, 2]] },
    { id: 'mourner', name: 'Mourner', arch: 'ghost', pal: ['#8f8799', '#55505f', '#d0cade', '#ff9aa5'], size: 1.15, hp: 1.1, dmg: 1.4, spd: 4, souls: 2.4, aggro: 12, fly: 1, glow: '230,190,255', atks: [nova(0.8, 4.4, 12, 8, 2), shot(1, 2, 3, 0.4, 10, 9, 1), wave(0.9, 7, 8, 7)], drops: [[b(5), 0.8, 2], ['shard', 0.5, 2]] },
    { id: 'stitcher', name: 'Stitcher', arch: 'spider', pal: ['#4a3a55', '#261c2e', '#7d6a8c', '#ffd84a'], size: 1.3, hp: 1.3, dmg: 1.3, spd: 4.2, souls: 1.6, aggro: 11, atks: [leap(1.3, 3.6, 2.4, 1), shot(0.9, 2.6, 3, 0.4, 11, 9, 1), line(1.1, 5, 0.8, 8, 2.2, 3, 0.6)], drops: [[a(5), 0.6, 2], ['herb5', 0.4, 2]] },
    { id: 'husk', name: 'Hushed Husk', arch: 'golem', pal: ['#3a3246', '#1c1824', '#5d5870', '#a24cf0'], size: 1.9, hp: 3, dmg: 1.8, spd: 2.2, souls: 3, aggro: 9, glow: '170,90,255', atks: [slam(1.6, 3, 1, 3.6, 4, 1), wave(1, 6, 9, 7, 1), nova(0.8, 7, 14, 7)], drops: [[b(5), 1, 3], ['wood5', 1, 3]] },
    { id: 'dreadhound', name: 'Dread Hound', arch: 'quad', pal: ['#2a2433', '#120e18', '#4d4360', '#ff2a3a'], size: 1.25, hp: 1.1, dmg: 1.4, spd: 5.4, souls: 1.4, aggro: 13, atks: [leap(1.3, 3, 2, 1), melee(1.1, 0.8, 0.38, 1, 1)], drops: [[a(5), 0.9, 2]] },
    { id: 'cradle', name: 'The Cradle', arch: 'golem', pal: ['#2e2638', '#141018', '#6a5a80', '#ffb0d0'], size: 3.2, hp: 1, dmg: 1, spd: 2.6, souls: 1, aggro: 16, boss: 1, rad: 1.5,
      atks: [slam(1.6, 3, 1, 4.2, 9, 2), sweep(1.5, 4, 0.8, 5.5, 4.2), nova(0.8, 4, 26, 8, 2), line(1.3, 6, 0.9, 16, 2.6, 6, ROUND), summon('mourner', 3, 12), charge(1.6, 5, 17, 2), phase(leap(2, 4, 4.6, 2), 0.5), phase(rain(1.1, 4, 11, 2, 6), 0.3)], drops: [['trophy5', 1, 1]] },
    { id: 'shroudknight', name: 'Shroud Knight', arch: 'biped', pal: ['#3a3446', '#1c1824', '#8f8da6', '#d0b0ff'], size: 1.8, hp: 1, dmg: 1, spd: 3.4, souls: 1, aggro: 13, mini: 1, rad: 0.85, glow: '210,170,255', atks: [melee(1.3, 1, 0.45, 1.6, 2), leap(1.4, 5, 3, 1), sweep(1.3, 5, 0.8, 4.4, 3.4), nova(0.8, 6, 12, 8, 1)], drops: [[a(5), 1, 4], ['wood5', 0.8, 4]] },
  ]),
  // people Mister Hush has taken: they scale to the land they are found in, and are freed, not killed
  { id: 'thrall', name: 'Taken Villager', arch: 'biped', pal: ['#5d6b4a', '#3f4a33', '#b9a9a4', '#ff2a3a'], size: 1, hp: 1.3, dmg: 1.1, spd: 3.6, souls: 1.6, aggro: 11, atks: [melee(1.1, 1.1, 0.45, 1.1, 1)], drops: [], tier: -1 },
  { id: 'villager', name: 'Villager', arch: 'biped', pal: ['#c98a4a', '#8a5a2e', '#f6cda6', '#2a1d2e'], size: 1, hp: 1, dmg: 0, spd: 1.6, souls: 0, aggro: 0, atks: [], drops: [], npc: 1, tier: -1 },
  { id: 'kingshade', name: 'Shushling', arch: 'ghost', pal: ['#1a1020', '#07040b', '#3a2a4a', '#ff2a3a'], size: 1.3, hp: 2, dmg: 1.2, spd: 4.6, souls: 2, aggro: 30, fly: 1, glow: '255,40,60', atks: [charge(1.2, 3, 15, 1), shot(1, 2.4, 3, 0.4, 10, 9, 1)], drops: [], tier: -1 },
  {
    id: 'king', name: 'Mister Hush', arch: 'king', pal: ['#8d8898', '#4d4858', '#c8c3d0', '#ff2a3a'], size: 3.4, hp: 1, dmg: 1, spd: 3.4, souls: 1, aggro: 60, boss: 1, rad: 1.5, glow: '255,40,60', tier: -1,
    atks: [slam(1, 2.6, 1.1, 4.6, 12, 2), sweep(1.1, 4, 0.8, 6, 4.4), charge(1.2, 5, 19, 2), line(1.1, 5, 0.9, 20, 2.8, 8, ROUND), nova(0.6, 4, 28, 9, 2), shot(0.7, 1.4, 7, 0.8, 12, 14, 1), rain(0.9, 5, 12, 2.2, 7), summon('kingshade', 3, 11), phase(leap(1.5, 4, 5.5, 2), 0.6), phase(wave(0.8, 3, 16, 9, 3), 0.3)],
    drops: [],
  },
];

export const ENEMY: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

export interface EliteDef {
  id: string;
  name: string;
  hp: number;
  dmg: number;
  spd: number;
  souls: number;
  tint: string;
}

export const ELITES: EliteDef[] = [
  { id: 'big', name: 'Hulking', hp: 3, dmg: 1.3, spd: 0.9, souls: 4, tint: '#ffd84a' },
  { id: 'fast', name: 'Frenzied', hp: 1.6, dmg: 1.2, spd: 1.45, souls: 4, tint: '#ff7a1a' },
  { id: 'cursed', name: 'Cursed', hp: 2.2, dmg: 1.7, spd: 1.1, souls: 6, tint: '#c35cff' },
];
export const ELITE: Record<string, EliteDef> = Object.fromEntries(ELITES.map((e) => [e.id, e]));
