// The Soulstone economy: auto-breakers, the upgrades souls buy, the three Paths, Pacts, the ascension tree and the
// ten difficulties. Effects are data; src/core/mods.ts adds them up.
import { B } from './balance';

/** one effect: `k` names a modifier (src/core/mods.ts); `mul` kinds multiply, `add` kinds add */
export interface Eff {
  k: string;
  v: number;
  /** generator id for genMul / syn */
  id?: string;
  /** second generator for syn */
  id2?: string;
}

export interface GenDef {
  id: string;
  name: string;
  plural: string;
  desc: string;
  cost: number;
  sps: number;
}

export const GENS: GenDef[] = [
  { id: 'sprite', name: 'Chisel Sprite', plural: 'Chisel Sprites', desc: 'A tiny helper that taps at the Soulstone.', cost: 15, sps: 0.2 },
  { id: 'imp', name: 'Pickaxe Imp', plural: 'Pickaxe Imps', desc: 'Grumbles. Digs anyway.', cost: 120, sps: 1.2 },
  { id: 'miner', name: 'Bound Miner', plural: 'Bound Miners', desc: 'A freed soul that chose to stay and help.', cost: 1400, sps: 9 },
  { id: 'hammer', name: 'Echo Hammer', plural: 'Echo Hammers', desc: 'Strikes once, lands a dozen times.', cost: 16000, sps: 55 },
  { id: 'siphon', name: 'Soul Siphon', plural: 'Soul Siphons', desc: 'Draws souls out through the cracks.', cost: 220000, sps: 320 },
  { id: 'drill', name: 'Curse Drill', plural: 'Curse Drills', desc: 'It screams while it works. Do not listen.', cost: 3.5e6, sps: 2200 },
  { id: 'engine', name: 'Wailing Engine', plural: 'Wailing Engines', desc: 'Runs on grief. There is plenty.', cost: 6e7, sps: 17000 },
  { id: 'borer', name: 'Rift Borer', plural: 'Rift Borers', desc: 'Drills from another universe at the same time.', cost: 1.2e9, sps: 140000 },
  { id: 'maul', name: 'Star Maul', plural: 'Star Mauls', desc: 'A falling star, on a chain.', cost: 3e10, sps: 1.3e6 },
  { id: 'mirror', name: 'Still Mirror', plural: 'Still Mirrors', desc: 'Shows the stone already broken. The stone believes it.', cost: 9e11, sps: 1.4e7 },
  { id: 'lathe', name: 'Universe Lathe', plural: 'Universe Lathes', desc: 'Turns the whole world against the stone.', cost: 3.5e13, sps: 1.6e8 },
  { id: 'paradox', name: 'Paradox Forge', plural: 'Paradox Forges', desc: 'Breaks the stone yesterday.', cost: 1.6e15, sps: 2e9 },
];
export const GEN: Record<string, GenDef> = Object.fromEntries(GENS.map((g) => [g.id, g]));

export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  cost: number;
  group: 'Auto-breakers' | 'Strikes' | 'Memory' | 'Chorus' | 'Body' | 'Hunt';
  req?: { gen?: [string, number]; ach?: number; earned?: number; boss?: string; up?: string };
  eff: Eff[];
}

export const UPGRADES: Upgrade[] = [];
const TIER_AT = [1, 10, 25, 50, 100, 150, 200, 250, 300];
const TIER_COST = [10, 60, 800, 5e4, 6e6, 1.5e9, 4e11, 1e14, 3e16];
const TIER_ADJ = ['Sharper', 'Tireless', 'Twinned', 'Gilded', 'Haunted', 'Starlit', 'Unbound', 'Paradox', 'Final'];
for (const g of GENS)
  TIER_AT.forEach((n, i) =>
    UPGRADES.push({ id: `${g.id}_${i}`, name: `${TIER_ADJ[i]} ${g.plural}`, desc: `${g.plural} break twice as fast.`, cost: g.cost * TIER_COST[i]!, group: 'Auto-breakers', req: { gen: [g.id, n] }, eff: [{ k: 'genMul', id: g.id, v: 2 }] }),
  );
