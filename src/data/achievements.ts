// Achievements. Each is a condition on a counter (see src/core/achievements.ts for where every counter comes from).
export type Cond =
  | { s: string; n: number } // lifetime counter at least n
  | { lo: string; n: number } // lifetime best time at most n (must exist)
  | { r: string; n: number } // a value of the current universe at least n
  | { rlo: string; n: number } // a value of the current universe at most n
  | { p: string; n: number } // a value of the profile at least n
  | { all: Cond[] };

export type AchCat = 'Soulstone' | 'Combat' | 'Crafting' | 'Building' | 'Exploring' | 'Story' | 'Ascension' | 'Timing' | 'Mastery' | 'Together';

export interface AchDef {
  id: string;
  name: string;
  desc: string;
  cat: AchCat;
  c: Cond;
  /** shown as ??? until earned */
  hidden?: 1;
  /** 1 (anyone) to 5 (nearly impossible for a person) */
  tier: number;
}

import { TIER_NAMES } from './balance';
import { BIOMES } from './biomes';
import { DIFFS, ECHO, GENS } from './economy';
import { ENEMIES, ENEMY } from './enemies';
import { PIECES } from './pieces';

// Ids are saved forever: never rename one, never reuse one. Names and descriptions may change freely.

/** every lifetime counter an `s` or `lo` condition may read (the per-enemy, per-boss, per-piece and per-quality families are spelled out from the data) */
export const KNOWN_STATS: string[] = [
  'strikes', 'strikeSouls', 'bestStrike', 'cps', 'strikes10', 'strikes60', 'midnight',
  'kills', 'killSouls', 'eliteKills', 'raidKills', 'nightKills', 'kills60', 'kills10', 'clutchKills', 'fistKills', 'bossKills', 'noHitBoss', 'fistBoss', 'noHitKing', 'miniKills', 'summons',
  'kingDeaths', 'wardHits', 'deaths', 'soulsLost', 'dmgDealt', 'dmgTaken', 'maxHit', 'crits', 'dodges', 'dodges10', 'rolls', 'skills',
  'steps', 'gathered', 'trees', 'rocks', 'ores', 'herbs', 'harvests',
  'crafts', 'bestQ', 'bestTier', 'perfect', 'worst', 'firstEpic', 'brews', 'salvaged', 'tempers', 'bestTemper', 'rerolls',
  'built', 'removed', 'potions', 'meals', 'elixirs', 'teleports', 'chests', 'notes', 'spirits', 'freed', 'shrines', 'sleeps', 'cannonShots',
  'fled', 'caught', 'bestEcho', 'wins', 'playSec', 'coopSec', 'coopKills', 'friendsHosted', 'fullParty',
  'kingTime', 'fleeSec', 'winSec', 'winU', 'winT',
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((q) => `craftQ${q}`),
  ...ENEMIES.filter((e) => !e.npc).map((e) => `k_${e.id}`),
  ...BIOMES.flatMap((b) => [`bt_${b.boss}`, `ba_${b.boss}`]),
  ...PIECES.map((p) => `b_${p.id}`),
];

