// Camps. In a shared world (Run.split 0) there is one Soulstone, one purse and one store of materials, and the Run
// holds them. In an own-camps world (Run.split 1, fixed for the world's life) every player has a camp of their own:
// the host's is the Run's own economy fields (so Echoes and the host's achievements read it as before), and every
// guest's is a Camp in Run.camps, with its Soulstone on a ring of sites a short walk from the host's. Guilds let
// players of an own-camps world use each other's stations and see each other on the map.
import { RECIPE } from '../data/recipes';
import { PIECE } from '../data/pieces';
import type { Camp, Econ, Piece, PlayerState, Run } from './types';
import { C, CAMP_SITES } from './world';

/** the host's id inside every world */
export const HOST = 'me';

/** 1 when every player has a camp of their own */
export const isSplit = (run: Run): boolean => run.split === 1;

/** a guest's camp (own-camps worlds), or null */
export function campOf(run: Run, id: string): Camp | null {
  return isSplit(run) && id !== HOST ? (run.camps?.[id] ?? null) : null;
}

/** a fresh camp on the first free site (it does not start anything: see addPlayer for the starting gifts) */
export function newCamp(run: Run, id: string): Camp {
  const used = new Set(Object.values(run.camps ?? {}).map((c) => `${c.x},${c.y}`));
  let i = CAMP_SITES.findIndex(([x, y]) => !used.has(`${x},${y}`));
  if (i < 0) i = Object.keys(run.camps ?? {}).length % CAMP_SITES.length;
  const [x, y] = CAMP_SITES[i]!;
  return { owner: id, x, y, souls: 0, earned: 0, stone: 0, clean: 0, gens: {}, ups: [], pacts: [], mats: {}, axe: 0, pick: 0, forge: 0, held: {} };
}

/** the guest's camp, made (and kept) if they have none yet; null in a shared world or for the host */
export function ensureCamp(run: Run, id: string): Camp | null {
  if (!isSplit(run) || id === HOST) return null;
  const have = run.camps?.[id];
  if (have) return have;
  const c = newCamp(run, id);
  (run.camps ??= {})[id] = c;
  return c;
}

/** whose economy a player spends from and earns into: the Run itself in a shared world (and for the host), the
 *  player's own Camp in an own-camps world */
export function econOf(run: Run, id?: string | null): Econ {
  if (!isSplit(run) || !id || id === HOST) return run;
  const c = run.camps?.[id];
  if (c) return c;
  // someone who is not (yet) in the world gets an empty camp that is not kept
  return run.players[id] ? ensureCamp(run, id)! : newCamp(run, id);
}

/** the owner of an economy (HOST for the Run itself) */
export const ownerOf = (run: Run, ec: Econ): string => (ec === run ? HOST : (ec as Camp).owner ?? HOST);

/** where a player's own Soulstone stands */
export function stoneOf(run: Run, id?: string | null): { x: number; y: number } {
  const c = id ? campOf(run, id) : null;
  return c ? { x: c.x, y: c.y } : { x: C, y: C };
}

/** where an economy's Soulstone stands */
export function stoneAt(run: Run, ec: Econ): { x: number; y: number } {
  return ec === run ? { x: C, y: C } : { x: (ec as Camp).x ?? C, y: (ec as Camp).y ?? C };
}

/** every Soulstone in the world, for drawing (with how broken each is: see stonePct in economy.ts) */
export function stoneList(run: Run): { id: string; x: number; y: number; ec: Econ }[] {
  const out = [{ id: HOST, x: C, y: C, ec: run as Econ }];
  if (isSplit(run)) for (const id in run.camps ?? {}) out.push({ id, x: run.camps![id]!.x, y: run.camps![id]!.y, ec: run.camps![id]! });
  return out;
}

/** Mister Hush can be hurt once a Soulstone has shattered (any camp's, in an own-camps world) */
export function kingMortal(run: Run): boolean {
  if (run.clean) return true;
  if (isSplit(run)) for (const id in run.camps ?? {}) if (run.camps![id]!.clean) return true;
  return false;
}

/** every economy whose auto-breakers run now: the host's, and the camps of guests who are here */
export function liveEcons(run: Run): Econ[] {
  const out: Econ[] = [run];
  if (isSplit(run)) for (const id in run.camps ?? {}) if (run.players[id]?.on) out.push(run.camps![id]!);
  return out;
}

/** spend from an economy; false (and nothing taken) when it is short */
export function pay(ec: Econ, n: number): boolean {
  if (!(n >= 0) || !(ec.souls >= n)) return false;
  ec.souls -= n;
  return true;
}

// ------------------------------------------------------------------ guilds

