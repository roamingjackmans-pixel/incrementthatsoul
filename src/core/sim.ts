// The rules, one step at a time. Only the host runs this. Everything random draws from the universe's seeded
// streams; nothing here touches the screen, the clock or the network.
import { B, tierSouls } from '../data/balance';
import { BIOMES, matName } from '../data/biomes';
import { DIFFS, PACT } from '../data/economy';
import { asLook } from '../data/looks';
import { ELITE, ELITES, ENEMIES, ENEMY, type Atk, type EnemyDef } from '../data/enemies';
import { BASES } from '../data/items';
import { PIECE } from '../data/pieces';
import { enemyLevel, gapMul, levelGap, playerLevel } from './level';
import { incomeRef, tickIncome } from './price';
import { mergeCharts } from './chart';
import { SEALED, build, indoors, outsideSpot, pieceIndex, planterReady, removePiece, rooms, sealNodes } from './build';
import { craft, equip, fitLevel, reroll, rollItem, salvage, salvageAll, temper, unequip } from './craft';
import { BAR, barPut, bestTool, canCarry, canSpend, ensurePack, ensurePlayer, gain, giveTools, heldTool, heldWeapon, nagFull, packFree, roomFor, spend, storeIn, takeOut } from './pack';
import { HOST, econOf, guildIntent, heldOf, kingMortal, lairKnown, learnLair, liveEcons, mayUse, pay, stoneList, stoneOf } from './camp';
import { addSouls, buyGen, buyPath, buyUpgrade, choosePact, sps, strike, strikePower, tickEconomy } from './economy';
import { modsOf, playerStats, shrineWeak, type Mods, type PStats } from './mods';
import { Rng, hash32, hashStr } from './rng';
import type { Enemy, Fx, Input, Intent, Look, PlayerState, Run, Shot } from './types';
import { C, NODE, O, biomeAt, blocked, clock, genAt, isBlighted, isNight, key, objAt, poiByKey, poisNear, slide } from './world';

const bump = (o: Record<string, number>, k: string, n = 1): void => {
  o[k] = (o[k] ?? 0) + n;
};
const maxS = (o: Record<string, number>, k: string, v: number): void => {
  if (v > (o[k] ?? 0)) o[k] = v;
};
const minS = (o: Record<string, number>, k: string, v: number): void => {
  if (o[k] === undefined || v < o[k]!) o[k] = v;
};
const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

/** this step's random stream (set at the top of step, saved at the end) */
let R = new Rng(1);
/** short-lived tallies for timing feats (strikes a second, kills a minute...). Never saved. */
const windows = new WeakMap<Run, Map<string, number[]>>();
function windowCount(run: Run, name: string, now: number, span: number): number {
  // each run its own (two runs on one clock must not share a tally)
  let all = windows.get(run);
  if (!all) windows.set(run, (all = new Map()));
  let w = all.get(name);
  if (!w) all.set(name, (w = []));
  // entries from later than now belong to a universe that has since been left (its clock started over)
  while (w.length && (now - w[0]! > span || w[0]! > now)) w.shift();
  w.push(now);
  return w.length;
}
const autoAcc = new Map<string, number>();

export const SPAWN: [number, number] = [C + 0.5, C + 4.5];

export function newPlayer(id: string, name: string, look: Look): PlayerState {
  return {
    id, name, look, x: SPAWN[0], y: SPAWN[1], ax: 0, ay: -1, hp: B.player.hp, st: B.player.st, dead: 0, inv: 2, roll: 0, rx: 0, ry: 0, cd: 0, scd: 0, pcd: 0, sw: 0, mv: 0,
    eq: { weapon: null, offhand: null, helm: null, chest: null, legs: null, trinket: null, charm: null }, bag: [], food: [], bed: null, stats: {}, sb: B.stone.cap, ht: -99, on: 1, guild: '', ginv: [],
    mats: {}, packUp: 0, bar: Array.from({ length: BAR }, () => null), hand: 0,
  };
}

// ------------------------------------------------------------------ the size of the party

const grow = (per: number, n: number): number => 1 + per * (n - 1);

/** players in the room right now (1..4; dead ones count, they will be back) */
export function partySize(run: Run): number {
  let n = 0;
  for (const id in run.players) if (run.players[id]!.on) n++;
  return Math.max(1, Math.min(B.net.maxPlayers, n));
}

export interface PartyScale {
  n: number;
  /** enemy health and damage */
  hp: number;
  dmg: number;
  /** camp guards, graveyard ghosts, boss helpers (wild crowds use the players near each one instead) */
  spawn: number;
  /** hunters in a raid */
  raid: number;
  /** how much faster the hunt fills */
  hunt: number;
}

/** how much harder the world is for the party in the room now (all 1 for one player) */
export function partyScale(run: Run, n = partySize(run)): PartyScale {
  const P = B.party;
  return { n, hp: grow(P.hp, n), dmg: grow(P.dmg, n), spawn: grow(P.spawn, n), raid: grow(P.raid, n), hunt: grow(P.hunt, n) };
}

/** someone joined or left: living enemies (a boss mid-fight too) take on the new party's health at once */
function rescaleParty(run: Run): void {
  const n = partySize(run);
  const last = run.flags.party ?? 1;
  if (n === last) return;
  run.flags.party = n;
  const r = grow(B.party.hp, n) / grow(B.party.hp, last);
  for (const e of run.enemies) {
    if (e.hp <= 0 || ENEMY[e.k]?.npc) continue;
    e.hp *= r;
    e.mhp *= r;
  }
}

// ------------------------------------------------------------------ enemies: numbers

const uniBonus = (run: Run): number => (run.universe - 1) * B.enemy.perUniverse;

export function enemyHp(run: Run, def: EnemyDef, lvl: number, el: string, biome: number): number {
  const d = DIFFS[run.diff] ?? DIFFS[4]!;
  const ph = partyScale(run).hp;
  if (def.id === 'king') return B.king.hp * d.hp * ph;
  return Math.round(B.enemy.hp0 * Math.pow(B.enemy.hpGrow, lvl) * def.hp * (ELITE[el]?.hp ?? 1) * d.hp * (def.boss ? B.enemy.bossHp : def.mini ? B.mini.hp : 1) * shrineWeak(run, biome) * ph);
}
export function enemyDmg(run: Run, e: Enemy, atk: Atk): number {
  const def = ENEMY[e.k]!;
  const d = DIFFS[run.diff] ?? DIFFS[4]!;
  // a bigger party: attacks aimed at one player hit harder (their attention is split between more of you); area
  // attacks (slam, nova, leap) already catch everyone standing together, so they stay as they are
  const pd = atk.k === 'melee' || atk.k === 'shot' || atk.k === 'charge' ? partyScale(run).dmg : 1;
  if (def.id === 'king') return B.king.dmg * d.dmg * atk.dm * pd;
  return B.enemy.dmg0 * Math.pow(B.enemy.dmgGrow, e.lvl) * def.dmg * (ELITE[e.el]?.dmg ?? 1) * d.dmg * (def.boss ? B.enemy.bossDmg : def.mini ? B.mini.dmg : 1) * atk.dm * pd;
}
export function enemySouls(run: Run, e: Enemy): number {
  const def = ENEMY[e.k]!;
  return B.enemy.souls0 * Math.pow(B.enemy.soulsGrow, e.lvl) * def.souls * (ELITE[e.el]?.souls ?? 1) * (def.boss ? B.enemy.bossSouls : def.mini ? B.mini.souls : 1);
}

/** souls a kill frees for `p` (or the camp, when no one in particular made it): about B.kill.secs seconds of what
 *  they earn at the stone, times the creature's worth (its listed souls; a mini-boss or boss far more), an elite's
 *  bonus, and how far above or below their level it stands. Pacts that speed up or slow down auto-breakers or
 *  strikes do not move it; kill bonuses (Blood Tithe, the Reaper, Path of Might...) multiply it. Never less than the
 *  creature's own listed worth (enemySouls), which is what a kill gives before there is any income. */
export function killReward(run: Run, e: Enemy, p: PlayerState | null | undefined): number {
  const def = ENEMY[e.k];
  if (!def) return 0;
  const ec = econOf(run, p?.id);
  const m = modsOf(run, ec);
  let pg = 1;
  let pc = 1;
  for (const id of ec.pacts) for (const ef of PACT[id]?.eff ?? []) {
    if (ef.k === 'genAll') pg *= ef.v;
    else if (ef.k === 'clickMul') pc *= ef.v;
  }
  const K = B.kill;
  const rate = incomeRef(run, ec) / pg + (p ? (K.cps * strikePower(run, p)) / pc : 0);
  const worth = def.boss ? K.boss : def.mini ? K.mini : def.souls;
  const lv = p ? Math.min(K.gapMax, Math.max(K.gapMin, Math.pow(K.gap, enemyLevel(run, e) - playerLevel(run, p)))) : 1;
  const earned = rate * K.secs * worth * (ELITE[e.el]?.souls ?? 1) * lv;
  const listed = enemySouls(run, e) * m.soulAll;
  const st = p ? playerStats(run, p) : null;
  return Math.max(earned, listed) * m.killSouls * (1 + (st?.find ?? 0) / 100);
}

/** each land's mini-boss kind */
export const miniOf = (land: number): string | undefined => ENEMIES.find((d) => d.mini && d.tier === land)?.id;

export function spawnEnemy(run: Run, k: string, x: number, y: number, lvl: number, o: { el?: string; raid?: boolean } = {}): Enemy | null {
  const def = ENEMY[k];
  // the crowd cap never keeps a boss or Mister Hush away
  if (!def || (run.enemies.length >= 90 && !def.boss)) return null;
  // nothing is ever born inside a closed room: it comes to the nearest spot outside
  [x, y] = outsideSpot(run.world, x, y, run.t, !!def.fly);
  const biome = Math.min(5, biomeAt(run.world.seed, Math.floor(x), Math.floor(y)));
  const hp = enemyHp(run, def, lvl, o.el ?? '', biome);
  const e: Enemy = {
    id: run.nextId++, k, x, y, hp, mhp: hp, lvl, el: o.el ?? '', s: o.raid ? 1 : 0, t: 0, w: 0, a: 0, tx: x, ty: y, hx: x, hy: y, c: def.atks.map((a, i) => (i === 0 ? 0.6 : a.cd * 0.5)), f: 1, hf: 0, stun: 0, slow: 0,
    boss: def.boss ? 1 : 0, raid: o.raid ? 1 : 0, stuck: 0, wa: R.next() * 6.283, b0: run.t,
  };
  run.enemies.push(e);
  return e;
}

// ------------------------------------------------------------------ players

/** walk, sprint or roll one step. Guests run this on their own copy so moving never waits for the host. */
export function movePlayer(run: Run, p: PlayerState, inp: Input, dt: number, st: PStats): void {
  if (p.roll > 0) {
    p.roll -= dt;
    const [x, y] = slide(run.world, p.x, p.y, p.rx * B.player.rollSpeed * dt, p.ry * B.player.rollSpeed * dt, B.player.radius, run.t);
    p.x = x;
    p.y = y;
    p.mv = 3;
    return;
  }
  let mx = inp.mx;
  let my = inp.my;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  if (len < 0.1) {
    p.mv = 0;
    return;
  }
  const sprint = inp.sprint && p.st > 1;
  let sp = st.speed * (sprint ? B.player.sprint : 1);
  if (run.world.floors[key(Math.floor(p.x), Math.floor(p.y))]) sp *= 1.12;
  if (sprint) p.st = Math.max(0, p.st - B.player.sprintCost * dt);
  const [x, y] = slide(run.world, p.x, p.y, mx * sp * dt, my * sp * dt, B.player.radius, run.t);
  bump(p.stats, 'steps', Math.hypot(x - p.x, y - p.y));
  p.x = x;
  p.y = y;
  p.mv = sprint ? 2 : 1;
}

export function startRoll(p: PlayerState, x: number, y: number): boolean {
  if (p.dead > 0 || p.roll > 0 || p.st < B.player.rollCost) return false;
  let l = Math.hypot(x, y);
  if (l < 0.1) {
    x = p.ax;
    y = p.ay;
    l = Math.hypot(x, y) || 1;
  }
  p.st -= B.player.rollCost;
  p.roll = B.player.rollTime;
  p.inv = Math.max(p.inv, B.player.rollInv);
  p.rx = x / l;
  p.ry = y / l;
  bump(p.stats, 'rolls');
  return true;
}

function respawn(run: Run, p: PlayerState): void {
  const st = playerStats(run, p);
  const bed = p.bed && run.world.pieces[key(p.bed[0], p.bed[1])]?.id === 'bed' ? p.bed : null;
  // your bed, or beside your own Soulstone
  const home = stoneOf(run, p.id);
  p.x = bed ? bed[0] + 0.5 : home.x + 0.5;
  p.y = bed ? bed[1] + 0.5 : home.y + 4.5;
  p.hp = st.maxHp;
  p.st = st.maxSt;
  p.dead = 0;
  p.inv = 3;
  p.roll = 0;
}