const STRIKE = ['Calloused Knuckles', 'Wrapped Fists', 'Stonebreaker Grip', 'Echoing Blow', 'Resonant Strike', 'Harmonic Strike', 'Shattering Strike', 'Soulquake', 'Worldsplitter', 'The Last Knock', 'Unmaking Touch', 'Final Argument'];
STRIKE.forEach((name, i) => {
  if (i < 4) UPGRADES.push({ id: `strike_${i}`, name, desc: 'Your strikes on the Soulstone free twice as many souls.', cost: 100 * Math.pow(12, i), group: 'Strikes', req: { earned: 50 * Math.pow(12, i) }, eff: [{ k: 'clickMul', v: 2 }] });
  else UPGRADES.push({ id: `strike_${i}`, name, desc: `Each strike also frees ${+(B.stone.clickSps * 100).toFixed(2)}% of what your auto-breakers earn in a second.`, cost: 5e4 * Math.pow(100, i - 4), group: 'Strikes', req: { earned: 1e4 * Math.pow(100, i - 4) }, eff: [{ k: 'clickSps', v: B.stone.clickSps }] });
});
const REMEMBER = [10, 30, 60, 100, 150, 220, 300, 400, 480];
REMEMBER.forEach((n, i) =>
  UPGRADES.push({ id: `remember_${i}`, name: `Remembrance ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][i]}`, desc: 'Every achievement you hold frees more souls: its bonus grows by half again.', cost: 2e4 * Math.pow(900, i), group: 'Memory', req: { ach: n }, eff: [{ k: 'achMul', v: 0.5 }] }),
);
const CHORUS: [string, string, string][] = [['sprite', 'miner', 'Tiny Foremen'], ['imp', 'hammer', 'Imp Percussion'], ['miner', 'siphon', 'Shared Breath'], ['hammer', 'drill', 'Counterpoint'], ['siphon', 'engine', 'Grief Pipes'], ['drill', 'borer', 'Twin Bores'], ['engine', 'maul', 'Falling Choir'], ['borer', 'mirror', 'Reflected Rift'], ['maul', 'lathe', 'Orbit'], ['mirror', 'paradox', 'Already Broken']];
CHORUS.forEach(([a, b, name]) => {
  const ga = GEN[a]!;
  const gb = GEN[b]!;
  UPGRADES.push({ id: `chorus_${a}_${b}`, name, desc: `${ga.plural} gain 2% for every ${gb.name}; ${gb.plural} gain 0.5% for every ${ga.name}.`, cost: gb.cost * 4000, group: 'Chorus', req: { gen: [b, 15] }, eff: [{ k: 'syn', id: a, id2: b, v: 0.02 }, { k: 'syn', id: b, id2: a, v: 0.005 }] });
});
const ranks = (id: string, names: string[], desc: string, cost0: number, grow: number, group: Upgrade['group'], eff: Eff[]): void =>
  names.forEach((name, i) => UPGRADES.push({ id: `${id}_${i}`, name, desc, cost: cost0 * Math.pow(grow, i), group, req: i ? { up: `${id}_${i - 1}` } : { earned: cost0 / 4 }, eff }));
ranks('reap', ['Soul Magnet', 'Reaper’s Eye', 'Harvest Moon', 'Bountiful Dead', 'Open Grave'], `Enemies give ${Math.round((B.kill.reap - 1) * 100)}% more souls.`, 800, 400, 'Body', [{ k: 'killSouls', v: B.kill.reap }]);
ranks('back', ['Strong Back', 'Lumberjack Arms', 'Miner’s Lungs', 'Tireless Forager'], 'Gather half again as much from every tree, rock and bush.', 500, 300, 'Body', [{ k: 'gather', v: 1.5 }]);
ranks('hide', ['Thick Skin', 'Scar Tissue', 'Iron Hide', 'Unbroken'], 'A quarter more health.', 2000, 500, 'Body', [{ k: 'hp', v: 1.25 }]);
ranks('quiet', ['Quiet Candle', 'Covered Windows', 'False Trail', 'Borrowed Name'], `Mister Hush takes ${Math.round((B.hunt.quiet - 1) * 100)}% longer to find you.`, 5e4, 2000, 'Hunt', [{ k: 'hunt', v: B.hunt.quiet }]);
ranks('flask', ['Bigger Flask', 'Bitter Roots', 'Second Wind'], 'Healing draughts heal half again as much and are ready sooner.', 3000, 600, 'Body', [{ k: 'potion', v: 1.5 }]);
export const UPGRADE: Record<string, Upgrade> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

