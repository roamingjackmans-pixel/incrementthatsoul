// The party check for `npm run balance`: a whole lair fight played through the real rules (step(), the director,
// the boss's telegraphed attacks), with simple bots for players. It shows that a bigger team does not make the world
// easy: one player on Normal wins in a reasonable time, and four players on Impossible do not.
//
// The bots: each aims at the nearest enemy, closes to its weapon's reach (archers and mages keep their distance) and
// attacks; uses its skill when something is in reach; rolls out of an attack about to land on it a quarter of a second
// after its aim holds (B.atk.lock), through a shockwave just before it arrives, and across an incoming bolt; drinks a
// draught below 40% health. A walker never rolls: like a person sidestepping, it sprints out of whatever it saw coming
// a reaction time ago; it shows what rolling is worth. Gear is what that land's era can make
// (the tier its ore smelts to), rolled with good luck. A fallen bot wakes at the Soulstone and needs the walk back
// (distance / sprint speed) before it fights again.
import { addPlayer, newRun } from '../../src/core/ascend';
import { equip, rollItem } from '../../src/core/craft';
import { playerStats } from '../../src/core/mods';
import { atkCovers, lockOf, miniOf, partyScale, spawnEnemy, step } from '../../src/core/sim';
import type { Enemy, Input, Intent, PlayerState, Run } from '../../src/core/types';
import { C, blocked, fixedPois } from '../../src/core/world';
import { B } from '../../src/data/balance';
import { BIOMES } from '../../src/data/biomes';
import { ENEMY } from '../../src/data/enemies';
import type { WeaponKind } from '../../src/data/items';

const DT = 1 / 60;
const REACT = 0.25;
const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

export interface FightResult {
  land: number;
  n: number;
  diff: number;
  seed: number;
  /** the tier of gear they wore */
  gear?: number;
  won: boolean;
  /** seconds until the boss fell (or the limit) */
  t: number;
  deaths: number;
  /** times every player was down or walking back at once */
  wipes: number;
  /** boss health left, 0..1 (at the end) */
  left: number;
  /** damage each player took, in whole health bars (an average) */
  hurt?: number;
  /** sidestepped instead of rolling */
  walk?: boolean;
}

/** the weapon each seat carries: a mixed party; the lone player has a sword. (Bows and staffs are left out: these bots
 *  don't lead their shots, so they miss what people would hit, and lose even alone.) */
export const SEATS: WeaponKind[] = ['sword', 'spear', 'hammer', 'axe'];

function gearUp(run: Run, p: PlayerState, tier: number, weapon: WeaponKind): void {
  for (const id of [`${weapon}${tier}`, `shield${tier}`, `helm${tier}`, `chest${tier}`, `legs${tier}`, `ring${tier}`, `charm${tier}`]) {
    const it = rollItem(run, id, 60, 2);
    p.bag.push(it);
    equip(p, it.uid);
  }
}

interface Bot {
  seen: Map<number, number>;
  /** never rolls */
  still?: boolean;
  /** never rolls: walks (sprints) out of what it sees coming instead */
  walk?: boolean;
  step?: [number, number] | null;
  /** what it saw of each enemy's aim lately (a person acts on what they saw a reaction time ago) */
  hist?: Map<number, { t: number; s: number; a: number; tx: number; ty: number }[]>;
  /** seconds of walking back from the Soulstone after a fall */
  back: number;
  wasDead: boolean;
}

/** is this enemy's wind-up (or charge) about to land on p, and is it time to roll? A person waits for the aim to hold
 *  (the telegraph turns solid), takes REACT to see it, then rolls. */
function threat(e: Enemy, p: PlayerState, early = false): boolean {
  const a = ENEMY[e.k]!.atks[e.a];
  if (!a) return false;
  if (e.s === 4) {
    // charging: is it coming this way?
    const l = Math.hypot(e.tx, e.ty) || 1;
    const along = ((p.x - e.x) * e.tx + (p.y - e.y) * e.ty) / l;
    return along > -0.5 && along < 4 && Math.abs((-(p.x - e.x) * e.ty + (p.y - e.y) * e.tx) / l) < 2;
  }
  if (a.k === 'summon' || a.k === 'shot' || a.k === 'nova' || a.k === 'wave' || a.k === 'rain') return false;
  if (!early && e.t > Math.min(e.w, lockOf(a)) - REACT) return false;
  return atkCovers(e, a, p.x, p.y, 0.6);
}

function think(run: Run, p: PlayerState, bot: Bot, lair: [number, number], seat: number, intents: [string, Intent][]): Input {
  const inp = decide(run, p, bot, lair, seat, intents);
  if (bot.step) {
    inp.mx = bot.step[0];
    inp.my = bot.step[1];
    inp.sprint = true;
  }
  return inp;
}

