// One game in progress: alone, hosting friends, or visiting a friend's world. The host (or solo player) runs the
// rules at 60 steps a second; guests move themselves, send what they want to do, and mirror what the host sends:
// a small "dyn" picture 12 times a second (where everything is) and a whole copy of the rest once a second.
import { B } from '../data/balance';
import { asLook, lookCode } from '../data/looks';
import { addPlayer } from '../core/ascend';
import { campOf } from '../core/camp';
import { playerStats } from '../core/mods';
import { idleStep, movePlayer, startRoll, step } from '../core/sim';
import type { Enemy, Fx, Input, Intent, Look, PlayerState, Run, Shot } from '../core/types';
import { NO_INPUT } from '../core/types';
import { key } from '../core/world';
import type { Link } from '../net/room';

const DT = 1 / 60;

/** id, x, y, ax, ay, hp, st, dead, inv, roll, sw, mv, cd, scd, pcd, look (lookCode; a preset number from older hosts), then, in an own-camps world, the souls in that player's camp (older hosts and the host's own row leave it off: the host's camp travels as Dyn.s) */
type PRow = [string, number, number, number, number, number, number, number, number, number, number, number, number, number, number, string | number, number?, number?];
type ERow = [number, string, number, number, number, number, number, string, number, number, number, number, number, number, number, number, number, number, number];
/** id, x, y, vx, vy, owner, kind, radius, life, then a blast's fuse or how far a shockwave spreads */
type SRow = [number, number, number, number, number, string, string, number, number, number?];
interface Dyn {
  t: 'dyn';
  n: number;
  T: number;
  s: number;
  e: number;
  st: number;
  c: 0 | 1;
  h: number;
  k: 0 | 1 | 2;
  r: number;
  d: number;
  w: string;
  /** who is watching a story scene (the world waits for them) */
  W?: string[];
  P: PRow[];
  E: ERow[];
  S: SRow[];
  fx: Fx[];
}
interface Full {
  t: 'full';
  r: Run;
  world: boolean;
}
/** host -> one guest: you can't come in (why) */
interface Bye {
  t: 'bye';
  why: string;
}
/** host -> guests: the host is crossing into a new universe; a new world follows */
interface Crossing {
  t: 'crossing';
}
type GuestMsg = { t: 'hello'; name: string; look: string | number } | { t: 'scene'; on: 0 | 1 } | { t: 'in'; i: [number, number, number, number, number, number, number, number] } | { t: 'it'; it: Intent };

/** intent fields that must be text; every other field must be a finite number */
const TEXT = new Set(['t', 'id', 'key', 'slot', 'k', 'op', 'code', 'name', 'fog']);
function sane(it: Record<string, unknown>): boolean {
  for (const k in it) if (TEXT.has(k) ? typeof it[k] !== 'string' : !Number.isFinite(it[k])) return false;
  return true;
}

const r2 = (v: number): number => Math.round(v * 100) / 100;

export class Session {
  mode: 'solo' | 'host' | 'guest' = 'solo';
  run: Run;
  me: string;
  link: Link | null = null;
  /** this frame's controls for the local player */
  input: Input = { ...NO_INPUT };
  /** stop the rules (solo only: cutscenes, the pause menu) */
  paused = false;
  /** guest: the host's connection dropped */
  hostAway = false;
  /** guest: the room closed (why) */
  closed = '';
  /** guest: the first full copy has arrived */
  ready = true;
  /** guest: the host is between universes */
  crossing = false;
  onGuestsChanged?: () => void;

  private acc = 0;
  /** host: guests watching a story scene, and since when; the world waits for every one of them */
  private scenes: Record<string, number> = {};
  private hostScene = false;
  /** guest: whether the host knows we are in a scene; and who the world is waiting for */
  private sentScene = false;
  private waitFor: string[] = [];
  private intents: [string, Intent][] = [];
  private inputs: Record<string, Input> = {};
  private inputAt: Record<string, number> = {};
  private dynAt = 0;
  private fullAt = 0;
  private worldAt = 0;
  private sentRev = -1;
  private dynN = 0;
  /** guest: when I last switched hands myself */
  private handAt = -9;
  private fxOut: Fx[] = [];
  private now = 0;
  // guest
  private lastN = -1;
  private sendAt = 0;
  private fxIn: Fx[] = [];
  private eTarget = new Map<number, [number, number]>();
  private pTarget = new Map<string, [number, number]>();

  constructor(run: Run, me: string) {
    this.run = run;
    this.me = me;
  }

  get player(): PlayerState | undefined {
    return this.run.players[this.me];
  }

  // ---------------------------------------------------------------- going online

