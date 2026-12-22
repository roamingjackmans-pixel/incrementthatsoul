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
    /** own-camps worlds: guests' Soulstones stand on a ring this far from the host's (each in a clearing) */
    campRing: 17,
    /** points of interest are placed one per cell of this many tiles */
    cell: 56,
    /** harvested trees and rocks come back after this many seconds */
    regrow: 600,
    /** the share of tree spots that grow a tree (the rest are clear ground; rocks, ore and bushes are not moved), except
     *  within `lairTrees` tiles of a boss lair, where every one does (the lair fights are tuned around those woods) */
    trees: 0.7,
    lairTrees: 60,
    /** the map's fog clears this many tiles around you */
    sight: 22,
  },
  day: { len: 720, nightFrom: 0.62, nightTo: 0.96 },
  /** sleeping through the night (src/core/sim.ts passTime): the furthest it takes the hunt */
  sleep: { huntMax: 0.995 },
  player: {
    hp: 100,
    st: 100,
    stRegen: 30,
    regen: 0.8,
    speed: 5.4,
    sprint: 1.4,
    sprintCost: 12,
    rollCost: 20,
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
    /** hours until Mister Hush finds each universe, on Normal */
    hours: [7, 8, 8.5, 9, 9.5, 10],
    /** raids arrive when the hunt passes these marks */
    raids: [0.12, 0.25, 0.38, 0.5, 0.62, 0.74, 0.86, 0.95],
    /** the Hush spreads inward: its inner edge at hunt 0 and hunt 1 (tiles) */
    blight: [850, 60],
    /** each 'quiet' upgrade, and each level of the Quiet Steps Echo, makes the hunt this much slower */
    quiet: 1.03,
    quietEcho: 1.03,
  },
  enemy: {
    /** (a land's creatures are fought with that land's gear: the gear made from the last boss's core) */
    hp0: 11.3,
    hpGrow: 2.75,
    dmg0: 3,
    dmgGrow: 2.2,
    souls0: 4,
    soulsGrow: 34,
    /** per land: how many wild enemies near one player, day and night */
    cap: [5, 9],
    spawnNear: 15,
    spawnFar: 22,
    despawn: 44,
    eliteChance: 0.07,
    bossHp: 22,
    bossDmg: 1.6,
    bossSouls: 600,
    /** extra levels per universe */
    perUniverse: 0.6,
    /** shortest wind-up (telegraph) any attack may have, in seconds, so a person can see it and roll away */
    minWind: 0.35,
  },
  /** how enemy attacks are aimed (src/data/enemies.ts Atk): walking aside should not be enough, a well-timed roll is */
  atk: {
    /** an aimed attack follows its target until this many seconds before it lands, then holds (the telegraph turns
     *  solid): the moment to roll */
    lock: 0.42,
    /** damage of the big telegraphed attacks (pounces, slams, leaps, sweeps, lanes, charges, falling blasts, shockwaves);
     *  shots and rings stay as they are */
    hit: 1.35,
    /** it aims where the target will be this many seconds later, at the speed they are walking */
    lead: 0.25,
    /** how quickly the pace it reads off a moving target catches up, seconds */
    pace: 0.1,
    /** a melee pounce lands on its aim, at most this many tiles away; a sweep lunges toward its aim until it is at least
     *  `lungeKeep` inside its reach */
    lunge: 3.5,
    lungeKeep: 1.9,
    /** a pounce bites all round where it lands: its data radius plus this (times the body size) */
    meleeReach: 0.7,
    /** a charge turns toward its target this many radians a second as it runs */
    chargeTurn: 6,
    /** ...and stops once it is this many tiles past them */
    chargePast: 2,
    /** shots lead by their flight time, up to this */
    shotLead: 0.8,
    /** rain: the first blast's fuse, and each next one lands this much later */
    fuse: 0.75,
    fuseGap: 0.12,
    /** a charge runs at most this many seconds (its lane is speed times this long) */
    chargeTime: 1.2,
    /** a shockwave ring's thickness, tiles */
    waveW: 0.8,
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
    /** the first Path rank's price, and how much dearer each further rank is. One ladder for all three Paths: the n-th
     *  rank you own costs cost0 x grow^(n-1), whichever Path it is in. */
    cost0: 400,
    grow: 10,
    /** what one rank of each Path gives */
    might: { dmg: 1.3, hp: 1.18, kill: 1.05, strike: 1.4 },
    legion: { gen: 1.5 },
    craft: { luck: 7, cost: 0.94, gather: 1.12, souls: 1.25 },
  },
  /** a bigger team makes the world harder. Each factor is 1 + (value) x (players in the room - 1), so one player is
   *  never changed. Per player a party must face at least what one player does: team damage grows about linearly
   *  with players (and they split the enemies' attention and cover each other), so enemy health grows a little
   *  faster than linearly, and incoming pressure per player (damage x numbers / players) never drops:
   *  (1 + dmg(n-1)) x (1 + spawn(n-1)) >= n for n = 2..4. See docs/DESIGN.md "Co-op". */
  party: {
    /** enemy health, bosses and Mister Hush included (x2 with two, x4 with four); living enemies follow at once
     *  when someone joins or leaves */
    hp: 1,
    /** damage of attacks aimed at one player (melee, shots, charges: x1.5 with two, x2.5 with four), whose attention is
     *  split between more of you. Area attacks (slam, nova, leap) stay as they are: they already catch everyone who
     *  stands together. */
    dmg: 0.5,
    /** how many wild creatures near a group (counting the players within `near` tiles), camp guards, graveyard ghosts
     *  and boss helpers come. 0: the numbers stay, and each creature carries the party's health instead (more of them
     *  on top made four players on Normal lose the late lands in the party check). */
    spawn: 0,
    near: 28,
    /** hunters in each raid on a shared home (x1.35 with two, x2.05 with four; own camps each get a raid of their own) */
    raid: 0.35,
    /** Mister Hush's hunt fills faster (a team earns souls faster: x1.3 with four) */
    hunt: 0.1,
  },
  /** everything bought outside the Soulstone shop (auto-breakers, upgrades, Paths, Pacts) and the Echo tree costs this
   *  many times what src/data lists: every recipe (gear, tools, smelting, draughts, food, relics), every piece to build,
   *  tempering, re-rolling and lighting a spirit home. Read through recipeCost / recipeSouls / pieceCost / temperCost /
   *  rerollCost. Materials round up. */
  cost: {
    /** gear and tools in a shared camp: the souls price × this, by players online (1, 2, 3, 4) */
    share: [1, 1 / 2, 1 / 3, 1 / 4],
    mats: 3,
    souls: 2,
    /** ...or at least this many minutes of the camp's income (auto-breakers' souls a second), by how far ahead of
     *  the lands you have opened its land is: older lands, your own, the next, two ahead (src/core/price.ts) */
    min: [1, 4, 20, 60],
    /** and this many times more for each land further */
    beyond: 3,
    /** things of your own land and older ones level off toward this many souls × weight (× B.gear.soulsGrow a land):
     *  a Workbench (Stations 0.5) toward 10,000 */
    cap0: 20_000,
    /** ...or this many minutes of the income the land opened at (each land's prices jump with your income) */
    capMin: 10,
    /** a group whose cap is not its share of the minutes: a smelt costs a few seconds of income early on, but keeps
     *  climbing with your income toward 200,000 souls a bar (Copper) instead of stopping at 200 */
    capGroup: { Smelting: 10 } as Record<string, number>,
    /** seconds the income behind prices takes to catch up (so shown prices drift instead of jumping) */
    smooth: 60,
    /** share of those minutes, by recipe group (gear of your own land: 4 minutes x 1) */
    group: { Weapons: 1, Armour: 0.7, Trinkets: 0.7, Tools: 0.8, Relics: 1, Smelting: 0.05, Potions: 0.03, Food: 0.01 } as Record<string, number>,
    /** the same for building pieces, by id first, then by category: walls and floors only ever cost their listed price */
    piece: { Floors: 0, Walls: 0, Cosy: 0.02, Stations: 0.5, Useful: 0.05, tele: 0.5, ward: 0.5, rift: 1, cannon: 1, store: 0.4 } as Record<string, number>,
    /** tempering (times 1.7 a level) and re-rolling a piece, as a share of crafting it */
    temper: 0.3,
    reroll: 0.5,
  },
  /** levels (src/core/level.ts): every piece of gear, every player and every enemy has one, about 10 a land */
  level: {
    perLand: 10,
    /** a piece of gear: perLand x tier + base + its quality step (Crude 0 .. Ascendant 7) + temper x this */
    item: { base: 3, temper: 0.5 },
    /** gear an enemy drops is never more than this many levels above the player who killed it */
    dropOver: 2,
    /** a tool of tier k is the gear of land k-1 at Common */
    tool: 4,
    /** enemies of a land: perLand x land + 1 to 5 by how tough the kind is, elites + 2, the land's mini-boss + 6, its
     *  boss + 7 (blighted ground counts 1.2 lands further); Mister Hush stands alone */
    enemy: { min: 1, spread: 4, elite: 2, mini: 6, boss: 7, king: 68 },
    /** levels below an enemy (0, 1, 2 ... 5): what you deal and what you take; past 5 each level x dealFar / x takeFar */
    deal: [1, 1, 0.9, 0.7, 0.45, 0.1],
    take: [1, 1, 1.1, 1.3, 1.7, 2.5],
    dealFar: 0.6,
    takeFar: 1.2,
    /** levels above an enemy: each deals this much more and takes this much less, up to `overMax` levels */
    over: 0.03,
    overMax: 5,
    /** the HUD: an enemy's level shows yellow this many levels above you, red from `red` */
    yellow: 3,
    red: 5,
  },
  /** mini-bosses: a few dens in each land; their trophies summon the land's boss at its lair */
  /** a Map Table (src/core/sim.ts chartTable): how near you must stand, and the longest chart it takes */
  chart: { reach: 3.5, maxLen: 200_000 },
  /** souls from a kill (src/core/sim.ts killReward): seconds of what the killer earns at the stone, not counting Pacts
   *  that speed up or slow down auto-breakers or strikes (their own income a second, plus `cps` slow strikes) */
  kill: {
    secs: 5,
    cps: 2,
    /** a mini-boss and a boss are worth this many ordinary creatures (an ordinary one is its listed worth, 1-2.5) */
    mini: 12,
    boss: 60,
    /** each level the creature stands above you is worth this much more, below you this much less, within these */
    gap: 1.06,
    gapMin: 0.05,
    gapMax: 1.5,
    /** kill bonuses: each Reaper upgrade (5), each level of the Long Harvest Echo (20) */
    reap: 1.1,
    echo: 1.05,
  },
  mini: {
    /** health and damage against a land's ordinary creature, Souls */
    hp: 14,
    dmg: 1.5,
    souls: 12,
    /** seconds before a den's mini-boss comes back (one day) */
    respawn: 720,
    /** trophies offered at the lair to summon its boss */
    summon: 3,
    /** players within this many tiles of a fallen mini-boss or boss each get its trophy / its materials */
    share: 24,
    /** boss materials each player near a fallen boss gets */
    cores: [3, 5],
  },
  /** the backpack and storage chests (src/core/pack.ts) */
  pack: {
    /** backpack slots everyone starts with: a piece of gear takes one, a material one per stack */
    base: 24,
    /** slots one backpack upgrade (from a treasure chest) adds */
    up: 4,
    /** the first treasure chest you open in each land always holds an upgrade; later ones this often */
    upChance: 0.2,
    /** how near a storage chest must be to open it, and for crafting and building to draw from it (tiles) */
    reach: 6,
    /** how many of a material one slot holds, by the start of its id (anything else: def) */
    stack: { wood: 50, stone: 50, ore: 50, bar: 30, herb: 40, drop: 30, shard: 99, potion: 10, food: 10, elixir: 10, relic: 5, trophy: 1, sigil: 10, core: 20, def: 30 },
    /** slots in each land's storage chest (Oak Chest, then one per land) */
    chest: [40, 60, 90, 130, 180, 250],
    /** seconds between 'your backpack is full' reminders */
    nag: 2.5,
  },
  ach: { souls: 0.004 },
  comfort: { per: 0.02, max: 24 },
  /** sceneMax: the longest (seconds) one player's story scene may hold up everyone else in co-op */
  net: { hz: 12, guestHz: 15, maxPlayers: 4, sceneMax: 150 },
} as const;

export const TIER_NAMES = ['Flint', 'Copper', 'Iron', 'Moonsilver', 'Frostite', 'Emberite', 'Voidsteel', 'Soulforged'] as const;
export const GEAR_TIERS = TIER_NAMES.length;

/** power of gear at a tier */
export const tierPow = (t: number): number => Math.pow(B.gear.grow, t);
/** souls a piece of gear of a tier costs before discounts */
export const tierSouls = (t: number): number => B.gear.souls0 * Math.pow(B.gear.soulsGrow, t);
