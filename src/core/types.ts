// Every piece of saved or networked state. All of it is plain JSON: no Maps, Sets or classes.

export type Slot = 'weapon' | 'offhand' | 'helm' | 'chest' | 'legs' | 'trinket' | 'charm';
export const SLOTS: readonly Slot[] = ['weapon', 'offhand', 'helm', 'chest', 'legs', 'trinket', 'charm'];

/** a crafted or found piece of gear: its base, its quality, and what it rolled */
export interface Item {
  uid: number;
  /** base id, e.g. `sword3` (src/data/items.ts) */
  b: string;
  /** quality 0..7 (Crude..Ascendant) */
  q: number;
  /** one roll per base stat, each 0..1 (where in its range it landed) */
  r: number[];
  /** affixes: [id, roll 0..1] */
  a: [string, number][];
  /** Soul Anvil temper level */
  l: number;
  /** locked: never salvaged by "salvage all" */
  k?: 1;
}

/** one hand-bar slot: a weapon item, or a tool (which means "my camp's best axe / pickaxe": tools are tiers) */
export type Hand = { k: 'item'; it: Item } | { k: 'tool'; tool: 'axe' | 'pick' };

/** what a storage chest holds (Run.world.store, by the chest's tile key) */
export interface Store {
  mats: Record<string, number>;
  items: Item[];
  /** no slot limit (the chest older saves' materials were moved into) */
  free?: 1;
}

/** how a hero looks: one option id for each part of the character maker (src/data/looks.ts) */
export interface Look {
  body: string;
  build: string;
  height: string;
  skin: string;
  ears: string;
  arm: string;
  leg: string;
  eyes: string;
  eyeCol: string;
  brows: string;
  nose: string;
  mouth: string;
  mark: string;
  hair: string;
  hairCol: string;
  beard: string;
  outfit: string;
  cloth: string;
  pants: string;
  extra: string;
}

export interface PlayerState {
  id: string;
  name: string;
  look: Look;
  /** a friend who has just joined and is still making their character: not in the world until they finish */
  wait?: 1;
  x: number;
  y: number;
  /** aim, unit vector */
  ax: number;
  ay: number;
  hp: number;
  st: number;
  /** seconds until respawn (0 = alive) */
  dead: number;
  /** invulnerable seconds left (dodge roll, respawn) */
  inv: number;
  /** dodge roll seconds left, and its direction */
  roll: number;
  rx: number;
  ry: number;
  /** attack cooldown, skill cooldown, potion cooldown */
  cd: number;
  scd: number;
  pcd: number;
  /** swing animation timer (render only, but the host owns it) */
  sw: number;
  /** walking (render) */
  mv: number;
  eq: Record<Slot, Item | null>;
  /** the backpack's gear (one slot each); worn armour and hand-bar items are not in it */
  bag: Item[];
  /** the backpack's materials (potions and food too), in stacks: see stackOf in src/core/pack.ts. Older saves lack it. */
  mats: Record<string, number>;
  /** extra backpack slots from treasure chests */
  packUp: number;
  /** the hand bar: 8 slots (keys 1-8); only the one held counts. eq.weapon is no longer used (always null). */
  bar: (Hand | null)[];
  /** which bar slot is held, 0..7 */
  hand: number;
  /** food buff: [id, seconds left] */
  food: [string, number][];
  /** bed position, if one was claimed */
  bed: [number, number] | null;
  /** counters for achievements; only ever grow */
  stats: Record<string, number>;
  /** strikes on the Soulstone still allowed this second (refills) */
  sb: number;
  /** universe time when last hurt (no-hit feats, out-of-combat healing) */
  ht: number;
  /** smoothed walking velocity (tiles a second) and the last position it was measured from: enemies aim where you are
   *  heading (missing in older saves) */
  vx?: number;
  vy?: number;
  lx?: number;
  ly?: number;
  /** in the room right now (co-op guests keep their character while away) */
  on: 0 | 1;
  /** guild: '' for none, otherwise the founder's player id (own-camps worlds only; older saves lack it) */
  guild: string;
  /** guilds (founder ids) that have invited this player and wait for an answer */
  ginv: string[];
}