  /** open this world to friends (the link must already be hosting a room) */
  hostOn(link: Link): void {
    this.mode = 'host';
    this.link = link;
    this.paused = false;
    link.onGuestMsg = (from, msg) => this.fromGuest(from, msg as GuestMsg);
    link.onGuestLeft = (id) => this.setOn(id, false);
    link.onMembers = () => {
      for (const m of link.members) if (m.userId !== link.myId && this.run.players[m.userId]) this.setOn(m.userId, m.online);
      for (const id in this.run.players) if (id !== this.me && !link.members.some((m) => m.userId === id)) this.setOn(id, false);
      this.onGuestsChanged?.();
    };
    link.onClosed = () => this.hostOff();
  }

  hostOff(): void {
    if (this.mode !== 'host') return;
    for (const id in this.run.players) if (id !== this.me) this.run.players[id]!.on = 0;
    this.link?.leave();
    this.mode = 'solo';
    this.onGuestsChanged?.();
  }

  private setOn(id: string, on: boolean): void {
    const p = this.run.players[id];
    // someone still making their character stays out of the world while they are online
    const want = on && !p?.wait ? 1 : 0;
    if (p && p.on !== want) {
      p.on = want;
      if (!on) {
        delete this.inputs[id];
        delete this.scenes[id];
      }
      this.onGuestsChanged?.();
    }
  }

  /** visit a friend's world (the link must already have joined their room) */
  static guest(link: Link, me: string, name: string, look: Look): Session {
    const blank = { players: {}, enemies: [], shots: [], world: { seed: 0, gone: {}, nhp: {}, floors: {}, pieces: {}, used: {}, rev: 0 }, t: 0 } as unknown as Run;
    const s = new Session(blank, me);
    s.mode = 'guest';
    s.link = link;
    s.ready = false;
    link.onHostMsg = (m) => s.fromHost(m as Dyn | Full | Crossing);
    link.onSignal = (_from, m) => s.fromHost(m as Dyn | Full | Bye);
    link.onHostAway = (away) => (s.hostAway = away);
    link.onClosed = (why) => (s.closed = why || 'The host closed the game.');
    link.sendHost({ t: 'hello', name, look: lookCode(look) } satisfies GuestMsg);
    return s;
  }

  leave(): void {
    if (this.mode === 'host') this.hostOff();
    else if (this.mode === 'guest') this.link?.leave();
  }

  // ---------------------------------------------------------------- what the player asks for

  intent(it: Intent): void {
    if (this.mode === 'guest') {
      // nothing is sent before the world arrives (the host would apply it to a body we can't see yet)
      if (!this.ready) return;
      const p = this.player;
      if (it.t === 'dodge' && p) startRoll(p, it.x, it.y);
      // switching hands shows at once (the host agrees a moment later)
      if (it.t === 'hand' && p && it.i >= 0 && it.i < 8) {
        p.hand = Math.floor(it.i);
        this.handAt = this.now;
      }
      this.link?.sendHost({ t: 'it', it } satisfies GuestMsg);
    } else this.intents.push([this.me, it]);
  }

  // ---------------------------------------------------------------- every frame

  /** this player started or finished a story scene: in co-op the world waits until everyone has finished theirs */
  setScene(on: boolean): void {
    if (this.mode === 'guest') {
      if (on === this.sentScene) return;
      this.sentScene = on;
      this.link?.sendHost({ t: 'scene', on: on ? 1 : 0 } satisfies GuestMsg);
    } else this.hostScene = on;
  }

  /** the names of everyone the world is waiting for (a scene that runs too long stops holding it up) */
  waiting(): string[] {
    if (this.mode === 'guest') return this.waitFor;
    if (this.mode !== 'host') return [];
    const out: string[] = [];
    if (this.hostScene) out.push(this.run.players[this.me]?.name ?? 'The host');
    for (const id in this.scenes) {
      const p = this.run.players[id];
      // gone, silent for a few seconds (left without a word), or watching far too long
      if (!p?.on || this.now - (this.inputAt[id] ?? 0) > 3 || this.now - this.scenes[id]! > B.net.sceneMax) delete this.scenes[id];
      else out.push(p.name);
    }
    return out;
  }