function stepPlayer(run: Run, p: PlayerState, inp: Input, dt: number, fx: Fx[], m: Mods): void {
  if (!p.on) return;
  const st = playerStats(run, p);
  if (p.dead > 0) {
    p.dead -= dt;
    if (p.dead <= 0) respawn(run, p);
    return;
  }
  if (p.hp > st.maxHp) p.hp = st.maxHp;
  p.cd = Math.max(0, p.cd - dt);
  p.scd = Math.max(0, p.scd - dt);
  p.pcd = Math.max(0, p.pcd - dt);
  p.inv = Math.max(0, p.inv - dt);
  p.sw = Math.max(0, p.sw - dt);
  p.sb = Math.min(B.stone.cap, p.sb + B.stone.cap * dt);
  if (p.food.length) {
    for (const f of p.food) f[1] -= dt;
    if (p.food.some((f) => f[1] <= 0)) p.food = p.food.filter((f) => f[1] > 0);
  }
  const al = Math.hypot(inp.ax, inp.ay);
  if (al > 0.01) {
    p.ax = inp.ax / al;
    p.ay = inp.ay / al;
  }
  if (inp.px !== undefined && inp.py !== undefined) {
    // a guest's own movement: accepted when it is a believable distance and not inside a wall
    const d = dist(p.x, p.y, inp.px, inp.py);
    const ok = d < st.speed * 3 * dt + 3 && !blocked(run.world, Math.floor(inp.px), Math.floor(inp.py), run.t);
    if (ok) {
      bump(p.stats, 'steps', d);
      p.mv = d > 0.01 ? (p.roll > 0 ? 3 : inp.sprint ? 2 : 1) : 0;
      p.x = inp.px;
      p.y = inp.py;
    }
    if (p.roll > 0) p.roll -= dt;
    if (inp.sprint && d > 0.01) p.st = Math.max(0, p.st - B.player.sprintCost * dt);
  } else movePlayer(run, p, inp, dt, st);
  if (p.mv < 2 && p.roll <= 0) p.st = Math.min(st.maxSt, p.st + B.player.stRegen * m.stam * dt);
  const home = stoneOf(run, p.id);
  if (m.autoStrike > 0 && dist(p.x, p.y, home.x, home.y) <= B.stone.range) {
    const acc = (autoAcc.get(p.id) ?? 0) + m.autoStrike * dt;
    const n = Math.floor(acc);
    autoAcc.set(p.id, acc - n);
    if (n > 0) addSouls(run, strikePower(run, p) * n, true, fx, p.id);
  }
  if (inp.atk && p.cd <= 0 && p.roll <= 0) attack(run, p, st, fx);
  if (run.t - p.ht > 5 && p.hp < st.maxHp) {
    let near = 1;
    for (const [fx0, fy0] of pieceIndex(run.world).fires) if (dist(p.x, p.y, fx0 + 0.5, fy0 + 0.5) < 4.5) near = 3;
    p.hp = Math.min(st.maxHp, p.hp + st.regen * near * dt);
  }
}

function meleeHit(run: Run, p: PlayerState, st: PStats, reach: number, arc: number, mult: number, fx: Fx[], o: { stun?: number; kb?: number; crit?: number; noNodes?: boolean } = {}): number {
  const cos = Math.cos(arc / 2);
  const inArc = (x: number, y: number): boolean => {
    if (arc >= 6) return true;
    const dx = x - p.x;
    const dy = y - p.y;
    const d = Math.hypot(dx, dy);
    return d < 0.7 || (dx * p.ax + dy * p.ay) / d >= cos;
  };
  let hits = 0;
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    const def = ENEMY[e.k]!;
    if (def.npc) continue;
    const rad = def.rad ?? 0.35 * def.size;
    if (dist(p.x, p.y, e.x, e.y) - rad > reach || !inArc(e.x, e.y)) continue;
    hitEnemy(run, e, p, st, st.dmg * mult, fx, o);
    hits++;
  }
  if (!o.noNodes) {
    const cand: [number, number, number, number][] = [];
    const r = Math.ceil(reach);
    const px = Math.floor(p.x);
    const py = Math.floor(p.y);
    for (let y = py - r; y <= py + r; y++)
      for (let x = px - r; x <= px + r; x++) {
        const ob = objAt(run.world, x, y, run.t);
        if (!ob || !NODE.has(ob)) continue;
        const d = dist(p.x, p.y, x + 0.5, y + 0.5);
        if (d > reach + 0.4 || !inArc(x + 0.5, y + 0.5)) continue;
        cand.push([d, x, y, ob]);
      }
    cand.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(2, cand.length); i++) hitNode(run, p, st, cand[i]![1], cand[i]![2], cand[i]![3], fx);
    const { x: sx, y: sy } = stoneOf(run, p.id);
    const ds = dist(p.x, p.y, sx, sy);
    if (ds <= reach + 1.7 && (ds < 1.5 || ((sx - p.x) * p.ax + (sy - p.y) * p.ay) / ds > 0.3)) strike(run, p, fx);
  }
  return hits;
}

function fire(run: Run, p: PlayerState, st: PStats, ang: number, speed: number, mult: number, life: number, k: string, pierce: number, r = 0.3): void {
  const s: Shot = { id: run.nextId++, x: p.x + Math.cos(ang) * 0.5, y: p.y + Math.sin(ang) * 0.5, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, dmg: st.dmg * mult, o: p.id, life, r, k, pierce, crit: 0, h: [] };
  run.shots.push(s);
}

function attack(run: Run, p: PlayerState, st: PStats, fx: Fx[]): void {
  const wd = st.weapon;
  p.cd = 1 / st.rate;
  p.sw = 0.2;
  fx.push({ t: 'swing', x: p.x, y: p.y, ax: p.ax, ay: p.ay, k: wd.kind, r: wd.reach });
  if (wd.arc > 0) meleeHit(run, p, st, wd.reach, wd.arc, 1, fx);
  else {
    fire(run, p, st, Math.atan2(p.ay, p.ax), wd.proj ?? 12, 1, wd.reach / (wd.proj ?? 12), wd.kind === 'bow' ? 'arrow' : 'bolt', wd.pierce ?? 0);
    // a bow or staff still knocks on the Soulstone when you stand at it
    const { x: sx, y: sy } = stoneOf(run, p.id);
    const ds = dist(p.x, p.y, sx, sy);
    if (ds <= 2.6 && ((sx - p.x) * p.ax + (sy - p.y) * p.ay) / (ds || 1) > 0.3) strike(run, p, fx);
  }
}

function skill(run: Run, p: PlayerState, fx: Fx[]): void {
  if (p.dead > 0 || p.scd > 0) return;
  const st = playerStats(run, p);
  const wd = st.weapon;
  p.scd = wd.skill.cd * (1 - st.cdr / 100);
  p.sw = 0.3;
  const ang = Math.atan2(p.ay, p.ax);
  bump(p.stats, 'skills');
  fx.push({ t: 'sfx', n: 'skill', x: p.x, y: p.y });
  switch (wd.kind) {
    case 'fist':
      meleeHit(run, p, st, 1.8, 1.9, 4, fx, { stun: 1, kb: 1.6, noNodes: true });
      fx.push({ t: 'boom', x: p.x + p.ax, y: p.y + p.ay, r: 1.4, c: '255,230,170' });
      break;
    case 'sword':
      meleeHit(run, p, st, 2.6, 7, 2.2, fx, { noNodes: true });
      fx.push({ t: 'boom', x: p.x, y: p.y, r: 2.6, c: '230,240,255' });
      break;
    case 'axe':
      fire(run, p, st, ang, 13, 2.5, 0.8, 'axe', 99, 0.6);
      break;
    case 'spear':
      meleeHit(run, p, st, 4.6, 0.6, 2, fx, { noNodes: true });
      p.roll = 0.2;
      p.rx = p.ax;
      p.ry = p.ay;
      p.inv = Math.max(p.inv, 0.25);
      break;
    case 'dagger':
      for (let i = 0; i < 6; i++) meleeHit(run, p, st, wd.reach + 0.2, wd.arc, 0.9, fx, { crit: 50, noNodes: true });
      break;
    case 'hammer':
      meleeHit(run, p, st, 4, 7, 2.5, fx, { stun: 1.5, noNodes: true });
      fx.push({ t: 'boom', x: p.x, y: p.y, r: 4, c: '255,210,150' });
      break;
    case 'bow':
      for (let i = -2; i <= 2; i++) fire(run, p, st, ang + i * 0.16, 16, 1, 0.7, 'arrow', 0);
      break;
    case 'staff':
      for (let i = 0; i < 14; i++) fire(run, p, st, ang + (i / 14) * 6.283, 10, 0.8, 0.8, 'bolt', 2);
      break;
  }
}

export function hitEnemy(run: Run, e: Enemy, p: PlayerState, st: PStats, base: number, fx: Fx[], o: { stun?: number; kb?: number; crit?: number } = {}): void {
  const crit = R.next() * 100 < st.crit + (o.crit ?? 0);
  // levels: far under what you hit, you barely scratch it (B.level)
  const dmg = base * R.range(0.9, 1.1) * (crit ? 1 + st.critd / 100 : 1) * gapMul(levelGap(run, p, e)).deal;
  if (crit) bump(p.stats, 'crits');
  const def = ENEMY[e.k]!;
  const dealt = damageEnemy(run, e, dmg, p, fx, crit);
  if (dealt > 0 && st.ls > 0) p.hp = Math.min(st.maxHp, p.hp + Math.min(dealt * (st.ls / 100), st.maxHp * 0.04));
  if (e.hp > 0 && !def.boss) {
    const kb = o.kb ?? 0.22;
    const d = dist(p.x, p.y, e.x, e.y) || 1;
    const [x, y] = slide(run.world, e.x, e.y, ((e.x - p.x) / d) * kb, ((e.y - p.y) / d) * kb, 0.3, run.t, true, !!def.fly);
    e.x = x;
    e.y = y;
    if (o.stun) e.stun = Math.max(e.stun, o.stun);
  } else if (o.stun && e.hp > 0) e.stun = Math.max(e.stun, o.stun * 0.3);
}

/** returns the damage that landed */
function damageEnemy(run: Run, e: Enemy, dmg: number, p: PlayerState | null, fx: Fx[], crit = false): number {
  if (e.hp <= 0) return 0;
  const def = ENEMY[e.k]!;
  if (def.npc) return 0;
  if (e.k === 'king' && !kingMortal(run)) {
    dmg *= B.king.ward;
    if (dmg <= 0) {
      if (run.t - (run.flags.wardT ?? -9) > 1.2) {
        run.flags.wardT = run.t;
        fx.push({ t: 'text', x: e.x, y: e.y - 2.4, s: 'The Soulstone shields him', c: '#e6a6ff' });
      }
      if (p) bump(p.stats, 'wardHits');
      return 0;
    }
  }
  if (e.boss && e.s === 0) e.b0 = run.t;
  e.hp -= dmg;
  e.hf = 0.12;
  if (e.s === 0) e.s = 1;
  fx.push({ t: 'hit', x: e.x, y: e.y - 0.6 * def.size, n: dmg, who: 'e', ...(crit ? { crit: 1 as const } : {}) });
  if (p) {
    bump(p.stats, 'dmgDealt', dmg);
    maxS(p.stats, 'maxHit', dmg);
  }
  if (e.hp <= 0) kill(run, e, p, fx);
  return dmg;
}