export interface PathDef {
  id: 'might' | 'legion' | 'craft';
  name: string;
  blurb: string;
  c: string;
  ranks: { name: string; eff: Eff[] }[];
}

const mightRank = (name: string): PathDef['ranks'][number] => ({ name, eff: [{ k: 'dmg', v: B.path.might.dmg }, { k: 'hp', v: B.path.might.hp }, { k: 'killSouls', v: B.path.might.kill }, { k: 'strikeAll', v: B.path.might.strike }] });
const legionRank = (name: string, auto = 0): PathDef['ranks'][number] => ({ name, eff: [{ k: 'genAll', v: B.path.legion.gen }, ...(auto ? [{ k: 'autoStrike', v: auto }] : [])] });
const craftRank = (name: string, cap = 0): PathDef['ranks'][number] => ({ name, eff: [{ k: 'luck', v: B.path.craft.luck }, { k: 'craftCost', v: B.path.craft.cost }, { k: 'gather', v: B.path.craft.gather }, { k: 'soulAll', v: B.path.craft.souls }, ...(cap ? [{ k: 'qcap', v: 1 }] : [])] });

/** Three ways to grow, on one price ladder: the next rank costs the same in any Path and depends on how many ranks are owned in all three together, so every rank in a second Path costs what a deeper rank in the first would. */
export const PATHS: PathDef[] = [
  { id: 'might', name: 'Path of Might', blurb: 'Hit harder, live longer, reap more from every kill. Your weapon is your income.', c: '#ff6a5a',
    ranks: ['Brawler', 'Duelist', 'Slayer', 'Warden', 'Champion', 'Warlord', 'Giantbane', 'Hushbane', 'Dreadnought', 'Paragon', 'Avatar', 'The One Who Stayed'].map((n) => mightRank(n)) },
  { id: 'legion', name: 'Path of the Legion', blurb: 'Let others break the stone for you. Slow to start, then nothing can keep up.', c: '#b98cff',
    ranks: ['Foreman', 'Overseer', 'Conductor', 'Taskmaster', 'Engineer', 'Architect', 'Orchestrator', 'Hivemind', 'Demiurge', 'Clockmaker', 'Prime Mover', 'The Many'].map((n, i) => legionRank(n, i % 3 === 2 ? 1 : 0)) },
  { id: 'craft', name: 'Path of Craft', blurb: 'Better rolls, cheaper recipes, richer harvests, and finer quality than anyone else can make.', c: '#7fe0a0',
    ranks: ['Tinkerer', 'Journeyman', 'Artisan', 'Smith', 'Runecarver', 'Master', 'Soulwright', 'Grandmaster', 'Paragon Smith', 'Lorekeeper', 'Worldsmith', 'The Maker'].map((n, i) => craftRank(n, i === 2 || i === 5 || i === 8 ? 1 : 0)) },
];
export const PATH: Record<string, PathDef> = Object.fromEntries(PATHS.map((p) => [p.id, p]));

export interface PactDef {
  id: string;
  name: string;
  desc: string;
  eff: Eff[];
}