export interface Enemy {
  id: number;
  k: string;
  x: number;
  y: number;
  hp: number;
  mhp: number;
  lvl: number;
  /** elite prefix id, or '' */
  el: string;
  /** 0 idle, 1 chase, 2 wind-up, 3 recover, 4 charging */
  s: number;
  /** timer for the current state */
  t: number;
  /** total wind-up (for the telegraph) */
  w: number;
  /** attack index being used */
  a: number;
  /** attack target point */
  tx: number;
  ty: number;
  /** home point (leash) */
  hx: number;
  hy: number;
  /** per-attack cooldowns */
  c: number[];
  /** facing: -1 left, 1 right */
  f: number;
  /** hurt flash, stun and slow timers */
  hf: number;
  stun: number;
  slow: number;
  /** boss or raid flags */
  boss: 0 | 1;
  raid: 0 | 1;
  /** stuck-against-something timer (attacks the piece in the way) */
  stuck: number;
  /** wander angle seed */
  wa: number;
  /** universe time it appeared (bosses: when the fight began) */
  b0: number;
  /** swings left in the attack combo it is in, and the angle a turning pattern (a nova, a spiral) has reached */
  n?: number;
  pa?: number;
}

export interface Shot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  /** owner: player id, or '' for enemies */
  o: string;
  life: number;
  r: number;
  /** sprite kind */
  k: string;
  pierce: number;
  crit: 0 | 1;
  /** ids already hit (piercing shots hit each enemy once) */
  h: number[];
  /** an enemy's shot: the level of who fired it (src/core/level.ts) */
  lv?: number;
  /** an enemy blast on the ground (k "mark"): its whole fuse; a shockwave (k "wave"): how far it spreads */
  fuse?: number;
  /** an enemy volley it belongs to (each hurts a player once) */
  g?: number;
  /** players it can no longer hurt (a shockwave has passed them, or its volley already hit them) */
  ph?: string[];
}

export interface Piece {
  /** piece id (src/data/pieces.ts) */
  id: string;
  hp: number;
  /** door open, teleporter name, cannon charge... */
  d?: number | string;
  /** who built it (player id); pieces from before this was kept count as the host's ('me') */
  o?: string;
  /** a Map Table's chart: every cell anyone who used it had seen (src/core/chart.ts) */
  m?: string;
}

export interface WorldState {
  seed: number;
  /** harvested nodes: tile key -> sim time harvested (they regrow) */
  gone: Record<string, number>;
  /** damaged nodes: tile key -> hp left */
  nhp: Record<string, number>;
  floors: Record<string, string>;
  pieces: Record<string, Piece>;
  /** opened chests, read notes, freed spirits: poi key -> 1 */
  used: Record<string, 1>;
  /** bumps when floors or pieces change (renderers and guests watch it) */
  rev: number;
  /** storage chests' contents, by the chest's tile key (older saves lack it) */
  store?: Record<string, Store>;
}

/** things that happened this step, for sound, particles and pop-up numbers. Never saved. */
export type Fx =
  | { t: 'hit'; x: number; y: number; n: number; crit?: 1; who?: 'p' | 'e' | 's' }
  | { t: 'gain'; x: number; y: number; m: string; n: number; p?: string }
  /** souls freed at a spot; `feed`: whose pickup list shows them (a killer's id, '*' for everyone) */
  | { t: 'souls'; x: number; y: number; n: number; feed?: string }
  | { t: 'die'; x: number; y: number; k: string }
  | { t: 'node'; x: number; y: number; k: string; broke?: 1 }
  | { t: 'swing'; x: number; y: number; ax: number; ay: number; k: string; r: number }
  | { t: 'boom'; x: number; y: number; r: number; c: string }
  /** an enemy's swipe or sweep (a wedge: facing a, width w radians, reach r) and one lane of a line attack */
  | { t: 'wedge'; x: number; y: number; a: number; w: number; r: number; c: string }
  | { t: 'lane'; x: number; y: number; a: number; l: number; w: number; c: string }
  | { t: 'sfx'; n: string; x?: number; y?: number }
  | { t: 'toast'; msg: string; p?: string; big?: 1 }
  | { t: 'item'; p: string; uid: number }
  | { t: 'cut'; id: string }
  | { t: 'text'; x: number; y: number; s: string; c?: string }
  /** an Omen Stone showed player p where land b's boss sleeps (the map marks it) */
  | { t: 'lair'; b: number; p: string }
  /** a boss summoned at its lair's altar (b: its land; p: who offered the sigils) */
  | { t: 'summon'; x: number; y: number; b: number; p: string };

