// The whole game on the page: the world canvas, the HUD and menus, sound, saves, and playing with friends.
import { GameAudio, type Mood } from './audio/audio';
import { ACHIEVEMENTS } from './data/achievements';
import { B } from './data/balance';
import { BIOMES } from './data/biomes';
import { PIECE } from './data/pieces';
import { VILLAGER_LINES } from './data/story';
import { absorb, checkAchievements } from './core/achievements';
import { addPlayer, flee, newProfile, recordWin, startUniverse, type FleeHow } from './core/ascend';
import { buildBlock } from './core/build';
import { kingMortal, stoneOf } from './core/camp';
import { FILES, backupBook, bookSec, eraseFile, fileKey, filesMeta, loadBook, loadProfile, saveBook, saveProfile, setActiveFile, slotKey, type Book } from './core/save';
import type { Fx, Intent, Item, Look, PlayerState, Profile, Run } from './core/types';
import { lookCode } from './data/looks';
import { dropDraft } from './ui/maker';
import { C, biomeAt, isNight, key } from './core/world';
import { shareFog } from './ui/fog';
import { Session } from './game/session';
import { Controls, type Press } from './game/input';
import { Api, getToken, type User } from './net/api';
import { Link } from './net/room';
import { CloudSync, type SyncStatus } from './net/sync';
import { Renderer, type BuildGhost } from './render/renderer';
import { CutscenePlayer } from './ui/cutscene';
import { h } from './ui/dom';
import { UI } from './ui/ui';

/** story scenes that play every time; the rest play once per save */
const ALWAYS = new Set(['arrive', 'arriveMortal', 'caught', 'win_slay', 'win_banish', 'win_unmake', 'shatter', 'flee']);

export class App {
  profile: Profile;
  session: Session | null = null;
  controls: Controls;
  renderer: Renderer;
  ui: UI;
  audio = new GameAudio();
  cut: CutscenePlayer;
  sync: CloudSync;
  link = new Link();
  /** build mode: the piece in hand, or removing */
  build: { id: string | null; remove: boolean } | null = null;
  private buildBump = 0;
  newItems = 0;
  lastItem: Item | null = null;
  onFriends: (() => void) | null = null;
  private cv: HTMLCanvasElement;
  private last = performance.now();
  private time = 0;
  private saveAt = 0;
  private achAt = 0;
  private prevStats: Record<string, number> = {};
  private prevFor = '';
  private hidden = false;
  private hiddenAt = 0;
  private gainSfx = 0;
  private ghost: BuildGhost | null = null;
  /** the tile last placed on while the place button is held (walls and floors sweep) */
  private swept = '';
  private vig: HTMLElement;
  private guestLook = new Map<string, [string, Look | number]>();
  /** hosting when we left a universe: friends come along into the next */
  private carryGuests = false;
  /** seconds the mouse has been held on the Soulstone (first held strike comes after a short wait) */
  private holdAt = -0.15;
  private frameDt = 0;
  /** erasing everything: nothing may write the save back while the page reloads */
  private erasing = false;
  /** which of the five save files is in use */
  file = 0;

  constructor(root: HTMLElement) {
    this.file = filesMeta().active;
    this.profile = salted(loadProfile(this.file));
    this.cv = root.appendChild(h('canvas', { id: 'world', 'aria-label': 'The game world' }));
    this.vig = root.appendChild(h('div', { id: 'vig' }));
    this.renderer = new Renderer(this.cv);
    this.controls = new Controls(this.cv);
    this.ui = new UI(this, root);
    this.cut = new CutscenePlayer(root);
    this.cut.onSfx = (n) => this.sfx(n);
    // a scene that waited its turn starts after the last one's callback: check the pause again
    this.cut.onEnd = () => this.onPanel();
    this.sync = new CloudSync({
      getBook: () => this.book(),
      choose: (local, cloud) => this.chooseSave(local, cloud),
      adopt: (b, why) => {
        const wasPlaying = !!this.session && this.session.mode !== 'guest';
        // the saves being replaced are kept as a backup on this device, and the new ones are written here straight away
        const cur = this.book();
        if (bookSec(cur) > 0) backupBook(cur, why);
        if (wasPlaying) this.leaveCoop();
        this.carryGuests = false;
        const settings = this.profile.settings;
        saveBook(b);
        this.file = b.active;
        this.profile = salted(b.files[b.active] ?? newProfile());
        // settings belong to this device
        this.profile.settings = settings;
        if (wasPlaying) {
          this.session = null;
          this.build = null;
          this.ui.open('title');
          this.ui.toast('Your newer save from another device was loaded.', true);
        } else if (this.ui.panel === 'title' || this.ui.panel === 'ascend') this.ui.open('title');
      },
      notify: (s: SyncStatus) => void s,
    });
    this.link.onInvite = (inv) => this.ui.open('invite', inv);
    this.link.onFriends = () => this.onFriends?.();
    this.applySettings();
    addEventListener('resize', () => this.resize());
    this.resize();
    document.addEventListener('visibilitychange', () => this.visibility());
    addEventListener('pagehide', () => {
      this.save();
      this.sync.flush();
    });
    const unlock = (): void => this.audio.unlock();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
    // a background tab gets no animation frames: keep time moving (souls only; see Session.advance)
    setInterval(() => {
      if (document.hidden) this.tick(performance.now());
    }, 1000);
    void this.sync.start().then(() => {
      if (getToken()) void this.link.open().catch(() => {});
    });
    this.ui.open('title');
    requestAnimationFrame((t) => this.loop(t));
  }