/** At each step you swear one of three. They cannot be changed until the next universe. */
export const PACTS: { at: number; title: string; options: PactDef[] }[] = [
  { at: 1e5, title: 'The First Pact', options: [
    { id: 'tithe', name: 'Blood Tithe', desc: 'Enemies give 3× souls, and their blood cracks the Soulstone as if you had struck it. Auto-breakers work 25% slower.', eff: [{ k: 'killSouls', v: 3 }, { k: 'killStone', v: 1 }, { k: 'genAll', v: 0.75 }] },
    { id: 'idle', name: 'Idle Hands', desc: 'Auto-breakers work 2× as fast. Your own strikes free half as much.', eff: [{ k: 'genAll', v: 2 }, { k: 'strikeAll', v: 0.5 }] },
    { id: 'hungry', name: 'Hungry Forge', desc: '+15 crafting luck. Gear costs 50% more souls.', eff: [{ k: 'luck', v: 15 }, { k: 'craftCost', v: 1.5 }] },
  ] },
  { at: 1e8, title: 'The Second Pact', options: [
    { id: 'berserk', name: 'Berserker’s Oath', desc: '+60% damage. 20% less health.', eff: [{ k: 'dmg', v: 1.6 }, { k: 'hp', v: 0.8 }] },
    { id: 'engine', name: 'Soul Engine', desc: 'Auto-breakers 2× as fast. Mister Hush finds you 15% sooner.', eff: [{ k: 'genAll', v: 2 }, { k: 'hunt', v: 0.85 }] },
    { id: 'patient', name: 'Patient Hands', desc: 'Gather 2× as much, +10 luck. 15% less damage.', eff: [{ k: 'gather', v: 2 }, { k: 'luck', v: 10 }, { k: 'dmg', v: 0.85 }] },
  ] },
  { at: 1e12, title: 'The Third Pact', options: [
    { id: 'reaper', name: 'The Reaper', desc: 'Kills give 2× souls and strikes free 3× as much. Auto-breakers 40% slower.', eff: [{ k: 'killSouls', v: 2 }, { k: 'clickMul', v: 3 }, { k: 'genAll', v: 0.6 }] },
    { id: 'foundry', name: 'Foundry of Echoes', desc: 'Auto-breakers 3× as fast. 30% less damage.', eff: [{ k: 'genAll', v: 3 }, { k: 'dmg', v: 0.7 }] },
    { id: 'mark', name: 'Master’s Mark', desc: '+30 crafting luck. All souls −20%.', eff: [{ k: 'luck', v: 30 }, { k: 'soulAll', v: 0.8 }] },
  ] },
  { at: 1e16, title: 'The Last Pact', options: [
    { id: 'godslayer', name: 'Godslayer', desc: '2× damage. All souls −30%.', eff: [{ k: 'dmg', v: 2 }, { k: 'soulAll', v: 0.7 }] },
    { id: 'tide', name: 'Tide of Souls', desc: 'All souls ×2.5. 40% less health.', eff: [{ k: 'soulAll', v: 2.5 }, { k: 'hp', v: 0.6 }] },
    { id: 'perfect', name: 'Perfect Craft', desc: 'Gear can be one quality finer. Gear costs twice the souls.', eff: [{ k: 'qcap', v: 1 }, { k: 'craftCost', v: 2 }] },
  ] },
];
export const PACT: Record<string, PactDef> = Object.fromEntries(PACTS.flatMap((p) => p.options).map((o) => [o.id, o]));

export interface EchoDef {
  id: string;
  name: string;
  desc: string;
  max: number;
  cost: number;
  grow: number;
  eff: Eff[];
  /** needs this many universes behind you */
  universes?: number;
  req?: string;
  /** where it sits in the tree (column, row) */
  at: [number, number];
}

const lvls = (t: { max: number; cost: number; grow: number }): { max: number; cost: number; grow: number } => ({ max: t.max, cost: t.cost, grow: t.grow });