export interface Run {
  v: number;
  seed: number;
  /** which universe this is (1 = the first) */
  universe: number;
  /** difficulty 0..9 */
  diff: number;
  /** seconds played in this universe */
  t: number;
  /** the host's camp (in a shared world, everyone's): see Econ */
  souls: number;
  /** 0 = one camp, one Soulstone and one purse for everyone (missing in older saves); 1 = own camps: every player who
   *  joins gets a Soulstone and camp of their own nearby (Run.camps), fixed for the world's life */
  split?: 0 | 1;
  /** own-camps worlds: every guest's camp, by player id (the host's camp is the Run's own economy fields) */
  camps?: Record<string, Camp>;
  /** the host's camp: every material ever held (older saves lack it; it starts from what is held) */
  held?: Record<string, 1>;
  /** souls earned in this universe */
  earned: number;
  /** damage done to the Soulstone in this universe (its health starts over every universe) */
  stone: number;
  /** 1 once the Soulstone shattered here (a clean stone stands in its place) */
  clean: 0 | 1;
  gens: Record<string, number>;
  /** upgrades bought, in order (order matters: see src/core/economy.ts) */
  ups: string[];
  /** pact chosen at each pact step */
  pacts: string[];
  mats: Record<string, number>;
  /** tool tiers */
  axe: number;
  pick: number;
  /** highest forge tier crafted */
  forge: number;
  /** 0..1: how close Mister Hush is */
  hunt: number;
  /** 0 not here, 1 arrived, 2 beaten */
  king: 0 | 1 | 2;
  /** how the universe was won: '', 'slay', 'banish', 'unmake' */
  won: string;
  bosses: Record<string, 1>;
  shrines: Record<string, 1>;
  /** freed thralls and ghost children */
  freed: number;
  spirits: number;
  /** raid steps already fired */
  raids: number;
  /** banish ritual seconds left (0 = not running) */
  ritual: number;
  flags: Record<string, number>;
  world: WorldState;
  players: Record<string, PlayerState>;
  enemies: Enemy[];
  shots: Shot[];
  nextId: number;
  rng: Record<string, [number, number, number, number]>;
  /** the host's ascension levels and achievement count when the universe began (they shape every number) */
  echo: Record<string, number>;
  achN: number;
  /** clock offset from sleeping through nights */
  dayOff: number;
  /** universe-wide counters for achievements */
  stats: Record<string, number>;
}

/** what one camp owns. A Run is the host's camp (in a shared world, everyone's); in an own-camps world each guest has a
 *  Camp of their own. Run has every one of these fields, so code reads econOf(run, playerId).souls and so on. */
export interface Econ {
  souls: number;
  earned: number;
  stone: number;
  clean: 0 | 1;
  gens: Record<string, number>;
  ups: string[];
  pacts: string[];
  mats: Record<string, number>;
  axe: number;
  pick: number;
  forge: number;
  /** every material ever held (recipes and pieces are shown once all of theirs were) */
  held?: Record<string, 1>;
}

/** a guest's own camp in an own-camps world: its Soulstone stands at x, y */
export interface Camp extends Econ {
  owner: string;
  x: number;
  y: number;
}

export interface Settings {
  music: number;
  sfx: number;
  shake: boolean;
  motion: boolean;
  numbers: boolean;
  zoom: number;
  light: boolean;
  /** auto-aim toward the nearest enemy on a gamepad */
  assist: boolean;
  hints: boolean;
}