  // ------------------------------------------------------------------ what the panels read

  get run(): Run | null {
    // a guest has no world until the host's first copy arrives
    return this.session?.ready ? this.session.run : null;
  }
  get meId(): string {
    return this.session?.me ?? 'me';
  }
  get me(): PlayerState | undefined {
    return this.session?.player;
  }

  intent(it: Intent): void {
    this.session?.intent(it);
  }

  sfx(name: string, x?: number): void {
    const p = this.me;
    const pan = x !== undefined && p ? Math.max(-1, Math.min(1, (x - p.x) / 14)) : 0;
    this.audio.play(name, { pan });
  }

  applySettings(): void {
    const s = this.profile.settings;
    this.audio.setVolumes(s.music, s.sfx);
    document.documentElement.classList.toggle('still', !s.motion);
    this.resize();
    this.save();
  }

  private resize(): void {
    this.renderer.resize(innerWidth, innerHeight, devicePixelRatio || 1, this.profile.settings.zoom);
  }

  save(): void {
    if (this.erasing) return;
    if (this.session?.mode !== 'guest' && this.session) this.profile.run = this.session.run;
    this.profile.updated = Date.now();
    saveProfile(this.profile, this.file);
    this.sync.markDirty();
  }

  /** every save file as it stands now (the one in use straight from memory) */
  private book(): Book {
    if (this.session && this.session.mode !== 'guest') this.profile.run = this.session.run;
    const b = loadBook();
    if (this.profile.updated > 0) b.files[this.file] = this.profile;
    b.active = this.file;
    b.updated = Math.max(b.updated, this.profile.updated);
    return b;
  }

  /** switch to save file n (from the title only); settings stay as they are */
  useFile(n: number): void {
    if (this.session || n < 0 || n >= FILES || n === this.file) return;
    const settings = this.profile.settings;
    this.file = n;
    setActiveFile(n);
    this.profile = salted(loadProfile(n));
    this.profile.settings = settings;
  }

  /** erase save file n for good (from the title only) */
  eraseFile(n: number): void {
    if (this.session) return;
    eraseFile(n);
    if (n === this.file) {
      const settings = this.profile.settings;
      this.profile = salted(newProfile());
      this.profile.settings = settings;
    }
    this.sync.markDirty();
  }

  onPanel(): void {
    const s = this.session;
    if (s && s.mode === 'solo') s.paused = !!this.ui.panel && PAUSES.has(this.ui.panel) || this.cut.playing;
  }

  // ------------------------------------------------------------------ starting and leaving worlds

  newGame(): void {
    const run = startUniverse(this.profile, 'me', 1);
    this.profile.seen = this.profile.seen ?? {};
    this.save();
    this.ui.close();
    this.begin(run);
    this.story('intro');
  }

  /** carry on the saved universe; when signed in, first let the cloud check finish (up to 5 s) so a newer save from
   *  another device isn't overwritten by this one */
  async resume(): Promise<void> {
    if (!this.profile.run) return;
    if (getToken() && !this.sync.settled) await Promise.race([this.sync.ready, new Promise((r) => setTimeout(r, 5000))]);
    if (!this.profile.run || this.session) return;
    this.ui.close();
    this.begin(this.profile.run);
  }