/** Bought with Echoes when you flee a universe. They last forever. */
export const ECHOES: EchoDef[] = [
  { id: 'memory', name: 'Soul Memory', desc: `All souls ×${B.tree.memory.v} per level.`, ...lvls(B.tree.memory), eff: [{ k: 'soulAll', v: B.tree.memory.v }], at: [2, 0] },
  { id: 'legion', name: 'They Remember You', desc: `Auto-breakers ×${B.tree.legion.v} per level.`, ...lvls(B.tree.legion), eff: [{ k: 'genAll', v: B.tree.legion.v }], req: 'memory', at: [1, 1] },
  { id: 'strength', name: 'Old Strength', desc: `+${Math.round((B.tree.strength.v - 1) * 100)}% damage and +${Math.round((B.tree.strength.hp - 1) * 100)}% health per level.`, ...lvls(B.tree.strength), eff: [{ k: 'dmg', v: B.tree.strength.v }, { k: 'hp', v: B.tree.strength.hp }], req: 'memory', at: [3, 1] },
  { id: 'knuckles', name: 'Scarred Knuckles', desc: `Strikes on the Soulstone ×${B.tree.knuckles.v} per level.`, ...lvls(B.tree.knuckles), eff: [{ k: 'clickMul', v: B.tree.knuckles.v }], req: 'memory', at: [2, 1] },
  { id: 'pockets', name: 'Deep Pockets', desc: `Start each universe with souls: 500, then ×${B.tree.pockets.v} per level.`, ...lvls(B.tree.pockets), eff: [{ k: 'startSouls', v: 1 }], req: 'legion', at: [0, 2] },
  { id: 'crew', name: 'Waiting Crew', desc: 'Start with 5 more of each of your first auto-breakers per level.', max: 10, cost: 4, grow: 2.4, eff: [{ k: 'startGen', v: 5 }], req: 'legion', at: [1, 2] },
  { id: 'second', name: 'Second Self', desc: 'While you stand by the Soulstone it is struck 2 more times a second for you, per level.', max: 10, cost: 5, grow: 2.5, eff: [{ k: 'autoStrike', v: 2 }], req: 'knuckles', at: [2, 2] },
  { id: 'reaping', name: 'Long Harvest', desc: `Enemies give ${Math.round((B.kill.echo - 1) * 100)}% more souls per level.`, max: 20, cost: 3, grow: 2.3, eff: [{ k: 'killSouls', v: B.kill.echo }], req: 'strength', at: [3, 2] },
  { id: 'hands', name: 'Swift Hands', desc: 'Gather +60% per level.', max: 8, cost: 3, grow: 2.2, eff: [{ k: 'gather', v: 1.6 }], req: 'strength', at: [4, 2] },
  { id: 'tools', name: 'Tool Memory', desc: 'Start with your axe and pickaxe one tier better per level.', max: 5, cost: 6, grow: 3, eff: [{ k: 'startTool', v: 1 }], req: 'hands', at: [4, 3] },
  { id: 'fortune', name: 'Fortune’s Favourite', desc: '+10 crafting luck per level.', max: 10, cost: 4, grow: 2.3, eff: [{ k: 'luck', v: 10 }], req: 'reaping', at: [3, 3] },
  { id: 'heir', name: 'Heirlooms', desc: 'Carry one more piece of gear you are wearing into the next universe, per level.', max: 4, cost: 10, grow: 5, eff: [{ k: 'heir', v: 1 }], req: 'fortune', at: [3, 4] },
  { id: 'ascendant', name: 'Ascendant Forge', desc: 'Gear can be one quality finer per level. (Ascendant is the finest there is.)', max: 2, cost: 60, grow: 40, eff: [{ k: 'qcap', v: 1 }], req: 'fortune', universes: 2, at: [4, 4] },
  { id: 'quiet', name: 'Quiet Steps', desc: `Mister Hush takes ${Math.round((B.hunt.quietEcho - 1) * 100)}% longer to find you, per level.`, max: 6, cost: 5, grow: 2.6, eff: [{ k: 'hunt', v: B.hunt.quietEcho }], req: 'crew', at: [0, 3] },
  { id: 'kin', name: 'Kindred Spirits', desc: 'The souls bonus of every achievement grows by half, per level.', max: 8, cost: 6, grow: 2.6, eff: [{ k: 'achMul', v: 0.5 }], req: 'crew', at: [1, 3] },
  { id: 'chamber', name: 'Echo Chamber', desc: '+30% Echoes from every universe, per level.', max: 12, cost: 8, grow: 2.4, eff: [{ k: 'echo', v: 1.3 }], req: 'second', at: [2, 3] },
  { id: 'cheap', name: 'Haggler Beyond', desc: 'Auto-breakers and upgrades cost 6% less, per level.', max: 8, cost: 6, grow: 2.5, eff: [{ k: 'shop', v: 0.94 }], req: 'kin', at: [1, 4] },
  { id: 'thrift', name: 'Smith’s Thrift', desc: 'Crafting costs 10% fewer souls, per level.', max: 6, cost: 5, grow: 2.5, eff: [{ k: 'craftCost', v: 0.9 }], req: 'chamber', at: [2, 4] },
  { id: 'hearth', name: 'A Home Remembered', desc: 'Comfort counts for 50% more, per level.', max: 6, cost: 5, grow: 2.4, eff: [{ k: 'comfortMul', v: 0.5 }], req: 'quiet', at: [0, 4] },
  { id: 'fleet', name: 'Fleet of Foot', desc: 'Run 5% faster and regain stamina 15% faster, per level.', max: 5, cost: 4, grow: 2.6, eff: [{ k: 'speed', v: 1.05 }, { k: 'stam', v: 1.15 }], req: 'tools', at: [4, 5] },
  { id: 'paths', name: 'Well-worn Paths', desc: 'Path ranks cost 15% less, per level.', max: 8, cost: 8, grow: 2.5, eff: [{ k: 'pathCost', v: 0.85 }], req: 'cheap', universes: 1, at: [1, 5] },
  { id: 'clean', name: 'Clean Hands', desc: 'Once the Soulstone is clean, everything it gives is ×4 per level.', max: 10, cost: 200, grow: 3, eff: [{ k: 'cleanMul', v: 4 }], req: 'thrift', universes: 5, at: [2, 5] },
];
export const ECHO: Record<string, EchoDef> = Object.fromEntries(ECHOES.map((e) => [e.id, e]));

