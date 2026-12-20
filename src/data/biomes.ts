// The six lands, from the Soulstone outward, and everything that can be gathered or carried.

export interface BiomePal {
  g1: string; g2: string; gl: string; gd: string;
  dirt: string; dirtD: string; dirtL: string;
  w1: string; w2: string; wl: string; sand: string;
  leafO: string; leafD: string; leafM: string; leafL: string; trunk: string; trunkD: string;
  rock: string; rockD: string; rockL: string; ore: string; oreL: string;
  flowers: string[];
}

export interface BiomeDef {
  id: string;
  name: string;
  tier: number;
  /** what the land says when you first enter it */
  intro: string;
  pal: BiomePal;
  /** 0..1 densities */
  trees: number;
  rocks: number;
  ore: number;
  bush: number;
  /** water noise threshold (lower = more water) */
  water: number;
  /** what the "water" is: it only changes the look */
  liquid: 'water' | 'bog' | 'ice' | 'lava' | 'void';
  tree: 'round' | 'pine' | 'dead' | 'willow' | 'char';
  /** [enemy id, weight, night only?] */
  spawns: [string, number, (0 | 1)?][];
  boss: string;
  /** ambient night colour (r,g,b) and how dark the days are (0..1) */
  night: string;
  gloom: number;
}

export const BIOMES: BiomeDef[] = [
  {
    id: 'meadow', name: 'Gladmere Meadow', tier: 0, intro: 'Warm grass, lazy bees. It almost feels safe here.',
    pal: { g1: '#5aa343', g2: '#74bd4f', gl: '#9ad765', gd: '#44883a', dirt: '#c79a5e', dirtD: '#a37843', dirtL: '#dab57a', w1: '#2f7fc4', w2: '#57aee6', wl: '#bfe9ff', sand: '#e6d08f',
      leafO: '#1f4a2c', leafD: '#2f7a3c', leafM: '#48a049', leafL: '#7fcf5e', trunk: '#7a4e2b', trunkD: '#52321c', rock: '#9aa3a8', rockD: '#6d767c', rockL: '#c5cdd1', ore: '#d9824a', oreL: '#ffb37a',
      flowers: ['#fff6d8', '#ffd84a', '#ff9ac1', '#b79bff', '#ff6f61'] },
    trees: 0.22, rocks: 0.02, ore: 0.006, bush: 0.03, water: 0.74, liquid: 'water', tree: 'round',
    spawns: [['slime', 5], ['boar', 3], ['sprout', 2], ['crow', 2], ['wisp', 3, 1]], boss: 'bramblehide', night: '12,16,52', gloom: 0,
  },
  {
    id: 'woods', name: 'Whisperwood', tier: 1, intro: 'The trees lean in close. Something is whispering your name.',
    pal: { g1: '#3f7f45', g2: '#4f9450', gl: '#6fb364', gd: '#2f6238', dirt: '#8f7448', dirtD: '#6b5634', dirtL: '#a88c5c', w1: '#256a8c', w2: '#3f93ad', wl: '#a6e0e6', sand: '#b9ad7a',
      leafO: '#12301f', leafD: '#1f5a36', leafM: '#2f7d48', leafL: '#56a862', trunk: '#5b3a22', trunkD: '#3a2414', rock: '#7f8a84', rockD: '#56615c', rockL: '#a9b5ae', ore: '#8a8f9c', oreL: '#c9cfdb',
      flowers: ['#e7f0ff', '#9be0c0', '#d0a0ff'] },
    trees: 0.42, rocks: 0.025, ore: 0.008, bush: 0.04, water: 0.78, liquid: 'water', tree: 'pine',
    spawns: [['wolf', 4], ['spider', 4], ['treant', 2], ['bandit', 3], ['shade', 3, 1]], boss: 'weaver', night: '8,14,40', gloom: 0.12,
  },
  {
    id: 'mire', name: 'Sorrowmire', tier: 2, intro: 'Black water and bell-song. Do not follow the bells.',
    pal: { g1: '#4d6442', g2: '#5d744a', gl: '#7d9460', gd: '#3a4d34', dirt: '#5e5140', dirtD: '#43392c', dirtL: '#786a54', w1: '#27352f', w2: '#3d5146', wl: '#7fa38c', sand: '#6e6a50',
      leafO: '#1a2a20', leafD: '#2f4a36', leafM: '#46664a', leafL: '#6e8f64', trunk: '#4a3a2c', trunkD: '#2e2219', rock: '#6f7570', rockD: '#4a504c', rockL: '#969d97', ore: '#b9c7e6', oreL: '#f0f5ff',
      flowers: ['#d7c4ff', '#f3e9ff', '#9bd6c0'] },
    trees: 0.2, rocks: 0.02, ore: 0.008, bush: 0.045, water: 0.6, liquid: 'bog', tree: 'willow',
    spawns: [['ooze', 4], ['drowned', 4], ['leech', 3], ['witch', 2], ['bogwraith', 3, 1]], boss: 'bellkeeper', night: '10,22,30', gloom: 0.24,
  },
  {
    id: 'frost', name: 'Frostreach', tier: 3, intro: 'Snow swallows every sound. Small footprints lead nowhere.',
    pal: { g1: '#dfe9f2', g2: '#eef4fa', gl: '#ffffff', gd: '#bccbdb', dirt: '#a9b4c2', dirtD: '#8795a6', dirtL: '#c5ced9', w1: '#7fb6d9', w2: '#a8d6ee', wl: '#eafaff', sand: '#c9d6e2',
      leafO: '#1c3a44', leafD: '#2c5a62', leafM: '#4a8286', leafL: '#dff3f5', trunk: '#5a4a44', trunkD: '#3a2e2a', rock: '#8e9fb3', rockD: '#62738a', rockL: '#c3d2e3', ore: '#6fd6ff', oreL: '#d6f6ff',
      flowers: ['#bfe9ff', '#ffffff'] },
    trees: 0.16, rocks: 0.03, ore: 0.008, bush: 0.02, water: 0.72, liquid: 'ice', tree: 'pine',
    spawns: [['frostwolf', 4], ['icegolem', 2], ['snowimp', 4], ['yeti', 2], ['wendling', 3, 1]], boss: 'hoarfather', night: '14,24,60', gloom: 0.2,
  },
  {
    id: 'cinder', name: 'Cinderlands', tier: 4, intro: 'Ash falls like snow. The ground remembers burning.',
    pal: { g1: '#4a3f3c', g2: '#5a4c46', gl: '#786458', gd: '#352c2a', dirt: '#3a2f2c', dirtD: '#261e1c', dirtL: '#54443e', w1: '#c23a12', w2: '#ff7a1a', wl: '#ffd26a', sand: '#2a2220',
      leafO: '#120c0b', leafD: '#2a1c18', leafM: '#3d2a22', leafL: '#ff7a3a', trunk: '#241a17', trunkD: '#140e0c', rock: '#4e4744', rockD: '#322c2a', rockL: '#75696304', ore: '#ff6a2a', oreL: '#ffd26a',
      flowers: ['#ff8a3a', '#ffd26a'] },
    trees: 0.1, rocks: 0.04, ore: 0.009, bush: 0.02, water: 0.7, liquid: 'lava', tree: 'char',
    spawns: [['emberhound', 4], ['shambler', 4], ['magmaslime', 3], ['cindermage', 2], ['charwraith', 3, 1]], boss: 'matron', night: '40,10,8', gloom: 0.34,
  },
  {
    id: 'hollow', name: 'The Hollow', tier: 5, intro: 'Empty swings creak in a wind that is not there.',
    pal: { g1: '#3b3a4a', g2: '#4a4658', gl: '#5d5870', gd: '#2a2836', dirt: '#4a3a40', dirtD: '#33272d', dirtL: '#5d4a50', w1: '#0d0a16', w2: '#1f1630', wl: '#6b4d86', sand: '#55495a',
      leafO: '#15121c', leafD: '#2a2433', leafM: '#3a3246', leafL: '#4d4360', trunk: '#2b2228', trunkD: '#19141a', rock: '#55526a', rockD: '#37354a', rockL: '#7d7a96', ore: '#a24cf0', oreL: '#e6a6ff',
      flowers: ['#7b5c8a', '#8f8799'] },
    trees: 0.14, rocks: 0.03, ore: 0.009, bush: 0.02, water: 0.74, liquid: 'void', tree: 'dead',
    spawns: [['thrallknight', 4], ['mourner', 3], ['stitcher', 3], ['husk', 2], ['dreadhound', 3]], boss: 'cradle', night: '22,6,30', gloom: 0.5,
  },
];