  private begin(run: Run): void {
    const me = run.players.me;
    // friends saved in this world are away until they join again
    for (const id in run.players) if (id !== 'me') run.players[id]!.on = 0;
    this.lastItem = null;
    this.newItems = 0;
    if (me) {
      me.name = this.profile.name;
      me.look = this.profile.look;
      me.on = 1;
    }
    const wasHost = (this.session?.mode === 'host' || this.carryGuests) && !!this.link.code;
    this.carryGuests = false;
    this.session = new Session(run, 'me');
    if (new URLSearchParams(location.search).has('debug')) run.flags.debug = 1;
    this.prevFor = '';
    this.build = null;
    if (wasHost) {
      // friends come along into the new universe
      for (const m of this.link.members) {
        if (m.userId === this.link.myId) continue;
        const [name, look] = this.guestLook.get(m.userId) ?? [m.name, 0];
        addPlayer(run, m.userId, name, look).on = m.online ? 1 : 0;
      }
      this.hostWire();
    }
    this.renderer.camX = me?.x ?? C;
    this.renderer.camY = me?.y ?? C;
  }

  toTitle(): void {
    const s = this.session;
    if (s?.mode === 'guest') {
      s.leave();
      this.link.leave();
    } else {
      this.save();
      if (s?.mode === 'host') this.leaveCoop();
    }
    this.session = null;
    this.build = null;
    this.ui.open('title');
    this.sync.flush();
  }

  /** leave this universe for the next one */
  flee(how: FleeHow | 'win'): void {
    const run = this.run;
    if (!run || this.session?.mode === 'guest') return;
    this.absorbStats();
    if (this.session?.mode === 'host') for (const id in run.players) if (id !== 'me') this.guestLook.set(id, [run.players[id]!.name, run.players[id]!.look]);
    this.profile.run = run;
    const gain = flee(this.profile, 'me', how);
    this.checkAch();
    // the old world is gone: nothing may write it back into the save
    this.carryGuests = this.session?.mode === 'host';
    if (this.carryGuests) this.link.sendAll({ t: 'crossing' });
    this.session = null;
    this.build = null;
    this.save();
    this.sync.flush();
    this.ui.close();
    const go = (): void => this.ui.open('ascend', { gain, how });
    if (how === 'caught') go();
    else this.story('flee', go, true);
  }

  beginUniverse(): void {
    const n = this.profile.universes + 1;
    const run = startUniverse(this.profile, 'me', n);
    this.save();
    this.ui.close();
    this.begin(run);
    this.story(`u${Math.min(6, n)}`);
  }

  eraseAll(): void {
    this.leaveCoop();
    this.erasing = true;
    for (let n = 0; n < FILES; n++) localStorage.removeItem(fileKey(n));
    localStorage.removeItem(`${slotKey()}.files`);
    location.reload();
  }

  private chooseSave(local: { runs: number; updated: number }, cloud: { runs: number; updated: number }): Promise<'local' | 'cloud'> {
    // the save with more play behind it wins; on a tie, the newer one
    if (cloud.runs !== local.runs) return Promise.resolve(cloud.runs > local.runs ? 'cloud' : 'local');
    return Promise.resolve(cloud.updated > local.updated ? 'cloud' : 'local');
  }

  async signedIn(user: User): Promise<void> {
    this.sync.setUser(user);
    if (this.profile.name === 'Wanderer' && user.name) this.profile.name = user.name.slice(0, 16);
    await this.sync.start();
    void this.link.open().catch(() => {});
  }

  async signOut(): Promise<void> {
    if (this.session?.mode === 'guest') this.toTitle();
    this.leaveCoop();
    this.link.close();
    await this.sync.signOut();
  }

  // ------------------------------------------------------------------ friends

  async hostCoop(): Promise<void> {
    if (!this.session) {
      if (this.profile.run) await this.resume();
      else this.newGame();
    }
    const s = this.session!;
    if (s.mode === 'guest') throw new Error('Leave your friend’s world first.');
    await this.link.host();
    this.hostWire();
    this.profile.life.hosted = (this.profile.life.hosted ?? 0) + 1;
  }

  private hostWire(): void {
    const s = this.session!;
    s.hostOn(this.link);
    this.link.onGuestJoined = (_id, name) => {
      this.ui.toast(`${name} has joined your world.`, true);
      this.sfx('freed');
      this.profile.life.friendsHosted = (this.profile.life.friendsHosted ?? 0) + 1;
    };
    s.onGuestsChanged = () => {
      const n = Object.values(s.run.players).filter((p) => p.on).length;
      if (n > (this.profile.life.fullParty ?? 0)) this.profile.life.fullParty = n;
    };
  }

  leaveCoop(): void {
    const s = this.session;
    if (s?.mode === 'host') s.hostOff();
    this.link.leave();
  }