function kill(run: Run, e: Enemy, p: PlayerState | null, fx: Fx[]): void {
  const def = ENEMY[e.k]!;
  // whoever struck the blow takes what it leaves
  const ec = econOf(run, p?.id);
  const m = modsOf(run, ec);
  e.hp = 0;
  fx.push({ t: 'die', x: e.x, y: e.y, k: e.k });
  if (e.k === 'thrall') {
    run.freed++;
    const pk = `v_${Math.round(e.hx)}_${Math.round(e.hy)}`;
    run.flags[pk] = (run.flags[pk] ?? 0) + 1;
    if (p) bump(p.stats, 'freed');
    fx.push({ t: 'text', x: e.x, y: e.y - 1, s: 'Freed!', c: '#bff3ff' }, { t: 'sfx', n: 'freed', x: e.x, y: e.y });
  }
  const st = p ? playerStats(run, p) : null;
  const souls = killReward(run, e, p);
  if (souls > 0) {
    // the killer's (shared out between the players here when nothing in particular did it)
    addSouls(run, souls, m.killStone > 0, fx, p?.id);
    fx.push({ t: 'souls', x: e.x, y: e.y, n: souls, feed: p?.id ?? '*' });
  }
  for (const [mat, chance, most] of def.drops) {
    if (R.next() >= chance) continue;
    // into the killer's backpack, as much as fits
    const n = p ? gain(run, p, mat, 1 + R.int(most), fx) : 0;
    if (n > 0) fx.push({ t: 'gain', x: e.x, y: e.y, m: mat, n, p: p!.id });
  }
  // a mini-boss leaves its sigil, a boss its materials, to every player near it (each their own, and always: they
  // are never lost to a full backpack)
  if (def.mini || def.boss) {
    const land = Math.max(0, def.tier);
    const mat = def.mini ? `sigil${land}` : `core${land}`;
    const n = def.mini ? 1 : B.mini.cores[0]! + R.int(B.mini.cores[1]! - B.mini.cores[0]! + 1);
    for (const id in run.players) {
      const q = run.players[id]!;
      if (!q.on || dist(q.x, q.y, e.x, e.y) > B.mini.share) continue;
      q.mats[mat] = (q.mats[mat] ?? 0) + n;
      heldOf(econOf(run, q.id))[mat] = 1;
      fx.push({ t: 'gain', x: e.x, y: e.y, m: mat, n, p: q.id });
    }
    // a boss that falls can be woken again, free, a day later (like a den's mini-boss coming home)
    if (def.boss && def.tier >= 0) run.flags[`boss_${land}`] = run.t;
    if (def.mini) {
      const den = poisNear(run.world.seed, e.hx, e.hy, 2).find((d) => d.t === 'den');
      if (den) run.flags[`den_${den.key}`] = run.t;
      if (p) bump(p.stats, 'miniKills');
      bump(run.stats, 'miniKills');
    }
  }
  if (p) {
    bump(p.stats, 'kills');
    bump(p.stats, `k_${e.k}`);
    bump(p.stats, 'killSouls', souls);
    if (e.el) bump(p.stats, 'eliteKills');
    if (e.raid) bump(p.stats, 'raidKills');
    if (isNight(run.t, run.dayOff)) bump(p.stats, 'nightKills');
    maxS(p.stats, 'kills60', windowCount(run, `k60_${p.id}`, run.t, 60));
    maxS(p.stats, 'kills10', windowCount(run, `k10_${p.id}`, run.t, 10));
    if (st && p.hp <= st.maxHp * 0.1) bump(p.stats, 'clutchKills');
    if (!heldWeapon(p)) bump(p.stats, 'fistKills');
  }
  bump(run.stats, 'kills');
  if (e.k === 'king') {
    run.king = 2;
    run.won = run.flags.cannonShot ? 'unmake' : 'slay';
    if (p) {
      if (p.ht < e.b0) bump(p.stats, 'noHitKing');
      minS(p.stats, 'kingTime', run.t - e.b0);
    }
    fx.push({ t: 'cut', id: `win_${run.won}` }, { t: 'sfx', n: 'win' });
    for (const o of run.enemies) if (o.k === 'kingshade') o.hp = 0;
    return;
  }
  if (def.boss) {
    const first = !run.bosses[def.id];
    run.bosses[def.id] = 1;
    bump(run.stats, 'bossKills');
    if (p) {
      bump(p.stats, 'bossKills');
      minS(p.stats, `bt_${def.id}`, run.t - e.b0);
      minS(p.stats, `ba_${def.id}`, run.t);
      if (p.ht < e.b0) bump(p.stats, 'noHitBoss');
      if (!heldWeapon(p)) bump(p.stats, 'fistBoss');
      // the next land's gear, but never more than B.level.dropOver levels above the killer (a lower tier, then a lower quality)
      const cap = playerLevel(run, p) + B.level.dropOver;
      let tier = Math.min(7, def.tier + 1);
      while (tier > 0 && B.level.perLand * tier + B.level.item.base > cap) tier--;
      const pool = BASES.filter((b) => b.tier === tier);
      if (packFree(run, p) >= 1 && pool.length) {
        const it = fitLevel(rollItem(run, pool[R.int(pool.length)]!.id, st!.luck + 30, 2, p.id), cap);
        p.bag.push(it);
        fx.push({ t: 'item', p: p.id, uid: it.uid });
      }
    }
    if (first) fx.push({ t: 'cut', id: `boss_${def.id}` });
    fx.push({ t: 'sfx', n: 'bossDown' }, { t: 'toast', msg: `${def.name} has fallen.`, big: 1 });
  }
}

export function hitNode(run: Run, p: PlayerState, st: PStats, x: number, y: number, o: number, fx: Fx[]): void {
  const g = genAt(run.world.seed, x, y);
  const tier = BIOMES[Math.min(5, g.b)]!.tier;
  const k = key(x, y);
  // the gatherer's camp: its tools, and where what falls goes
  // tools count only in hand: without one you gather as with bare hands
  const axe = heldTool(run, p, 'axe');
  const pick = heldTool(run, p, 'pick');
  const ec = econOf(run, p.id);
  const give = (mat: string, base: number): void => {
    const f = base * st.gather;
    const want = Math.floor(f) + (R.next() < f - Math.floor(f) ? 1 : 0);
    const n = gain(run, p, mat, want, fx);
    if (n <= 0) return;
    bump(p.stats, 'gathered', n);
    fx.push({ t: 'gain', x: x + 0.5, y: y + 0.5, m: mat, n, p: p.id });
  };
  const deny = (msg: string): void => {
    if (run.t - (run.flags[`deny_${p.id}`] ?? -9) < 2.5) return;
    run.flags[`deny_${p.id}`] = run.t;
    fx.push({ t: 'toast', msg, p: p.id }, { t: 'sfx', n: 'clank', x, y });
  };
  // a full backpack picks nothing up, so the node is left alone
  const main = o === O.bush ? `herb${tier}` : o === O.tree ? `wood${tier}` : o === O.rock ? 'stone' : `ore${tier}`;
  if (!canCarry(run, p, main, 1)) return nagFull(run, p, fx);
  if (o === O.bush) {
    run.world.gone[k] = run.t;
    give(`herb${tier}`, 1 + R.int(2));
    if (R.next() < 0.3) give(`dropB${tier}`, 1);
    bump(p.stats, 'herbs');
    fx.push({ t: 'node', x: x + 0.5, y: y + 0.5, k: 'bush', broke: 1 });
    return;
  }
  let power = 0;
  let hp = 0;
  if (o === O.tree) {
    if (axe < tier) return deny(bestTool(p, 'axe') >= tier ? 'Take your axe in hand (keys 1-8) to chop these.' : `These trees need a better axe (tier ${tier}).`);
    power = 1.2 * Math.pow(2.4, axe) * (st.weapon.kind === 'axe' ? 1.5 : 1);
    hp = 5 * Math.pow(2.4, tier);
  } else if (o === O.rock) {
    power = 1.2 * Math.pow(2.4, pick);
    hp = 6 * Math.pow(2.4, tier);
  } else {
    if (pick < tier + 1) return deny(bestTool(p, 'pick') >= tier + 1 ? 'Take your pickaxe in hand (keys 1-8) to break ore.' : bestTool(p, 'pick') === 0 ? 'You need a pickaxe to break ore.' : `This ore needs a better pickaxe (tier ${tier + 1}).`);
    power = 1.2 * Math.pow(2.4, pick);
    hp = 9 * Math.pow(2.4, tier);
  }
  const left = (run.world.nhp[k] ?? hp) - power * (0.9 + R.next() * 0.2);
  const kind = o === O.tree ? 'tree' : o === O.rock ? 'rock' : 'ore';
  if (left > 0) {
    run.world.nhp[k] = left;
    fx.push({ t: 'node', x: x + 0.5, y: y + 0.5, k: kind });
    return;
  }
  delete run.world.nhp[k];
  run.world.gone[k] = run.t;
  fx.push({ t: 'node', x: x + 0.5, y: y + 0.5, k: kind, broke: 1 });
  if (o === O.tree) {
    give(`wood${tier}`, 3 + R.int(3));
    bump(p.stats, 'trees');
  } else if (o === O.rock) {
    give('stone', 3 + R.int(3));
    if (R.next() < 0.04) give('shard', 1);
    bump(p.stats, 'rocks');
  } else {
    give(`ore${tier}`, 2 + R.int(3));
    if (R.next() < 0.3) give('stone', 1);
    if (R.next() < 0.08) give('shard', 1);
    bump(p.stats, 'ores');
  }
}

function damagePlayer(run: Run, p: PlayerState, raw: number, src: Enemy | null, fx: Fx[], lv?: number): boolean {
  if (p.dead > 0 || !p.on) return false;
  if (run.flags.god) return false;
  if (p.inv > 0) {
    if (p.roll > 0 || p.inv <= B.player.rollInv) {
      bump(p.stats, 'dodges');
      maxS(p.stats, 'dodges10', windowCount(run, `d10_${p.id}`, run.t, 10));
      fx.push({ t: 'text', x: p.x, y: p.y - 1.1, s: 'Dodged', c: '#bff3ff' });
    }
    return false;
  }
  const st = playerStats(run, p);
  // levels: far under what hits you, it hurts far more (B.level)
  const elv = src ? enemyLevel(run, src) : lv;
  if (elv !== undefined) raw *= gapMul(elv - playerLevel(run, p)).take;
  const taken = raw * (1 - st.armor / (st.armor + 6 * raw));
  p.hp -= taken;
  p.ht = run.t;
  bump(p.stats, 'dmgTaken', taken);
  fx.push({ t: 'hit', x: p.x, y: p.y - 0.8, n: taken, who: 'p' });
  if (src && st.thorns > 0) damageEnemy(run, src, st.thorns, p, fx);
  if (p.hp <= 0) {
    const d = DIFFS[run.diff] ?? DIFFS[4]!;
    // from the fallen player's own camp in an own-camps world
    const ec = econOf(run, p.id);
    const lost = ec.souls * d.loss;
    ec.souls -= lost;
    p.hp = 0;
    p.dead = B.player.respawn;
    p.roll = 0;
    bump(p.stats, 'deaths');
    bump(p.stats, 'soulsLost', lost);
    // Mister Hush, his Shushlings, or a bolt (enemy shots carry no source) while he is here
    if (src?.k === 'king' || src?.k === 'kingshade' || (!src && run.king === 1)) {
      bump(p.stats, 'kingDeaths');
      // caught: he has everyone at once (alone, that is the first time he gets you)
      let anyUp = false;
      for (const id in run.players) if (run.players[id]!.on && run.players[id]!.dead <= 0) anyUp = true;
      if (!anyUp && !kingMortal(run)) run.flags.caught = 1;
    }
    fx.push({ t: 'sfx', n: 'death', x: p.x, y: p.y }, { t: 'toast', msg: lost >= 1 ? `${p.name} fell. Souls slipped away.` : `${p.name} fell.`, big: 1 });
  }
  return true;
}

function hurtCircle(run: Run, x: number, y: number, r: number, dmg: number, src: Enemy | null, fx: Fx[]): void {
  for (const id in run.players) {
    const p = run.players[id]!;
    if (p.on && p.dead <= 0 && dist(p.x, p.y, x, y) <= r + B.player.radius) damagePlayer(run, p, dmg, src, fx);
  }
}

// ------------------------------------------------------------------ enemy attacks: where they land

/** an aimed attack follows its target through the wind-up (B.atk.lock); novas, shockwaves and summons do not aim */
export const aims = (a: Atk): boolean => a.k !== 'nova' && a.k !== 'wave' && a.k !== 'summon';
/** seconds before it lands that its aim holds still (shots aim to the last moment: their flight is the warning) */
export const lockOf = (a: Atk): number => (a.k === 'shot' ? 0 : B.atk.lock);
const angDiff = (a: number, b: number): number => Math.abs(((((a - b) % 6.2832) + 9.4248) % 6.2832) - 3.1416);

/** the directions of a line attack's lanes around `base`: a fan over `spread`, or evenly all the way round */
export function laneAngles(a: Atk, base: number): number[] {
  const n = a.n ?? 1;
  const sp = a.spread ?? 0;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(sp >= 6.28 ? base + (i / n) * 6.2832 : base + (n > 1 ? (i / (n - 1) - 0.5) * sp : 0));
  return out;
}

/** a melee pounce's bite (all round where it lands), or a sweep's reach (measured from the middle) */
export function wedgeR(e: Enemy, a: Atk): number {
  const def = ENEMY[e.k]!;
  return a.k === 'melee' ? (a.r + B.atk.meleeReach) * (0.75 + 0.25 * def.size) : a.r;
}
/** where a melee pounce lands (on its aim, B.atk.lunge tiles at most), or where a sweep strikes from: the attacker
 *  lunges toward its aim until it is `lungeKeep` inside its reach. Either way stepping back out of reach is no escape. */
export function wedgeFrom(e: Enemy, a: Atk): [number, number] {
  const d = dist(e.x, e.y, e.tx, e.ty);
  const go = Math.max(0, Math.min(B.atk.lunge, d - (a.k === 'melee' ? 0 : Math.max(0.6, wedgeR(e, a) - B.atk.lungeKeep))));
  if (go <= 0 || d < 0.01) return [e.x, e.y];
  return [e.x + ((e.tx - e.x) / d) * go, e.y + ((e.ty - e.y) / d) * go];
}
/** a charge's lane: how far it runs and its half-width */
export function chargeLane(e: Enemy, a: Atk): [number, number] {
  const def = ENEMY[e.k]!;
  return [(a.spd ?? 14) * B.atk.chargeTime, a.r * (0.75 + 0.25 * def.size) + (def.rad ?? 0) * 0.6];
}

/** does the attack `e` is winding up (aimed at e.tx, e.ty) cover the point x, y (give or take `pad` tiles)? The one
 *  rule for hits, telegraphs and the bots' dodging. Shots, novas, rain and shockwaves hit as they travel instead. */
export function atkCovers(e: Enemy, a: Atk, x: number, y: number, pad = 0): boolean {
  const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
  switch (a.k) {
    case 'slam':
    case 'leap':
      return dist(x, y, e.tx, e.ty) <= a.r + pad;
    case 'melee': {
      const [ox, oy] = wedgeFrom(e, a);
      return dist(x, y, ox, oy) <= wedgeR(e, a) + pad;
    }
    case 'sweep': {
      const [ox, oy] = wedgeFrom(e, a);
      const d = dist(x, y, ox, oy);
      if (d > wedgeR(e, a) + pad) return false;
      const near = (ENEMY[e.k]!.rad ?? 0.3) + 0.4;
      return d <= near || angDiff(Math.atan2(y - oy, x - ox), Math.atan2(e.ty - oy, e.tx - ox)) <= (a.arc ?? 2.4) / 2 + Math.asin(Math.min(1, pad / d));
    }
    case 'line':
    case 'charge': {
      const [len, half] = a.k === 'line' ? [a.r, (a.w ?? 1.6) / 2] : chargeLane(e, a);
      for (const la of a.k === 'line' ? laneAngles(a, ang) : [ang]) {
        const c = Math.cos(la);
        const s = Math.sin(la);
        const t = (x - e.x) * c + (y - e.y) * s;
        if (t >= -pad && t <= len + pad && Math.abs(-(x - e.x) * s + (y - e.y) * c) <= half + pad) return true;
      }
      return false;
    }
    default:
      return false;
  }
}