// rockL in cinder had a stray alpha: keep colours 6 digits
BIOMES[4]!.pal.rockL = '#756963';

export const biomeById = (id: string): BiomeDef => BIOMES.find((b) => b.id === id) ?? BIOMES[0]!;

export interface MatDef {
  id: string;
  name: string;
  tier: number;
  kind: 'wood' | 'stone' | 'ore' | 'bar' | 'herb' | 'drop' | 'trophy' | 'potion' | 'food' | 'elixir' | 'relic' | 'key';
  c: string;
  c2: string;
  desc?: string;
}

const WOOD = ['Oak Log', 'Elderwood', 'Bogwood', 'Frostpine', 'Charwood', 'Hollowwood'];
const ORE = ['Copper', 'Iron', 'Moonsilver', 'Frostite', 'Emberite', 'Voidsteel'];
const HERB = ['Sunberry', 'Whisper Cap', 'Sorrow Lotus', 'Snowbloom', 'Ashcap', 'Nightshade'];
const DROPA = ['Slime Gel', 'Wolf Fang', 'Bog Ooze', 'Frost Pelt', 'Cinder Scale', 'Dread Essence'];
const DROPB = ['Soft Hide', 'Spider Silk', 'Old Bone', 'Ice Shard', 'Ember Core', 'Soul Ash'];
const TROPHY = ['Bramble Crown', "Weaver's Eye", 'Drowned Bell', 'Frozen Heart', 'Ember Brand', 'Cradle Key'];
/** what each land's mini-boss leaves (three of them summon the land's boss) and what each boss leaves (the next land's
 *  gear, tools and stations need it) */