  async joinCoop(code: string): Promise<void> {
    const user = this.sync.user;
    if (!user || !getToken()) throw new Error('Sign in to play with friends.');
    if (this.session?.mode === 'guest') this.session.leave();
    else {
      // our own world is saved, and a room we host (even between universes) is closed first
      if (this.session) this.save();
      this.leaveCoop();
      this.carryGuests = false;
    }
    await this.link.join(code);
    this.link.myId = user.id;
    this.session = Session.guest(this.link, user.id, this.profile.name, this.profile.look);
    this.prevFor = '';
    this.build = null;
    this.lastItem = null;
    this.newItems = 0;
    this.ui.close();
    this.profile.life.joined = (this.profile.life.joined ?? 0) + 1;
  }

  // ------------------------------------------------------------------ building

  toggleBuild(): void {
    if (this.build) this.stopBuild();
    else if (this.me) {
      this.build = { id: null, remove: false };
      if (this.ui.panel) this.ui.close();
    }
  }
  startBuild(id: string): void {
    this.build = { id, remove: false };
    this.buildBump++;
  }
  stopBuild(): void {
    this.build = null;
    this.ghost = null;
  }
  toggleRemove(): void {
    if (!this.build) this.build = { id: null, remove: true };
    else this.build = { id: this.build.remove ? null : this.build.id, remove: !this.build.remove };
    this.buildBump++;
  }
  bumpBuild(): void {
    this.buildBump++;
  }
  buildSig(): string {
    const r = this.run;
    return `${this.build?.id}|${this.build?.remove}|${this.ui.state.buildCat}|${r ? Object.keys(r.bosses).length : 0}|${this.buildBump}`;
  }

  // ------------------------------------------------------------------ story

  /** play a scene (once per save unless it always plays); pauses a solo world while it shows */
  story(id: string, then: () => void = () => {}, force = false): void {
    const seen = this.profile.seen;
    if (!force && !ALWAYS.has(id) && seen['cut_' + id]) {
      then();
      return;
    }
    seen['cut_' + id] = 1;
    this.profile.life.scenes = Object.keys(seen).filter((k) => k.startsWith('cut_')).length;
    // a guest's scenes show the character they made for this world
    this.cut.play(id, this.me?.look ?? this.profile.look, () => {
      this.onPanel();
      then();
    });
    this.onPanel();
  }

  // ------------------------------------------------------------------ the loop

  private loop(t: number): void {
    requestAnimationFrame((n) => this.loop(n));
    if (!document.hidden) this.tick(t);
  }

  private tick(now: number): void {
    const real = Math.max(0, (now - this.last) / 1000);
    this.last = now;
    const dt = Math.min(real, 0.1);
    this.frameDt = dt;
    this.time += dt;
    this.controls.poll(dt);
    const presses = this.controls.take();
    const s = this.session;
    if (this.cut.playing) {
      for (const p of presses) if (p === 'ui:ok' || p === 'dodge' || p === 'back' || p === 'interact' || p === 'place') this.cut.next();
      else if (p === 'menu') this.cut.finish();
      this.controls.takeClick();
    } else this.handlePresses(presses);
    let fx: Fx[] = [];
    if (s) {
      // in co-op the world waits while anyone is watching a story scene
      s.setScene(this.cut.playing);
      this.setInput();
      fx = s.advance(real, document.hidden);
      this.handleFx(fx);
      this.watch();
      this.absorbStats(dt);
    }
    if (document.hidden) return;
    this.cut.frame(dt);
    const run = this.run;
    if (run && s) {
      this.renderer.addFx(fx, this.meId, this.profile.settings);
      const t = this.ui.target;
      this.renderer.draw({ run, me: this.meId, time: this.time, dt, settings: this.profile.settings, ghost: this.ghost, target: t ? { x: t.x, y: t.y } : null });
      this.vig.classList.toggle('dread', run.king === 1 && !run.won);
    } else this.drawIdle(dt);
    this.ui.frame(dt, this.time);
    this.mood();
    this.saveAt += dt;
    if (this.saveAt > 12 && s) {
      this.saveAt = 0;
      this.save();
    }
  }

  /** behind the title screen: drift over a meadow */
  private idleRun: Run | null = null;
  private drawIdle(dt: number): void {
    if (!this.idleRun) {
      this.idleRun = startUniverse({ ...this.profile, heir: [], run: null, totals: { runs: 0, sec: 0 }, updated: 1 } as Profile, 'me', 1, 7331);
      this.idleRun.players.me!.on = 0;
      this.idleRun.t = 200;
    }
    const r = this.idleRun;
    r.t += dt;
    this.renderer.camX = C + Math.sin(this.time * 0.05) * 16;
    this.renderer.camY = C + 6 + Math.cos(this.time * 0.04) * 10;
    this.renderer.draw({ run: r, me: '', time: this.time, dt, settings: this.profile.settings, ghost: null, target: null, paused: true });
  }