/** where `e` aims attack `a` at player `p`: where they will be a moment from now, at the pace they are walking */
function aimAt(e: Enemy, a: Atk, p: PlayerState): [number, number] {
  const lead = a.k === 'shot' ? Math.min(B.atk.shotLead, dist(e.x, e.y, p.x, p.y) / (a.spd ?? 9)) : B.atk.lead;
  return [p.x + (p.vx ?? 0) * lead, p.y + (p.vy ?? 0) * lead];
}

/** hurt everyone the attack covers; the long-reaching kinds (sweeps, lanes) stop at the walls of a closed room */
function hurtCovered(run: Run, e: Enemy, a: Atk, dmg: number, fx: Fx[]): void {
  const walls = a.k === 'sweep' || a.k === 'line';
  for (const id in run.players) {
    const p = run.players[id]!;
    if (!p.on || p.dead > 0 || (walls && indoors(run.world, p.x, p.y))) continue;
    if (atkCovers(e, a, p.x, p.y, B.player.radius)) damagePlayer(run, p, dmg, e, fx);
  }
}

/** a smoothed walking velocity for every player (a jump of more than 3 tiles is a waystone or waking up; a roll is not
 *  walking, so it keeps what they had) */
function trackPace(run: Run, dt: number): void {
  for (const id in run.players) {
    const p = run.players[id]!;
    const dx = p.x - (p.lx ?? p.x);
    const dy = p.y - (p.ly ?? p.y);
    p.lx = p.x;
    p.ly = p.y;
    if (dt <= 0 || p.roll > 0) continue;
    if (dx * dx + dy * dy > 9 || p.dead > 0) {
      p.vx = 0;
      p.vy = 0;
      continue;
    }
    const k = 1 - Math.exp(-dt / B.atk.pace);
    const cap = B.player.speed * B.player.sprint * 1.2;
    p.vx = Math.max(-cap, Math.min(cap, (p.vx ?? 0) + (dx / dt - (p.vx ?? 0)) * k));
    p.vy = Math.max(-cap, Math.min(cap, (p.vy ?? 0) + (dy / dt - (p.vy ?? 0)) * k));
  }
}

// ------------------------------------------------------------------ enemy minds

