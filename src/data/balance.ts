// Every tuned number in the game lives here (docs/DESIGN.md states them in words). After changing anything run
// `npm run balance` and read docs/balance/report.md.

export const B = {
  world: {
    /** tiles across; the Soulstone stands at the centre */
    size: 2048,
    tile: 16,
    /** outer radius of each land, in tiles */
    rings: [150, 320, 500, 680, 850, 1000],
    /** no wild spawns this close to the Soulstone */
    sanctuary: 26,
    /** points of interest are placed one per cell of this many tiles */
    cell: 56,
    /** harvested trees and rocks come back after this many seconds */
    regrow: 600,
  },
  day: { len: 720, nightFrom: 0.62, nightTo: 0.96 },
  player: {
    hp: 100,
    st: 100,
    stRegen: 24,
    regen: 0.8,
    speed: 5.4,
    sprint: 1.4,
    sprintCost: 12,
    rollCost: 26,
    rollTime: 0.3,
    rollSpeed: 14,
    rollInv: 0.42,
    radius: 0.3,
    respawn: 5,
    potionCd: 10,
    bag: 60,
    /** fists */
    fistDmg: 3,
    pickup: 2.2,
  },
  stone: {
    /** health of the Cursed Soulstone; it starts over in every universe (tuned so it falls around the 6th) */
    hp: 1e45,
    /** how near you must stand to strike it */
    range: 3.4,
    /** strikes a second the game will count */
    cap: 30,
    /** share of weapon damage added to each strike */
    weapon: 0.35,
    /** each 'strike' upgrade from the fifth on: a strike also frees this share of a second of the auto-breakers */
    clickSps: 0.01,
    /** generators run this much faster once the stone is clean */
    cleanMul: 3,
  },
  hunt: {
    /** hours until the Hollow King finds each universe, on Normal */
    hours: [7, 8, 8.5, 9, 9.5, 10],
    /** raids arrive when the hunt passes these marks */
    raids: [0.12, 0.25, 0.38, 0.5, 0.62, 0.74, 0.86, 0.95],
    /** the Hollow spreads inward: its inner edge at hunt 0 and hunt 1 (tiles) */
    blight: [850, 60],
    /** each 'quiet' upgrade, and each level of the Quiet Steps Echo, makes the hunt this much slower */
    quiet: 1.03,
    quietEcho: 1.03,
  },
  enemy: {
    hp0: 26,
    hpGrow: 2.75,
    dmg0: 7,
    dmgGrow: 2.2,
    souls0: 4,
    soulsGrow: 34,
    /** per land: how many wild enemies near one player, day and night */
    cap: [5, 9],
    spawnNear: 15,
    spawnFar: 22,
    despawn: 44,
    eliteChance: 0.07,
    bossHp: 26,
    bossDmg: 1.7,
    bossSouls: 600,
    /** extra levels per universe */
    perUniverse: 0.6,
    /** shortest wind-up (telegraph) any attack may have, in seconds, so a person can see it and roll away */
    minWind: 0.35,
  },
  king: {
    /** tuned so a well-geared player slays him in about three minutes once the Soulstone has shattered */
    hp: 3e13,
    /** one slam takes about a fifth of an end-game player's health (and kills anyone in the first universes) */
    dmg: 6e8,
    /** share of max health he heals each second while the Soulstone stands */
    regen: 0.04,
    /** damage he takes while the Soulstone stands */
    ward: 0,
    ritual: 180,
    /** each Soul Cannon shot takes this share of his health, and costs this many seconds of the auto-breakers */
    cannon: 0.34,
    cannonSecs: 1200,
  },
  gear: {
    grow: 2.3,
    souls0: 40,
    soulsGrow: 42,
    rollLo: 0.85,
    rollHi: 1.15,
    temperMax: 10,
    temperStep: 0.06,
    temperCost: 0.5,
    rerollCost: 0.8,
  },
  gen: { grow: 1.15 },
  echo: {
    /** echoes = k * (souls earned / base) ^ pow * (1 + boss * bosses) */
    base: 1e7,
    pow: 0.21,
    k: 1,
    boss: 0.15,
    caught: 0.35,
    win: 3,
  },
  /** the main nodes of the Echo tree: what a level gives (v), the first level's cost, how much dearer each level is, and how many levels */
  tree: {
    memory: { v: 2, cost: 1, grow: 2.1, max: 30 },
    legion: { v: 2, cost: 3, grow: 2.3, max: 25 },
    strength: { v: 1.6, hp: 1.4, cost: 2, grow: 2.2, max: 25 },
    knuckles: { v: 2, cost: 2, grow: 2.3, max: 20 },
    pockets: { v: 25, cost: 2, grow: 2.6, max: 12 },
  },
  path: {
    cost0: 400,
    grow: 100,
    /** each rank in one Path makes the next rank of the other two this much dearer */
    cross: 1.7,
    /** what one rank of each Path gives */
    might: { dmg: 1.3, hp: 1.18, kill: 1.6, strike: 1.4 },
    legion: { gen: 1.5 },
    craft: { luck: 7, cost: 0.94, gather: 1.12, souls: 1.25 },
  },
  ach: { souls: 0.004 },
  comfort: { per: 0.02, max: 24 },
  net: { hz: 12, guestHz: 15, maxPlayers: 4 },
} as const;

export const TIER_NAMES = ['Flint', 'Copper', 'Iron', 'Moonsilver', 'Frostite', 'Emberite', 'Voidsteel', 'Soulforged'] as const;
export const GEAR_TIERS = TIER_NAMES.length;

/** power of gear at a tier */
export const tierPow = (t: number): number => Math.pow(B.gear.grow, t);
/** souls a piece of gear of a tier costs before discounts */
export const tierSouls = (t: number): number => B.gear.souls0 * Math.pow(B.gear.soulsGrow, t);