  /** the next (or previous) filled hand slot; an empty bar does nothing */
  private cycleHand(dir: 1 | -1): void {
    const p = this.me;
    if (!p?.bar) return;
    for (let k = 1; k <= p.bar.length; k++) {
      const i = (((p.hand + dir * k) % p.bar.length) + p.bar.length) % p.bar.length;
      if (p.bar[i]) {
        this.intent({ t: 'hand', i });
        return;
      }
    }
  }

  private setInput(): void {
    const s = this.session!;
    const p = s.player;
    const c = this.controls;
    const [mx, my] = c.move();
    let ax = p?.ax ?? 1;
    let ay = p?.ay ?? 0;
    if (p) {
      if (c.device === 'pad') {
        if (Math.hypot(c.rx, c.ry) > 0.3) {
          const l = Math.hypot(c.rx, c.ry);
          ax = c.rx / l;
          ay = c.ry / l;
        } else if (this.profile.settings.assist && s.run) {
          let best = 7;
          for (const e of s.run.enemies) {
            if (e.k === 'villager' || e.hp <= 0) continue;
            const d = Math.hypot(e.x - p.x, e.y - p.y);
            if (d < best) {
              best = d;
              ax = (e.x - p.x) / (d || 1);
              ay = (e.y - p.y) / (d || 1);
            }
          }
          if (best === 7 && Math.hypot(mx, my) > 0.2) {
            const l = Math.hypot(mx, my);
            ax = mx / l;
            ay = my / l;
          }
        } else if (Math.hypot(mx, my) > 0.2) {
          const l = Math.hypot(mx, my);
          ax = mx / l;
          ay = my / l;
        }
      } else {
        const [wx, wy] = this.renderer.toWorld(c.mouseX, c.mouseY);
        const dx = wx - p.x;
        const dy = wy - p.y + 0.4;
        const l = Math.hypot(dx, dy);
        if (l > 0.05) {
          ax = dx / l;
          ay = dy / l;
        }
      }
    }
    // the build ghost follows the mouse (or sits in front of you on a controller)
    if (this.build && p && s.run) {
      let gx: number;
      let gy: number;
      if (c.device === 'pad') {
        gx = Math.floor(p.x + ax * 1.6);
        gy = Math.floor(p.y + ay * 1.6);
      } else {
        const [wx, wy] = this.renderer.toWorld(c.mouseX, c.mouseY);
        gx = Math.floor(wx);
        gy = Math.floor(wy);
      }
      const id = this.build.id;
      const ok = this.build.remove ? !!s.run.world.pieces[key(gx, gy)] || !!s.run.world.floors[key(gx, gy)] : !!id && !buildBlock(s.run, p, id, gx, gy);
      this.ghost = { id: this.build.remove ? null : id, x: gx, y: gy, ok, remove: this.build.remove };
    } else this.ghost = null;
    // clicks: build, strike the Soulstone, or swing
    let atk = c.attack();
    const clicks = this.ui.panel ? (c.takeClick(), 0) : c.takeClick();
    if (this.build && p) {
      // walls and floors: hold the button and sweep to keep placing, one on each tile you pass over
      const def = this.build.id && !this.build.remove ? PIECE[this.build.id] : undefined;
      const sweep = !!def && (!!def.wall || def.layer === 'floor');
      const g = this.ghost;
      const at = g ? `${g.x},${g.y}` : '';
      if (clicks && g && at !== this.swept) this.place();
      else if (sweep && atk && g?.ok && at !== this.swept) this.place();
      this.swept = atk && g ? at : '';
      atk = false;
    } else if (p && clicks && c.device === 'kbm') {
      const [wx, wy] = this.renderer.toWorld(c.mouseX, c.mouseY);
      const at = stoneOf(this.run!, p.id);
      const onStone = Math.abs(wx - at.x) < 1.6 && wy > at.y - 3.2 && wy < at.y + 0.8;
      if (onStone && Math.hypot(p.x - at.x, p.y - at.y) <= B.stone.range) {
        for (let i = 0; i < Math.min(clicks, 8); i++) s.intent({ t: 'strike' });
        atk = false;
      }
    }
    if (p && c.mouseDown && c.device === 'kbm' && !this.build && !this.ui.panel && !this.cut.playing) {
      const [wx, wy] = this.renderer.toWorld(c.mouseX, c.mouseY);
      const at = stoneOf(this.run!, p.id);
      if (Math.abs(wx - at.x) < 1.6 && wy > at.y - 3.2 && wy < at.y + 0.8 && Math.hypot(p.x - at.x, p.y - at.y) <= B.stone.range) {
        atk = false;
        // holding the button on the stone keeps striking, slower than clicking
        this.holdAt += this.frameDt;
        if (this.holdAt >= 0.25) {
          this.holdAt = 0;
          s.intent({ t: 'strike' });
        }
      } else this.holdAt = -0.15;
    } else this.holdAt = -0.15;
    if (this.ui.panel || this.cut.playing) atk = false;
    // everyone stands still while the world waits for someone's scene
    const hold = s.mode !== 'solo' && s.waiting().length > 0;
    s.input = hold ? { mx: 0, my: 0, ax, ay, atk: false, sprint: false } : { mx, my, ax, ay, atk, sprint: c.sprint() };
  }

