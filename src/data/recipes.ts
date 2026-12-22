// What can be crafted, where, and from what. Gear recipes are built from the tier tables so a new tier is one row.
import { B, GEAR_TIERS, tierSouls } from './balance';
import { BASES, TOOL_NAMES as TOOL, type BaseDef } from './items';
import { BIOMES } from './biomes';

export type Station = 'hand' | 'bench' | 'forge' | 'pot' | 'anvil';

export interface Recipe {
  id: string;
  name: string;
  station: Station;
  group: 'Weapons' | 'Armour' | 'Trinkets' | 'Tools' | 'Smelting' | 'Potions' | 'Food' | 'Relics';
  tier: number;
  cost: Record<string, number>;
  /** materials taken exactly as listed here, not times B.cost.mats (an armour piece's one boss core) */
  exact?: Record<string, number>;
  souls: number;
  /** a boss that must have fallen in this universe */
  boss?: string;
  out: { gear?: string; mat?: string; n?: number; axe?: number; pick?: number };
}

const bossOf = (biome: number): string | undefined => (biome >= 0 ? BIOMES[biome]?.boss : undefined);
/** gear of tier t (t >= 1) also takes n of what the boss of land t-1 leaves (its core) */
function withCore(cost: Record<string, number>, t: number, n: number): Record<string, number> {
  return t >= 1 ? { ...cost, [`core${Math.min(5, t - 1)}`]: n } : cost;
}

function gearCost(b: BaseDef): Record<string, number> {
  const c = gearCostRaw(b);
  // Flint gear asks for fewer creature drops: it is the first thing anyone makes
  if (b.tier === 0) for (const k in c) if (k.startsWith('drop')) c[k] = Math.max(1, Math.round(c[k]! * 0.7));
  return c;
}
function gearCostRaw(b: BaseDef): Record<string, number> {
  const t = b.tier;
  const m = Math.max(0, Math.min(5, t - 1));
  const bar = t === 0 ? 'stone' : t === 7 ? 'bar6' : `bar${t - 1}`;
  const wood = `wood${m}`;
  const dA = `dropA${m}`;
  const dB = `dropB${m}`;
  const herb = `herb${m}`;
  switch (b.kind) {
    case 'chest': return { [bar]: 8, [dB]: 6 };
    case 'helm': return { [bar]: 5, [dB]: 3 };
    case 'legs': return { [bar]: 5, [dA]: 4 };
    case 'shield': return { [bar]: 5, [wood]: 5 };
    case 'lantern': return { [bar]: 3, [herb]: 4, [dA]: 2 };
    case 'ring': return { [bar]: 3, shard: 1 + t };
    case 'charm': return { [herb]: 5, shard: 2 + t, [dA]: 2 };
    case 'bow': case 'staff': return { [wood]: 8, [bar]: 3, [dB]: 3 };
    default: return { [bar]: 6, [wood]: 4, [dA]: 3 };
  }
}
const SOUL_MUL: Record<string, number> = { chest: 1.2, helm: 0.7, legs: 0.7, shield: 0.7, lantern: 0.8, ring: 0.9, charm: 0.9 };

/** what a recipe really takes: its listed materials times B.cost.mats, and its exact ones as they are */
export function recipeMats(r: Recipe): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m in r.cost) out[m] = Math.ceil(r.cost[m]! * B.cost.mats);
  return { ...out, ...(r.exact ?? {}) };
}

/** each piece of armour of a land past the first takes just one core of the boss before it */
const ARMOUR_CORE = 1;