const guildOf = (run: Run, id: string): string => run.players[id]?.guild ?? '';

/** may a and b share stations (and see each other on the map)? Always in a shared world. */
export function sameGuild(run: Run, a: string, b: string): boolean {
  if (!isSplit(run) || a === b) return true;
  const g = guildOf(run, a);
  return g !== '' && g === guildOf(run, b);
}

/** does a player show on this viewer's map? */
export const onMap = (run: Run, viewerId: string, otherId: string): boolean => sameGuild(run, viewerId, otherId);

/** may this player use a built piece (stations, planters, the cannon)? Builders and their guild may. */
export const mayUse = (run: Run, id: string, pc: Piece): boolean => sameGuild(run, id, pc.o ?? HOST);

/** guild intents. Returns a message for the player, or '' when nothing happened. */
export function guildIntent(run: Run, p: PlayerState, op: string, id?: string): { msg: string; to?: string; toMsg?: string } {
  if (!isSplit(run)) return { msg: '' };
  if (op === 'invite') {
    const q = id ? run.players[id] : undefined;
    if (!q || q.id === p.id) return { msg: '' };
    if (!p.guild) p.guild = p.id;
    if (q.guild === p.guild) return { msg: `${q.name} is already in your guild.` };
    q.ginv = [...(q.ginv ?? []).filter((g) => g !== p.guild), p.guild];
    return { msg: `You asked ${q.name} to join your guild.`, to: q.id, toMsg: `${p.name} asks you to join their guild.` };
  }
  if (op === 'accept') {
    if (!id || !(p.ginv ?? []).includes(id)) return { msg: '' };
    // the guild must still have someone in it
    if (!Object.values(run.players).some((q) => q.id !== p.id && q.guild === id)) {
      p.ginv = (p.ginv ?? []).filter((g) => g !== id);
      return { msg: 'That guild is gone.' };
    }
    leaveGuild(run, p);
    p.guild = id;
    p.ginv = (p.ginv ?? []).filter((g) => g !== id);
    return { msg: 'You joined the guild.' };
  }
  if (op === 'leave') {
    if (!p.guild) return { msg: '' };
    leaveGuild(run, p);
    return { msg: 'You left the guild.' };
  }
  return { msg: '' };
}

/** leave a guild. A founder who leaves passes it to whoever is left (the guild keeps its id); one left alone is no guild. */
function leaveGuild(run: Run, p: PlayerState): void {
  const g = p.guild ?? '';
  p.guild = '';
  if (!g) return;
  const rest = Object.values(run.players).filter((q) => q.guild === g);
  if (rest.length === 1) rest[0]!.guild = '';
}

// ------------------------------------------------------------------ what has been held

/** every material this camp has ever held (older saves start from what their store held; backpacks add as they fill) */
export function heldOf(ec: Econ): Record<string, 1> {
  if (!ec.held) ec.held = {};
  for (const m in ec.mats) if ((ec.mats[m] ?? 0) > 0) ec.held[m] = 1;
  return ec.held;
}

const knownAll = (run: Run, id: string, cost: Record<string, number> | undefined): boolean => {
  const ec = econOf(run, id);
  const h = ec.held ?? {};
  const carry = run.players[id]?.mats ?? {};
  for (const m in cost ?? {}) if (!h[m] && !((ec.mats[m] ?? 0) > 0) && !((carry[m] ?? 0) > 0)) return false;
  return true;
};

/** a recipe is shown (and can be made) once every material it needs has been held at least once; souls don't count */
export function knowsRecipe(run: Run, playerId: string, recipeId: string): boolean {
  const r = RECIPE[recipeId];
  return !!r && knownAll(run, playerId, r.cost);
}

/** the same for a piece to build */
export function knowsPiece(run: Run, playerId: string, pieceId: string): boolean {
  const d = PIECE[pieceId];
  return !!d && knownAll(run, playerId, d.cost);
}

// ------------------------------------------------------------------ boss lairs on the map

/** has this player been shown where land `land`'s boss sleeps (by an Omen Stone)? In an own-camps world each player
 *  learns it for themselves and shares it with their guild. */
export function lairKnown(run: Run, playerId: string, land: number): boolean {
  if (!isSplit(run)) return !!run.flags[`lair_${land}`];
  for (const id in run.players) if (run.flags[`lair_${land}_${id}`] && sameGuild(run, playerId, id)) return true;
  return false;
}
/** mark a land's lair as shown to this player (and so to their guild) */
export function learnLair(run: Run, playerId: string, land: number): void {
  run.flags[isSplit(run) ? `lair_${land}_${playerId}` : `lair_${land}`] = 1;
}
