// Levels: every piece of gear, every player and every enemy has one, about ten a land (B.level). Fighting something
// well above you is hopeless: five levels under it you deal almost nothing and take far more.
import { B } from '../data/balance';
import { ENEMY, type EnemyDef } from '../data/enemies';
import { BASE } from '../data/items';
import { econOf } from './camp';
import type { Enemy, Item, PlayerState, Run } from './types';

/** a piece of gear's level: its tier's land, its quality, and a little from tempering */
export function itemLevel(it: Item | null | undefined): number {
  if (!it) return 0;
  if (BASE[it.b]?.tool) return toolLevel(BASE[it.b]!.tier);
  const tier = BASE[it.b]?.tier ?? 0;
  return B.level.perLand * tier + B.level.item.base + (it.q ?? 1) + Math.floor((it.l ?? 0) * B.level.item.temper);
}

/** a tool's level (tier k is made for land k-1); bare hands 0 */
export const toolLevel = (tier: number): number => (tier > 0 ? B.level.perLand * (tier - 1) + B.level.tool : 0);

/** what a player's level counts: what is in hand and the three armour slots (an empty one counts 0) */
export const LEVEL_SLOTS = ['helm', 'chest', 'legs'] as const;

/** a player's level: the average of what is in hand and the worn helm, chest and legs */
export function playerLevel(run: Run, p: PlayerState): number {
  let hand = 0;
  const h = Array.isArray(p.bar) ? p.bar[p.hand] : p.eq?.weapon ? { k: 'item' as const, it: p.eq.weapon } : null;
  if (h?.k === 'item') hand = itemLevel(h.it);
  let sum = hand;
  for (const s of LEVEL_SLOTS) sum += itemLevel(p.eq?.[s]);
  return Math.floor(sum / (1 + LEVEL_SLOTS.length));
}

/** how tough a kind is among its land's creatures: 0 .. B.level.enemy.spread */
const toughness = (def: EnemyDef): number => Math.max(0, Math.min(B.level.enemy.spread, Math.round((def.hp + def.dmg - 1.8) * 1.5)));

/** an enemy's level, as shown over its health bar */
export function enemyLevel(run: Run, e: Enemy): number {
  const def = ENEMY[e.k];
  const L = B.level.enemy;
  if (!def) return 0;
  if (def.id === 'king') return L.king;
  // its land (the universe's extra strength is not counted: levels are about gear, not Echoes)
  const land = Math.max(0, e.lvl - (run.universe - 1) * B.enemy.perUniverse);
  const base = Math.round(B.level.perLand * land);
  const own = def.boss ? L.boss : def.mini ? L.mini : L.min + toughness(def);
  return base + own + (e.el ? L.elite : 0);
}

/** a kind's level in a land (no elite, no universe): what the Bestiary shows */
export function kindLevel(def: EnemyDef, land: number): number {
  const L = B.level.enemy;
  if (def.id === 'king') return L.king;
  return Math.round(B.level.perLand * Math.max(0, land)) + (def.boss ? L.boss : def.mini ? L.mini : L.min + toughness(def));
}

/** levels the enemy stands above the player (negative: the player is above) */
export const levelGap = (run: Run, p: PlayerState, e: Enemy): number => enemyLevel(run, e) - playerLevel(run, p);

/** what a gap of `d` levels (enemy minus player) does: the share of damage dealt and the share taken */
export function gapMul(d: number): { deal: number; take: number } {
  const L = B.level;
  if (d <= 0) {
    const up = Math.min(L.overMax, -d) * L.over;
    return { deal: 1 + up, take: 1 - up };
  }
  const n = L.deal.length - 1;
  if (d <= n) return { deal: L.deal[d]!, take: L.take[d]! };
  return { deal: L.deal[n]! * Math.pow(L.dealFar, d - n), take: L.take[n]! * Math.pow(L.takeFar, d - n) };
}

/** the colour an enemy's level is shown in, for this player: '' (plain), 'yellow' (3-4 above) or 'red' (5+ above) */
export function levelColor(run: Run, p: PlayerState, e: Enemy): '' | 'yellow' | 'red' {
  const d = levelGap(run, p, e);
  return d >= B.level.red ? 'red' : d >= B.level.yellow ? 'yellow' : '';
}