export const RECIPES: Recipe[] = [];
for (const b of BASES) {
  const armour = b.slot !== 'weapon' && b.slot !== 'trinket' && b.slot !== 'charm';
  RECIPES.push({
    ...(armour && b.tier >= 1 ? { exact: { [`core${Math.min(5, b.tier - 1)}`]: ARMOUR_CORE } } : {}),
    // every piece of gear is made at the Workbench; from the second tier on it needs what the last land's boss left
    id: b.id, name: b.name, station: 'bench', tier: b.tier,
    group: b.slot === 'weapon' ? 'Weapons' : b.slot === 'trinket' || b.slot === 'charm' ? 'Trinkets' : 'Armour',
    cost: withCore(gearCost(b), b.tier, b.slot === 'weapon' || b.kind === 'chest' ? 2 : 1), souls: Math.round(tierSouls(b.tier) * (SOUL_MUL[b.kind] ?? 1)), out: { gear: b.id },
  });
}
for (let k = 1; k <= 6; k++) {
  // a tool of tier k opens land k-1's trees and ore: past the first it needs the boss of the land before that
  const cost: Record<string, number> = k === 1 ? { wood0: 8, stone: 6 } : withCore({ [`bar${k - 2}`]: 6, [`wood${k - 2}`]: 6 }, k - 1, 1);
  const souls = k === 1 ? 0 : Math.round(tierSouls(k - 1) * 0.5);
  RECIPES.push({ id: `axe_${k}`, name: `${TOOL[k]} Wood Axe`, station: k === 1 ? 'hand' : 'bench', group: 'Tools', tier: k, cost, souls, out: { axe: k } });
  RECIPES.push({ id: `pick_${k}`, name: `${TOOL[k]} Pickaxe`, station: k === 1 ? 'hand' : 'bench', group: 'Tools', tier: k, cost: k === 1 ? { wood0: 6, stone: 8 } : cost, souls, out: { pick: k } });
}
for (let t = 0; t < 6; t++) {
  RECIPES.push({ id: `bar${t}`, name: `${BIOMES[t]!.name} smelt`, station: 'forge', group: 'Smelting', tier: t, cost: { [`ore${t}`]: 3 }, souls: Math.round(tierSouls(t + 1) * 0.02), boss: bossOf(t - 1), out: { mat: `bar${t}`, n: 1 } });
  RECIPES.push({ id: `potion${t}`, name: '', station: 'pot', group: 'Potions', tier: t, cost: { [`herb${t}`]: 2, [`dropA${t}`]: 1 }, souls: 0, out: { mat: `potion${t}`, n: 1 } });
  RECIPES.push({ id: `food${t}`, name: '', station: 'pot', group: 'Food', tier: t, cost: { [`herb${t}`]: 2, [`dropB${t}`]: 2 }, souls: 0, out: { mat: `food${t}`, n: 1 } });
  RECIPES.push({ id: `relic${t}`, name: '', station: 'anvil', group: 'Relics', tier: t, cost: { [`herb${t}`]: 12, [`bar${t}`]: 6, shard: 3 + 2 * t }, souls: Math.round(tierSouls(t + 1)), boss: bossOf(t), out: { mat: `relic${t}`, n: 1 } });
}
RECIPES.push(
  { id: 'bar6', name: '', station: 'anvil', group: 'Smelting', tier: 6, cost: { bar5: 2, shard: 5 }, souls: Math.round(tierSouls(7) * 0.02), boss: bossOf(5), out: { mat: 'bar6', n: 1 } },
  { id: 'elixirHaste', name: '', station: 'pot', group: 'Potions', tier: 0, cost: { herb0: 4, dropA0: 3 }, souls: 200, out: { mat: 'elixirHaste', n: 1 } },
  { id: 'elixirFury', name: '', station: 'pot', group: 'Potions', tier: 1, cost: { herb1: 4, dropA1: 3 }, souls: 5000, out: { mat: 'elixirFury', n: 1 } },
  { id: 'elixirLuck', name: '', station: 'pot', group: 'Potions', tier: 2, cost: { herb2: 4, shard: 2 }, souls: 200000, out: { mat: 'elixirLuck', n: 1 } },
);
export const RECIPE: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
export const MAX_TIER = GEAR_TIERS - 1;