export interface DiffDef {
  id: number;
  name: string;
  blurb: string;
  hp: number;
  dmg: number;
  souls: number;
  hunt: number;
  /** share of your souls lost when you die */
  loss: number;
  echo: number;
  c: string;
}

export const DIFFS: DiffDef[] = [
  { id: 0, name: 'Cozy', blurb: 'Enemies are soft, Mister Hush is slow, and dying costs nothing.', hp: 0.45, dmg: 0.35, souls: 1.6, hunt: 0.6, loss: 0, echo: 0.7, c: '#9be0a0' },
  { id: 1, name: 'Gentle', blurb: 'A relaxed stroll with the odd scare.', hp: 0.6, dmg: 0.5, souls: 1.4, hunt: 0.72, loss: 0, echo: 0.8, c: '#b4f59a' },
  { id: 2, name: 'Easy', blurb: 'Forgiving fights. A little is lost when you fall.', hp: 0.78, dmg: 0.7, souls: 1.2, hunt: 0.85, loss: 0.05, echo: 0.9, c: '#d7f08a' },
  { id: 3, name: 'Steady', blurb: 'Just under the intended challenge.', hp: 0.9, dmg: 0.88, souls: 1.1, hunt: 0.95, loss: 0.08, echo: 0.95, c: '#ffe27a' },
  { id: 4, name: 'Normal', blurb: 'The game as it was meant to be played.', hp: 1, dmg: 1, souls: 1, hunt: 1, loss: 0.1, echo: 1, c: '#ffd04a' },
  { id: 5, name: 'Tough', blurb: 'Enemies hit back. Learn their tells.', hp: 1.3, dmg: 1.25, souls: 0.95, hunt: 1.1, loss: 0.15, echo: 1.15, c: '#ffb04a' },
  { id: 6, name: 'Hard', blurb: 'Mistakes cost a fifth of your souls.', hp: 1.7, dmg: 1.55, souls: 0.9, hunt: 1.2, loss: 0.2, echo: 1.3, c: '#ff8a4a' },
  { id: 7, name: 'Brutal', blurb: 'Mister Hush hunts fast and everything hurts.', hp: 2.3, dmg: 2, souls: 0.85, hunt: 1.35, loss: 0.3, echo: 1.5, c: '#ff6a5a' },
  { id: 8, name: 'Nightmare', blurb: 'For people who have done all of this before.', hp: 3.2, dmg: 2.6, souls: 0.8, hunt: 1.5, loss: 0.4, echo: 1.8, c: '#ff4a6a' },
  { id: 9, name: 'Impossible', blurb: 'Nearly. Somebody will manage it. It will not be pleasant.', hp: 5, dmg: 3.6, souls: 0.7, hunt: 1.8, loss: 0.6, echo: 2.5, c: '#c35cff' },
];