/** an enemy as the bot saw it REACT seconds ago: where it was aiming then */
function past(bot: Bot, e: Enemy, now: number): Enemy {
  const hist = (bot.hist ??= new Map());
  const h = hist.get(e.id) ?? [];
  h.push({ t: now, s: e.s, a: e.a, tx: e.tx, ty: e.ty });
  while (h.length > 1 && h[1]!.t <= now - REACT) h.shift();
  hist.set(e.id, h);
  const o = h[0]!;
  return { ...e, s: o.s, a: o.a, tx: o.tx, ty: o.ty };
}

function decide(run: Run, p: PlayerState, bot: Bot, lair: [number, number], seat: number, intents: [string, Intent][]): Input {
  const inp: Input = { mx: 0, my: 0, ax: p.ax, ay: p.ay, atk: false, sprint: false };
  if (p.dead > 0) {
    bot.wasDead = true;
    return inp;
  }
  if (bot.wasDead) {
    // woke at the Soulstone: walk back to the fight (the walk is counted, not played out)
    bot.wasDead = false;
    bot.back = dist(lair[0], lair[1], p.x, p.y) / (playerStats(run, p).speed * B.player.sprint);
  }
  if (bot.back > 0) {
    bot.back -= DT;
    if (bot.back <= 0) {
      p.x = lair[0] + 9 + seat * 0.8;
      p.y = lair[1] + 2;
    }
    return inp;
  }
  const now = run.t;
  const st = playerStats(run, p);
  const wd = st.weapon;
  const ranged = wd.arc === 0;
  const live = new Set<number>();
  let target: Enemy | null = null;
  let td = 1e9;
  let roll: [number, number] | null = null;
  for (const e1 of run.enemies) {
    const e = bot.walk ? past(bot, e1, now) : e1;
    if (e.hp <= 0 || ENEMY[e.k]!.npc) continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < td) {
      td = d;
      target = e;
    }
    if (e.s !== 2 && e.s !== 4) continue;
    live.add(e.id);
    if (!bot.seen.has(e.id)) bot.seen.set(e.id, now);
    if (roll || now - bot.seen.get(e.id)! < (bot.walk || e.s === 4 ? REACT : 0) || !threat(e, p, bot.walk)) continue;
    const a = ENEMY[e.k]!.atks[e.a]!;
    // away from where it lands, out of a wedge, or across a lane
    const aimed = a.k === 'slam' || a.k === 'leap' || a.k === 'melee' || a.k === 'sweep';
    const wedge = a.k === 'sweep';
    let rx = p.x - (aimed && !wedge ? e.tx : e.x);
    let ry = p.y - (aimed && !wedge ? e.ty : e.y);
    if (!aimed || Math.hypot(rx, ry) < 0.3) {
      const sd = seat % 2 ? 1 : -1;
      [rx, ry] = [-(p.y - e.y) * sd, (p.x - e.x) * sd];
    }
    roll = [rx, ry];
  }
  for (const s of run.shots) {
    if (s.o !== '') continue;
    const k = -s.id;
    live.add(k);
    if (!bot.seen.has(k)) bot.seen.set(k, now);
    if (roll || now - bot.seen.get(k)! < REACT) continue;
    if (s.k === 'mark') {
      // a blast about to go off under it: out
      if ((bot.walk || s.life < 0.17) && dist(p.x, p.y, s.x, s.y) < s.r + 0.6) roll = [p.x - s.x, p.y - s.y];
      continue;
    }
    if (s.k === 'wave') {
      // a shockwave about to reach it: roll through, toward where it came from
      const gap = dist(p.x, p.y, s.x, s.y) - s.r - B.atk.waveW / 2 - B.player.radius;
      if (!s.ph?.includes(p.id) && gap > -0.2 && gap < (bot.walk ? 3 : s.vx * 0.12)) roll = bot.walk ? [p.x - s.x, p.y - s.y] : [s.x - p.x, s.y - p.y];
      continue;
    }
    const rx = p.x - s.x;
    const ry = p.y - s.y;
    const v2 = s.vx * s.vx + s.vy * s.vy || 1;
    const tc = (rx * s.vx + ry * s.vy) / v2;
    if (tc < 0 || tc > (bot.walk ? 0.6 : 0.35)) continue;
    if (Math.hypot(s.x + s.vx * tc - p.x, s.y + s.vy * tc - p.y) < s.r + 0.6) roll = [-s.vy, s.vx];
  }
  for (const k of [...bot.seen.keys()]) if (!live.has(k)) bot.seen.delete(k);
  bot.step = bot.walk ? roll : null;
  if (roll && !bot.still && !bot.walk && p.roll <= 0 && p.st >= B.player.rollCost) intents.push([p.id, { t: 'dodge', x: roll[0], y: roll[1] }]);
  if (p.hp < st.maxHp * 0.4 && p.pcd <= 0) intents.push([p.id, { t: 'potion' }]);
  // like people, they go for the boss once it is in sight, and only swat what is right on top of them
  const boss = run.enemies.find((e) => (e.boss || ENEMY[e.k]!.mini) && e.hp > 0 && !ENEMY[e.k]!.npc);
  if (boss && target && target !== boss && td > 2.2) {
    const bd = dist(p.x, p.y, boss.x, boss.y);
    if (bd < 16) {
      target = boss;
      td = bd;
    }
  }
  if (!target) {
    const dx = lair[0] - p.x;
    const dy = lair[1] - p.y;
    if (Math.hypot(dx, dy) > 3) {
      inp.mx = dx;
      inp.my = dy;
    }
    return inp;
  }
  const def = ENEMY[target.k]!;
  const rad = def.rad ?? 0.35 * def.size;
  const ax = target.x - p.x;
  const ay = target.y - p.y;
  inp.ax = ax;
  inp.ay = ay;
  const want = ranged ? 6.5 : wd.reach + rad - 0.4;
  // like people, each takes their own side of what they fight (a quarter turn apart), so one area attack does not
  // catch everyone
  if (td > want + 1.5) {
    inp.mx = ax;
    inp.my = ay;
  } else {
    const ang = seat * (Math.PI / 2);
    const sx = target.x + Math.cos(ang) * want - p.x;
    const sy = target.y + Math.sin(ang) * want - p.y;
    if (Math.hypot(sx, sy) > 0.6) {
      inp.mx = sx;
      inp.my = sy;
    }
  }
  inp.atk = ranged ? td < wd.reach : td - rad <= wd.reach;
  if (p.scd <= 0 && (ranged ? td < 7 : td - rad < wd.reach + 0.8)) intents.push([p.id, { t: 'skill' }]);
  return inp;
}