  /** move the game on by real seconds; returns what happened (for sound, sparks and pop-ups) */
  advance(real: number, hidden = false): Fx[] {
    this.now += real;
    if (this.mode === 'guest') return this.guestFrame(Math.min(real, 0.1));
    const out: Fx[] = [];
    if (this.paused && this.mode === 'solo') return out;
    if (this.mode === 'host' && this.waiting().length) {
      // everyone waits for whoever is still watching; their screens keep getting the (still) world
      this.acc = 0;
      this.hostSend(out);
      return out;
    }
    // a gap longer than about a minute means the computer slept: that time is not played
    let t = Math.min(real, 65);
    if (hidden && this.mode === 'solo') {
      idleStep(this.run, t);
      this.intents.length = 0;
      return out;
    }
    this.acc += t;
    let n = 0;
    const max = this.mode === 'host' ? 90 : 6;
    this.inputs[this.me] = this.input;
    for (const id in this.inputAt) if (this.now - this.inputAt[id]! > 2) delete this.inputs[id];
    while (this.acc >= DT && n < max) {
      this.acc -= DT;
      n++;
      // taken off the queue first: an action that makes the rules throw is dropped, not retried every frame
      const fx = step(this.run, this.inputs, this.intents.splice(0), DT);
      for (const f of fx) out.push(f);
    }
    if (this.acc >= DT) {
      // fell behind (a long frame, a background tab): the rest passes quietly
      t = this.acc;
      this.acc = 0;
      if (t > 0.5) idleStep(this.run, t);
    }
    if (this.mode === 'host') this.hostSend(out);
    return out;
  }

  // ---------------------------------------------------------------- host side

  private fromGuest(from: string, msg: GuestMsg): void {
    if (!msg || typeof msg !== 'object' || !this.link) return;
    if (msg.t === 'hello') {
      const count = Object.values(this.run.players).filter((p) => p.on || p.wait).length;
      if (!this.run.players[from] && count >= B.net.maxPlayers) {
        this.link.sendTo(from, { t: 'bye', why: 'That world is full.' } satisfies Bye);
        return;
      }
      // someone new to this world makes their character before they step into it (src/ui/maker.ts). A copy of the game
      // from before the maker says hello with a preset number and has no maker: it steps straight in.
      const fresh = !this.run.players[from];
      const np = addPlayer(this.run, from, String(msg.name ?? 'Friend').slice(0, 16) || 'Friend', asLook(msg.look));
      if (fresh && typeof msg.look === 'string') {
        np.wait = 1;
        np.on = 0;
      }
      this.link.sendTo(from, this.full(true));
      this.onGuestsChanged?.();
      return;
    }
    const p = this.run.players[from];
    const finishing = !!p?.wait && msg.t === 'it' && (msg.it as { t?: unknown } | undefined)?.t === 'look';
    if (!p || (!p.on && !finishing)) return;
    if (msg.t === 'scene') {
      if (msg.on) this.scenes[from] ??= this.now;
      else delete this.scenes[from];
      return;
    }
    if (msg.t === 'in' && Array.isArray(msg.i)) {
      const i = Array.from({ length: 8 }, (_, k) => (Number.isFinite(msg.i[k]) ? Number(msg.i[k]) : 0));
      const cl = (v: number): number => Math.max(-1, Math.min(1, v));
      this.inputs[from] = { mx: cl(i[0]!), my: cl(i[1]!), ax: cl(i[2]!), ay: cl(i[3]!), atk: !!i[4], sprint: !!i[5], px: i[6]!, py: i[7]! };
      this.inputAt[from] = this.now;
    } else if (msg.t === 'it' && msg.it && typeof msg.it === 'object' && typeof msg.it.t === 'string') {
      if (msg.it.t === 'debug' || !sane(msg.it as unknown as Record<string, unknown>)) return;
      this.intents.push([from, msg.it]);
    }
  }

  private full(world: boolean): Full {
    const run = this.run;
    return { t: 'full', world, r: { ...run, enemies: [], shots: [], rng: {}, world: world ? run.world : ({ seed: run.world.seed, rev: run.world.rev, used: run.world.used } as Run['world']) } };
  }