function nearestPlayer(run: Run, x: number, y: number, max: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bd = max;
  for (const id in run.players) {
    const p = run.players[id]!;
    if (!p.on || p.dead > 0) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function moveEnemy(run: Run, e: Enemy, def: EnemyDef, dx: number, dy: number, sp: number, dt: number, fx: Fx[]): void {
  const l = Math.hypot(dx, dy);
  if (l < 0.001) return;
  dx /= l;
  dy /= l;
  if (Math.abs(dx) > 0.2) e.f = dx > 0 ? 1 : -1;
  const rad = Math.min(0.45, 0.28 * def.size);
  const [x, y, hit] = slide(run.world, e.x, e.y, dx * sp * dt, dy * sp * dt, rad, run.t, true, !!def.fly);
  const moved = dist(x, y, e.x, e.y);
  e.x = x;
  e.y = y;
  if (hit && moved < sp * dt * 0.5) {
    e.stuck += dt;
    // step around: try the side this enemy prefers
    const side = e.wa > 3.14 ? 1 : -1;
    const [sx, sy] = slide(run.world, e.x, e.y, -dy * side * sp * dt, dx * side * sp * dt, rad, run.t, true, !!def.fly);
    e.x = sx;
    e.y = sy;
    if (e.stuck > 0.7) {
      // something a player built is in the way: break it down
      const tx = Math.floor(e.x + dx * 0.8);
      const ty = Math.floor(e.y + dy * 0.8);
      for (const k of [key(tx, ty), key(Math.floor(e.x + dx * 0.8), Math.floor(e.y)), key(Math.floor(e.x), Math.floor(e.y + dy * 0.8))]) {
        const pc = run.world.pieces[k];
        if (!pc || !PIECE[pc.id]) continue;
        pc.hp -= enemyDmg(run, e, def.atks[0] ?? { k: 'melee', cd: 1, range: 1, wind: 0, rec: 0, r: 1, dm: 1 }) * 1.5;
        e.stuck = 0;
        fx.push({ t: 'node', x: tx + 0.5, y: ty + 0.5, k: 'piece' });
        // a storage chest is battered but never broken open: what is in it stays safe
        if (pc.hp <= 0 && PIECE[pc.id]!.store !== undefined) pc.hp = 1;
        else if (pc.hp <= 0) {
          delete run.world.pieces[k];
          run.world.rev++;
          bump(run.stats, 'piecesLost');
          fx.push({ t: 'node', x: tx + 0.5, y: ty + 0.5, k: 'piece', broke: 1 }, { t: 'sfx', n: 'crash', x: tx, y: ty });
        }
        break;
      }
      if (e.stuck > 2.5) {
        e.wa = (e.wa + 3.14) % 6.283;
        e.stuck = 0;
      }
    }
  } else e.stuck = Math.max(0, e.stuck - dt);
}

function execute(run: Run, e: Enemy, def: EnemyDef, atk: Atk, fx: Fx[]): void {
  const dmg = enemyDmg(run, e, atk);
  const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
  switch (atk.k) {
    case 'melee':
    case 'sweep': {
      // the lunge first (walls stop it short)
      const [lx, ly] = wedgeFrom(e, atk);
      if (lx !== e.x || ly !== e.y) [e.x, e.y] = slide(run.world, e.x, e.y, lx - e.x, ly - e.y, Math.min(0.45, 0.28 * def.size), run.t, true, !!def.fly);
      // (a pounce that lands short of its mark bites where it lands)
      if (atk.k === 'melee') [e.tx, e.ty] = [e.x, e.y];
      hurtCovered(run, e, atk, dmg, fx);
      if (atk.k === 'melee') fx.push({ t: 'wedge', x: e.x, y: e.y, a: 0, w: 6.3, r: wedgeR(e, atk), c: def.glow ?? '255,220,200' }, { t: 'sfx', n: 'ehit', x: e.x, y: e.y });
      else fx.push({ t: 'wedge', x: e.x, y: e.y, a: Math.atan2(e.ty - e.y, e.tx - e.x), w: atk.arc ?? 2.4, r: wedgeR(e, atk), c: def.glow ?? '255,220,200' }, { t: 'sfx', n: 'slam', x: e.x, y: e.y });
      break;
    }
    case 'line': {
      hurtCovered(run, e, atk, dmg, fx);
      for (const la of laneAngles(atk, ang)) fx.push({ t: 'lane', x: e.x, y: e.y, a: la, l: atk.r, w: atk.w ?? 1.6, c: def.glow ?? '255,200,150' });
      fx.push({ t: 'sfx', n: 'charge', x: e.x, y: e.y });
      break;
    }
    case 'rain': {
      // the first falls where they are heading, the rest scattered round it (never inside a closed room)
      const n = atk.n ?? 5;
      const lv = enemyLevel(run, e);
      const g = run.nextId;
      const turn = R.next() * 6.283;
      for (let i = 0; i < n; i++) {
        const d = i === 0 ? 0 : (atk.spread ?? 3) * Math.sqrt(i / Math.max(1, n - 1));
        const a = turn + i * 2.39996;
        const x = e.tx + Math.cos(a) * d;
        const y = e.ty + Math.sin(a) * d;
        if (indoors(run.world, x, y)) continue;
        const fuse = B.atk.fuse + i * B.atk.fuseGap;
        run.shots.push({ id: run.nextId++, x, y, vx: 0, vy: 0, dmg, o: '', life: fuse, r: atk.r, k: 'mark', pierce: 0, crit: 0, h: [], lv, fuse, g });
      }
      fx.push({ t: 'sfx', n: 'eshot', x: e.x, y: e.y });
      break;
    }
    case 'wave': {
      const sp = atk.spd ?? 7;
      run.shots.push({ id: run.nextId++, x: e.x, y: e.y, vx: sp, vy: 0, dmg, o: '', life: atk.r / sp, r: 0.4, k: 'wave', pierce: 0, crit: 0, h: [], lv: enemyLevel(run, e), fuse: atk.r, ph: [] });
      fx.push({ t: 'sfx', n: 'slam', x: e.x, y: e.y });
      break;
    }
    case 'leap':
      if (!blocked(run.world, Math.floor(e.tx), Math.floor(e.ty), run.t, true, !!def.fly) && !indoors(run.world, e.tx, e.ty)) {
        e.x = e.tx;
        e.y = e.ty;
      }
      e.tx = e.x;
      e.ty = e.y;
      hurtCovered(run, e, atk, dmg, fx);
      fx.push({ t: 'boom', x: e.x, y: e.y, r: atk.r, c: def.glow ?? '255,200,150' }, { t: 'sfx', n: 'slam', x: e.x, y: e.y });
      break;
    case 'slam':
      hurtCovered(run, e, atk, dmg, fx);
      fx.push({ t: 'boom', x: e.tx, y: e.ty, r: atk.r, c: def.glow ?? '255,200,150' }, { t: 'sfx', n: 'slam', x: e.tx, y: e.ty });
      break;
    case 'shot': {
      const n = atk.n ?? 1;
      const g = run.nextId;
      for (let i = 0; i < n; i++) {
        const a = ang + (n > 1 ? (i / (n - 1) - 0.5) * (atk.spread ?? 0) : 0);
        run.shots.push({ id: run.nextId++, x: e.x, y: e.y - 0.2, vx: Math.cos(a) * (atk.spd ?? 9), vy: Math.sin(a) * (atk.spd ?? 9), dmg, o: '', life: 2.2, r: atk.r, k: def.glow ? 'orb' : 'spit', pierce: 0, crit: 0, h: [], lv: enemyLevel(run, e), g });
      }
      fx.push({ t: 'sfx', n: 'eshot', x: e.x, y: e.y });
      break;
    }
    case 'nova': {
      const n = atk.n ?? 8;
      // the first ring at a random turn; each one after it in a combo turns half a gap, so the gaps close
      e.pa = (e.n ?? 0) >= (atk.combo ?? 0) || e.pa === undefined ? R.next() * 6.283 : e.pa + Math.PI / n;
      const off = e.pa;
      const g = run.nextId;
      for (let i = 0; i < n; i++) {
        const a = off + (i / n) * 6.283;
        run.shots.push({ id: run.nextId++, x: e.x, y: e.y, vx: Math.cos(a) * (atk.spd ?? 7), vy: Math.sin(a) * (atk.spd ?? 7), dmg, o: '', life: 2, r: atk.r, k: 'orb', pierce: 0, crit: 0, h: [], lv: enemyLevel(run, e), g });
      }
      fx.push({ t: 'sfx', n: 'nova', x: e.x, y: e.y });
      break;
    }
    case 'charge':
      e.s = 4;
      e.t = B.atk.chargeTime;
      e.tx = Math.cos(ang);
      e.ty = Math.sin(ang);
      e.w = 0;
      fx.push({ t: 'sfx', n: 'charge', x: e.x, y: e.y });
      return;
    case 'summon':
      for (let i = 0, k = Math.round((atk.n ?? 2) * partyScale(run).spawn); i < k; i++) {
        const a = R.next() * 6.283;
        const x = e.x + Math.cos(a) * 2.2;
        const y = e.y + Math.sin(a) * 2.2;
        if (!blocked(run.world, Math.floor(x), Math.floor(y), run.t, true)) {
          const s = spawnEnemy(run, atk.sum ?? 'slime', x, y, e.k === 'king' ? Math.max(5, e.lvl) : e.lvl, { raid: true });
          if (s) fx.push({ t: 'boom', x, y, r: 0.9, c: '200,120,255' });
        }
      }
      fx.push({ t: 'sfx', n: 'summon', x: e.x, y: e.y });
      break;
  }
  e.s = 3;
  e.t = atk.rec;
}

function stepEnemy(run: Run, e: Enemy, dt: number, fx: Fx[]): void {
  const def = ENEMY[e.k]!;
  e.hf = Math.max(0, e.hf - dt);
  e.slow = Math.max(0, e.slow - dt);
  for (let i = 0; i < e.c.length; i++) e.c[i] = Math.max(0, e.c[i]! - dt);
  if (e.stun > 0) {
    e.stun -= dt;
    return;
  }
  if (e.k === 'king' && !kingMortal(run) && e.hp < e.mhp) e.hp = Math.min(e.mhp, e.hp + e.mhp * B.king.regen * dt);
  const sp = def.spd * (ELITE[e.el]?.spd ?? 1) * (e.slow > 0 ? 0.5 : 1) * (e.k === 'king' && run.ritual > 0 ? 1.25 : 1);
  if (def.npc) {
    // villagers potter about near home
    e.t -= dt;
    if (e.t <= 0) {
      e.t = 2 + R.next() * 4;
      e.wa = R.next() * 6.283;
      e.s = R.next() < 0.5 ? 0 : 1;
    }
    if (e.s === 1) {
      const home = dist(e.x, e.y, e.hx, e.hy) > 5;
      moveEnemy(run, e, def, home ? e.hx - e.x : Math.cos(e.wa), home ? e.hy - e.y : Math.sin(e.wa), sp, dt, fx);
    }
    return;
  }
  const hunts = e.raid || e.k === 'king';
  const target = nearestPlayer(run, e.x, e.y, hunts ? 400 : e.s === 0 ? def.aggro : def.aggro * 1.8);
  switch (e.s) {
    case 0: {
      if (target) {
        e.s = 1;
        if (e.boss) e.b0 = run.t;
        break;
      }
      if (sp > 0) {
        e.t -= dt;
        if (e.t <= 0) {
          e.t = 1.5 + R.next() * 3;
          e.wa = R.next() * 6.283;
        }
        if (e.t > 1.2) moveEnemy(run, e, def, Math.cos(e.wa), Math.sin(e.wa), sp * 0.35, dt, fx);
      }
      break;
    }
    case 1: {
      const leash = e.boss ? 30 : 46;
      if (!target || (!hunts && dist(e.x, e.y, e.hx, e.hy) > leash)) {
        if (hunts) {
          // nobody to hunt: head for the Soulstone they were sent for (the nearest to where they came from) and
          // whatever is built around it
          let gx = C;
          let gy = C;
          let gd = 1e9;
          for (const st of stoneList(run)) {
            const d0 = dist(st.x, st.y, e.hx, e.hy);
            if (d0 < gd) {
              gd = d0;
              gx = st.x;
              gy = st.y;
            }
          }
          if (dist(e.x, e.y, gx, gy) > 4) moveEnemy(run, e, def, gx - e.x, gy - e.y, sp, dt, fx);
          break;
        }
        moveEnemy(run, e, def, e.hx - e.x, e.hy - e.y, sp * 1.3, dt, fx);
        if (dist(e.x, e.y, e.hx, e.hy) < 1.5) {
          e.s = 0;
          if (e.boss) e.hp = e.mhp;
        }
        break;
      }
      const d = dist(e.x, e.y, target.x, target.y);
      if (Math.abs(target.x - e.x) > 0.2) e.f = target.x > e.x ? 1 : -1;
      const reachPad = def.rad ?? 0;
      for (let i = 0; i < def.atks.length; i++) {
        const a = def.atks[i]!;
        if (e.c[i]! > 0 || d - reachPad > a.range) continue;
        if (a.below !== undefined && e.hp / e.mhp > a.below) continue;
        e.s = 2;
        e.a = i;
        e.t = a.wind;
        e.w = a.wind;
        e.n = a.combo ?? 0;
        [e.tx, e.ty] = aims(a) ? aimAt(e, a, target) : [target.x, target.y];
        break;
      }
      if (e.s !== 1 || sp <= 0) break;
      if (def.kite) {
        if (d < 4) moveEnemy(run, e, def, e.x - target.x, e.y - target.y, sp, dt, fx);
        else if (d > 7) moveEnemy(run, e, def, target.x - e.x, target.y - e.y, sp, dt, fx);
        else moveEnemy(run, e, def, -(target.y - e.y) * (e.wa > 3.14 ? 1 : -1), (target.x - e.x) * (e.wa > 3.14 ? 1 : -1), sp * 0.6, dt, fx);
      } else if (d > 0.9 + reachPad) moveEnemy(run, e, def, target.x - e.x, target.y - e.y, sp, dt, fx);
      break;
    }
    case 2: {
      const a = def.atks[e.a]!;
      // the aim follows them until the last moment, then holds: that is when to roll
      if (target && aims(a) && e.t > lockOf(a)) [e.tx, e.ty] = aimAt(e, a, target);
      e.t -= dt;
      if (e.t <= 0) {
        e.c[e.a] = a.cd;
        execute(run, e, def, a, fx);
        if ((e.s as number) === 3) again(e, a, target);
      }
      break;
    }
    case 3:
      e.t -= dt;
      if (e.t <= 0) e.s = 1;
      break;
    case 4: {
      const a = def.atks[e.a]!;
      e.t -= dt;
      // it bends toward its target as it runs (until it has gone past them): roll through it
      if (target) {
        const gx = target.x - e.x;
        const gy = target.y - e.y;
        if (gx * e.tx + gy * e.ty > 0) {
          const cur = Math.atan2(e.ty, e.tx);
          const want = Math.atan2(gy, gx);
          const turn = Math.max(-B.atk.chargeTurn * dt, Math.min(B.atk.chargeTurn * dt, ((((want - cur) % 6.2832) + 9.4248) % 6.2832) - 3.1416));
          e.tx = Math.cos(cur + turn);
          e.ty = Math.sin(cur + turn);
        }
      }
      const sp2 = a.spd ?? 14;
      const [x, y, hit] = slide(run.world, e.x, e.y, e.tx * sp2 * dt, e.ty * sp2 * dt, 0.3, run.t, true, !!def.fly);
      e.x = x;
      e.y = y;
      e.f = e.tx >= 0 ? 1 : -1;
      if (!e.w) {
        for (const id in run.players) {
          const p = run.players[id]!;
          if (p.on && p.dead <= 0 && dist(p.x, p.y, e.x, e.y) <= a.r * (0.75 + 0.25 * def.size) + (def.rad ?? 0) * 0.6) {
            if (damagePlayer(run, p, enemyDmg(run, e, a), e, fx)) e.w = 1;
          }
        }
      }
      // it stops once it has run well past its target
      const past = !!target && (target.x - e.x) * e.tx + (target.y - e.y) * e.ty < -B.atk.chargePast;
      if (e.t <= 0 || hit || past) {
        e.s = 3;
        e.t = a.rec;
        again(e, a, target);
      }
      break;
    }
  }
}

/** a combo: straight into the next wind-up, aimed afresh */
function again(e: Enemy, a: Atk, target: PlayerState | null): void {
  if (!target || (e.n ?? 0) <= 0 || e.hp <= 0) return;
  e.n = (e.n ?? 0) - 1;
  e.s = 2;
  e.t = e.w = a.again ?? a.wind;
  [e.tx, e.ty] = aims(a) ? aimAt(e, a, target) : [target.x, target.y];
}

/** a blast on the ground goes off when its fuse runs out; a shockwave spreads and hits each player once as it passes
 *  (a closed room keeps both out) */
function stepGround(run: Run, s: Shot, dt: number, fx: Fx[]): void {
  s.life -= dt;
  if (s.k === 'mark') {
    if (s.life > 0) return;
    for (const id in run.players) {
      const p = run.players[id]!;
      if (p.on && p.dead <= 0 && !s.ph?.includes(id) && dist(p.x, p.y, s.x, s.y) <= s.r + B.player.radius && !indoors(run.world, p.x, p.y))
        if (damagePlayer(run, p, s.dmg, null, fx, s.lv)) spent(run, s, id);
    }
    fx.push({ t: 'boom', x: s.x, y: s.y, r: s.r, c: '255,120,90' });
    return;
  }
  s.r += s.vx * dt;
  const ph = (s.ph ??= []);
  for (const id in run.players) {
    const p = run.players[id]!;
    if (!p.on || p.dead > 0 || ph.includes(id)) continue;
    if (Math.abs(dist(p.x, p.y, s.x, s.y) - s.r) > B.atk.waveW / 2 + B.player.radius) continue;
    ph.push(id);
    if (!indoors(run.world, p.x, p.y)) damagePlayer(run, p, s.dmg, null, fx, s.lv);
  }
}

/** one volley (a fan of shots, a ring, a fall of blasts) hurts each player once: the rest of it passes them by */
function spent(run: Run, s: Shot, id: string): void {
  if (s.g === undefined) return;
  for (const o of run.shots) if (o.g === s.g) (o.ph ??= []).push(id);
}

function stepShots(run: Run, dt: number, fx: Fx[]): void {
  for (const s of run.shots) {
    if (s.k === 'mark' || s.k === 'wave') {
      stepGround(run, s, dt, fx);
      continue;
    }
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    if (s.life <= 0) continue;
    if (blocked(run.world, Math.floor(s.x), Math.floor(s.y), run.t, false, true)) {
      s.life = 0;
      continue;
    }
    if (s.o === '') {
      for (const id in run.players) {
        const p = run.players[id]!;
        if (p.on && p.dead <= 0 && !s.ph?.includes(id) && dist(p.x, p.y - 0.3, s.x, s.y) <= s.r + 0.35) {
          if (damagePlayer(run, p, s.dmg, null, fx, s.lv)) spent(run, s, id);
          s.life = 0;
          break;
        }
      }
    } else {
      const p = run.players[s.o];
      if (!p) {
        s.life = 0;
        continue;
      }
      const st = playerStats(run, p);
      for (const e of run.enemies) {
        if (e.hp <= 0 || s.h.includes(e.id)) continue;
        const def = ENEMY[e.k]!;
        if (def.npc) continue;
        if (dist(e.x, e.y - 0.3 * def.size, s.x, s.y) > s.r + (def.rad ?? 0.4 * def.size)) continue;
        hitEnemy(run, e, p, st, s.dmg, fx, { kb: 0.15 });
        s.h.push(e.id);
        if (s.pierce-- <= 0) {
          s.life = 0;
          break;
        }
      }
      // ranged weapons gather too: the first tree, rock or bush in the way takes the hit
      if (s.life > 0 && s.k !== 'axe') {
        const tx = Math.floor(s.x);
        const ty = Math.floor(s.y);
        const ob = objAt(run.world, tx, ty, run.t);
        if (ob && NODE.has(ob) && ob !== O.bush) {
          hitNode(run, p, st, tx, ty, ob, fx);
          s.life = 0;
        }
      }
    }
  }
  if (run.shots.some((s) => s.life <= 0)) run.shots = run.shots.filter((s) => s.life > 0);
}

// ------------------------------------------------------------------ the director: spawns, raids, Mister Hush

function pickSpawn(table: [string, number, (0 | 1)?][], night: boolean): string {
  const list = table.filter((t) => !t[2] || night);
  return list[R.weighted(list.map((t) => t[1]))]![0];
}

function warded(run: Run, x: number, y: number): boolean {
  for (const [wx, wy] of pieceIndex(run.world).wards) if (dist(x, y, wx, wy) < 18) return true;
  return false;
}

function director(run: Run, fx: Fx[]): void {
  const seed = run.world.seed;
  const night = isNight(run.t, run.dayOff);
  const ub = uniBonus(run);
  const ps = partyScale(run);
  const live: PlayerState[] = [];
  for (const id in run.players) if (run.players[id]!.on && run.players[id]!.dead <= 0) live.push(run.players[id]!);
  for (const p of live) {
    const b = biomeAt(seed, Math.floor(p.x), Math.floor(p.y));
    if (b > 5) continue;
    const dc = dist(p.x, p.y, C, C);
    let near = 0;
    for (const e of run.enemies) if (!e.raid && !e.boss && !ENEMY[e.k]!.npc && dist(e.x, e.y, p.x, p.y) < 28) near++;
    // a group draws a bigger crowd (players spread apart each draw their own)
    let group = 0;
    for (const q of live) if (dist(q.x, q.y, p.x, p.y) < B.party.near) group++;
    const cap = dc < B.world.sanctuary ? 0 : (night ? B.enemy.cap[1] : B.enemy.cap[0]) * (1 + run.hunt * 0.5) * grow(B.party.spawn, Math.min(group, ps.n));
    for (let tries = 0; tries < 3 && near < cap; tries++) {
      const a = R.next() * 6.283;
      const d = R.range(B.enemy.spawnNear, B.enemy.spawnFar);
      const x = p.x + Math.cos(a) * d;
      const y = p.y + Math.sin(a) * d;
      if (dist(x, y, C, C) < B.world.sanctuary || blocked(run.world, Math.floor(x), Math.floor(y), run.t, true) || warded(run, x, y)) continue;
      if (live.some((q) => dist(q.x, q.y, x, y) < B.enemy.spawnNear - 2)) continue;
      const tb = biomeAt(seed, Math.floor(x), Math.floor(y));
      if (tb > 5) continue;
      const bl = tb < 5 && isBlighted(seed, x, y, run.hunt);
      const k = pickSpawn(BIOMES[bl ? 5 : tb]!.spawns, night);
      const lvl = tb + (bl ? 1.2 : 0) + ub;
      const n = 1 + (R.next() < 0.35 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const el = R.next() < B.enemy.eliteChance ? ELITES[R.int(ELITES.length)]!.id : '';
        if (spawnEnemy(run, k, x + i * 0.8, y, lvl, { el })) near++;
      }
    }
    for (const poi of poisNear(seed, p.x, p.y, 30)) {
      const pb = Math.min(5, poi.b);
      if (poi.t === 'lair' || poi.t === 'shrine' || poi.t === 'village' || poi.t === 'den') run.flags['s_' + poi.key] = 1;
      // the lair's boss sleeps until it is summoned at its altar (usePoi 'altar'); a den's mini-boss is home unless
      // it fell less than a day ago
      if (poi.t === 'den') {
        const kind = miniOf(pb);
        const last = run.flags[`den_${poi.key}`];
        if (kind && (last === undefined || run.t - last >= B.mini.respawn) && !run.enemies.some((e) => e.k === kind && e.hx === poi.x + 0.5 && e.hy === poi.y + 0.5)) {
          const e = spawnEnemy(run, kind, poi.x + 0.5, poi.y + 0.5, pb + ub);
          if (e) {
            e.hx = poi.x + 0.5;
            e.hy = poi.y + 0.5;
          }
        }
      } else if (poi.t === 'camp') {
        const f = `c_${poi.key}`;
        if (run.flags[f] === undefined || run.t - run.flags[f]! > 900) {
          run.flags[f] = run.t;
          const guards = Math.round(4 * ps.spawn);
          for (let i = 0; i < guards; i++) spawnEnemy(run, pickSpawn(BIOMES[pb]!.spawns, false), poi.x + 0.5 + Math.cos((i * 6.283) / guards) * 2.5, poi.y + 0.5 + Math.sin((i * 6.283) / guards) * 2.5, pb + ub, { el: i === 0 ? 'big' : '' });
        }
      } else if (poi.t === 'village') {
        const pk = `v_${poi.x}_${poi.y}`;
        const turned = run.hunt >= 0.15 + 0.11 * (poi.i ?? 0);
        const here = run.enemies.filter((e) => (e.k === 'villager' || e.k === 'thrall') && e.hx === poi.x && e.hy === poi.y);
        if (!here.length) {
          const n = Math.max(0, 5 - (run.flags[pk] ?? 0));
          for (let i = 0; i < n; i++) {
            const e = spawnEnemy(run, turned ? 'thrall' : 'villager', poi.x + 0.5 + Math.cos(i * 1.3) * 3, poi.y + 0.5 + Math.sin(i * 1.3) * 3, pb + ub);
            if (e) {
              e.hx = poi.x;
              e.hy = poi.y;
            }
          }
        } else if (turned && here.some((e) => e.k === 'villager')) {
          for (const e of here) {
            if (e.k !== 'villager') continue;
            e.k = 'thrall';
            e.mhp = e.hp = enemyHp(run, ENEMY.thrall!, e.lvl, '', pb);
            e.c = ENEMY.thrall!.atks.map(() => 0.8);
            e.s = 0;
          }
          if (!run.flags.cutTaken) {
            run.flags.cutTaken = 1;
            fx.push({ t: 'cut', id: 'taken' });
          }
        }
      } else if (poi.t === 'graves' && night) {
        const f = `g_${poi.key}`;
        if (run.flags[f] === undefined || run.t - run.flags[f]! > B.day.len * 0.9) {
          run.flags[f] = run.t;
          const ghost = BIOMES[pb]!.spawns.find((s) => s[2])?.[0] ?? 'wisp';
          const ghosts = Math.round(2 * ps.spawn);
          for (let i = 0; i < ghosts; i++) spawnEnemy(run, ghost, poi.x + 0.5 + (i % 2 ? 2 : -2) * (1 + (i >> 1) * 0.5), poi.y - 1.5 - (i >> 1), pb + ub);
        }
      }
    }
  }
  // tidy: enemies nobody is near go away
  for (const e of run.enemies) {
    if (e.hp <= 0) continue;
    let nd = 1e9;
    for (const p of live) nd = Math.min(nd, dist(p.x, p.y, e.x, e.y));
    if (e.k === 'king') continue;
    if (e.raid) {
      if (run.t - e.b0 > 300 && nd > 60) e.hp = 0;
    } else if (nd > (e.boss ? 70 : B.enemy.despawn)) e.hp = 0;
  }
  // raids
  while (run.raids < B.hunt.raids.length && run.hunt >= B.hunt.raids[run.raids]! && run.king === 0) {
    const i = run.raids++;
    const tier = Math.min(5, Math.floor(i * 0.7));
    // one shared home draws one raid sized for the party; in an own-camps world every camp whose owner is here gets
    // a raid of its own (each at least what one player would face)
    const homes = stoneList(run).filter((s) => s.id === HOST || run.players[s.id]?.on);
    const per = homes.length > 1 ? Math.round((4 + i * 2) * Math.max(1, ps.raid / homes.length)) : Math.round((4 + i * 2) * ps.raid);
    for (const home of homes) {
      const a0 = R.next() * 6.283;
      for (let j = 0; j < per; j++) {
        const a = a0 + (R.next() - 0.5) * 0.9;
        const x = home.x + Math.cos(a) * (27 + R.next() * 5);
        const y = home.y + Math.sin(a) * (27 + R.next() * 5);
        if (blocked(run.world, Math.floor(x), Math.floor(y), run.t, true)) continue;
        const k = i >= 6 && j % 3 === 0 ? 'kingshade' : pickSpawn(BIOMES[i >= 5 ? 5 : tier]!.spawns, true);
        const e = spawnEnemy(run, k, x, y, Math.min(tier, 5) * 0.75 + ub, { raid: true, el: j === 0 ? 'cursed' : '' });
        if (e) {
          e.hx = home.x;
          e.hy = home.y;
        }
      }
    }
    bump(run.stats, 'raids');
    fx.push({ t: 'toast', msg: 'His hunters have found your home!', big: 1 }, { t: 'sfx', n: 'horn' });
    if (!run.flags.cutRaid) {
      run.flags.cutRaid = 1;
      fx.push({ t: 'cut', id: 'raid' });
    }
  }
  // Mister Hush (the enemy id stays 'king')
  if (run.hunt >= 1 && run.king === 0 && !run.won) {
    run.king = 1;
    run.stats.kingT = run.t;
    fx.push({ t: 'cut', id: kingMortal(run) ? 'arriveMortal' : 'arrive' }, { t: 'sfx', n: 'king' });
  }
  if (run.king === 1) {
    let king = run.enemies.find((e) => e.k === 'king' && e.hp > 0);
    if (!king) {
      king = spawnEnemy(run, 'king', C + 20, C - 6, 5 + ub, { raid: true }) ?? undefined;
      if (king) king.b0 = run.t;
    } else if (live.length) {
      let nd = 1e9;
      for (const p of live) nd = Math.min(nd, dist(p.x, p.y, king.x, king.y));
      if (nd > 42 && run.t - (run.flags.kingTp ?? 0) > 14) {
        run.flags.kingTp = run.t;
        const p = live[R.int(live.length)]!;
        const a = R.next() * 6.283;
        [king.x, king.y] = outsideSpot(run.world, p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 13, run.t);
        fx.push({ t: 'boom', x: king.x, y: king.y, r: 3, c: '255,40,60' }, { t: 'sfx', n: 'king', x: king.x, y: king.y });
      }
    }
  }
  // forget harvested nodes that have regrown (keeps the save small)
  if (run.t - (run.flags.prune ?? 0) > 60) {
    run.flags.prune = run.t;
    for (const k in run.world.gone) if (run.t - run.world.gone[k]! >= B.world.regrow) delete run.world.gone[k];
    const nk = Object.keys(run.world.nhp);
    if (nk.length > 200) for (const k of nk.slice(0, nk.length - 200)) delete run.world.nhp[k];
  }
}

// ------------------------------------------------------------------ intents

function usePoi(run: Run, p: PlayerState, full: string, fx: Fx[]): void {
  if (typeof full !== 'string') return;
  const [pk, what] = full.split('#');
  const poi = poiByKey(run.world.seed, pk ?? '');
  if (!poi || dist(p.x, p.y, poi.x + 0.5, poi.y + 0.5) > 9) return;
  const used = `${poi.key}#${what}`;
  const b = Math.min(5, poi.b);
  // what is found goes to whoever found it
  const ec = econOf(run, p.id);
  const m = modsOf(run, ec);
  if (what === 'chest') {
    if (run.world.used[used]) return;
    // what is inside is decided by the chest itself, so looking twice finds the same
    const loot: Record<string, number> = {};
    const lr = new Rng(hash32((run.seed ^ hashStr(used)) >>> 0));
    for (const mat of [`wood${b}`, `ore${b}`, `herb${b}`, `dropA${b}`, `dropB${b}`]) if (lr.next() < 0.6) loot[mat] = 2 + lr.int(5);
    loot.shard = 1 + lr.int(3);
    if (!roomFor(run, p, loot)) {
      fx.push({ t: 'toast', msg: 'Make room in your backpack first.', p: p.id }, { t: 'sfx', n: 'clank' });
      return;
    }
    run.world.used[used] = 1;
    const souls = B.enemy.souls0 * Math.pow(B.enemy.soulsGrow, b + uniBonus(run)) * 25 * m.soulAll;
    addSouls(run, souls, false, undefined, p?.id);
    fx.push({ t: 'souls', x: poi.x + 0.5, y: poi.y, n: souls }, { t: 'sfx', n: 'chest' });
    for (const mat in loot) {
      const n = gain(run, p, mat, loot[mat]!, fx);
      if (n > 0) fx.push({ t: 'gain', x: poi.x + 0.5, y: poi.y, m: mat, n, p: p.id });
    }
    if (R.next() < 0.4 && packFree(run, p) >= 1) {
      const pool = BASES.filter((x) => x.tier === Math.min(7, b + 1));
      const it = rollItem(run, pool[R.int(pool.length)]!.id, playerStats(run, p).luck + 20, 1, p.id);
      p.bag.push(it);
      fx.push({ t: 'item', p: p.id, uid: it.uid });
    }
    // a bigger backpack: always in the first treasure chest you open in each land, sometimes after that
    const first = !p.stats[`packLand${b}`];
    if (first || R.next() < B.pack.upChance) {
      p.stats[`packLand${b}`] = 1;
      p.packUp = (p.packUp ?? 0) + B.pack.up;
      bump(p.stats, 'packUps');
      fx.push({ t: 'toast', msg: `A bigger backpack! +${B.pack.up} slots.`, p: p.id, big: 1 }, { t: 'sfx', n: 'upgrade' });
    }
    bump(p.stats, 'chests');
  } else if (what === 'altar') {
    // offer the land's sigils to wake its boss (again, for more of what it leaves)
    if (poi.t !== 'lair') return;
    const def = ENEMY[BIOMES[b]!.boss]!;
    if (run.enemies.some((e) => e.k === def.id && e.hp > 0)) {
      fx.push({ t: 'toast', msg: `${def.name} is already awake.`, p: p.id });
      return;
    }
    // the first time takes its land's sigils; after that it is free, once a day has passed since it last fell
    const woke = bossWoken(run, b);
    const wait = bossWait(run, b);
    if (woke && wait > 0) {
      fx.push({ t: 'toast', msg: `${def.name} is still gathering itself. It can be woken again in ${Math.ceil(wait / 60)} minute${wait > 60 ? 's' : ''}.`, p: p.id });
      return;
    }
    const cost = { [`sigil${b}`]: B.mini.summon };
    if (!woke) {
      if (!canSpend(run, p, cost)) {
        fx.push({ t: 'toast', msg: `It takes ${B.mini.summon} ${matName(`sigil${b}`)} to wake ${def.name} the first time. Its kind guard dens in this land.`, p: p.id });
        return;
      }
      spend(run, p, cost);
      run.flags[`woke_${b}`] = 1;
    }
    const e = spawnEnemy(run, def.id, poi.x + 0.5, poi.y + 0.5, b + uniBonus(run));
    if (e) {
      e.s = 1;
      e.b0 = run.t;
    }
    bump(p.stats, 'summons');
    fx.push({ t: 'summon', x: poi.x + 0.5, y: poi.y + 0.5, b, p: p.id }, { t: 'toast', msg: `${def.name} wakes!`, big: 1 }, { t: 'sfx', n: 'king', x: poi.x, y: poi.y }, { t: 'boom', x: poi.x + 0.5, y: poi.y + 0.5, r: 4, c: '255,90,90' });
  } else if (what === 'omen') {
    const boss = ENEMY[BIOMES[b]!.boss]!;
    if (lairKnown(run, p.id, b)) {
      fx.push({ t: 'toast', msg: `You already know where ${boss.name} sleeps.`, p: p.id });
      return;
    }
    learnLair(run, p.id, b);
    run.flags[`omen_${poi.key}_${p.id}`] = 1;
    bump(p.stats, 'omens');
    fx.push({ t: 'lair', b, p: p.id }, { t: 'toast', msg: `The stone shows you where ${boss.name} sleeps.`, p: p.id, big: 1 }, { t: 'sfx', n: 'shrine' }, { t: 'boom', x: poi.x + 0.5, y: poi.y + 0.5, r: 2.5, c: '255,120,120' });
  } else if (what === 'note') {
    if (!run.world.used[used]) {
      run.world.used[used] = 1;
      bump(p.stats, 'notes');
    }
    fx.push({ t: 'cut', id: `note:${b}:${(poi.x * 7 + poi.y * 13) % 97}:${p.id}` });
  } else if (what === 'spirit') {
    if (run.world.used[used]) return;
    const cost = Math.round(tierSouls(b) * 0.25 * B.cost.souls);
    if (!pay(ec, cost)) {
      fx.push({ t: 'toast', msg: `It takes ${cost} souls to light the way home.`, p: p.id });
      return;
    }
    run.world.used[used] = 1;
    run.spirits++;
    bump(p.stats, 'spirits');
    fx.push({ t: 'text', x: poi.x + 0.5, y: poi.y - 1, s: 'Thank you…', c: '#e9fbff' }, { t: 'sfx', n: 'spirit', x: poi.x, y: poi.y }, { t: 'boom', x: poi.x + 0.5, y: poi.y + 0.5, r: 2, c: '170,230,255' });
    if (!run.flags.cutSpirit) {
      run.flags.cutSpirit = 1;
      fx.push({ t: 'cut', id: 'spirit' });
    }
  } else if (what === 'shrine') {
    const id = BIOMES[b]!.id;
    if (run.shrines[id]) return;
    if ((p.mats[`relic${b}`] ?? 0) < 1) {
      fx.push({ t: 'toast', msg: `The shrine wants a ${BIOMES[b]!.name} Relic (made at a Soul Anvil).`, p: p.id });
      return;
    }
    p.mats[`relic${b}`]!--;
    run.shrines[id] = 1;
    bump(p.stats, 'shrines');
    fx.push({ t: 'boom', x: poi.x + 0.5, y: poi.y + 0.5, r: 6, c: '190,240,255' }, { t: 'sfx', n: 'shrine' }, { t: 'toast', msg: `The shrine of ${BIOMES[b]!.name} burns clean. Souls +25%, and its creatures weaken.`, big: 1 });
    if (Object.keys(run.shrines).length === 6) fx.push({ t: 'cut', id: 'shrines' });
  }
}

/** at a Map Table you may use (you, your guild; everyone in a shared camp): your chart joins the table's */
function chartTable(run: Run, p: PlayerState, x: number, y: number, fog: string, fx: Fx[]): void {
  const pc = run.world.pieces[key(x, y)];
  if (!pc || !PIECE[pc.id]?.chart || !mayUse(run, p.id, pc)) return;
  if (Math.hypot(p.x - x - 0.5, p.y - y - 0.5) > B.chart.reach || typeof fog !== 'string' || fog.length > B.chart.maxLen) return;
  const next = mergeCharts(pc.m, fog);
  if (next !== pc.m) {
    pc.m = next;
    run.world.rev++;
  }
  fx.push({ t: 'sfx', n: 'note' });
}

/** a night slept through: `s` seconds pass for everything that waits, without a step of fighting. The clock and the
 *  hunt move on (it can bring Mister Hush to the brink, never in: he comes once you are awake), auto-breakers free
 *  their souls (and wear the stone), skill and potion cooldowns run down, harvested nodes regrow, planters grow and
 *  mini-bosses come home to their dens. Food and buffs are not used up. */
export function passTime(run: Run, s: number, fx: Fx[]): void {
  if (!(s > 0)) return;
  run.dayOff += s;
  if (run.king === 0 && !run.won) {
    const hrs = B.hunt.hours[Math.min(run.universe - 1, B.hunt.hours.length - 1)]!;
    const to = run.hunt + (s * partyScale(run).hunt) / (hrs * 3600 * modsOf(run).hunt);
    run.hunt = Math.max(run.hunt, Math.min(B.sleep.huntMax, to));
  }
  tickEconomy(run, s, fx);
  for (const id in run.players) {
    const q = run.players[id]!;
    q.scd = Math.max(0, q.scd - s);
    q.pcd = Math.max(0, q.pcd - s);
  }
  for (const k in run.world.gone) if (run.world.gone[k]! < SEALED) run.world.gone[k]! -= s;
  for (const k in run.world.pieces) {
    const pc = run.world.pieces[k]!;
    if (pc.id === 'planter' && typeof pc.d === 'number') pc.d -= s;
  }
  for (const k in run.flags) if (k.startsWith('den_')) run.flags[k]! -= s;
}

/** a new look and name: a newcomer's first (who then steps into the world), or anyone's at a Mirror they may use */
function setLook(run: Run, p: PlayerState, code: string, name: string, fx: Fx[]): void {
  if (!p.wait) {
    let near = false;
    const px = Math.floor(p.x);
    const py = Math.floor(p.y);
    for (let y = py - 3; y <= py + 3 && !near; y++)
      for (let x = px - 3; x <= px + 3 && !near; x++) {
        const pc = run.world.pieces[key(x, y)];
        if (pc && PIECE[pc.id]?.mirror && mayUse(run, p.id, pc)) near = true;
      }
    if (!near) return;
  }
  p.look = asLook(String(code ?? ''));
  const nm = String(name ?? '').trim().slice(0, 16);
  if (nm) p.name = nm;
  if (p.wait) {
    delete p.wait;
    p.on = 1;
    p.inv = 2;
    fx.push({ t: 'toast', msg: `${p.name} has joined.` });
  }
  fx.push({ t: 'sfx', n: 'build', x: p.x });
}

function useTile(run: Run, p: PlayerState, x: number, y: number, fx: Fx[]): void {
  x = Math.floor(x);
  y = Math.floor(y);
  if (dist(p.x, p.y, x + 0.5, y + 0.5) > 3.5) return;
  const pc = run.world.pieces[key(x, y)];
  if (!pc) return;
  const def = PIECE[pc.id];
  if (pc.id === 'bed') {
    p.bed = [x, y];
    if (isNight(run.t, run.dayOff)) {
      const beds = pieceIndex(run.world).beds;
      let all = true;
      for (const id in run.players) {
        const q = run.players[id]!;
        if (q.on && !beds.some(([bx, by]) => dist(q.x, q.y, bx + 0.5, by + 0.5) < 3)) all = false;
      }
      if (all && !run.enemies.some((e) => e.raid && e.hp > 0)) {
        const c = clock(run.t, run.dayOff);
        const before = Object.fromEntries(Object.keys(run.players).map((id) => [id, econOf(run, id).souls]));
        passTime(run, ((1.02 - c) % 1) * B.day.len, fx);
        bump(p.stats, 'sleeps');
        fx.push({ t: 'toast', msg: 'You sleep until morning.', big: 1 }, { t: 'sfx', n: 'sleep' });
        // what each camp's auto-breakers freed in the night, in each sleeper's pickup list
        for (const id in run.players) {
          const q = run.players[id]!;
          const n = econOf(run, id).souls - before[id]!;
          if (q.on && n > 0) fx.push({ t: 'souls', x: q.x, y: q.y, n, feed: id });
        }
      } else fx.push({ t: 'toast', msg: all ? 'You cannot sleep while hunters are near.' : 'Everyone must be by a bed to sleep.', p: p.id });
    } else fx.push({ t: 'toast', msg: 'This is where you will wake up.', p: p.id });
  } else if (pc.id === 'planter') {
    if (!mayUse(run, p.id, pc)) {
      fx.push({ t: 'toast', msg: 'Someone else planted this.', p: p.id });
      return;
    }
    const r = planterReady(run, x, y);
    if (r.n > 0) {
      const n = gain(run, p, r.mat, r.n, fx);
      if (n <= 0) return;
      // what did not fit stays growing
      pc.d = run.t - (r.n - n) * 75;
      bump(p.stats, 'harvests', n);
      fx.push({ t: 'gain', x: x + 0.5, y: y + 0.5, m: r.mat, n, p: p.id });
    } else fx.push({ t: 'toast', msg: 'Nothing has grown yet.', p: p.id });
  } else if (def && pc.hp < def.hp) {
    pc.hp = def.hp;
    fx.push({ t: 'sfx', n: 'build', x, y }, { t: 'toast', msg: 'Repaired.', p: p.id });
  }
}

/** souls the Soul Cannon needs for one shot: about twenty minutes of what the feeder's auto-breakers earn */
export function cannonNeed(run: Run, who?: string | null): number {
  return Math.max(1e18, sps(run, who) * B.king.cannonSecs);
}

function applyIntent(run: Run, p: PlayerState, it: Intent, fx: Fx[]): void {
  const ec = econOf(run, p.id);
  switch (it.t) {
    case 'strike': {
      if (strike(run, p, fx)) {
        maxS(p.stats, 'cps', windowCount(run, `cps_${p.id}`, run.t, 1));
        maxS(p.stats, 'strikes10', windowCount(run, `s10_${p.id}`, run.t, 10));
        maxS(p.stats, 'strikes60', windowCount(run, `s60_${p.id}`, run.t, 60));
        const mid = (B.day.nightFrom + B.day.nightTo) / 2;
        if (Math.abs(clock(run.t, run.dayOff) - mid) * B.day.len < 0.75) bump(p.stats, 'midnight');
        p.sw = 0.14;
      }
      break;
    }
    case 'dodge': startRoll(p, it.x, it.y); break;
    case 'skill': skill(run, p, fx); break;
    case 'potion': {
      if (p.dead > 0 || p.pcd > 0) break;
      for (let t = 5; t >= 0; t--) {
        if ((p.mats[`potion${t}`] ?? 0) < 1) continue;
        const st = playerStats(run, p);
        if (p.hp >= st.maxHp) break;
        p.mats[`potion${t}`]!--;
        const m = modsOf(run, ec);
        p.hp = Math.min(st.maxHp, p.hp + Math.max(45 * Math.pow(2.3, t), st.maxHp * 0.3) * m.potion);
        p.pcd = B.player.potionCd / Math.sqrt(m.potion);
        bump(p.stats, 'potions');
        fx.push({ t: 'sfx', n: 'drink', x: p.x, y: p.y }, { t: 'text', x: p.x, y: p.y - 1.2, s: 'Gulp', c: '#ff9ab0' });
        break;
      }
      break;
    }
    case 'eat': {
      if ((p.mats[it.id] ?? 0) < 1) break;
      const food = it.id.startsWith('food');
      if (!food && !it.id.startsWith('elixir')) break;
      p.mats[it.id]!--;
      p.food = p.food.filter((f) => (food ? !f[0].startsWith('food') : f[0] !== it.id));
      p.food.push([it.id, food ? 600 : 300]);
      bump(p.stats, food ? 'meals' : 'elixirs');
      fx.push({ t: 'sfx', n: 'drink', x: p.x, y: p.y });
      break;
    }
    case 'gen': buyGen(run, it.id, it.n, p.id) && fx.push({ t: 'sfx', n: 'buy' }); break;
    case 'up': (it.id[0] === '@' ? buyPath(run, it.id.slice(1), p.id) : buyUpgrade(run, it.id, p.id)) && fx.push({ t: 'sfx', n: 'upgrade' }); break;
    case 'guild': {
      const r = guildIntent(run, p, it.op, it.id);
      if (r.msg) fx.push({ t: 'toast', msg: r.msg, p: p.id });
      if (r.to && r.toMsg) fx.push({ t: 'toast', msg: r.toMsg, p: r.to, big: 1 });
      break;
    }
    case 'pact': choosePact(run, it.id, p.id) && fx.push({ t: 'sfx', n: 'pact' }, { t: 'toast', msg: 'The pact is sworn.', big: 1 }); break;
    case 'craft': craft(run, p, it.id, it.n ?? 1, fx); break;
    case 'equip': equip(p, it.uid) && fx.push({ t: 'sfx', n: 'equip' }); break;
    case 'unequip': unequip(run, p, it.slot); break;
    case 'salvage': salvage(run, p, it.uid) && fx.push({ t: 'sfx', n: 'salvage' }); break;
    case 'salvageAll': salvageAll(run, p, it.q) && fx.push({ t: 'sfx', n: 'salvage' }); break;
    case 'lock': {
      const item = p.bag.find((b) => b.uid === it.uid);
      if (item) {
        if (item.k) delete item.k;
        else item.k = 1;
      }
      break;
    }
    case 'temper': temper(run, p, it.uid, fx); break;
    case 'reroll': reroll(run, p, it.uid, fx); break;
    case 'build': build(run, p, it.id, it.x, it.y, fx); break;
    case 'remove': removePiece(run, p, it.x, it.y, fx); break;
    case 'use': useTile(run, p, it.x, it.y, fx); break;
    case 'look': setLook(run, p, it.code, it.name, fx); break;
    case 'chart': chartTable(run, p, it.x, it.y, it.fog, fx); break;
    case 'poi': usePoi(run, p, it.key, fx); break;
    case 'tp': {
      const tx = Math.floor(it.x);
      const ty = Math.floor(it.y);
      const teles = pieceIndex(run.world).teles;
      if (!teles.some(([x, y]) => dist(p.x, p.y, x + 0.5, y + 0.5) < 2.2) || !teles.some(([x, y]) => x === tx && y === ty)) break;
      fx.push({ t: 'boom', x: p.x, y: p.y, r: 1.5, c: '90,220,255' });
      p.x = tx + 0.5;
      p.y = ty + 0.5;
      p.inv = Math.max(p.inv, 1);
      bump(p.stats, 'teleports');
      fx.push({ t: 'boom', x: p.x, y: p.y, r: 1.5, c: '90,220,255' }, { t: 'sfx', n: 'warp' });
      break;
    }
    case 'cannon': {
      const pc = run.world.pieces[key(Math.floor(it.x), Math.floor(it.y))];
      if (!pc || pc.id !== 'cannon' || dist(p.x, p.y, it.x + 0.5, it.y + 0.5) > 4 || !mayUse(run, p.id, pc)) break;
      const need = cannonNeed(run, pc.o ?? HOST);
      const have = typeof pc.d === 'number' ? pc.d : 0;
      const paid = Math.min(ec.souls, need - have);
      if (!(paid > 0)) break;
      ec.souls -= paid;
      pc.d = have + paid;
      fx.push({ t: 'sfx', n: 'buy' });
      if ((pc.d as number) >= need * 0.999) {
        const king = run.enemies.find((e) => e.k === 'king' && e.hp > 0);
        if (!king || !kingMortal(run)) {
          fx.push({ t: 'toast', msg: kingMortal(run) ? 'The cannon is ready. It waits for Mister Hush.' : 'The cannon is ready, but the Soulstone still shields him.', p: p.id });
          break;
        }
        pc.d = 0;
        run.flags.cannonShot = (run.flags.cannonShot ?? 0) + 1;
        bump(p.stats, 'cannonShots');
        fx.push({ t: 'boom', x: king.x, y: king.y, r: 7, c: '255,120,255' }, { t: 'sfx', n: 'cannon' }, { t: 'toast', msg: 'The Soul Cannon fires!', big: 1 });
        damageEnemy(run, king, king.mhp * B.king.cannon, p, fx, true);
      }
      break;
    }
    case 'ritual': {
      if (run.ritual > 0 || run.king !== 1 || !kingMortal(run) || Object.keys(run.shrines).length < 6) {
        fx.push({ t: 'toast', msg: 'The rite needs all six shrines lit, the Soulstone clean, and Mister Hush before you.', p: p.id });
        break;
      }
      if (!stoneList(run).some((st) => dist(p.x, p.y, st.x, st.y) <= 6)) break;
      run.ritual = B.king.ritual;
      fx.push({ t: 'toast', msg: 'The banishing has begun. Hold the stone!', big: 1 }, { t: 'sfx', n: 'shrine' });
      break;
    }
    case 'respawn': break;
    case 'hand': {
      const i = Math.floor(it.i);
      if (i >= 0 && i < BAR) p.hand = i;
      break;
    }
    case 'bar': barPut(run, p, it.i, { uid: it.uid }, fx) && fx.push({ t: 'sfx', n: 'equip' }); break;
    case 'store': storeIn(run, p, it.x, it.y, it, fx); break;
    case 'take': takeOut(run, p, it.x, it.y, it, fx); break;
    case 'debug': {
      if (!run.flags.debug) break;
      const n = it.n ?? 0;
      if (it.k === 'souls') addSouls(run, n, false, undefined, p.id);
      else if (it.k === 'stone') addSouls(run, n, true, fx, p.id);
      else if (it.k === 'mats') for (const id of Object.keys(p.mats).concat(['stone', 'shard', ...[0, 1, 2, 3, 4, 5].flatMap((t) => [`wood${t}`, `ore${t}`, `bar${t}`, `herb${t}`, `dropA${t}`, `dropB${t}`, `potion${t}`, `food${t}`, `relic${t}`]), 'bar6'])) {
        // debug: straight into the backpack, whatever its size
        p.mats[id] = (p.mats[id] ?? 0) + n;
        ec.held = { ...(ec.held ?? {}), [id]: 1 };
      }
      else if (it.k === 'hunt') run.hunt = n;
      else if (it.k === 'time') run.dayOff += n;
      else if (it.k === 'god') run.flags.god = n;
      else if (it.k === 'tools') {
        ec.axe = ec.pick = n;
        giveTools(run, p, n, n);
      }
      else if (it.k === 'bosses') for (let i = 0; i < n && i < 6; i++) run.bosses[BIOMES[i]!.boss] = 1;
      else if (it.k === 'shrines') for (let i = 0; i < n && i < 6; i++) run.shrines[BIOMES[i]!.id] = 1;
      else if (it.k === 'kill') {
        for (const e of run.enemies) if (!ENEMY[e.k]!.npc && dist(e.x, e.y, p.x, p.y) < 40) damageEnemy(run, e, e.mhp * 2, p, fx);
      }
      else if (it.k === 'spawn') spawnEnemy(run, Object.keys(ENEMY)[n] ?? 'slime', p.x + 4, p.y, biomeAt(run.world.seed, Math.floor(p.x), Math.floor(p.y)) % 6);
      else if (it.k === 'tp') {
        p.x = C + n;
        p.y = C;
      } else if (it.k === 'gear') {
        for (const b of BASES.filter((x) => x.tier === Math.min(7, n))) p.bag.push(rollItem(run, b.id, 60, 2, p.id));
      }
      break;
    }
  }
}

// ------------------------------------------------------------------ the step

export function step(run: Run, inputs: Record<string, Input>, intents: [string, Intent][], dt: number): Fx[] {
  const fx: Fx[] = [];
  R = new Rng(run.rng.sim ?? hash32((run.seed ^ hashStr('sim')) >>> 0));
  // older saves: hand bars, backpacks, and their stores moved into chests (once)
  ensurePack(run);
  // nothing grows under what is built, or inside a room
  sealNodes(run.world);
  // the income prices are measured against drifts toward each camp's souls a second
  tickIncome(run, dt);
  run.t += dt;
  const m = modsOf(run);
  rescaleParty(run);
  if (run.king === 0 && !run.won) {
    const hrs = B.hunt.hours[Math.min(run.universe - 1, B.hunt.hours.length - 1)]!;
    run.hunt = Math.min(1, run.hunt + (dt * partyScale(run).hunt) / (hrs * 3600 * m.hunt));
  }
  tickEconomy(run, dt, fx);
  if (run.t <= 600) run.stats.earned10 = run.earned;
  if (run.t <= 3600) run.stats.earned60 = run.earned;
  // remember every material each camp has held (recipes and pieces show once theirs were)
  for (const ec of liveEcons(run)) heldOf(ec);
  for (const id in run.players) {
    const q = run.players[id]!;
    if (!q.on) continue;
    const h = heldOf(econOf(run, id));
    for (const m in q.mats) if ((q.mats[m] ?? 0) > 0) h[m] = 1;
  }
  for (const [pid, it] of intents) {
    const p = run.players[pid];
    // a newcomer still making their character may only finish it
    if (p && (p.on || (p.wait && it.t === 'look'))) applyIntent(run, p, it, fx);
  }
  for (const id in run.players) stepPlayer(run, run.players[id]!, inputs[id] ?? IDLE, dt, fx, m);
  trackPace(run, dt);
  if (run.t >= (run.flags.dir ?? 0)) {
    run.flags.dir = run.t + 0.5;
    director(run, fx);
  }
  for (const e of run.enemies) if (e.hp > 0) stepEnemy(run, e, dt, fx);
  // whatever pushed, charged or was walled in: nothing hostile stays inside a closed room with the players
  if (rooms(run.world).count > 0)
    for (const e of run.enemies)
      if (e.hp > 0 && indoors(run.world, e.x, e.y)) [e.x, e.y] = outsideSpot(run.world, e.x, e.y, run.t, !!ENEMY[e.k]!.fly);
  // keep a crowd from standing on one spot
  const es = run.enemies;
  for (let i = 0; i < es.length; i++) {
    const a = es[i]!;
    if (a.hp <= 0 || a.s !== 1) continue;
    for (let j = i + 1; j < es.length; j++) {
      const b = es[j]!;
      if (b.hp <= 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.36 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2);
      const push = ((0.6 - d) / d) * 0.25;
      const fa = !!ENEMY[a.k]!.fly;
      const fb = !!ENEMY[b.k]!.fly;
      if (!blocked(run.world, Math.floor(a.x - dx * push), Math.floor(a.y - dy * push), run.t, true, fa)) {
        a.x -= dx * push;
        a.y -= dy * push;
      }
      if (!ENEMY[b.k]!.boss && !blocked(run.world, Math.floor(b.x + dx * push), Math.floor(b.y + dy * push), run.t, true, fb)) {
        b.x += dx * push;
        b.y += dy * push;
      }
    }
  }
  stepShots(run, dt, fx);
  if (run.enemies.some((e) => e.hp <= 0)) run.enemies = run.enemies.filter((e) => e.hp > 0);
  if (run.ritual > 0 && run.king === 1) {
    let held = false;
    for (const id in run.players) {
      const p = run.players[id]!;
      if (p.on && p.dead <= 0 && stoneList(run).some((st) => dist(p.x, p.y, st.x, st.y) < 12)) held = true;
    }
    if (held) run.ritual -= dt;
    else if (run.ritual < B.king.ritual - 1) {
      run.ritual = B.king.ritual;
      fx.push({ t: 'toast', msg: 'Nobody held the stone. The rite begins again.', big: 1 });
    }
    if (run.ritual <= 0) {
      run.ritual = 0;
      run.king = 2;
      run.won = 'banish';
      for (const e of run.enemies) if (e.k === 'king' || e.k === 'kingshade') e.hp = 0;
      run.enemies = run.enemies.filter((e) => e.hp > 0);
      fx.push({ t: 'cut', id: 'win_banish' }, { t: 'sfx', n: 'win' });
    }
  }
  run.rng.sim = R.state();
  return fx;
}

const IDLE: Input = { mx: 0, my: 0, ax: 0, ay: 0, atk: false, sprint: false };

/** what the player can interact with from where they stand: the nearest thing within reach */
export interface Target {
  kind: 'poi' | 'tile' | 'tele' | 'stone' | 'cannon' | 'npc';
  label: string;
  x: number;
  y: number;
  key?: string;
}
export function interactTarget(run: Run, p: PlayerState): Target | null {
  const px = Math.floor(p.x);
  const py = Math.floor(p.y);
  let best: Target | null = null;
  let bd = 2.4;
  const offer = (t: Target): void => {
    const d = dist(p.x, p.y, t.x + 0.5, t.y + 0.5);
    if (d < bd) {
      bd = d;
      best = t;
    }
  };
  for (let y = py - 2; y <= py + 2; y++)
    for (let x = px - 2; x <= px + 2; x++) {
      const pc = run.world.pieces[key(x, y)];
      if (pc) {
        const def = PIECE[pc.id];
        if (pc.id === 'bed') offer({ kind: 'tile', label: isNight(run.t, run.dayOff) ? 'Sleep' : 'Claim bed', x, y });
        else if (pc.id === 'planter') offer({ kind: 'tile', label: `Harvest (${planterReady(run, x, y).n})`, x, y });
        else if (pc.id === 'tele') offer({ kind: 'tele', label: 'Travel', x, y });
        else if (pc.id === 'cannon') offer({ kind: 'cannon', label: 'Feed the Soul Cannon', x, y });
        else if (pc.id === 'rift') offer({ kind: 'tile', label: 'Rift Gate', x, y, key: 'rift' });
        else if (def?.mirror) offer({ kind: 'tile', label: 'Change your look', x, y, key: 'mirror' });
        else if (def?.chart) {
          if (mayUse(run, p.id, pc)) offer({ kind: 'tile', label: 'Share maps', x, y, key: 'chart' });
        }
        else if (def?.store !== undefined) {
          if (mayUse(run, p.id, pc)) offer({ kind: 'tile', label: 'Open chest', x, y, key: 'store' });
        } else if (def?.station) offer({ kind: 'tile', label: def.name, x, y, key: 'station' });
        else if (def && pc.hp < def.hp) offer({ kind: 'tile', label: 'Repair', x, y });
        continue;
      }
      const o = objAt(run.world, x, y, run.t);
      if (o !== O.chest && o !== O.note && o !== O.spirit && o !== O.shrine && o !== O.omen && o !== O.altar) continue;
      const poi = poisNear(run.world.seed, x, y, 12).sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y))[0];
      if (!poi) continue;
      const what = o === O.chest ? 'chest' : o === O.note ? 'note' : o === O.spirit ? 'spirit' : o === O.omen ? 'omen' : o === O.altar ? 'altar' : 'shrine';
      const k = `${poi.key}#${what}`;
      if (what !== 'note' && run.world.used[k]) continue;
      if (what === 'shrine' && run.shrines[BIOMES[Math.min(5, poi.b)]!.id]) continue;
      if (what === 'omen' && lairKnown(run, p.id, Math.min(5, poi.b))) continue;
      if (what === 'altar' && (poi.t !== 'lair' || run.enemies.some((e) => e.k === BIOMES[Math.min(5, poi.b)]!.boss && e.hp > 0))) continue;
      offer({ kind: 'poi', label: what === 'chest' ? 'Open chest' : what === 'note' ? 'Read' : what === 'spirit' ? 'Light the way home' : what === 'omen' ? 'Touch the Omen Stone' : what === 'altar' ? altarLabel(run, Math.min(5, poi.b)) : 'Offer a relic', x, y, key: k });
    }
  for (const e of run.enemies) {
    if (e.k !== 'villager') continue;
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < bd) {
      bd = d;
      best = { kind: 'npc', label: 'Talk', x: Math.floor(e.x), y: Math.floor(e.y), key: String(e.id) };
    }
  }
  return best;
}