/** play one lair fight: `n` players on difficulty `diff` against land `land`'s boss, its escort, and whatever the
 *  director sends while they fight */
export function fightLair(o: { land: number; n: number; diff: number; seed: number; limit?: number; weapons?: WeaponKind[]; gear?: number; den?: boolean; still?: boolean; walk?: boolean }): FightResult {
  const limit = o.limit ?? 600;
  const b = o.land;
  const run = newRun({ seed: o.seed, universe: 1, diff: o.diff, echo: {}, achN: 0, hostId: 'me', name: 'P0', look: 0 });
  for (let i = 1; i < o.n; i++) addPlayer(run, `p${i}`, `P${i}`, i);
  for (let i = 0; i < b; i++) run.bosses[BIOMES[i]!.boss] = 1;
  // the era: this land's gear (made with the last boss's core), and four of this land's draughts per player
  const ids = Object.keys(run.players);
  const tier = Math.max(0, Math.min(7, o.gear ?? b));
  ids.forEach((id, i) => gearUp(run, run.players[id]!, tier, o.weapons?.[i % o.weapons.length] ?? (o.n === 1 ? 'sword' : SEATS[i % SEATS.length]!)));
  for (const id of ids) run.players[id]!.mats[`potion${b}`] = 4;
  const poi = fixedPois(run.world.seed).find((p) => p.key === (o.den ? `den${b}_0` : `lair${b}`))!;
  const lair: [number, number] = [poi.x + 0.5, poi.y + 0.5];
  // they arrive from home: 9 tiles out, on the side toward the Soulstone if the way in is clear, else the nearest side
  // that is (the bots walk straight at what they fight)
  step(run, {}, [], DT);
  const clear = (a: number): boolean => {
    for (let r = 0; r <= 10; r += 0.3)
      for (const w of [-0.5, 0, 0.5]) {
        const x = lair[0] + Math.cos(a) * r - Math.sin(a) * w;
        const y = lair[1] + Math.sin(a) * r + Math.cos(a) * w;
        if (blocked(run.world, Math.floor(x), Math.floor(y), run.t)) return false;
      }
    return true;
  };
  const home = Math.atan2(C - lair[1], C - lair[0]);
  let ang = home;
  for (let k = 0; k < 24; k++) {
    const a = home + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12);
    if (clear(a)) {
      ang = a;
      break;
    }
  }
  const hx = Math.cos(ang);
  const hy = Math.sin(ang);
  const hd = 1;
  ids.forEach((id, i) => {
    const p = run.players[id]!;
    p.x = lair[0] + (hx / hd) * 9 + (-hy / hd) * (i - 1.5) * 0.8;
    p.y = lair[1] + (hy / hd) * 9 + (hx / hd) * (i - 1.5) * 0.8;
    p.hp = playerStats(run, p).maxHp;
  });
  // wake the boss at its altar with three of its land's sigils (a den's mini-boss is simply at home)
  const p0 = run.players.me!;
  if (!o.den) {
  p0.mats[`sigil${b}`] = B.mini.summon;
  const back = [p0.x, p0.y];
  p0.x = lair[0] + 3;
  p0.y = lair[1];
  step(run, {}, [['me', { t: 'poi', key: `lair${b}#altar` }]], DT);
  [p0.x, p0.y] = back as [number, number];
  }
  // the boss's escort: a few of its land's creatures, more for a bigger party
  step(run, {}, [], DT);
  const esc = Math.round(4 * partyScale(run).spawn);
  const spawns = BIOMES[b]!.spawns.filter((s) => !s[2]);
  for (let i = 0; i < esc; i++) spawnEnemy(run, spawns[i % spawns.length]![0], lair[0] + Math.cos(i * 1.9) * 3, lair[1] + Math.sin(i * 1.9) * 3, b);
  const bots: Bot[] = ids.map(() => ({ seen: new Map(), back: 0, wasDead: false, still: o.still, walk: o.walk }));
  const bossId = o.den ? miniOf(b)! : BIOMES[b]!.boss;
  const won = (): boolean => (o.den ? (run.flags[`den_${poi.key}`] ?? -1) > 0 : !!run.bosses[bossId]);
  const hurtOf = (): number => Math.round((ids.reduce((t, id) => t + (run.players[id]!.stats.dmgTaken ?? 0) / playerStats(run, run.players[id]!).maxHp, 0) / ids.length) * 10) / 10;
  let deaths = 0;
  let wipes = 0;
  let allDown = false;
  let left = 1;
  const wasDead = ids.map(() => false);
  for (let i = 0; i < limit / DT; i++) {
    const intents: [string, Intent][] = [];
    const inputs: Record<string, Input> = {};
    ids.forEach((id, k) => (inputs[id] = think(run, run.players[id]!, bots[k]!, lair, k, intents)));
    step(run, inputs, intents, DT);
    ids.forEach((id, k) => {
      const dead = run.players[id]!.dead > 0;
      if (dead && !wasDead[k]) deaths++;
      wasDead[k] = dead;
    });
    const down = ids.every((id, k) => run.players[id]!.dead > 0 || bots[k]!.back > 0);
    if (down && !allDown) wipes++;
    allDown = down;
    const boss = run.enemies.find((e) => e.k === bossId);
    if (boss) left = boss.hp / boss.mhp;
    if (won()) return { land: b, n: o.n, diff: o.diff, seed: o.seed, gear: tier, won: true, t: Math.round(run.t), deaths, wipes, left: 0, hurt: hurtOf(), walk: o.walk };
  }
  return { land: b, n: o.n, diff: o.diff, seed: o.seed, gear: tier, won: false, t: Math.round(run.t), deaths, wipes, left: Math.round(left * 100) / 100, hurt: hurtOf(), walk: o.walk };
}