  private hostSend(fx: Fx[]): void {
    const link = this.link;
    if (!link) return;
    for (const f of fx) if (f.t !== 'swing' || this.fxOut.length < 40) this.fxOut.push(f);
    if (link.members.length < 2) {
      this.fxOut.length = 0;
      return;
    }
    const run = this.run;
    if (this.now - this.dynAt >= 1 / B.net.hz) {
      this.dynAt = this.now;
      const P: PRow[] = [];
      for (const id in run.players) {
        const p = run.players[id]!;
        if (!p.on) continue;
        const row: PRow = [id, r2(p.x), r2(p.y), r2(p.ax), r2(p.ay), Math.round(p.hp), Math.round(p.st), r2(p.dead), r2(p.inv), r2(p.roll), r2(p.sw), p.mv, r2(p.cd), r2(p.scd), r2(p.pcd), lookCode(p.look), p.hand ?? 0];
        const camp = campOf(run, id);
        if (camp) row.push(camp.souls);
        P.push(row);
      }
      const E: ERow[] = run.enemies.map((e) => [e.id, e.k, r2(e.x), r2(e.y), Math.round(e.hp), Math.round(e.mhp), e.lvl, e.el, e.s, r2(e.t), r2(e.w), e.a, r2(e.tx), r2(e.ty), e.f, r2(e.hf), r2(e.stun), e.boss, e.raid]);
      const S: SRow[] = run.shots.map((s) => { const row: SRow = [s.id, r2(s.x), r2(s.y), r2(s.vx), r2(s.vy), s.o, s.k, r2(s.r), r2(s.life)]; if (s.fuse !== undefined) row.push(s.fuse); return row; });
      const d: Dyn = { t: 'dyn', n: ++this.dynN, T: run.t, s: run.souls, e: run.earned, st: run.stone, c: run.clean, h: run.hunt, k: run.king, r: run.ritual, d: run.dayOff, w: run.won, W: this.waiting(), P, E, S, fx: this.fxOut };
      link.sendAll(d);
      this.fxOut = [];
    }
    const worldChanged = run.world.rev !== this.sentRev;
    if ((worldChanged && this.now - this.worldAt > 0.4) || this.now - this.worldAt > 30) {
      this.worldAt = this.fullAt = this.now;
      this.sentRev = run.world.rev;
      link.sendAll(this.full(true));
    } else if (this.now - this.fullAt >= 1) {
      this.fullAt = this.now;
      link.sendAll(this.full(false));
    }
  }

  // ---------------------------------------------------------------- guest side