/** time passing while nobody is looking (the tab is in the background): souls keep coming and the hunt goes on,
 *  but creatures stand still. */
export function idleStep(run: Run, dt: number): void {
  run.t += dt;
  const m = modsOf(run);
  if (run.king === 0 && !run.won) {
    const hrs = B.hunt.hours[Math.min(run.universe - 1, B.hunt.hours.length - 1)]!;
    // he never arrives while you are away: the hunt stops just short
    run.hunt = Math.min(Math.max(run.hunt, 0.995), run.hunt + (dt * partyScale(run).hunt) / (hrs * 3600 * m.hunt));
  }
  tickEconomy(run, dt, []);
  if (run.t <= 600) run.stats.earned10 = run.earned;
  if (run.t <= 3600) run.stats.earned60 = run.earned;
}

/** has this land's boss been woken before (or beaten, in a save from before this was kept)? */
const bossWoken = (run: Run, b: number): boolean => run.flags[`woke_${b}`] === 1 || !!run.bosses[BIOMES[b]!.boss];

/** seconds until a land's boss can be woken again (0: now) */
export function bossWait(run: Run, b: number): number {
  const last = run.flags[`boss_${b}`];
  return last === undefined ? 0 : Math.max(0, B.mini.respawn - (run.t - last));
}

/** what the altar offers: the first waking takes sigils, later ones are free once the boss has had a day */
function altarLabel(run: Run, b: number): string {
  const name = ENEMY[BIOMES[b]!.boss]!.name;
  if (!bossWoken(run, b)) return `Summon ${name} (${B.mini.summon} ${matName(`sigil${b}`)})`;
  const wait = bossWait(run, b);
  return wait > 0 ? `${name} returns in ${Math.ceil(wait / 60)} min` : `Summon ${name} (free)`;
}