  private place(): void {
    const g = this.ghost;
    if (!g) return;
    if (this.build?.remove) this.intent({ t: 'remove', x: g.x, y: g.y });
    else if (this.build?.id) {
      const p = this.me;
      const why = p && this.run ? buildBlock(this.run, p, this.build.id, g.x, g.y) : 'no';
      if (why) {
        this.ui.toast(why);
        this.sfx('error');
      } else this.intent({ t: 'build', id: this.build.id, x: g.x, y: g.y });
    }
  }

  private handlePresses(list: Press[]): void {
    for (const p of list) {
      if (this.ui.press(p)) continue;
      if (!this.session) continue;
      const me = this.me;
      switch (p) {
        case 'menu':
        case 'back':
          if (this.build) this.stopBuild();
          else if (p === 'menu') this.ui.open('menu');
          break;
        case 'shop':
        case 'craft':
        case 'gear':
        case 'map':
        case 'feats':
        case 'beasts':
          if (this.build) this.stopBuild();
          this.ui.open(p);
          break;
        case 'build':
          this.toggleBuild();
          break;
        case 'remove':
          if (this.build) this.toggleRemove();
          break;
        case 'place':
          if (this.build) {
            this.place();
            // holding the trigger on goes on sweeping from here (not placing here twice)
            if (this.ghost) this.swept = `${this.ghost.x},${this.ghost.y}`;
          }
          break;
        case 'next':
        case 'prev':
          if (this.build) this.cyclePiece(p === 'next' ? 1 : -1);
          else this.cycleHand(p === 'next' ? -1 : 1);
          break;
        case 'handNext':
        case 'handPrev':
          this.cycleHand(p === 'handNext' ? 1 : -1);
          break;
        case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': case 'h7': case 'h8':
          this.intent({ t: 'hand', i: Number(p.slice(1)) - 1 });
          break;
        case 'zoomIn':
        case 'zoomOut': {
          const st = this.profile.settings;
          st.zoom = Math.max(-1, Math.min(2, st.zoom + (p === 'zoomIn' ? 1 : -1)));
          this.applySettings();
          break;
        }
        case 'dodge':
          if (me) {
            const [mx, my] = this.controls.move();
            const l = Math.hypot(mx, my);
            this.intent({ t: 'dodge', x: l > 0.1 ? mx / l : me.ax, y: l > 0.1 ? my / l : me.ay });
          }
          break;
        case 'skill':
          if (!this.build) this.intent({ t: 'skill' });
          break;
        case 'potion':
          this.intent({ t: 'potion' });
          break;
        case 'interact':
          this.interact();
          break;
      }
    }
  }

  private cyclePiece(d: number): void {
    const cat = (this.ui.state.buildCat as string) ?? 'Stations';
    const list = Object.values(PIECE).filter((x) => x.cat === cat && (!x.boss || this.run?.bosses[x.boss]));
    if (!list.length) return;
    const i = list.findIndex((x) => x.id === this.build?.id);
    this.startBuild(list[(i + d + list.length) % list.length]!.id);
  }