export interface Profile {
  v: number;
  /** when it last changed (ms) */
  updated: number;
  /** this save's own world key: every save grows different worlds (0 = not given one yet) */
  salt: number;
  name: string;
  /** the character you made last: a new world (yours, or a friend's you join) starts from it */
  look: Look;
  run: Run | null;
  /** ascension */
  echoes: number;
  echoTotal: number;
  echo: Record<string, number>;
  /** universes fled or finished */
  universes: number;
  /** best win per kind: difficulty + 1 (0 = never) */
  wins: Record<string, number>;
  /** 1 once the Soulstone has ever shattered */
  shattered: 0 | 1;
  ach: Record<string, number>;
  /** lifetime counters */
  life: Record<string, number>;
  /** heirlooms carried to the next universe */
  heir: Item[];
  seen: Record<string, 1>;
  /** the map's fog per world you have walked in (src/ui/fog.ts): 'w' + its seed → runs of hidden and seen cells */
  fog: Record<string, string>;
  settings: Settings;
  diff: number;
  /** how the next world is shared with friends: 0 = one camp for everyone, 1 = everyone keeps their own camp (chosen
   *  when a world starts, fixed for that world) */
  split: 0 | 1;
  totals: { runs: number; sec: number };
}

/** what a player asks for; the host applies them (src/core/intents.ts) */
export type Intent =
  | { t: 'strike' }
  | { t: 'dodge'; x: number; y: number }
  | { t: 'skill' }
  | { t: 'potion' }
  | { t: 'gen'; id: string; n: number }
  | { t: 'up'; id: string }
  | { t: 'pact'; id: string }
  | { t: 'craft'; id: string; n?: number }
  | { t: 'equip'; uid: number }
  | { t: 'unequip'; slot: Slot }
  | { t: 'salvage'; uid: number }
  | { t: 'salvageAll'; q: number }
  | { t: 'lock'; uid: number }
  | { t: 'temper'; uid: number }
  | { t: 'reroll'; uid: number }
  | { t: 'eat'; id: string }
  | { t: 'build'; id: string; x: number; y: number }
  | { t: 'remove'; x: number; y: number }
  | { t: 'use'; x: number; y: number }
  /** a new look (lookCode) and name: a newcomer's first, or at a Mirror */
  | { t: 'look'; code: string; name: string }
  /** at a Map Table: add your chart to it (you copy its chart onto yours on your own side) */
  | { t: 'chart'; x: number; y: number; fog: string }
  | { t: 'poi'; key: string }
  | { t: 'tp'; x: number; y: number }
  | { t: 'cannon'; x: number; y: number }
  | { t: 'ritual' }
  | { t: 'respawn' }
  /** own-camps worlds: ask a player into your guild (founding one if needed), accept a guild's invite, or leave */
  | { t: 'guild'; op: 'invite' | 'accept' | 'leave'; id?: string }
  /** hold hand-bar slot i (0..7) */
  | { t: 'hand'; i: number }
  /** put a backpack weapon (uid) or a tool into hand-bar slot i; with neither, empty slot i into the backpack */
  | { t: 'bar'; i: number; uid?: number; tool?: 'axe' | 'pick' }
  /** put into the storage chest at x, y: n of material m (all of it without n), one item, or everything that fits */
  | { t: 'store'; x: number; y: number; m?: string; n?: number; uid?: number; all?: 1 }
  /** take from the storage chest at x, y: n of material m (all that fits without n), one item, or everything that fits */
  | { t: 'take'; x: number; y: number; m?: string; n?: number; uid?: number }
  | { t: 'debug'; k: string; n?: number };

/** live input for one player for one step */
export interface Input {
  mx: number;
  my: number;
  ax: number;
  ay: number;
  atk: boolean;
  sprint: boolean;
  /** co-op guests move themselves and report where they are */
  px?: number;
  py?: number;
}

export const NO_INPUT: Input = { mx: 0, my: 0, ax: 1, ay: 0, atk: false, sprint: false };