/** the check for one land, over two seeds: one player on Normal, four on Impossible, and (for the record, not
 *  asserted) four on Normal and one on Impossible */
export function partyCheck(land: number): { solo: FightResult[]; four: FightResult[]; imp4: FightResult[]; info: FightResult[]; under: FightResult[]; walk: FightResult[] } {
  const seeds = [1, 2];
  const solo = seeds.map((seed) => fightLair({ land, n: 1, diff: 4, seed }));
  const four = seeds.map((seed) => fightLair({ land, n: 4, diff: 4, seed }));
  const imp4 = seeds.map((seed) => fightLair({ land, n: 4, diff: 9, seed }));
  const info = seeds.map((seed) => fightLair({ land, n: 1, diff: 9, seed }));
  // levels: one player on Normal still wearing the last land's gear (about ten levels under the boss)
  const under = land > 0 ? seeds.map((seed) => fightLair({ land, n: 1, diff: 4, seed, gear: land - 1 })) : [];
  // dodging: one player on Normal who sidesteps instead of rolling
  const walk = seeds.map((seed) => fightLair({ land, n: 1, diff: 4, seed, walk: true }));
  const line = (r: FightResult): string =>
    `land ${r.land} seed ${r.seed}: ${r.n} player${r.n > 1 ? 's' : ''} on ${r.diff === 9 ? 'Impossible' : 'Normal'}${r.gear !== undefined && r.gear < r.land ? ' in the last land\'s gear' : ''}${r.walk ? ', walking out of attacks' : ''}: ${r.won ? `won in ${r.t} s` : `lost (boss at ${Math.round(r.left * 100)}% after ${r.t} s)`}, ${r.deaths} deaths, ${r.wipes} wipes, took ${r.hurt} health bars`;
  console.log([...solo, ...four, ...imp4, ...info, ...under, ...walk].map(line).join('\n'));
  return { solo, four, imp4, info, under, walk };
}