  private interact(): void {
    const run = this.run;
    const me = this.me;
    if (!run || !me) return;
    const t = this.ui.target;
    if (!t) {
      const at = stoneOf(run, me.id);
      if (Math.hypot(me.x - at.x, me.y - at.y) < 6 && run.king === 1 && kingMortal(run) && Object.keys(run.shrines).length >= 6) this.intent({ t: 'ritual' });
      return;
    }
    if (t.kind === 'poi' && t.key) this.intent({ t: 'poi', key: t.key });
    else if (t.kind === 'tele') this.ui.open('map', { travel: true });
    else if (t.kind === 'cannon') this.intent({ t: 'cannon', x: t.x, y: t.y });
    else if (t.kind === 'npc') {
      const b = Math.min(2, Math.floor(biomeAt(run.world.seed, t.x, t.y) / 2));
      const lines = VILLAGER_LINES[b] ?? VILLAGER_LINES[0]!;
      this.ui.toast(`“${lines[Math.floor(Math.random() * lines.length)]}”`);
    } else if (t.key === 'station') this.ui.open('craft', { at: [t.x, t.y] });
    else if (t.key === 'store') this.ui.open('chest', { at: [t.x, t.y] });
    else if (t.key === 'mirror') {
      dropDraft(this.ui, 'mirror');
      this.ui.open('maker', { mode: 'mirror' });
    } else if (t.key === 'chart') {
      // the table's chart onto your map here, and your whole chart onto the table on the host
      const pc = run.world.pieces[key(t.x, t.y)];
      if (!pc) return;
      const { fresh, mine } = shareFog(this.profile, run, me.id, pc.m);
      this.intent({ t: 'chart', x: t.x, y: t.y, fog: mine });
      this.save();
      this.ui.toast(fresh ? 'You copy the table’s map onto yours, and add what you have seen to it. New ground shows on your map.' : 'You add what you have seen to the table. It shows nothing you have not seen.');
    }
    else if (t.key === 'rift') {
      if (this.session?.mode === 'guest') this.ui.toast('Only the host can open the Rift Gate.');
      else this.ui.open('rift', { how: 'rift' });
    } else this.intent({ t: 'use', x: t.x, y: t.y });
  }

  // ------------------------------------------------------------------ what happened

  private handleFx(fx: Fx[]): void {
    const me = this.meId;
    for (const f of fx) {
      switch (f.t) {
        case 'sfx':
          this.sfx(f.n, f.x);
          break;
        case 'toast':
          if (!f.p || f.p === me) this.ui.toast(f.msg, !!f.big);
          break;
        case 'item':
          if (f.p === me) {
            const it = this.me?.bag.find((i) => i.uid === f.uid) ?? null;
            if (it) {
              this.lastItem = it;
              this.newItems++;
            }
          }
          break;
        case 'cut':
          if (f.id.startsWith('note:')) {
            const [, land, n, who] = f.id.split(':');
            if (who === me) this.ui.open('note', { land: Number(land), i: Number(n) });
          } else if (f.id.startsWith('win_')) this.story(f.id, () => this.ui.open('win'));
          else this.story(f.id);
          break;
        case 'hit':
          if (f.who === 's') {
            if (this.gainSfx <= this.time) {
              this.gainSfx = this.time + 0.045;
              this.sfx(f.crit ? 'strikeBig' : 'strike');
            }
          } else this.sfx(f.who === 'p' ? 'hurt' : f.crit ? 'crit' : 'hit', f.x);
          break;
        case 'swing':
          if (Math.hypot(f.x - (this.me?.x ?? 0), f.y - (this.me?.y ?? 0)) < 16) this.sfx(f.k === 'bow' ? 'bow' : f.k === 'staff' ? 'bolt' : f.k === 'hammer' ? 'swing_heavy' : 'swing', f.x);
          break;
        case 'die':
          this.sfx('die', f.x);
          break;
        case 'node':
          this.sfx(f.broke ? 'nodeBreak' : f.k === 'tree' ? 'tree' : f.k === 'bush' ? 'bush' : 'rock', f.x);
          break;
        case 'souls':
          // souls from a kill go in the pickup list like wood from a tree
          if (f.feed === '*' || (f.feed && f.feed === me)) this.ui.gained('souls', f.n);
          break;
        case 'gain':
          if (!f.p || f.p === me) this.ui.gained(f.m, f.n);
          if ((!f.p || f.p === me) && this.gainSfx <= this.time) {
            this.gainSfx = this.time + 0.08;
            this.sfx('gain');
          }
          break;
        case 'boom':
          this.sfx('slam', f.x);
          break;
      }
    }
  }

  /** things the rules flag for the page to act on */
  /** the character maker is done: tell the world, and keep it as the look the next new world starts from */
  finishLook(look: Look, name: string): void {
    const nm = name.trim().slice(0, 16);
    this.profile.look = look;
    if (nm) this.profile.name = nm;
    this.lookSent = performance.now();
    this.intent({ t: 'look', code: lookCode(look), name: nm });
    this.save();
  }
  private lookSent = -1e9;

  private watch(): void {
    const s = this.session!;
    const run = s.run;
    if (s.mode === 'guest') {
      // new to this world: make a character before stepping in (the host lets us in once it has our look)
      const me = s.ready ? s.player : undefined;
      if (me?.wait && this.ui.panel !== 'maker' && !this.cut.playing && performance.now() - this.lookSent > 3000) {
        dropDraft(this.ui, 'join');
        this.ui.open('maker', { mode: 'join' });
      }
      if (s.closed) {
        const why = s.closed;
        s.closed = '';
        this.session = null;
        this.link.leave();
        this.ui.open('title');
        this.ui.toast(why, true);
      }
      return;
    }
    if (run.flags.caught && !run.flags.caughtSeen) {
      run.flags.caughtSeen = 1;
      this.story('caught', () => this.flee('caught'));
    }
    if (run.clean && !this.profile.shattered) {
      this.profile.shattered = 1;
      this.save();
    }
    if (run.won && !run.flags.winRecorded) {
      run.flags.winRecorded = 1;
      recordWin(this.profile, run);
      this.checkAch();
      this.save();
    }
  }