  private fromHost(m: Dyn | Full | Bye | Crossing): void {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'bye') {
      this.closed = String(m.why || 'The host could not let you in.');
      return;
    }
    if (m.t === 'crossing') {
      this.crossing = true;
      return;
    }
    if (m.t === 'full') {
      const old = this.run;
      const mine = old.players[this.me];
      const run = m.r;
      // a new universe (the host fled and brought us along): wait for its world, and keep nothing of the old one
      const fresh = run.seed !== old.seed;
      if (fresh && !m.world) return;
      if (fresh) {
        this.lastN = -1;
        this.eTarget.clear();
        this.pTarget.clear();
        this.crossing = false;
      }
      run.enemies = fresh ? [] : (old.enemies ?? []);
      run.shots = fresh ? [] : (old.shots ?? []);
      if (!m.world) {
        const used = run.world.used;
        run.world = old.world;
        if (used) run.world.used = used;
        if (!this.ready) return; // the first copy must carry the world
      }
      const now = run.players[this.me];
      if (now && mine && this.ready && run.seed === old.seed) this.keepMine(now, mine);
      this.run = run;
      if (m.world) this.ready = true;
      return;
    }
    if (m.t !== 'dyn' || !this.ready || m.n <= this.lastN) return;
    this.lastN = m.n;
    this.waitFor = Array.isArray(m.W) ? m.W.map(String).slice(0, 4) : [];
    const run = this.run;
    run.t = m.T;
    run.souls = m.s;
    run.earned = m.e;
    run.stone = m.st;
    run.clean = m.c;
    run.hunt = m.h;
    run.king = m.k;
    run.ritual = m.r;
    run.dayOff = m.d;
    run.won = m.w;
    for (const row of m.P) {
      const p = run.players[row[0]];
      if (!p) continue;
      p.on = 1;
      p.hp = row[5];
      p.dead = row[7];
      p.inv = row[8];
      p.cd = row[12];
      p.scd = row[13];
      p.pcd = row[14];
      if (row[15] !== lookCode(p.look)) p.look = asLook(row[15]);
      const camp = campOf(run, row[0]);
      if (camp && Number.isFinite(row[17])) camp.souls = row[17]!;
      // which hand-bar slot each player holds (my own switch shows at once, so a picture older than it is ignored)
      if (Number.isFinite(row[16]) && (row[0] !== this.me || this.now - this.handAt > 0.5)) p.hand = row[16]!;
      if (row[0] === this.me) {
        // my own steps are mine; the host only moves me when it must (waystones, waking up)
        if (Math.hypot(row[1] - p.x, row[2] - p.y) > 4 || p.dead > 0) {
          p.x = row[1];
          p.y = row[2];
        }
        if (Math.abs(row[6] - p.st) > 25) p.st = row[6];
        p.sw = Math.max(p.sw, row[10]);
        continue;
      }
      if (Math.hypot(row[1] - p.x, row[2] - p.y) > 6) {
        p.x = row[1];
        p.y = row[2];
      }
      this.pTarget.set(row[0], [row[1], row[2]]);
      p.ax = row[3];
      p.ay = row[4];
      p.st = row[6];
      p.roll = row[9];
      p.sw = row[10];
      p.mv = row[11];
    }
    const seen = new Set<string>(m.P.map((r) => r[0]));
    for (const id in run.players) if (!seen.has(id)) run.players[id]!.on = 0;
    const olds = new Map<number, Enemy>();
    for (const e of run.enemies) olds.set(e.id, e);
    const es: Enemy[] = [];
    this.eTarget.clear();
    for (const r of m.E) {
      const o = olds.get(r[0]);
      const far = !o || Math.hypot(o.x - r[2], o.y - r[3]) > 3;
      es.push({
        id: r[0], k: r[1], x: far ? r[2] : o.x, y: far ? r[3] : o.y, hp: r[4], mhp: r[5], lvl: r[6], el: r[7], s: r[8], t: r[9], w: r[10], a: r[11], tx: r[12], ty: r[13], hx: 0, hy: 0, c: [], f: r[14], hf: r[15], stun: r[16],
        slow: 0, boss: r[17] as 0 | 1, raid: r[18] as 0 | 1, stuck: 0, wa: 0, b0: 0,
      });
      this.eTarget.set(r[0], [r[2], r[3]]);
    }
    run.enemies = es;
    run.shots = m.S.map((s): Shot => ({ id: s[0], x: s[1], y: s[2], vx: s[3], vy: s[4], dmg: 0, o: s[5], life: s[8], r: s[7], k: s[6], pierce: 0, crit: 0, h: [], ...(Number.isFinite(s[9]) ? { fuse: s[9] } : {}) }));
    for (const f of m.fx) {
      if (f.t === 'node' && f.broke && f.k !== 'piece') run.world.gone[key(Math.floor(f.x), Math.floor(f.y))] = run.t;
      this.fxIn.push(f);
    }
  }

  private keepMine(now: PlayerState, mine: PlayerState): void {
    if (Math.hypot(now.x - mine.x, now.y - mine.y) < 4 && now.dead <= 0) {
      now.x = mine.x;
      now.y = mine.y;
    }
    now.ax = mine.ax;
    now.ay = mine.ay;
    now.roll = mine.roll;
    now.rx = mine.rx;
    now.ry = mine.ry;
    now.mv = mine.mv;
    now.st = mine.st;
    now.sw = mine.sw;
    if (mine.hand !== undefined && this.now - this.handAt <= 0.5) now.hand = mine.hand;
  }

  private guestFrame(dt: number): Fx[] {
    const run = this.run;
    const out = this.fxIn;
    this.fxIn = [];
    if (!this.ready) return out;
    const p = run.players[this.me];
    if (p && p.dead <= 0) {
      const inp = this.input;
      const al = Math.hypot(inp.ax, inp.ay);
      if (al > 0.01) {
        p.ax = inp.ax / al;
        p.ay = inp.ay / al;
      }
      const st = playerStats(run, p);
      movePlayer(run, p, inp, dt, st);
      if (p.mv < 2 && p.roll <= 0) p.st = Math.min(st.maxSt, p.st + B.player.stRegen * dt);
      p.sw = Math.max(0, p.sw - dt);
    }
    // everything else glides toward where the host last said it was
    const k = Math.min(1, dt * 14);
    for (const e of run.enemies) {
      const t = this.eTarget.get(e.id);
      if (t) {
        e.x += (t[0] - e.x) * k;
        e.y += (t[1] - e.y) * k;
      }
      e.hf = Math.max(0, e.hf - dt);
      if (e.s === 2) e.t -= dt;
    }
    for (const id in run.players) {
      if (id === this.me) continue;
      const q = run.players[id]!;
      const t = this.pTarget.get(id);
      if (t) {
        q.x += (t[0] - q.x) * k;
        q.y += (t[1] - q.y) * k;
      }
    }
    for (const s of run.shots) {
      s.life -= dt;
      // a shockwave grows where it is; everything else flies
      if (s.k === 'wave') s.r += s.vx * dt;
      else {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
    }
    if (this.now - this.sendAt >= 1 / B.net.guestHz && p) {
      this.sendAt = this.now;
      const i = this.input;
      this.link?.sendHost({ t: 'in', i: [r2(i.mx), r2(i.my), r2(i.ax), r2(i.ay), i.atk ? 1 : 0, i.sprint ? 1 : 0, r2(p.x), r2(p.y)] } satisfies GuestMsg);
    }
    return out;
  }
}