const BIG = ['million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];
const commas = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** 1,000 · 2.5 million · 1 septillion · 1,000 decillion */
export const achNum = (n: number): string => {
  if (n < 1e6) return commas(Math.round(n));
  const e = Number(n.toExponential().split('e')[1]);
  const g = Math.min(BIG.length + 1, Math.floor(e / 3));
  return `${commas(Number((n / Math.pow(10, g * 3)).toPrecision(6)))} ${BIG[g - 2]}`;
};
const plural = (n: number, one: string, many = `${one}s`): string => `${achNum(n)} ${n === 1 ? one : many}`;
const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${achNum(n)} times`);
const dur = (s: number): string => (s % 3600 === 0 ? plural(s / 3600, 'hour') : s % 60 === 0 ? plural(s / 60, 'minute') : plural(s, 'second'));
/** a threshold as part of an id: 5000, 1e6, 25e5, 1e36 */
const idn = (n: number): string => {
  if (n < 1e6) return String(n);
  const [m, e] = n.toExponential().split('e') as [string, string];
  const d = m.replace('.', '');
  return `${d}e${Number(e) - (d.length - 1)}`;
};

const A: AchDef[] = [];
const add = (id: string, name: string, desc: string, cat: AchCat, c: Cond, tier: number, hidden?: 1): void => {
  A.push(hidden ? { id, name, desc, cat, c, hidden, tier } : { id, name, desc, cat, c, tier });
};
type Kind = 's' | 'lo' | 'r' | 'p';
const cond = (kind: Kind, key: string, n: number): Cond => (kind === 's' ? { s: key, n } : kind === 'lo' ? { lo: key, n } : kind === 'r' ? { r: key, n } : { p: key, n });
/** [threshold, name, tier, hidden?] */
type Step = [n: number, name: string, tier: number, hidden?: 1];
const ladder = (prefix: string, cat: AchCat, kind: Kind, key: string, desc: (n: number) => string, steps: Step[]): void => {
  for (const [n, name, tier, hidden] of steps) add(`${prefix}_${idn(n)}`, name, desc(n), cat, cond(kind, key, n), tier, hidden);
};
/** something done within `sec` seconds of arriving in a universe */
/** a name as it reads in the middle of a sentence */
const mid = (name: string): string => name.replace(/^The /, 'the ');
const within = (sec: number, ...c: Cond[]): Cond => ({ all: [...c, { rlo: 't', n: sec }] });
const H = 3600;

// ───────────────────────────── Soulstone ─────────────────────────────
ladder('strikes', 'Soulstone', 's', 'strikes', (n) => `Strike the Soulstone ${times(n)}.`, [
  [1, 'First Knock', 1], [100, 'Knock Knock', 1], [1000, 'Sore Knuckles', 1], [5000, 'Stone Botherer', 2], [10000, 'Ten Thousand Taps', 2], [50000, 'Calluses on Calluses', 2],
  [100000, 'The Stone Knows Your Name', 3], [250000, 'Wrist of Legend', 3], [500000, 'Half a Million Apologies', 3], [1e6, 'A Million Small Mercies', 4], [5e6, 'Carpal Tunnel of Souls', 4],
  [1e7, 'It Was Never Going to Hit Itself', 5],
]);
ladder('earned', 'Soulstone', 'r', 'earned', (n) => `Free ${achNum(n)} souls in a single universe.`, [
  [1e2, 'Pocket Change', 1], [1e3, 'A Jar of Souls', 1], [1e4, 'Soul Purse', 1], [1e6, 'Millionaire of the Departed', 1], [1e8, 'Soul Baron', 2], [1e10, 'Ten Billion Whispers', 2],
  [1e12, 'Trillion-Voice Choir', 2], [1e14, 'They Keep Coming Out', 2], [1e16, 'Quadrillions Uncounted', 3], [1e18, 'An Ocean of the Lost', 3], [1e20, 'More Souls Than Stars', 3],
  [1e22, 'The Stone Was Very Full', 3], [1e24, 'Septillion Sighs', 3], [1e26, 'Who Put Them All in There', 4], [1e28, 'Every Lullaby Ever Sung', 4], [1e30, 'Nonillion Names', 4],
  [1e32, 'The Weight of Everyone', 4], [1e34, 'Past the Breaking Point', 4], [1e36, 'Emptier Than the King', 4],
]);
ladder('sps', 'Soulstone', 'r', 'sps', (n) => `Have your auto-breakers free ${n === 1 ? '1 soul' : `${achNum(n)} souls`} a second.`, [
  [1, 'A Steady Drip', 1], [100, 'Trickle of Souls', 1], [1e4, 'Soul Stream', 2], [1e6, 'Soul River', 2], [1e9, 'Soul Flood', 2], [1e12, 'Tidal Grief', 3], [1e16, 'The Dam Breaks', 3],
  [1e20, 'Cataract of the Dead', 4], [1e25, 'The Legion Never Sleeps', 4],
]);
ladder('beststrike', 'Soulstone', 's', 'bestStrike', (n) => `Free ${achNum(n)} souls with a single strike.`, [
  [100, 'Solid Thump', 1], [1e4, 'Heavy Hand', 2], [1e8, 'Thunderfist', 2], [1e14, 'One Knock, One Nation', 3], [1e22, 'The Blow Heard Across Universes', 4],
]);
ladder('strikesouls', 'Soulstone', 's', 'strikeSouls', (n) => `Free ${achNum(n)} souls in total with your own strikes.`, [
  [1e6, 'Hand-Freed', 2], [1e15, 'Knuckle Economy', 3], [1e27, 'Who Needs Helpers', 4],
]);
// each auto-breaker at 1 / 50 / 100 / 200 owned
const GEN_NAMES: Record<string, [string, string, string, string]> = {
  sprite: ['Tap Tap', 'Sprite Swarm', 'A Hundred Tiny Chisels', 'The Tapping Never Stops'],
  imp: ['Grumble and Dig', 'Imp Union', 'Hundred-Imp Complaint', 'Strike Action'],
  miner: ['They Chose to Stay', 'Volunteer Shift', 'A Hundred Grateful Hands', 'Company of the Freed'],
  hammer: ['Lands a Dozen Times', 'Echo Section', 'Hammer Chorus', 'The Long Reverberation'],
  siphon: ['Through the Cracks', 'Siphon Row', 'A Hundred Straws', 'Drinking the Stone Dry'],
  drill: ['Do Not Listen', 'Screaming in Shifts', 'A Hundred Screams', 'You Stopped Hearing It'],
  engine: ['Runs on Grief', 'Plenty of Fuel', 'Grief Refinery', 'The Wailing Works'],
  borer: ['From the Other Side', 'Fifty Elsewheres', 'A Hole in Every Universe', 'Moth-Eaten Cosmos'],
  maul: ['Star on a Chain', 'Fifty Falling Stars', 'Meteor Shower', 'The Night Sky Is Missing Some'],
  mirror: ['The Stone Believes It', 'Hall of Mirrors', 'A Hundred Lies', 'Reflections All the Way Down'],
  lathe: ['Turning the World', 'Fifty Revolutions', 'Dizzy Cosmos', 'Everything Spins for You'],
  paradox: ['Broken Before You Began', 'Fifty Contradictions', 'It Was Always Shattered', 'Cause Was Optional'],
};
GENS.forEach((g, i) => {
  const base = i < 4 ? 1 : i < 8 ? 2 : 3;
  const names = GEN_NAMES[g.id] ?? [`First ${g.name}`, `Fifty ${g.plural}`, `A Hundred ${g.plural}`, `Two Hundred ${g.plural}`];
  [1, 50, 100, 200].forEach((n, j) =>
    add(`gen_${g.id}_${n}`, names[j]!, n === 1 ? `Own your first ${g.name}.` : `Own ${n} ${g.plural} at once.`, 'Soulstone', { r: `gen:${g.id}`, n }, Math.min(4, base + [0, 1, 1, 2][j]!)),
  );
});
ladder('gens', 'Soulstone', 'r', 'gens', (n) => `Own ${achNum(n)} auto-breakers at once.`, [
  [10, 'Little Helpers', 1], [100, 'Workforce', 2], [500, 'Industry of Sorrow', 3], [1500, 'Standing Army of Chisels', 4],
]);
ladder('genkinds', 'Soulstone', 'r', 'genKinds', (n) => (n === 12 ? 'Own at least one of all 12 kinds of auto-breaker.' : `Own ${n} different kinds of auto-breaker.`), [
  [6, 'Variety Crew', 2], [12, 'One of Everything', 3],
]);
ladder('stone', 'Soulstone', 'r', 'stone', (n) => `Get the Cursed Soulstone ${n}% of the way to breaking.`, [
  [25, 'Hairline Crack', 1], [50, 'Halfway to Hollow', 2], [75, 'It Is Starting to Give', 3], [95, 'One More Good Hit', 4],
]);
ladder('ups', 'Soulstone', 'r', 'ups', (n) => (n === 1 ? 'Buy a Soulstone upgrade.' : `Buy ${n} Soulstone upgrades in one universe.`), [
  [1, 'A Better Chisel', 1], [25, 'Tinkerer', 2], [75, 'Fully Kitted Crew', 3], [150, 'Nothing Left on the Shelf', 4],
]);

// ───────────────────────────── Combat ─────────────────────────────
ladder('kills', 'Combat', 's', 'kills', (n) => (n === 1 ? 'Defeat an enemy.' : `Defeat ${achNum(n)} enemies.`), [
  [1, 'First Blood, Sort Of', 1], [10, 'Pest Control', 1], [100, 'Meadow Menace', 1], [500, 'Monster Mulcher', 2], [1000, 'Thousand-Cut Wanderer', 2], [5000, 'Walking Catastrophe', 2],
  [10000, 'Ten Thousand Graves', 3], [25000, 'The Woods Go Quiet', 3], [100000, 'Extinction Event', 4], [250000, 'Nothing Left to Haunt', 4], [1e6, 'A Million Ended Nightmares', 5],
]);
// the thirty wild enemies: [id, plural, name for 25, name for 500]
const FOES: [string, string, string, string][] = [
  ['slime', 'Dew Slimes', 'Gel Collector', 'Dew Process'],
  ['boar', 'Thistle Boars', 'Bacon Bits', 'Thistle Be the End'],
  ['sprout', 'Spitting Sprouts', 'Weeding', 'Scorched Garden'],
  ['crow', 'Graveyard Crows', 'Scarecrow in Training', 'A Murder, Solved'],
  ['wisp', 'Lost Wisps', 'Lights Out', 'No Longer Lost'],
  ['wolf', 'Whisper Wolves', 'Hush Now', 'Leader of No Pack'],
  ['spider', 'Hush Spiders', 'Shoe Enthusiast', 'Web Designer, Retired'],
  ['treant', 'Rootbound', 'Uprooted', 'Clear Cutting'],
  ['bandit', 'Hollow-eyed Woodsmen', 'Timber', 'The Eyes Were Already Empty'],
  ['shade', 'Whispering Shades', 'Stop Whispering', 'Silence in the Trees'],
  ['ooze', 'Sorrow Oozes', 'Mop Duty', 'Dried Tears'],
  ['drowned', 'of the Drowned', 'Back in the Water', 'They Would Not Stay Down'],
  ['leech', 'Mire Leeches', 'Salt Shaker', 'Bloodless'],
  ['witch', 'Bell Witches', 'Unrung', 'For Whom the Bell Stops'],
  ['bogwraith', 'Bog Wraiths', 'Swamp Gas', 'The Bog Gives Them Up'],
  ['frostwolf', 'Rime Wolves', 'Cold Snap', 'Rime and Punishment'],
  ['icegolem', 'Glacier Wardens', 'Ice Breaker', 'Glacial Pace, Ended'],
  ['snowimp', 'Snow Imps', 'Snowball Fight', 'No More Snow Days'],
  ['yeti', 'Hungry Yetis', 'Diet Plan', 'Still Hungry, Now Gone'],
  ['wendling', 'Wendlings', 'Small Footprints', 'What Walked in the Snow'],
  ['emberhound', 'Ember Hounds', 'Fetch', 'Put Out the Dogs'],
  ['shambler', 'Ash Shamblers', 'Ashes to Ashes', 'Swept Clean'],
  ['magmaslime', 'Magma Slimes', 'Hot Mess', 'Cooled Off'],
  ['cindermage', 'Cinder Acolytes', 'Snuffed Candle', 'Empty Pews'],
  ['charwraith', 'Char Wraiths', 'Smoke Break', 'Nothing Left to Burn'],
  ['thrallknight', 'Thrall Knights', 'Rust in Peace', 'The Guard Stands Down'],
  ['mourner', 'Mourners', 'Dry Your Eyes', 'An End to Weeping'],
  ['stitcher', 'Stitchers', 'Seam Ripper', 'Come Unstitched'],
  ['husk', 'Hollow Husks', 'Shell Game', 'Hollowed Out the Hollow'],
  ['dreadhound', 'Dread Hounds', 'Bad Dog', 'The Kennel Is Empty'],
];
for (const [id, many, few, lots] of FOES) {
  const late = (ENEMY[id]?.tier ?? 0) >= 2 ? 1 : 0;
  add(`k_${id}_25`, few, `Defeat 25 ${many}.`, 'Combat', { s: `k_${id}`, n: 25 }, 1 + late);
  add(`k_${id}_500`, lots, `Defeat 500 ${many}.`, 'Combat', { s: `k_${id}`, n: 500 }, 2 + late);
}
// the six masters of the lands: first fall (Story) and the tenth (Combat)
const BOSS_FIRST = ['Thorn in Nobody’s Side', 'Cut Thread', 'The Bells Stop', 'Thaw', 'Embers Scattered', 'The Empty Cradle'];
const BOSS_TEN = ['Old Bramblehide, Older Still', 'Weaver Unravelled', 'Ten Silent Bells', 'Winter Never Came', 'Motherless Fire', 'Rocked to Sleep'];
BIOMES.forEach((b, t) => {
  const boss = mid(ENEMY[b.boss]!.name);
  add(`boss_${b.boss}_1`, BOSS_FIRST[t]!, `Defeat ${boss}, master of ${mid(b.name)}.`, 'Story', { s: `k_${b.boss}`, n: 1 }, t < 1 ? 1 : t < 3 ? 2 : 3);
  add(`boss_${b.boss}_10`, BOSS_TEN[t]!, `Defeat ${boss} 10 times.`, 'Combat', { s: `k_${b.boss}`, n: 10 }, t < 3 ? 3 : 4);
});
ladder('bosskills', 'Combat', 's', 'bossKills', (n) => `Defeat the masters of the lands ${times(n)} in total.`, [[25, 'Giant Slayer', 3], [100, 'Master of Masters', 4]]);
ladder('minikills', 'Combat', 's', 'miniKills', (n) => (n === 1 ? 'Defeat a mini-boss in its den.' : `Defeat ${achNum(n)} mini-bosses in their dens.`), [
  [1, 'Den Raider', 1], [25, 'Den Mother’s Nightmare', 2], [150, 'Nobody Sleeps Safe', 3],
]);
ladder('summons', 'Combat', 's', 'summons', (n) => (n === 1 ? 'Wake a master of the lands at its altar.' : `Wake the masters of the lands ${times(n)} at their altars.`), [
  [1, 'Ring the Dinner Bell', 1], [20, 'Repeat Customer', 3],
]);
ladder('k_kingshade', 'Combat', 's', 'k_kingshade', (n) => `Defeat ${n} of the King’s Shadows.`, [[25, 'Shadow Boxing', 3], [250, 'Even His Shadow Flinches', 4]]);
ladder('elites', 'Combat', 's', 'eliteKills', (n) => (n === 1 ? 'Defeat an elite enemy (Hulking, Frenzied or Cursed).' : `Defeat ${achNum(n)} elite enemies.`), [
  [1, 'The Bigger They Are', 1], [50, 'Elite Company', 2], [500, 'Champion Culler', 3],
]);
ladder('raidkills', 'Combat', 's', 'raidKills', (n) => `Defeat ${achNum(n)} raiders sent against your home.`, [[25, 'Not on My Doorstep', 2], [1000, 'Hold the Line', 3]]);
ladder('nightkills', 'Combat', 's', 'nightKills', (n) => `Defeat ${achNum(n)} enemies at night.`, [[50, 'Night Shift', 1], [2500, 'Afraid of You in the Dark', 3]]);
ladder('clutch', 'Combat', 's', 'clutchKills', (n) => (n === 1 ? 'Defeat an enemy while you are under 10% health.' : `Defeat ${n} enemies while you are under 10% health.`), [
  [1, 'By a Whisker', 2], [50, 'Lives on the Edge', 3],
]);
ladder('fistkills', 'Combat', 's', 'fistKills', (n) => `Defeat ${achNum(n)} enemies with your bare hands.`, [[10, 'Hands-On Approach', 1], [1000, 'Who Needs a Sword', 3]]);
ladder('deaths', 'Combat', 's', 'deaths', (n) => `Die ${times(n)}.`, [[1, 'Ow', 1, 1], [10, 'Frequent Faller', 1, 1], [100, 'Death Is a Hobby', 2, 1]]);
ladder('kingdeaths', 'Combat', 's', 'kingDeaths', (n) => `Be killed by the Hollow King ${times(n)}.`, [[1, 'He Does Not Miss', 2, 1], [25, 'Slow Learner', 3, 1]]);
ladder('wardhits', 'Combat', 's', 'wardHits', (n) => `Hit the Hollow King ${achNum(n)} times while his ward still holds.`, [[100, 'It Is Not Working', 2, 1], [1000, 'Definition of Stubborn', 3, 1]]);
ladder('soulslost', 'Combat', 's', 'soulsLost', (n) => `Lose ${achNum(n)} souls in total by dying.`, [[1e9, 'Butterfingers', 2, 1]]);
ladder('dmgtaken', 'Combat', 's', 'dmgTaken', (n) => `Take ${achNum(n)} damage in total.`, [[1e6, 'Punching Bag', 2, 1]]);
ladder('dmgdealt', 'Combat', 's', 'dmgDealt', (n) => `Deal ${achNum(n)} damage in total.`, [[1e6, 'Bruiser', 2], [1e12, 'Wrecking Ball', 3], [1e18, 'Force of Nature', 4]]);
ladder('maxhit', 'Combat', 's', 'maxHit', (n) => `Deal ${achNum(n)} damage in a single hit.`, [
  [100, 'That Left a Mark', 1], [1e4, 'Haymaker', 2], [1e7, 'One-Hit Wonder', 3], [1e10, 'Overkill Is Underrated', 4],
]);
ladder('crits', 'Combat', 's', 'crits', (n) => `Land ${achNum(n)} critical hits.`, [[100, 'Lucky Shots', 1], [10000, 'Eye for Weak Spots', 3]]);
ladder('dodges', 'Combat', 's', 'dodges', (n) => `Avoid ${achNum(n)} attacks by rolling through them.`, [[25, 'Light on Your Feet', 1], [1000, 'Untouchable-ish', 3]]);
ladder('rolls', 'Combat', 's', 'rolls', (n) => `Roll ${achNum(n)} times.`, [[5000, 'Rolling Is Faster Than Walking', 2, 1]]);
ladder('skills', 'Combat', 's', 'skills', (n) => `Use weapon skills ${achNum(n)} times.`, [[250, 'Signature Move', 2]]);
ladder('potions', 'Combat', 's', 'potions', (n) => `Drink ${n} healing draughts.`, [[100, 'Bottoms Up', 2], [500, 'Mostly Draught by Volume', 3, 1]]);
ladder('killsouls', 'Combat', 's', 'killSouls', (n) => `Free ${achNum(n)} souls in total from defeated enemies.`, [[1e9, 'Reaper’s Wages', 2], [1e21, 'Harvest of the Damned', 4]]);
ladder('k_slime', 'Combat', 's', 'k_slime', (n) => `Defeat ${achNum(n)} Dew Slimes.`, [[5000, 'Slimes Have Feelings Too', 3, 1]]);

// ───────────────────────────── Crafting ─────────────────────────────
ladder('crafts', 'Crafting', 's', 'crafts', (n) => (n === 1 ? 'Craft a piece of gear.' : `Craft ${achNum(n)} pieces of gear.`), [
  [1, 'It Has a Pointy End', 1], [10, 'Apprentice Smith', 1], [50, 'Journeyman Smith', 2], [250, 'Master Smith', 2], [1000, 'The Forge Never Cools', 3], [5000, 'Anvil-Shaped Dent in the World', 4],
]);
const QUALITY_NAMES = ['Crude', 'Common', 'Fine', 'Superior', 'Epic', 'Legendary', 'Mythic', 'Ascendant'];
const quality = (q: number, steps: Step[]): void =>
  ladder(`craftq${q}`, 'Crafting', 's', `craftQ${q}`, (n) => (n === 1 ? `Craft a piece of ${QUALITY_NAMES[q]} gear.` : `Craft ${n} pieces of ${QUALITY_NAMES[q]} gear.`), steps);
quality(0, [[25, 'Quantity Over Quality', 1, 1]]);
quality(2, [[1, 'Fine by Me', 1], [100, 'Consistently Fine', 2]]);
quality(3, [[1, 'Superior Taste', 1], [50, 'A Cut Above', 2]]);
quality(4, [[1, 'Epic Find', 2], [10, 'Purple Reign', 2], [100, 'Epic Is the New Common', 3]]);
quality(5, [[1, 'The Stuff of Legend', 2], [10, 'Legendary Run', 3], [50, 'Armoury of Legends', 4]]);
quality(6, [[1, 'Myth Made Real', 3], [5, 'Mythmaker', 4], [25, 'Walking Mythology', 4]]);
quality(7, [[1, 'Ascendant', 4], [3, 'Thrice Ascended', 4], [10, 'The Forge Bows to You', 5]]);
ladder('besttier', 'Crafting', 's', 'bestTier', (n) => `Craft a piece of ${TIER_NAMES[n]} gear.`, [
  [1, 'Out of the Stone Age', 1], [3, 'Moonlight Metal', 2], [5, 'Forged in Cinders', 3], [6, 'Steel From Nowhere', 3], [7, 'Soulforged', 4],
]);
ladder('perfect', 'Crafting', 's', 'perfect', (n) => (n === 1 ? 'Craft a piece of gear with every stat rolled in its top 10%.' : `Craft ${n} pieces of gear with every stat rolled in its top 10%.`), [
  [1, 'Flawless', 4], [5, 'Impossibly Consistent', 5],
]);
ladder('worst', 'Crafting', 's', 'worst', (n) => (n === 1 ? 'Craft a piece of gear with every stat rolled in its bottom 10%.' : `Craft ${n} pieces of gear with every stat rolled in its bottom 10%.`), [
  [1, 'Perfectly Awful', 3, 1], [3, 'Reliably Terrible', 4, 1],
]);
ladder('firstepic', 'Crafting', 's', 'firstEpic', (n) => (n === 1 ? 'Have your first craft of a universe come out Epic or better.' : `Have your first craft of a universe come out Epic or better, in ${n} different universes.`), [
  [1, 'Beginner’s Luck', 3], [3, 'Born Lucky', 4],
]);
ladder('brews', 'Crafting', 's', 'brews', (n) => `Make ${n} potions, meals, bars or relics.`, [[10, 'Kitchen Witch', 1], [250, 'Master Brewer', 3]]);
ladder('salvaged', 'Crafting', 's', 'salvaged', (n) => `Salvage ${n} pieces of gear.`, [[10, 'Waste Not', 1], [250, 'Scrap Baron', 3]]);
ladder('tempers', 'Crafting', 's', 'tempers', (n) => `Temper gear ${n} times.`, [[10, 'Hot Iron', 2], [250, 'Even Temper', 3]]);
ladder('besttemper', 'Crafting', 's', 'bestTemper', (n) => `Temper a single piece of gear to +${n}.`, [[5, 'Halfway Hardened', 2], [10, 'Tempered to Ten', 4]]);
ladder('rerolls', 'Crafting', 's', 'rerolls', (n) => `Reroll gear ${n} times at the Soul Anvil.`, [[10, 'Second Opinion', 2], [250, 'Dice Addict', 3]]);
ladder('elixirs', 'Crafting', 's', 'elixirs', (n) => `Drink ${n} elixirs.`, [[25, 'Something in the Water', 2]]);

// ───────────────────────────── Building ─────────────────────────────
ladder('built', 'Building', 's', 'built', (n) => (n === 1 ? 'Place a building piece.' : `Place ${achNum(n)} building pieces.`), [
  [1, 'A Place to Stand', 1], [10, 'Starter Shack', 1], [100, 'Proper Homestead', 1], [500, 'Village Planner', 2], [2500, 'Fortress of Comfort', 3], [10000, 'Architect of the Last Safe Place', 4],
]);
// one for every piece the hammer can place: [piece id, how many, "Place …", name, tier, hidden?]
const HOME: [string, number, string, string, number, 1?][] = [
  ['floorWood', 25, '25 Plank Floor tiles', 'Mind the Splinters', 1],
  ['floorStone', 25, '25 Flagstones', 'Cool Underfoot', 1],
  ['floorPath', 50, '50 Gravel Path tiles', 'The Scenic Route', 1],
  ['floorMoon', 20, '20 Moonsilver Tiles', 'Dancing on Moonlight', 3],
  ['wallWood', 30, '30 Timber Walls', 'Four Walls', 1],
  ['wallStone', 50, '50 Stone Walls', 'Stonewalled', 2],
  ['wallIron', 50, '50 Iron Walls', 'Iron Curtain', 2],
  ['wallVoid', 40, '40 Voidsteel Walls', 'Even He Has to Knock', 4],
  ['doorWood', 1, 'a Door', 'Knock First', 1],
  ['gate', 4, '4 Iron Gates', 'Gatekeeper', 2],
  ['fence', 40, '40 Fences', 'Good Fences', 1],
  ['bench', 1, 'a Workbench', 'Measure Twice', 1],
  ['forge', 1, 'a Forge', 'Fire in the Belly', 1],
  ['pot', 1, 'an Alchemy Pot', 'Double, Double', 1],
  ['anvil', 1, 'a Soul Anvil', 'Hammer of Souls', 2],
  ['campfire', 1, 'a Campfire', 'Marshmallow Weather', 1],
  ['torch', 20, '20 Torches', 'Carry a Light', 1],
  ['lamp', 10, '10 Soul Lamps', 'Brighter Than the Dark', 2],
  ['bed', 1, 'a Bed', 'Sweet Dreams', 1],
  ['chest', 5, '5 Chests', 'Hoarder’s Starter Kit', 1],
  ['chest', 20, '20 Chests', 'It Might Be Useful Someday', 2, 1],
  ['tele', 2, '2 Waystones', 'Shortcut', 2],
  ['tele', 8, '8 Waystones', 'Waystone Network', 3],
  ['ward', 3, '3 Ward Totems', 'Warded', 2],
  ['planter', 10, '10 Planters', 'Green Thumb', 1],
  ['rift', 1, 'a Rift Gate', 'A Way Out', 2],
  ['cannon', 1, 'a Soul Cannon', 'Point It at a King', 4],
  ['table', 1, 'a Table', 'Somewhere for the Stew', 1],
  ['chair', 4, '4 Chairs', 'Seats for Everyone', 1],
  ['rug', 3, '3 Hide Rugs', 'Soft Landing', 1],
  ['banner', 4, '4 Banners', 'Your Colours', 1],
  ['shelf', 3, '3 Bookshelves', 'Mostly Notes', 2],
  ['flowers', 6, '6 Flower Pots', 'Something Alive', 1],
  ['well', 1, 'a Well', 'Make a Wish', 1],
  ['statue', 1, 'a Soul Statue', 'For Those Still Inside', 2],
  ['statue', 6, '6 Soul Statues', 'Garden of Remembrance', 3, 1],
  ['toybox', 1, 'a Toy Box', 'For When They Come Home', 1],
  ['toybox', 10, '10 Toy Boxes', 'One for Each of Them', 2, 1],
  ['trophy', 6, '6 Trophy Stands', 'Trophy Room', 3],
  ['scarecrow', 3, '3 Scarecrows', 'The Crows Are Not Impressed', 1, 1],
  ['bell', 1, 'a Quiet Bell', 'It Never Rings', 2, 1],
];
for (const [id, n, what, name, tier, hidden] of HOME) add(`b_${id.toLowerCase()}_${n}`, name, `Place ${what}.`, 'Building', { s: `b_${id}`, n }, tier, hidden);
ladder('removed', 'Building', 's', 'removed', (n) => `Take down ${n} building pieces.`, [[100, 'Renovations', 2, 1]]);
ladder('comfort', 'Building', 'r', 'comfort', (n) => `Make a home with ${n} Comfort.`, [[1, 'Home Sweet Home', 1], [8, 'Snug', 2], [16, 'Cosy Beyond Reason', 3], [24, 'The Last Warm Room', 4]]);
ladder('pieces', 'Building', 'r', 'pieces', (n) => `Have ${achNum(n)} building pieces standing at once.`, [[200, 'Small Town', 2], [1000, 'Sprawl', 3]]);
ladder('sleeps', 'Building', 's', 'sleeps', (n) => `Sleep through the night ${times(n)}.`, [[1, 'Tucked In', 1], [50, 'Well Rested', 2], [200, 'Sleeping Through the Apocalypse', 3, 1]]);
ladder('meals', 'Building', 's', 'meals', (n) => `Eat ${n} warm meals.`, [[50, 'Second Helpings', 2], [250, 'Stress Eating', 3, 1]]);
ladder('harvests', 'Building', 's', 'harvests', (n) => `Harvest herbs from your planters ${times(n)}.`, [[10, 'Windowsill Garden', 1], [500, 'Herbalist', 3]]);

// ───────────────────────────── Exploring ─────────────────────────────
ladder('steps', 'Exploring', 's', 'steps', (n) => `Walk ${achNum(n)} steps.`, [
  [1000, 'Stretching Your Legs', 1], [25000, 'Wanderer', 1], [250000, 'Seen Some Things', 2], [1e6, 'Million-Step Pilgrim', 3], [5e6, 'Walked Off the Map', 4], [1e7, 'Are You Lost', 4, 1],
]);
ladder('gathered', 'Exploring', 's', 'gathered', (n) => `Gather ${achNum(n)} materials.`, [[100, 'Forager', 1], [5000, 'Pack Mule', 2], [100000, 'Stripped the Land Bare', 3]]);
ladder('trees', 'Exploring', 's', 'trees', (n) => `Chop down ${achNum(n)} trees.`, [[25, 'Lumberjack', 1], [2500, 'Deforestation', 3], [10000, 'Whisperwood Is Now Whisperfield', 3, 1]]);
ladder('rocks', 'Exploring', 's', 'rocks', (n) => `Break ${achNum(n)} rocks.`, [[25, 'Rock Hound', 1], [2500, 'Quarry Master', 3]]);
ladder('ores', 'Exploring', 's', 'ores', (n) => `Mine ${achNum(n)} ore veins.`, [[25, 'Prospector', 1], [1000, 'Vein Drainer', 3]]);
ladder('herbs', 'Exploring', 's', 'herbs', (n) => `Pick ${achNum(n)} wild herbs.`, [[25, 'Berry Picker', 1], [1000, 'Apothecary’s Friend', 3]]);
ladder('chests', 'Exploring', 's', 'chests', (n) => (n === 1 ? 'Open a chest out in the world.' : `Open ${n} chests out in the world.`), [
  [1, 'Finders Keepers', 1], [25, 'Treasure Hunter', 2], [250, 'Nothing Stays Buried', 3],
]);
ladder('notes', 'Exploring', 's', 'notes', (n) => (n === 1 ? 'Read a note someone left behind.' : `Read ${n} notes people left behind.`), [
  [1, 'Someone Wrote This Down', 1], [10, 'Reading Other People’s Mail', 2], [40, 'Archivist of the Lost', 3],
]);
ladder('teleports', 'Exploring', 's', 'teleports', (n) => `Travel by Waystone ${times(n)}.`, [[1, 'Blink', 1], [50, 'Frequent Traveller', 2], [1000, 'Never Walks Anywhere', 3]]);
ladder('shrines', 'Exploring', 's', 'shrines', (n) => (n === 1 ? 'Light a shrine.' : `Light ${n} shrines in total.`), [[1, 'A Light Left On', 1], [12, 'Keeper of the Flames', 3]]);
ladder('axe', 'Exploring', 'r', 'axe', (n) => (n === 1 ? 'Make a better axe.' : 'Upgrade your axe as far as it will go.'), [[1, 'A Proper Axe', 1], [6, 'Sharpest Axe in Any World', 3]]);
ladder('pick', 'Exploring', 'r', 'pick', (n) => (n === 1 ? 'Make a better pickaxe.' : 'Upgrade your pickaxe as far as it will go.'), [[1, 'A Proper Pick', 1], [6, 'Pick of Destiny', 3]]);
// stockpiles: [material id, how many, "Hold … at once", name, tier, hidden?]
const HOARDS: [string, number, string, string, number, 1?][] = [
  ['shard', 100, '100 Soul Shards', 'Splinter Collection', 2],
  ['wood0', 1000, '1,000 Oak Logs', 'Lumber Yard', 2],
  ['stone', 2000, '2,000 Stone', 'Rocks in Your Pockets', 2, 1],
  ['herb0', 500, '500 Sunberries', 'Sunberry Jam Reserve', 2, 1],
  ['dropA0', 500, '500 Slime Gel', 'A Gel Problem', 2, 1],
  ['bar6', 1, 'a Soul Ingot', 'Quenched in the Freed', 4],
];
for (const [id, n, what, name, tier, hidden] of HOARDS) add(`mat_${id.toLowerCase()}_${n}`, name, `Hold ${what}${n > 1 ? ' at once' : ''}.`, 'Exploring', { r: `mat:${id}`, n }, tier, hidden);

// ───────────────────────────── Story ─────────────────────────────
add('lands_6', 'Six Lands, Six Graves', 'Defeat the masters of all six lands in one universe.', 'Story', { r: 'bosses', n: 6 }, 3);
add('shrines_all', 'Six Lights Burning', 'Light all six shrines in one universe.', 'Story', { r: 'shrines', n: 6 }, 3);
ladder('spirits', 'Story', 's', 'spirits', (n) => (n === 1 ? 'Light a ghost child the way home.' : `Light ${n} ghost children the way home.`), [
  [1, 'This Way Home', 1], [10, 'Lantern Bearer', 2], [50, 'Nobody Left in the Dark', 3], [200, 'Shepherd of Small Ghosts', 4],
]);
ladder('freed', 'Story', 's', 'freed', (n) => (n === 1 ? 'Free a taken villager from the King’s hold.' : `Free ${n} taken villagers from the King’s hold.`), [
  [1, 'You Know My Name Again', 1], [10, 'Breaking His Hold', 2], [50, 'A Village Returned', 3], [200, 'No One Left to Take', 4],
]);
add('spirits_run_5', 'Five Little Lanterns', 'Light 5 ghost children home in one universe.', 'Story', { r: 'spirits', n: 5 }, 2);
add('freed_run_5', 'Family Reunion', 'Free 5 taken villagers in one universe.', 'Story', { r: 'freed', n: 5 }, 2);
ladder('hunt', 'Story', 'r', 'hunt', (n) => `Stay in a universe until the Hollow King is ${n}% of the way to finding you.`, [
  [50, 'Footsteps Behind You', 1], [90, 'Cutting It Close', 2], [99, 'Bags Not Packed', 3, 1],
]);
add('king_arrives', 'He Found You', 'Still be in a universe when the Hollow King arrives.', 'Story', { r: 'king', n: 1 }, 2);
ladder('caught', 'Story', 's', 'caught', (n) => `Be caught by the Hollow King ${times(n)}.`, [[1, 'Too Slow', 2, 1], [5, 'Favourite Prey', 3, 1]]);
add('shattered', 'It Finally Broke', 'Shatter the Cursed Soulstone.', 'Story', { p: 'shattered', n: 1 }, 4);
ladder('cannon', 'Story', 's', 'cannonShots', (n) => (n === 1 ? 'Fire the Soul Cannon.' : `Fire the Soul Cannon ${n} times.`), [[1, 'Fire in the Hole', 4], [25, 'Reloading', 4], [100, 'Excessive Force', 4, 1]]);
ladder('wins', 'Story', 's', 'wins', (n) => `Defeat the Hollow King ${times(n)}.`, [[2, 'Encore', 4], [3, 'Hat Trick of Kings', 4], [5, 'Kingslayer by Trade', 4]]);
// any ending on each difficulty: a win on a harder one counts for every easier one
const ON = (d: number): string => (d >= 9 ? `on ${DIFFS[d]!.name}` : `on ${DIFFS[d]!.name} or harder`);
const CARRY = ' A win on a harder difficulty earns every easier one too.';
const WIN_TIER = [3, 3, 3, 3, 3, 4, 4, 4, 5, 5];
const WIN_ANY = ['Cozy Ending', 'Gentle Goodnight', 'Easy Does It', 'Steady Hands', 'Back to Normal', 'Tough Love', 'Hard-Won Dawn', 'Brutal Honesty', 'Waking From the Nightmare', 'The Impossible Dawn'];
DIFFS.forEach((_, d) => add(`win_any_${d}`, WIN_ANY[d]!, `Defeat the Hollow King by any means ${ON(d)}.${d === 0 ? CARRY : ''}`, 'Story', { p: 'winAny', n: d + 1 }, WIN_TIER[d]!));

// ───────────────────────────── Ascension ─────────────────────────────
ladder('universes', 'Ascension', 'p', 'universes', (n) => (n === 1 ? 'Leave a universe behind.' : `Leave ${n} universes behind.`), [
  [1, 'Run, Little Soul', 2], [2, 'Twice Shy', 2], [3, 'Third Sky', 3], [4, 'Four Doors Down', 3], [5, 'One Step Ahead', 3], [6, 'Sixth Sense', 3],
  [10, 'Serial Refugee', 4], [25, 'Multiverse Tourist', 4], [50, 'Nowhere Left to Hide', 4], [100, 'He Has Stopped Counting', 5],
]);
ladder('echototal', 'Ascension', 'p', 'echoTotal', (n) => (n === 1 ? 'Earn your first Echo.' : `Earn ${achNum(n)} Echoes in total.`), [
  [1, 'Faint Echo', 2], [100, 'Resonance', 2], [1e4, 'Loud and Clear', 3], [1e6, 'Thunder of Past Lives', 3], [1e8, 'Every Life at Once', 4], [1e10, 'The Echo Outlives the Voice', 4],
]);
ladder('bestecho', 'Ascension', 's', 'bestEcho', (n) => `Earn ${achNum(n)} Echoes from a single universe.`, [[50, 'Worth the Trip', 2], [5000, 'A Life Well Fled', 3], [500000, 'Left With Everything', 4]]);
ladder('echoes', 'Ascension', 'p', 'echoes', (n) => `Hold ${achNum(n)} unspent Echoes.`, [[1000, 'Saving for Something', 3, 1]]);
ladder('echolevels', 'Ascension', 'p', 'echoLevels', (n) => (n === 1 ? 'Buy an Echo upgrade.' : n === 250 ? 'Hold every level of every Echo upgrade (250 levels).' : `Hold ${n} levels of Echo upgrades.`), [
  [1, 'Something Carried Over', 2], [25, 'Old Habits', 3], [100, 'Veteran of Elsewhere', 3], [200, 'More Memory Than Person', 4], [250, 'Nothing Left to Remember', 5],
]);
// Echo upgrades taken all the way: [echo id, name, tier]
const ECHO_MAX: [string, string, number][] = [
  ['memory', 'Total Recall', 4], ['legion', 'They All Remember', 4], ['strength', 'Strong as Every Past Self', 4], ['knuckles', 'Scars on Scars', 4], ['second', 'Beside Yourself', 3],
  ['quiet', 'Not a Sound', 3], ['heir', 'Family Silver', 3], ['ascendant', 'Finer Than Fine', 3], ['fortune', 'Fortune’s Only Child', 3], ['chamber', 'Echo, Echo, Echo', 3],
  ['tools', 'Born With an Axe', 3], ['clean', 'Spotless', 5],
];
for (const [id, name, tier] of ECHO_MAX) {
  const e = ECHO[id]!;
  add(`echo_${id}_max`, name, `Raise the Echo upgrade ${e.name} to its highest level (${e.max}).`, 'Ascension', { p: `echo:${id}`, n: e.max }, tier);
}

// ───────────────────────────── Timing ─────────────────────────────
ladder('cps', 'Timing', 's', 'cps', (n) => `Land ${n} of your own strikes on the Soulstone within one second.`, [
  [5, 'Quick Fingers', 1], [8, 'Drumroll', 1], [10, 'Ten a Second', 2], [12, 'Woodpecker', 2], [15, 'Blur of Knuckles', 3], [18, 'Hummingbird Hands', 3], [20, 'Twenty Hertz', 4],
  [24, 'Faster Than Film', 4], [28, 'Are You Even Human', 5], [30, 'The Game Cannot Count Faster', 5],
]);
ladder('strikes10', 'Timing', 's', 'strikes10', (n) => `Land ${n} of your own strikes on the Soulstone within 10 seconds.`, [
  [50, 'Warm-Up Set', 1], [100, 'Ten-Second Fury', 2], [150, 'Sustained Barrage', 3], [200, 'Metronome From Beyond', 4], [300, 'Ten Perfect Seconds', 5],
]);
ladder('strikes60', 'Timing', 's', 'strikes60', (n) => `Land ${achNum(n)} of your own strikes on the Soulstone within one minute.`, [
  [300, 'One Minute Workout', 1], [600, 'Minute of Mayhem', 2], [900, 'Endurance Knocker', 3], [1200, 'Arms of Voidsteel', 5], [1800, 'A Perfect Minute', 5],
]);
ladder('midnight', 'Timing', 's', 'midnight', (n) => (n === 1 ? 'Land a strike on the Soulstone on the stroke of midnight (within three quarters of a second).' : `Land ${n} strikes on the Soulstone on the stroke of midnight (within three quarters of a second).`), [
  [1, 'Witching Strike', 2, 1], [10, 'Clockwatcher', 3], [100, 'The Stone Tolls Twelve', 4],
]);
// boss fights against the clock: [60 s, 20 s, 5 s] and "within N minutes of arriving" [slow, fast]
const BOSS_FAST: [string, string, string][] = [
  ['Quick Trim', 'Hedge Clipped', 'Mown Down'],
  ['Swift Unravelling', 'Snip', 'Squashed on Sight'],
  ['Short Service', 'Rung Out', 'Not One Toll'],
  ['Flash Thaw', 'Snowmelt', 'Winter Lasted Five Seconds'],
  ['Quick Quench', 'Blown Out', 'Pinched Wick'],
  ['Short Lullaby', 'Rock-a-Bye, Goodbye', 'Never Rocked Again'],
];
const BOSS_EARLY: [number, number, string, string][] = [
  [20, 5, 'Early Thorn', 'Before Breakfast'],
  [40, 10, 'Web Barely Spun', 'Straight to the Nest'],
  [60, 15, 'First Bell', 'Before the Second Toll'],
  [90, 25, 'Early Frost', 'No Time for Winter'],
  [120, 35, 'Fast Burn', 'Spark to Ash'],
  [180, 45, 'Hurried Lullaby', 'Straight to the Nursery'],
];
BIOMES.forEach((b, t) => {
  const boss = mid(ENEMY[b.boss]!.name);
  const tiers = [t < 3 ? 2 : 3, t < 4 ? 3 : 4, t < 5 ? 4 : 5];
  [60, 20, 5].forEach((sec, j) => add(`bt_${b.boss}_${sec}`, BOSS_FAST[t]![j]!, `Defeat ${boss} within ${dur(sec)} of the fight starting.`, 'Timing', { lo: `bt_${b.boss}`, n: sec }, tiers[j]!));
  const [slow, fast, slowName, fastName] = BOSS_EARLY[t]!;
  add(`ba_${b.boss}_${slow}m`, slowName, `Defeat ${boss} within ${dur(slow * 60)} of arriving in a universe.`, 'Timing', { lo: `ba_${b.boss}`, n: slow * 60 }, t < 2 ? 2 : 3);
  add(`ba_${b.boss}_${fast}m`, fastName, `Defeat ${boss} within ${dur(fast * 60)} of arriving in a universe.`, 'Timing', { lo: `ba_${b.boss}`, n: fast * 60 }, t < 2 ? 3 : 4);
});
ladder('kingtime', 'Timing', 'lo', 'kingTime', (n) => `Defeat the Hollow King within ${dur(n)} of the fight starting.`, [[300, 'Short Reign', 4], [120, 'Two-Minute Monarch', 5], [30, 'Long Live Nobody', 5]]);
ladder('fleesec', 'Timing', 'lo', 'fleeSec', (n) => `Flee a universe within ${dur(n)} of arriving in it.`, [[2 * H, 'Brief Visit', 2], [1800, 'Did Not Unpack', 3], [600, 'Wrong Door, Sorry', 4], [180, 'In and Out', 5]]);
ladder('wint', 'Timing', 'lo', 'winT', (n) => `Defeat the Hollow King within ${dur(n)} of arriving in that universe.`, [
  [12 * H, 'Right on Time', 3], [6 * H, 'Ahead of the Hunt', 4], [3 * H, 'He Was Not Ready', 5], [H, 'Lunch-Break Regicide', 5],
]);
ladder('winsec', 'Timing', 'lo', 'winSec', (n) => `Defeat the Hollow King for the first time within ${dur(n)} of total play.`, [
  [100 * H, 'Unhurried Hero', 3], [60 * H, 'Right on Schedule', 3], [40 * H, 'Ahead of the Curve', 4], [25 * H, 'Half the Time', 5], [10 * H, 'Ten-Hour Miracle', 5],
]);
ladder('winu', 'Timing', 'lo', 'winU', (n) => (n === 1 ? 'Defeat the Hollow King in your very first universe. (You were told it could not be done.)' : `Defeat the Hollow King in universe ${n} or earlier.`), [
  [6, 'Sixth Time Lucky', 4], [5, 'Ahead of Prophecy', 5], [4, 'The Stone Broke Early', 5], [3, 'Third Door Triumph', 5, 1], [2, 'This Should Not Be Possible', 5, 1], [1, 'So Much for Fate', 5, 1],
]);
ladder('kills10', 'Timing', 's', 'kills10', (n) => `Defeat ${n} enemies within 10 seconds.`, [[3, 'Triple Trouble', 1], [6, 'Clean Sweep', 2], [12, 'Whirlwind', 3], [20, 'Blink and They Are Gone', 5]]);
ladder('kills60', 'Timing', 's', 'kills60', (n) => `Defeat ${n} enemies within one minute.`, [[10, 'Busy Minute', 1], [25, 'Rampage', 2], [50, 'One-Soul Stampede', 3], [100, 'Minute of Reckoning', 5]]);
ladder('dodges10', 'Timing', 's', 'dodges10', (n) => `Roll through ${n} attacks within 10 seconds.`, [[3, 'Tumbler', 2], [6, 'Acrobat', 3], [10, 'Cannot Be Hit', 4]]);
ladder('earned10', 'Timing', 'r', 'earned10', (n) => `Free ${achNum(n)} souls within the first 10 minutes of a universe.`, [
  [1e4, 'Fast Start', 1], [1e8, 'Running Start', 2], [1e13, 'Hit the Ground Sprinting', 3], [1e18, 'Ten-Minute Tycoon', 3], [1e24, 'Instant Empire', 4],
]);
ladder('earned60', 'Timing', 'r', 'earned60', (n) => `Free ${achNum(n)} souls within the first hour of a universe.`, [
  [1e6, 'Productive Hour', 1], [1e10, 'Golden Hour', 2], [1e16, 'Rush Hour', 3], [1e22, 'Hour of Power', 4], [1e28, 'Sixty Minutes to Everything', 4],
]);
const allSix: Cond = { r: 'bosses', n: 6 };
add('lands_6_4h', 'Grand Tour', 'Defeat the masters of all six lands within 4 hours of arriving in a universe.', 'Timing', within(4 * H, allSix), 3);
add('lands_6_2h', 'Whirlwind Tour', 'Defeat the masters of all six lands within 2 hours of arriving in a universe.', 'Timing', within(2 * H, allSix), 4);
add('lands_6_1h', 'Six Before the Hour', 'Defeat the masters of all six lands within 1 hour of arriving in a universe.', 'Timing', within(H, allSix), 5);
add('gens_100_10m', 'Instant Workforce', 'Own 100 auto-breakers within 10 minutes of arriving in a universe.', 'Timing', within(600, { r: 'gens', n: 100 }), 2);
add('comfort_12_30m', 'Speed Decorator', 'Make a home with 12 Comfort within 30 minutes of arriving in a universe.', 'Timing', within(1800, { r: 'comfort', n: 12 }), 3);
add('forge_3_30m', 'Rushed to Moonsilver', 'Craft Moonsilver gear within 90 minutes of arriving in a universe.', 'Timing', within(5400, { r: 'forge', n: 3 }), 3);
add('shrines_6_3h', 'Lamplighter’s Dash', 'Light all six shrines within 3 hours of arriving in a universe.', 'Timing', within(3 * H, { r: 'shrines', n: 6 }), 4);
add('stone_50_1h', 'Cracking Pace', 'Get the Cursed Soulstone halfway to breaking within 1 hour of arriving in a universe.', 'Timing', within(H, { r: 'stone', n: 50 }), 3);
add('paths_12_1h', 'Fast Learner', 'Reach 12 Path ranks in total within 1 hour of arriving in a universe.', 'Timing', within(H, { r: 'paths', n: 12 }), 3);
add('clean_5h', 'Shattered Ahead of Schedule', 'Shatter the Soulstone within 5 hours of arriving in a universe.', 'Timing', within(5 * H, { r: 'clean', n: 1 }), 5);
ladder('stay', 'Timing', 'r', 't', (n) => `Spend ${dur(n)} in a single universe.`, [[10 * H, 'Overstayed Your Welcome', 3, 1], [24 * H, 'A Whole Day in One World', 4, 1]]);

// ───────────────────────────── Mastery ─────────────────────────────
// the three endings on each of the ten difficulties ("win:slay" holds the hardest difficulty won + 1)
const WAYS: [string, string, string][] = [
  ['slay', 'Kingslayer', 'Slay the Hollow King in battle'],
  ['banish', 'Banisher', 'Banish the Hollow King with the ritual'],
  ['unmake', 'Unmaker', 'Unmake the Hollow King with the Soul Cannon'],
];
for (const [way, title, how] of WAYS)
  DIFFS.forEach((df, d) => add(`win_${way}_${d}`, `${df.name} ${title}`, `${how} ${ON(d)}.${d === 0 ? CARRY : ''}`, 'Mastery', { p: `win:${way}`, n: d + 1 }, WIN_TIER[d]!));
add('win_kinds_2', 'A Second Opinion on Kings', 'Defeat the Hollow King in two different ways.', 'Mastery', { p: 'winKinds', n: 2 }, 4);
add('win_all_0', 'Slain, Banished, Unmade', 'Slay, banish and unmake the Hollow King, each at least once.', 'Mastery', { p: 'winAll', n: 1 }, 4);
add('win_all_4', 'Every Ending, Properly', 'Slay, banish and unmake the Hollow King, each on Normal or harder.', 'Mastery', { p: 'winAll', n: 5 }, 4);
add('win_all_9', 'Every Ending, Impossibly', 'Slay, banish and unmake the Hollow King, each on Impossible.', 'Mastery', { p: 'winAll', n: 10 }, 5);
ladder('nohitboss', 'Mastery', 's', 'noHitBoss', (n) => (n === 1 ? 'Defeat the master of a land without being hit once in the fight.' : `Defeat masters of the lands ${n} times without being hit once in the fight.`), [
  [1, 'Not a Scratch', 2], [6, 'Spotless Record', 3], [25, 'They Cannot Touch You', 4], [100, 'Ghost Among Giants', 5],
]);
ladder('fistboss', 'Mastery', 's', 'fistBoss', (n) => (n === 1 ? 'Defeat the master of a land with your bare hands.' : `Defeat masters of the lands ${n} times with your bare hands.`), [
  [1, 'Knuckle Sandwich', 3], [6, 'Six Bosses, Ten Fingers', 5], [25, 'Fists of the Forgotten', 5],
]);
add('nohitking_1', 'He Never Laid a Finger on You', 'Defeat the Hollow King without being hit once in the fight.', 'Mastery', { s: 'noHitKing', n: 1 }, 5);
ladder('ach', 'Mastery', 'p', 'ach', (n) => `Earn ${n} achievements.`, [
  [10, 'Collector', 1], [50, 'Completionist in Training', 2], [100, 'Century of Deeds', 2], [200, 'Shelf Space Required', 3], [300, 'Halfway to Obsession', 3], [400, 'Obsessive', 4],
  [500, 'The List Fears You', 4], [600, 'Nothing Left Undone, Nearly', 5],
]);
ladder('hours', 'Mastery', 'p', 'hours', (n) => `Play for ${plural(n, 'hour')} in total.`, [
  [1, 'Just One More Strike', 1], [10, 'Settling In', 2], [50, 'This Is Home Now', 3], [200, 'Lifer', 4], [1000, 'The Stone Remembers Only You', 5],
]);
add('paths_1', 'A Fork in the Road', 'Take your first rank on any Path.', 'Mastery', { r: 'paths', n: 1 }, 1);
add('path_might_12', 'Might Makes Right', 'Reach rank 12 on the Path of Might.', 'Mastery', { r: 'path:might', n: 12 }, 3);
add('path_legion_12', 'We Are Legion', 'Reach rank 12 on the Path of the Legion.', 'Mastery', { r: 'path:legion', n: 12 }, 3);
add('path_craft_12', 'Craft Perfected', 'Reach rank 12 on the Path of Craft.', 'Mastery', { r: 'path:craft', n: 12 }, 3);
add('pathmin_4', 'Dabbler in All Things', 'Reach rank 4 on all three Paths in one universe.', 'Mastery', { r: 'pathMin', n: 4 }, 2);
add('pathmin_12', 'Every Road at Once', 'Reach rank 12 on all three Paths in one universe.', 'Mastery', { r: 'pathMin', n: 12 }, 4);
add('pacts_1', 'Signed in Soul', 'Make a Pact.', 'Mastery', { r: 'pacts', n: 1 }, 2);
add('pacts_4', 'Four Bargains Deep', 'Hold four Pacts in one universe.', 'Mastery', { r: 'pacts', n: 4 }, 3);
add('diff9_boss', 'Impossible Is a Strong Word', 'Defeat the master of a land on Impossible.', 'Mastery', { all: [{ r: 'diff', n: 9 }, { r: 'bosses', n: 1 }] }, 3);
add('diff6_lands', 'The Hard Road Walked', 'Defeat the masters of all six lands in one universe on Hard or harder.', 'Mastery', { all: [{ r: 'diff', n: 6 }, allSix] }, 4);
add('diff8_lands', 'Nightmare Cartographer', 'Defeat the masters of all six lands in one universe on Nightmare or harder.', 'Mastery', { all: [{ r: 'diff', n: 8 }, allSix] }, 4);
add('diff9_lands', 'Six Impossible Things', 'Defeat the masters of all six lands in one universe on Impossible.', 'Mastery', { all: [{ r: 'diff', n: 9 }, allSix] }, 5);
// different roads to the same end
const won: Cond = { r: 'won', n: 1 };
const none = (k: string): Cond => ({ rlo: k, n: 0 });
add('nogens_1e12', 'Knuckles Only', 'Free 1 trillion souls in a universe without owning a single auto-breaker.', 'Mastery', { all: [{ r: 'earned', n: 1e12 }, none('gens')] }, 3);
add('nogens_lands', 'By Hand Alone', 'Defeat the masters of all six lands in one universe without owning a single auto-breaker.', 'Mastery', { all: [allSix, none('gens')] }, 4);
add('noups_lands', 'No Upgrades Needed', 'Defeat the masters of all six lands in one universe without buying a single Soulstone upgrade.', 'Mastery', { all: [allSix, none('ups')] }, 4);
add('flint_3', 'Flint and Stubbornness', 'Defeat two masters of the lands in one universe without crafting anything better than Flint gear.', 'Mastery', { all: [{ r: 'bosses', n: 2 }, none('forge')] }, 4);
add('hoard_noups', 'Saving for a Rainy Apocalypse', 'Hold 1 quadrillion unspent souls without having bought a single Soulstone upgrade.', 'Mastery', { all: [{ r: 'souls', n: 1e15 }, none('ups')] }, 3, 1);
add('win_nopacts', 'No Deals', 'Defeat the Hollow King without making a single Pact.', 'Mastery', { all: [won, none('pacts')] }, 4);
add('win_nopaths', 'Pathless', 'Defeat the Hollow King without a single Path rank.', 'Mastery', { all: [won, none('paths')] }, 5);
add('win_nogens', 'These Two Hands', 'Defeat the Hollow King without owning a single auto-breaker.', 'Mastery', { all: [won, none('gens')] }, 5);
add('win_pure_might', 'Pure Might', 'Defeat the Hollow King with rank 12 on the Path of Might and no ranks on the other two.', 'Mastery', { all: [won, { r: 'path:might', n: 12 }, none('path:legion'), none('path:craft')] }, 4);
add('win_pure_legion', 'Pure Legion', 'Defeat the Hollow King with rank 12 on the Path of the Legion and no ranks on the other two.', 'Mastery', { all: [won, { r: 'path:legion', n: 12 }, none('path:might'), none('path:craft')] }, 4);
add('win_pure_craft', 'Pure Craft', 'Defeat the Hollow King with rank 12 on the Path of Craft and no ranks on the other two.', 'Mastery', { all: [won, { r: 'path:craft', n: 12 }, none('path:might'), none('path:legion')] }, 4);
add('win_allpaths', 'Master of Every Road', 'Defeat the Hollow King with rank 12 on all three Paths.', 'Mastery', { all: [won, { r: 'pathMin', n: 12 }] }, 4);
add('win_comfort', 'Victory From the Sofa', 'Defeat the Hollow King while your home has 24 Comfort.', 'Mastery', { all: [won, { r: 'comfort', n: 24 }] }, 4);

// ───────────────────────────── Together ─────────────────────────────
const friends = (n: number): Cond => ({ r: 'players', n });
ladder('coopsec', 'Together', 's', 'coopSec', (n) => `Play for ${dur(n)} with at least one friend.`, [[60, 'Hello, Friend', 1], [H, 'Better Together', 1], [10 * H, 'Thick as Thieves', 2], [50 * H, 'Souls Bound', 4]]);
ladder('coopkills', 'Together', 's', 'coopKills', (n) => (n === 1 ? 'Defeat an enemy while playing with a friend.' : `Defeat ${achNum(n)} enemies while playing with a friend.`), [
  [1, 'Tag Team', 1], [500, 'Monster Mash', 2], [10000, 'Fellowship of the Stone', 3], [100000, 'An Army of Friends', 4],
]);
ladder('hosted', 'Together', 's', 'friendsHosted', (n) => (n === 1 ? 'Host a session that a friend joins.' : `Host ${n} sessions that friends join.`), [[1, 'Open Door', 1], [10, 'Popular Hearth', 2], [50, 'Everyone Knows the Way', 3]]);
ladder('fullparty', 'Together', 's', 'fullParty', (n) => `Play for ${dur(n)} as a full party of four.`, [[60, 'Full House', 1], [H, 'Four Against the Dark', 2], [10 * H, 'Inseparable', 3]]);
add('party_3', 'Three Is a Party', 'Have three players in one world.', 'Together', friends(3), 1);
add('coop_boss', 'Boss Buddies', 'Play with a friend in a universe where the master of a land has fallen.', 'Together', { all: [friends(2), { r: 'bosses', n: 1 }] }, 2);
add('coop_home', 'Housemates', 'Share a home with 12 Comfort with a friend.', 'Together', { all: [friends(2), { r: 'comfort', n: 12 }] }, 2);
add('coop_king', 'Safety in Numbers', 'Have a friend in your world when the Hollow King arrives.', 'Together', { all: [friends(2), { r: 'king', n: 1 }] }, 2);
add('coop_shrines', 'Shared Light', 'Play with a friend in a universe where all six shrines are lit.', 'Together', { all: [friends(2), { r: 'shrines', n: 6 }] }, 3);
add('coop_clean', 'Witnesses', 'Play with a friend in a universe where the Soulstone has shattered.', 'Together', { all: [friends(2), { r: 'clean', n: 1 }] }, 4);
add('party_lands', 'Four Heroes, Six Graves', 'Play as a full party of four in a universe where the masters of all six lands have fallen.', 'Together', { all: [friends(4), allSix] }, 3);
add('party_souls', 'Many Hands', 'Free 1 trillion souls in a universe with a full party of four in the world.', 'Together', { all: [friends(4), { r: 'earned', n: 1e12 }] }, 3);
add('party_impossible', 'Misery Loves Company', 'Play as a full party of four on Impossible in a universe where the master of a land has fallen.', 'Together', { all: [friends(4), { r: 'diff', n: 9 }, { r: 'bosses', n: 1 }] }, 4);
add('coop_win', 'We Did It', 'Defeat the Hollow King with a friend at your side.', 'Together', { all: [friends(2), won] }, 4);
add('party_win', 'Together!', 'Defeat the Hollow King as a full party of four.', 'Together', { all: [friends(4), won] }, 4);

export const ACHIEVEMENTS: AchDef[] = A;