  private absorbStats(dt = 0): void {
    const s = this.session;
    const p = s?.player;
    if (!s || !p) return;
    const id = `${s.run.seed}:${s.me}`;
    const life = this.profile.life;
    if (this.prevFor !== id) {
      this.prevFor = id;
      this.prevStats = { ...p.stats };
      return;
    }
    const coop = s.mode !== 'solo' && Object.values(s.run.players).filter((q) => q.on).length > 1;
    if (coop) {
      life.coopSec = (life.coopSec ?? 0) + dt;
      const dk = (p.stats.kills ?? 0) - (this.prevStats.kills ?? 0);
      if (dk > 0) life.coopKills = (life.coopKills ?? 0) + dk;
    }
    this.profile.totals.sec += dt;
    life.playSec = this.profile.totals.sec;
    absorb(life, this.prevStats, p.stats);
    this.prevStats = { ...p.stats };
    this.achAt += dt;
    if (this.achAt > 1) {
      this.achAt = 0;
      this.checkAch();
    }
  }

  private checkAch(): void {
    const got = checkAchievements(this.profile, this.session?.run ?? this.profile.run, Date.now(), this.me?.id);
    for (const a of got.slice(0, 3)) this.ui.achievement(a);
    if (got.length > 3) this.ui.toast(`…and ${got.length - 3} more achievements!`);
    if (got.length) {
      this.sfx('ach');
      if (Object.keys(this.profile.ach).length >= ACHIEVEMENTS.length) this.ui.toast('Every achievement. There is nothing left to prove.', true);
    }
  }

  private mood(): void {
    const run = this.run;
    const p = this.me;
    const playing = !!run && !!p;
    let danger = 0;
    let boss = false;
    if (run && p) for (const e of run.enemies) {
      if (e.k === 'villager' || e.s === 0) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < 14) danger += e.boss ? 0.6 : 0.15;
      if (e.boss && d < 30) boss = true;
    }
    const m: Mood = {
      biome: playing ? Math.min(5, biomeAt(run!.world.seed, Math.floor(p!.x), Math.floor(p!.y))) : 0,
      night: playing ? isNight(run!.t, run!.dayOff) : false,
      danger: Math.min(1, danger),
      dread: playing && !run!.won ? (run!.king === 1 ? 1 : run!.hunt) : 0,
      boss,
      menu: !playing,
      won: !!run?.won,
    };
    this.audio.setMood(m);
  }

  private visibility(): void {
    if (document.hidden) {
      this.hidden = true;
      this.hiddenAt = performance.now();
      this.save();
      this.sync.flush();
      this.audio.suspend();
    } else {
      this.hidden = false;
      this.audio.resume();
      void this.hiddenAt;
      void this.sync.syncNow(true);
    }
  }

  /** dev and test handle (window.__its) */
  devHandle(): Record<string, unknown> {
    return {
      app: this,
      get run() {
        return app_.run;
      },
      get profile() {
        return app_.profile;
      },
      intent: (it: Intent) => this.intent(it),
      debug: (k: string, n?: number) => {
        const r = this.run;
        if (r) r.flags.debug = 1;
        this.intent({ t: 'debug', k, n });
      },
      cut: (id: string) => this.cut.play(id, this.me?.look ?? this.profile.look),
      open: (name: Parameters<UI['open']>[0], arg?: unknown) => this.ui.open(name, arg),
      newGame: () => this.newGame(),
      biome: (x: number, y: number) => BIOMES[Math.min(5, biomeAt(this.run?.world.seed ?? 0, x, y))]!.name,
      api: Api,
    };
  }
}

let app_: App;
export function setApp(a: App): void {
  app_ = a;
}

/** windows that pause a solo world while open */
const PAUSES = new Set<string>(['menu', 'settings', 'account', 'coop', 'note', 'rift', 'ascend', 'win', 'title', 'newgame', 'saves', 'invite', 'feats', 'map', 'beasts']);

/** give a save its own world key the first time it is used (random, so no two saves share worlds) */
function salted(p: Profile): Profile {
  if (!p.salt) p.salt = crypto.getRandomValues(new Uint32Array(1))[0]! || 1;
  return p;
}