export const SIGIL = ['Briar Heart', 'Gloom Antler', "Hag's Lantern", 'Rime Horn', 'Slag Fang', 'Shroud Seal'];
export const CORE = ['Bramble Heartwood', 'Queen Silk', 'Bell Bronze', 'Hoarfrost Core', 'Matron Cinder', 'Cradle Ash'];
const COREC = ['#8a6a3a', '#e6dcff', '#c9a24a', '#9fe6ff', '#ff7a1a', '#d0b0ff'];
const WOODC = ['#b9824a', '#7a5634', '#5a4a3a', '#8a7a70', '#3a2a24', '#4a3a55'];
const HERBC = ['#ff5a4a', '#9be0c0', '#d7c4ff', '#bfe9ff', '#ff8a3a', '#8a4cc0'];
const DROPAC = ['#63d06a', '#f0ead8', '#6f8a5a', '#dfe9f2', '#c2513f', '#a24cf0'];
const DROPBC = ['#c9a06a', '#f3f3ff', '#e6dcc0', '#9fe6ff', '#ff7a1a', '#8f8799'];

export const MATS: MatDef[] = [{ id: 'stone', name: 'Stone', tier: 0, kind: 'stone', c: '#9aa3a8', c2: '#6d767c' }];
for (let t = 0; t < 6; t++) {
  const oc = BIOMES[t]!.pal.ore;
  const ol = BIOMES[t]!.pal.oreL;
  MATS.push(
    { id: `wood${t}`, name: WOOD[t]!, tier: t, kind: 'wood', c: WOODC[t]!, c2: '#3a2414' },
    { id: `ore${t}`, name: `${ORE[t]} Ore`, tier: t, kind: 'ore', c: oc, c2: '#6d767c' },
    { id: `bar${t}`, name: `${ORE[t]} Bar`, tier: t, kind: 'bar', c: oc, c2: ol },
    { id: `herb${t}`, name: HERB[t]!, tier: t, kind: 'herb', c: HERBC[t]!, c2: '#3f8f45' },
    { id: `dropA${t}`, name: DROPA[t]!, tier: t, kind: 'drop', c: DROPAC[t]!, c2: '#2a1d2e' },
    { id: `dropB${t}`, name: DROPB[t]!, tier: t, kind: 'drop', c: DROPBC[t]!, c2: '#2a1d2e' },
    { id: `trophy${t}`, name: TROPHY[t]!, tier: t, kind: 'trophy', c: '#ffd84a', c2: oc, desc: `Taken from the master of ${BIOMES[t]!.name}.` },
    { id: `sigil${t}`, name: SIGIL[t]!, tier: t, kind: 'trophy', c: '#c9a6ff', c2: oc, desc: `Three of these, offered at the lair, wake the master of ${BIOMES[t]!.name}.` },
    { id: `core${t}`, name: CORE[t]!, tier: t, kind: 'drop', c: COREC[t]!, c2: '#ffffff', desc: `Left by the master of ${BIOMES[t]!.name}. What is made for the lands beyond needs it.` },
    { id: `potion${t}`, name: `${['Minor', 'Lesser', 'Stout', 'Greater', 'Grand', 'Supreme'][t]} Healing Draught`, tier: t, kind: 'potion', c: '#ff4a6a', c2: '#ff9ab0', desc: 'Drink with Q to heal.' },
    { id: `food${t}`, name: `${HERB[t]} Stew`, tier: t, kind: 'food', c: '#c9824a', c2: HERBC[t]!, desc: 'A warm meal: more health and faster healing for 10 minutes.' },
    { id: `relic${t}`, name: `${BIOMES[t]!.name} Relic`, tier: t, kind: 'relic', c: '#bff3ff', c2: '#ffd84a', desc: 'Lights the shrine of its land.' },
  );
}
MATS.push(
  { id: 'bar6', name: 'Soul Ingot', tier: 6, kind: 'bar', c: '#d7a3ff', c2: '#ffffff', desc: 'Voidsteel quenched in freed souls.' },
  { id: 'elixirLuck', name: 'Elixir of Fortune', tier: 2, kind: 'elixir', c: '#7ff0a0', c2: '#ffd84a', desc: 'Much luckier crafting for 5 minutes.' },
  { id: 'elixirFury', name: 'Elixir of Fury', tier: 2, kind: 'elixir', c: '#ff7a1a', c2: '#ffd84a', desc: 'Hit much harder for 5 minutes.' },
  { id: 'elixirHaste', name: 'Elixir of the Hare', tier: 1, kind: 'elixir', c: '#7fd0ff', c2: '#ffffff', desc: 'Run and swing faster for 5 minutes.' },
  { id: 'shard', name: 'Soul Shard', tier: 0, kind: 'key', c: '#d7a3ff', c2: '#a24cf0', desc: 'A splinter of the Soulstone. The Soul Anvil eats these.' },
);

export const MAT: Record<string, MatDef> = Object.fromEntries(MATS.map((m) => [m.id, m]));
export const matName = (id: string): string => MAT[id]?.name ?? id;
