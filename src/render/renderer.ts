// Draws the world. A small pixel buffer (16 px a tile) is scaled up crisp by the browser. Ground is painted once
// per 32×32-tile chunk and cached; everything standing on it is sorted by its feet each frame; night is a low-res
// darkness sheet with holes punched by lights (skipped entirely by day).
import { B } from '../data/balance';
import { BIOMES } from '../data/biomes';
import { ENEMY, ELITE } from '../data/enemies';
import { BASE } from '../data/items';
import { PIECE } from '../data/pieces';
import { pieceIndex, rooms } from '../core/build';
import { econOf, lairKnown } from '../core/camp';
import { enemyLevel, playerLevel } from '../core/level';
import { held } from '../core/pack';
import { stones } from '../core/economy';
import { chargeLane, laneAngles, lockOf, wedgeFrom, wedgeR } from '../core/sim';
import type { Fx, Run, Settings } from '../core/types';
import { C, CH, NODE, O, W, biomeAt, blightEdge, chunkAt, clock, darkness, key, poisNear, ringDist, unkey, vnoise } from '../core/world';
import { childSprite, creatureSprite, weaponSprite } from './actors';
import { heroSprite } from './hero';
import { asLook } from '../data/looks';
import { Pen, cached, glowSprite, hashN, type Sprite } from './pen';
import { makeCanvas } from './pixel';
import {
  altarSprite, bonesSprite, bushSprite, chestSprite, crateSprite, flameSprite, floorSprite, graveSprite, hutSprite, noteSprite, pieceSprite, rockSprite, roofSprite, ruinSprite, shrineSprite,
  stoneSprite, swingSprite, treeSprite, wellSprite,
  denSprite, omenSprite, sideDoorSprite, wallSprite, WALL_E, WALL_N, WALL_S, WALL_W,
} from './sprites';
import { fmt, text, textC, textW } from './text';

/** an enemy's level as a little pre-drawn label: plain, yellow (3-4 above you) or red (5+) */
const TAGS = new Map<number, HTMLCanvasElement>();
const TAG_COL = ['#e8e0d0', '#ffd84a', '#ff4a4a'];
function levelTag(lv: number, warn: 0 | 1 | 2): HTMLCanvasElement {
  const k = lv * 4 + warn;
  let cv = TAGS.get(k);
  if (cv) return cv;
  const str = String(lv);
  cv = document.createElement('canvas');
  cv.width = textW(str) + 2;
  cv.height = 7;
  text(cv.getContext('2d')!, str, 1, 1, TAG_COL[warn]!);
  TAGS.set(k, cv);
  return cv;
}

const T = 16;

interface ChunkArt {
  cv: HTMLCanvasElement;
  edge: number;
  /** natural objects: x, y, kind, variant, biome */
  objs: Int32Array;
  used: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  c: string;
  g: number;
  s: number;
}
interface Floater {
  x: number;
  y: number;
  s: string;
  c: string;
  life: number;
  max: number;
  big: boolean;
}
interface Ring {
  x: number;
  y: number;
  r: number;
  c: string;
  life: number;
  max: number;
}
interface Arc {
  x: number;
  y: number;
  a: number;
  r: number;
  life: number;
  wide: number;
}
interface Draw {
  y: number;
  f: (c: CanvasRenderingContext2D) => void;
}

export interface BuildGhost {
  id: string | null;
  x: number;
  y: number;
  ok: boolean;
  remove: boolean;
}

export interface View {
  run: Run;
  me: string;
  time: number;
  dt: number;
  settings: Settings;
  ghost: BuildGhost | null;
  /** tile the interact prompt points at */
  target: { x: number; y: number } | null;
  /** hide the local player (cutscenes) */
  paused?: boolean;
}

const shadow = (w: number): HTMLCanvasElement =>
  cached(`shadow:${w}`, () => {
    const p = new Pen(w, Math.max(3, Math.round(w * 0.4)));
    p.c.globalAlpha = 0.28;
    p.ell(w / 2, p.cv.height / 2, w / 2, p.cv.height / 2, '#000000');
    return p.sprite(w / 2, p.cv.height / 2);
  }).cv;

export class Renderer {
  cv: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  vw = 480;
  vh = 270;
  scale = 3;
  camX = C;
  camY = C;
  private chunks = new Map<number, ChunkArt>();
  private frame = 0;
  private light: HTMLCanvasElement;
  private lc: CanvasRenderingContext2D;
  private parts: Particle[] = [];
  private floats: Floater[] = [];
  private rings: Ring[] = [];
  private arcs: Arc[] = [];
  /** an enemy's wedge (r > 0) or lane (l > 0) just landing */
  private flashes: { x: number; y: number; a: number; w: number; r: number; l: number; c: string; life: number }[] = [];
  private draws: Draw[] = [];
  private shakeT = 0;
  private shakeA = 0;
  private stoneHit = 0;
  /** which Soulstone was just struck (own-camps worlds have one per player) */
  private hitAt: [number, number] = [C, C];
  private worldRev = -1;
  private worldSeed = -1;
  private pieceChunks = new Map<number, [number, number, string][]>();
  private floorChunks = new Map<number, [number, number, string][]>();
  private roofList: [number, number, number][] = [];
  private weather: { x: number; y: number; v: number }[] = [];
  private built = 0;
  private cssW = 1;
  private cssH = 1;
  /** how dark it is right now, for the HUD and music */
  dark = 0;

  constructor(cv: HTMLCanvasElement) {
    this.cv = cv;
    this.c = cv.getContext('2d', { alpha: false })!;
    this.light = makeCanvas(240, 135);
    this.lc = this.light.getContext('2d')!;
    for (let i = 0; i < 40; i++) this.weather.push({ x: Math.random(), y: Math.random(), v: 0.5 + Math.random() });
  }

  resize(cssW: number, cssH: number, dpr: number, zoom: number): void {
    this.cssW = cssW;
    this.cssH = cssH;
    const px = cssW * dpr;
    // about 30 tiles across, never more than 34; bigger pixels on big screens
    let s = Math.max(2, Math.round(px / 480)) + zoom;
    s = Math.max(2, Math.min(8, s));
    while (px / s > 608 && s < 8) s++;
    this.scale = s;
    this.vw = Math.ceil(px / s);
    this.vh = Math.ceil((cssH * dpr) / s);
    if (this.cv.width !== this.vw || this.cv.height !== this.vh) {
      this.cv.width = this.vw;
      this.cv.height = this.vh;
      this.light.width = Math.ceil(this.vw / 2);
      this.light.height = Math.ceil(this.vh / 2);
    }
    this.c.imageSmoothingEnabled = false;
  }

  /** a point on the page -> world tiles */
  toWorld(cssX: number, cssY: number): [number, number] {
    const bx = (cssX / this.cssW) * this.vw;
    const by = (cssY / this.cssH) * this.vh;
    return [this.camX + (bx - this.vw / 2) / T, this.camY + (by - this.vh / 2) / T];
  }
  /** world tiles -> a point on the page */
  toPage(x: number, y: number): [number, number] {
    return [(((x - this.camX) * T + this.vw / 2) / this.vw) * this.cssW, (((y - this.camY) * T + this.vh / 2) / this.vh) * this.cssH];
  }

  shake(a: number): void {
    this.shakeA = Math.max(this.shakeA, a);
    this.shakeT = 0.25;
  }

  // ---------------------------------------------------------------- effects

  addFx(list: Fx[], me: string, st: Settings): void {
    for (const f of list) {
      switch (f.t) {
        case 'hit':
          if (f.who === 's') {
            this.stoneHit = 0.12;
            const sx = Math.round(f.x);
            const sy = Math.round(f.y + 1.2);
            this.hitAt = [sx, sy];
            this.burst(sx + (Math.random() - 0.5) * 1.6, sy - 1.2 - Math.random(), 3, '#d7a3ff', 2.5, -3);
            if (st.numbers) this.float(sx + (Math.random() - 0.5) * 2.4, sy - 2.6, '+' + fmt(f.n), f.crit ? '#fff3b0' : '#e6c6ff', !!f.crit);
          } else {
            if (st.numbers) this.float(f.x + (Math.random() - 0.5) * 0.5, f.y - 0.3, fmt(Math.max(1, Math.round(f.n))), f.who === 'p' ? '#ff6a6a' : f.crit ? '#ffd84a' : '#ffffff', !!f.crit);
            this.burst(f.x, f.y, f.crit ? 6 : 3, f.who === 'p' ? '#ff4a5a' : '#ffffff', 3, -2);
            if (f.who === 'p' && st.shake) this.shake(2);
          }
          break;
        case 'gain':
          if (!f.p || f.p === me) this.float(f.x, f.y - 0.6, '+' + f.n, '#bff3a0', false);
          break;
        case 'souls':
          this.burst(f.x, f.y - 0.3, 5, '#c35cff', 2.5, -4);
          if (st.numbers) this.float(f.x, f.y - 0.9, '+' + fmt(f.n), '#e6a6ff', false);
          break;
        case 'die':
          this.burst(f.x, f.y - 0.3, 10, ENEMY[f.k]?.pal[0] ?? '#ffffff', 4, -3);
          this.burst(f.x, f.y - 0.3, 4, '#ffffff', 3, -2);
          break;
        case 'node': {
          const col = f.k === 'tree' ? '#7fcf5e' : f.k === 'bush' ? '#5fb35a' : f.k === 'ore' ? '#ffb37a' : f.k === 'piece' ? '#d9a865' : '#c5cdd1';
          this.burst(f.x, f.y - 0.4, f.broke ? 10 : 3, col, 3.5, -4);
          break;
        }
        case 'swing':
          this.arcs.push({ x: f.x, y: f.y, a: Math.atan2(f.ay, f.ax), r: f.r, life: 0.14, wide: f.k === 'hammer' ? 6.28 : f.k === 'spear' ? 0.5 : 1.8 });
          break;
        case 'wedge':
          this.flashes.push({ x: f.x, y: f.y, a: f.a, w: f.w, r: f.r, l: 0, c: f.c, life: 0.22 });
          break;
        case 'lane':
          this.flashes.push({ x: f.x, y: f.y, a: f.a, w: f.w, r: 0, l: f.l, c: f.c, life: 0.22 });
          if (st.shake) this.shake(1.5);
          break;
        case 'boom':
          this.rings.push({ x: f.x, y: f.y, r: f.r, c: f.c, life: 0.4, max: 0.4 });
          this.burstRgb(f.x, f.y, Math.min(24, 6 + f.r * 3), f.c, f.r * 3.5);
          if (st.shake && f.r >= 2) this.shake(Math.min(4, f.r));
          break;
        case 'text':
          this.float(f.x, f.y, f.s, f.c ?? '#ffffff', true);
          break;
        default:
          break;
      }
    }
  }

  private burst(x: number, y: number, n: number, c: string, sp: number, up: number): void {
    if (this.parts.length > 400) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const v = sp * (0.3 + Math.random() * 0.7);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 + up * Math.random(), life: 0.3 + Math.random() * 0.35, max: 0.6, c, g: 12, s: Math.random() < 0.3 ? 2 : 1 });
    }
  }
  private burstRgb(x: number, y: number, n: number, rgb: string, sp: number): void {
    this.burst(x, y, n, `rgb(${rgb})`, sp, -1);
  }
  private float(x: number, y: number, s: string, c: string, big: boolean): void {
    if (this.floats.length > 60) this.floats.shift();
    this.floats.push({ x, y, s, c, life: big ? 1.3 : 0.8, max: big ? 1.3 : 0.8, big });
  }

  // ---------------------------------------------------------------- ground

  private chunkArt(seed: number, cx: number, cy: number, edge: number): ChunkArt | null {
    const k = cy * 256 + cx;
    let art = this.chunks.get(k);
    if (art && Math.abs(art.edge - edge) < 3) {
      art.used = this.frame;
      return art;
    }
    // paint at most one chunk a frame (a stale one is fine for a moment)
    if (this.built >= 1 && art) {
      art.used = this.frame;
      return art;
    }
    if (this.built >= 2) return null;
    this.built++;
    if (!art) {
      if (this.chunks.size > 20) {
        let old = -1;
        let ou = Infinity;
        for (const [kk, a] of this.chunks) if (a.used < ou) {
          ou = a.used;
          old = kk;
        }
        const drop = this.chunks.get(old);
        this.chunks.delete(old);
        art = { cv: drop?.cv ?? makeCanvas(CH * T, CH * T), edge, objs: new Int32Array(0), used: this.frame };
      } else art = { cv: makeCanvas(CH * T, CH * T), edge, objs: new Int32Array(0), used: this.frame };
      this.chunks.set(k, art);
    }
    art.edge = edge;
    art.used = this.frame;
    const ch = chunkAt(seed, cx, cy);
    const g = art.cv.getContext('2d')!;
    const objs: number[] = [];
    const X0 = cx * CH;
    const Y0 = cy * CH;
    for (let ly = 0; ly < CH; ly++)
      for (let lx = 0; lx < CH; lx++) {
        const i = ly * CH + lx;
        const x = X0 + lx;
        const y = Y0 + ly;
        let b = Math.min(5, ch.biome[i]!);
        const real = b;
        const bl = ch.biome[i]! < 5 && ringDist(seed, x, y) > edge;
        if (bl) b = 5;
        const pal = BIOMES[b]!.pal;
        const px = lx * T;
        const py = ly * T;
        const gr = ch.ground[i]!;
        const h = hashN(x, y, 11);
        if (gr === 1) {
          g.fillStyle = pal.w1;
          g.fillRect(px, py, T, T);
          g.fillStyle = pal.w2;
          if (h < 0.4) g.fillRect(px + ((h * 97) | 0) % 10, py + 3 + (((h * 31) | 0) % 9), 5, 1);
          if (h > 0.7) g.fillRect(px + ((h * 53) | 0) % 9, py + 9, 4, 1);
          if (h > 0.93) {
            g.fillStyle = pal.wl;
            g.fillRect(px + 6, py + 5, 2, 1);
          }
        } else if (gr === 2) {
          g.fillStyle = pal.sand;
          g.fillRect(px, py, T, T);
          g.fillStyle = pal.dirtD;
          if (h < 0.5) g.fillRect(px + ((h * 61) | 0) % 14, py + ((h * 37) | 0) % 14, 1, 1);
          g.fillStyle = pal.dirtL;
          if (h > 0.5) g.fillRect(px + ((h * 71) | 0) % 14, py + ((h * 29) | 0) % 14, 2, 1);
        } else {
          const dc = Math.hypot(x - C, y - C);
          const dirt = dc < 6.5 + vnoise(seed + 30, x / 3, y / 3) * 3;
          const patch = vnoise(seed + 21, x / 7, y / 7);
          if (dirt) {
            g.fillStyle = pal.dirt;
            g.fillRect(px, py, T, T);
            g.fillStyle = pal.dirtD;
            g.fillRect(px + ((h * 61) | 0) % 13, py + ((h * 37) | 0) % 13, 2, 1);
            g.fillStyle = pal.dirtL;
            g.fillRect(px + ((h * 23) | 0) % 13, py + ((h * 83) | 0) % 13, 2, 1);
          } else {
            g.fillStyle = patch > 0.52 ? pal.g2 : pal.g1;
            g.fillRect(px, py, T, T);
            // soft edge between the two greens
            if (patch > 0.48 && patch < 0.56) {
              g.fillStyle = patch > 0.52 ? pal.g1 : pal.g2;
              for (let n = 0; n < 5; n++) g.fillRect(px + ((hashN(x, y, n) * 16) | 0), py + ((hashN(y, x, n + 5) * 16) | 0), 2, 1);
            }
            g.fillStyle = pal.gd;
            g.fillRect(px + ((h * 61) | 0) % 15, py + ((h * 37) | 0) % 15, 1, 1);
            g.fillRect(px + ((h * 89) | 0) % 15, py + ((h * 17) | 0) % 15, 1, 1);
            if (h < 0.22) {
              const tx = px + 2 + (((h * 211) | 0) % 10);
              const ty = py + 4 + (((h * 131) | 0) % 9);
              g.fillStyle = pal.gl;
              g.fillRect(tx, ty, 1, 2);
              g.fillRect(tx + 2, ty - 1, 1, 3);
              g.fillRect(tx + 4, ty, 1, 2);
            } else if (h > 0.955 && !bl && real !== 4) {
              const fl = pal.flowers;
              const fc = fl[((h * 977) | 0) % fl.length]!;
              const fx = px + 3 + (((h * 311) | 0) % 9);
              const fy = py + 3 + (((h * 173) | 0) % 9);
              g.fillStyle = pal.gd;
              g.fillRect(fx, fy + 1, 1, 2);
              g.fillStyle = fc;
              g.fillRect(fx - 1, fy, 3, 1);
              g.fillRect(fx, fy - 1, 1, 3);
              g.fillStyle = '#fff6d8';
              g.fillRect(fx, fy, 1, 1);
            }
          }
        }
        const o = ch.obj[i]!;
        if (o && o !== O.block) objs.push(x, y, o, ch.vr[i]!, bl ? real + 8 : real);
      }
    art.objs = Int32Array.from(objs);
    return art;
  }

  private indexWorld(run: Run): void {
    const w = run.world;
    if (w.rev === this.worldRev && w.seed === this.worldSeed) return;
    if (w.seed !== this.worldSeed) this.chunks.clear();
    this.worldRev = w.rev;
    this.worldSeed = w.seed;
    this.pieceChunks.clear();
    this.floorChunks.clear();
    const put = (m: Map<number, [number, number, string][]>, k: string, id: string): void => {
      const [x, y] = unkey(k);
      const ck = (y >> 5) * 256 + (x >> 5);
      let l = m.get(ck);
      if (!l) m.set(ck, (l = []));
      l.push([x, y, id]);
    };
    // walls carry which walls they join (`wallStone#5`), and doors in a north-south wall are drawn side-on
    const joins = (x: number, y: number): boolean => !!PIECE[w.pieces[key(x, y)]?.id ?? '']?.wall;
    for (const k in w.pieces) {
      const id = w.pieces[k]!.id;
      const def = PIECE[id];
      if (!def?.wall) put(this.pieceChunks, k, id);
      else {
        const [x, y] = unkey(k);
        const m = (joins(x, y - 1) ? WALL_N : 0) | (joins(x + 1, y) ? WALL_E : 0) | (joins(x, y + 1) ? WALL_S : 0) | (joins(x - 1, y) ? WALL_W : 0);
        put(this.pieceChunks, k, `${id}#${m}`);
      }
    }
    for (const k in w.floors) put(this.floorChunks, k, w.floors[k]!);
    this.roofList = [];
    for (const [k, n] of rooms(w).roof) {
      const [x, y] = unkey(k);
      this.roofList.push([x, y, n]);
    }
  }

  // ---------------------------------------------------------------- the frame

  draw(v: View): void {
    const { run, time } = v;
    const c = this.c;
    this.frame++;
    this.built = 0;
    const me = run.players[v.me];
    const seed = run.world.seed;
    if (me) {
      // the camera leans a little toward where you are aiming (0.3 of what it was: the owner found it too much)
      const tx = me.x + me.ax * 0.36;
      const ty = me.y - 0.4 + me.ay * 0.27;
      const k = Math.min(1, v.dt * 9);
      if (Math.abs(tx - this.camX) > 30 || Math.abs(ty - this.camY) > 30) {
        this.camX = tx;
        this.camY = ty;
      } else {
        this.camX += (tx - this.camX) * k;
        this.camY += (ty - this.camY) * k;
      }
    }
    let sx = 0;
    let sy = 0;
    if (this.shakeT > 0) {
      this.shakeT -= v.dt;
      sx = Math.round((Math.random() - 0.5) * this.shakeA);
      sy = Math.round((Math.random() - 0.5) * this.shakeA);
      if (this.shakeT <= 0) this.shakeA = 0;
    }
    const ox = Math.round(this.camX * T - this.vw / 2) + sx;
    const oy = Math.round(this.camY * T - this.vh / 2) + sy;
    const x0 = Math.floor(ox / T) - 1;
    const y0 = Math.floor(oy / T) - 1;
    const x1 = x0 + Math.ceil(this.vw / T) + 2;
    const y1 = y0 + Math.ceil(this.vh / T) + 2;
    this.indexWorld(run);
    const edge = blightEdge(run.hunt);

    // ground
    c.fillStyle = '#0b0712';
    c.fillRect(0, 0, this.vw, this.vh);
    const cx0 = Math.max(0, x0 >> 5);
    const cy0 = Math.max(0, y0 >> 5);
    const cx1 = Math.min(63, x1 >> 5);
    const cy1 = Math.min(63, y1 >> 5);
    const arts: ChunkArt[] = [];
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const art = this.chunkArt(seed, cx, cy, edge);
        if (!art) continue;
        arts.push(art);
        c.drawImage(art.cv, cx * CH * T - ox, cy * CH * T - oy);
      }
    // built floors
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const l = this.floorChunks.get(cy * 256 + cx);
        if (!l) continue;
        for (const [x, y, id] of l) if (x >= x0 && x <= x1 && y >= y0 && y <= y1) c.drawImage(floorSprite(id, x + y * 3), x * T - ox, y * T - oy);
      }

    // warnings on the ground for attacks about to land: the shape follows its target, fills as it winds up, and turns
    // solid with a white edge once its aim holds (the moment to roll)
    for (const e of run.enemies) {
      if (e.s !== 2 || e.hp <= 0) continue;
      const def = ENEMY[e.k]!;
      const a = def.atks[e.a];
      if (!a) continue;
      const pr = 1 - Math.max(0, e.t) / Math.max(0.01, e.w);
      const held = e.t <= lockOf(a);
      const ang = Math.atan2(e.ty - e.y, e.tx - e.x);
      const ex = e.x * T - ox;
      const ey = e.y * T - oy;
      if (a.k === 'slam' || a.k === 'leap') this.warn(c, e.tx * T - ox, e.ty * T - oy, a.r * T, pr, undefined, held);
      else if (a.k === 'melee') {
        // a pounce: where it will land and bite
        const [lx, ly] = wedgeFrom(e, a);
        this.warn(c, lx * T - ox, ly * T - oy, wedgeR(e, a) * T, pr, undefined, held);
      } else if (a.k === 'sweep') {
        // from where its lunge will take it
        const [lx, ly] = wedgeFrom(e, a);
        this.wedge(c, lx * T - ox, ly * T - oy, Math.atan2(e.ty - ly, e.tx - lx), a.arc ?? 2.4, wedgeR(e, a) * T, pr, held);
      }
      else if (a.k === 'line') for (const la of laneAngles(a, ang)) this.lane(c, ex, ey, la, a.r * T, (a.w ?? 1.6) * T, pr, held);
      else if (a.k === 'charge') {
        const [len, half] = chargeLane(e, a);
        this.lane(c, ex, ey, ang, len * T, half * 2 * T, pr, held);
      } else if (a.k === 'wave') {
        // where the shockwave will reach, and a ring gathering round the caster
        c.strokeStyle = `rgba(255,60,70,${0.25 + 0.35 * pr})`;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(ex, ey, a.r * T, 0, 6.2832);
        c.stroke();
        this.warn(c, ex, ey, (0.8 + (def.rad ?? 0.5)) * T, pr);
      } else if (a.k === 'rain') this.warn(c, e.tx * T - ox, e.ty * T - oy, (a.spread ?? 3) * T * 0.4, pr * 0.5);
    }
    // blasts about to fall, and shockwaves spreading
    for (const sh of run.shots) {
      if (sh.k === 'mark') {
        const fu = sh.fuse ?? B.atk.fuse;
        this.warn(c, sh.x * T - ox, sh.y * T - oy, sh.r * T, 1 - Math.max(0, sh.life) / fu, '255,110,60', sh.life <= B.atk.lock);
      } else if (sh.k === 'wave') {
        const fade = Math.min(1, sh.life * 3);
        c.strokeStyle = `rgba(255,70,90,${0.85 * fade})`;
        c.lineWidth = Math.max(2, B.atk.waveW * T);
        c.beginPath();
        c.arc(sh.x * T - ox, sh.y * T - oy, Math.max(1, sh.r * T), 0, 6.2832);
        c.stroke();
        c.strokeStyle = `rgba(255,255,255,${0.7 * fade})`;
        c.lineWidth = 1;
        c.stroke();
      }
    }
    if (run.ritual > 0) this.warn(c, C * T - ox, C * T - oy, 12 * T, 1 - run.ritual / B.king.ritual, '120,220,255');

    // things standing on the ground, back to front
    const dr = this.draws;
    dr.length = 0;
    const used = run.world.used;
    const gone = run.world.gone as unknown as Record<number, number | undefined>;
    for (const art of arts) {
      const ob = art.objs;
      for (let i = 0; i < ob.length; i += 5) {
        const x = ob[i]!;
        const y = ob[i + 1]!;
        if (x < x0 - 1 || x > x1 + 1 || y < y0 || y > y1 + 3) continue;
        const o = ob[i + 2]!;
        if (NODE.has(o)) {
          const gt = gone[y * W + x];
          if (gt !== undefined && run.t - gt < B.world.regrow) continue;
        }
        const vr = ob[i + 3]!;
        const bb = ob[i + 4]!;
        const b = bb & 7;
        const bl = bb >= 8;
        let s: Sprite | null = null;
        let sh = 0;
        switch (o) {
          case O.tree: s = treeSprite(b, vr, bl); sh = 18; break;
          case O.rock: s = rockSprite(b, vr, false, bl); break;
          case O.ore: s = rockSprite(b, vr, true, bl); break;
          case O.bush: s = bushSprite(b, vr); break;
          case O.ruin: s = ruinSprite(b, vr); break;
          case O.chest: s = chestSprite(this.isUsed(used, seed, x, y, 'chest')); break;
          case O.note: s = noteSprite(); break;
          case O.grave: s = graveSprite(vr === 1, x); break;
          case O.swing: s = swingSprite(); break;
          case O.shrine: s = shrineSprite(b, !!run.shrines[BIOMES[b]!.id]); break;
          case O.altar: s = altarSprite(b); break;
          // dull once its land's lair is known to you
          case O.omen: s = omenSprite(b, lairKnown(run, v.me, b)); break;
          // a mini-boss den glows while its keeper is home
          case O.den: s = denSprite(b, this.denHome(run, x, y)); break;
          case O.hut: s = hutSprite(vr); break;
          case O.well: s = wellSprite(); break;
          case O.bones: s = bonesSprite(vr); break;
          case O.crate: s = crateSprite(); break;
          case O.spirit:
            if (!this.isUsed(used, seed, x, y, 'spirit')) s = childSprite(x, true);
            break;
        }
        if (!s) continue;
        const flat = o === O.altar || o === O.bones || o === O.note;
        const px = x * T + 8 - ox;
        const py = y * T + 14 - oy;
        const sp = s;
        const bob = o === O.spirit ? Math.round(Math.sin(time * 2 + x) * 2) - 4 : 0;
        const shw = sh;
        dr.push({
          y: flat ? y - 1 : y + 0.9,
          f: (g) => {
            if (shw) g.drawImage(shadow(shw), px - shw / 2, py - 3);
            g.drawImage(sp.cv, px - sp.ax, py - sp.ay + bob);
          },
        });
      }
    }
    // built pieces
    const flame = Math.floor(time * 8) % 3;
    for (let cy = cy0; cy <= cy1; cy++)
      for (let cx = cx0; cx <= cx1; cx++) {
        const l = this.pieceChunks.get(cy * 256 + cx);
        if (!l) continue;
        for (const [x, y, id] of l) {
          if (x < x0 - 1 || x > x1 + 1 || y < y0 || y > y1 + 3) continue;
          const hash = id.indexOf('#');
          let s: Sprite;
          if (hash < 0) s = pieceSprite(id);
          else {
            const base = id.slice(0, hash);
            const m = Number(id.slice(hash + 1));
            if (PIECE[base]?.door) s = (m & (WALL_N | WALL_S)) && !(m & (WALL_E | WALL_W)) ? sideDoorSprite(base) : pieceSprite(base);
            else s = wallSprite(base, m);
          }
          const px = x * T + 8 - ox;
          const py = y * T + 16 - oy;
          const flat = id === 'rug' || id === 'tele';
          dr.push({
            y: flat ? y - 0.5 : y + 0.95,
            f: (g) => {
              g.drawImage(s.cv, px - s.ax, py - s.ay);
              if (id === 'campfire') {
                const f = flameSprite(flame, true);
                g.drawImage(f.cv, px - f.ax, py - 5 - f.ay);
              } else if (id === 'torch') {
                const f = flameSprite(flame + x, false);
                g.drawImage(f.cv, px - f.ax, py - 13 - f.ay);
              } else if (id === 'tele' || id === 'rift') {
                g.fillStyle = id === 'rift' ? '#bfe9ff' : '#7ff0ff';
                for (let i = 0; i < 3; i++) {
                  const tt = (time * 0.7 + i / 3) % 1;
                  g.fillRect(px - 5 + ((i * 5 + x) % 10), py - 6 - Math.round(tt * (id === 'rift' ? 26 : 14)), 1, 1);
                }
              }
            },
          });
        }
      }
    // the Soulstones (one for the world, or one in every camp)
    for (const so of stones(run)) {
      if (so.x < x0 - 4 || so.x > x1 + 4 || so.y < y0 - 2 || so.y > y1 + 6) continue;
      const s = stoneSprite(so.clean ? 0 : Math.min(4, Math.floor(so.pct * 5)), !!so.clean);
      const px = so.x * T - ox;
      const py = so.y * T + 10 - oy;
      const struck = this.stoneHit > 0 && Math.abs(so.x - this.hitAt[0]) < 2 && Math.abs(so.y - this.hitAt[1]) < 2;
      const jx = struck ? Math.round((Math.random() - 0.5) * 3) : 0;
      dr.push({
        y: so.y + 0.6,
        f: (g) => {
          g.drawImage(shadow(44), px - 22, py - 8);
          g.drawImage(s.cv, px - s.ax + jx, py - s.ay);
        },
      });
    }
    this.stoneHit = Math.max(0, this.stoneHit - v.dt);
    // enemies: each shows its level, yellow 3-4 levels above you and red at 5 or more
    const meP = run.players[v.me];
    const myLv = meP ? playerLevel(run, meP) : 0;
    for (const e of run.enemies) {
      if (e.hp <= 0 || e.x < x0 - 4 || e.x > x1 + 4 || e.y < y0 - 2 || e.y > y1 + 6) continue;
      const def = ENEMY[e.k]!;
      const moving = e.s === 1 || e.s === 4 || (def.npc && e.s === 1);
      const fr = e.s === 2 ? 2 : moving || def.fly ? (Math.floor(time * (def.fly ? 9 : 6) + e.id) & 1) : 0;
      const cs = creatureSprite(def, fr, e.el);
      const s = e.hf > 0 ? (e.f < 0 ? cs.hurtf : cs.hurt) : e.f < 0 ? cs.sf : cs.s;
      const px = Math.round(e.x * T - ox);
      const py = Math.round(e.y * T - oy);
      const lift = def.fly ? 7 + Math.round(Math.sin(time * 4 + e.id) * 2) : 0;
      const sw = Math.round(12 * def.size);
      const hp = e.hp / e.mhp;
      // mini-bosses always show their bar; others once hurt. Bosses have the bar at the top of the screen.
      const showBar = (hp < 1 || !!def.mini) && !def.boss;
      const foe = !def.npc && e.k !== 'thrall' && !def.boss;
      const lv = foe ? enemyLevel(run, e) : 0;
      const gap = lv - myLv;
      const tag = foe ? levelTag(lv, gap >= B.level.red ? 2 : gap >= B.level.yellow ? 1 : 0) : null;
      const barW = Math.round(14 * Math.sqrt(def.size));
      const top = py - Math.round(17 * def.size) - lift;
      const el = e.el ? ELITE[e.el]?.name : '';
      dr.push({
        y: e.y,
        f: (g) => {
          g.drawImage(shadow(sw), px - sw / 2, py - 2);
          if (e.stun > 0) g.globalAlpha = 0.7;
          g.drawImage(s.cv, px - s.ax, py - s.ay - lift + (e.s === 2 ? -1 : 0));
          g.globalAlpha = 1;
          if (showBar) {
            g.fillStyle = '#1a1020';
            g.fillRect(px - barW / 2 - 1, top - 3, barW + 2, 3);
            g.fillStyle = e.k === 'thrall' ? '#7fe0ff' : '#ff4a5a';
            g.fillRect(px - barW / 2, top - 2, Math.max(1, Math.round(barW * hp)), 1);
          }
          if (tag) {
            if (showBar) g.drawImage(tag, px - barW / 2 - tag.width - 1, top - 5);
            else g.drawImage(tag, px - (tag.width >> 1), top - 6);
          }
          if (el && showBar) textC(g, el, px, top - 10, '#ffd84a');
          if (e.stun > 0) text(g, '**', px - 3, top - 8, '#fff3b0');
        },
      });
    }
    // players
    for (const id in run.players) {
      const p = run.players[id]!;
      if (!p.on || p.x < x0 - 2 || p.x > x1 + 2 || p.y < y0 - 2 || p.y > y1 + 3) continue;
      const px = Math.round(p.x * T - ox);
      const py = Math.round(p.y * T - oy);
      if (p.dead > 0) {
        const g0 = graveSprite(false, 0);
        dr.push({ y: p.y, f: (g) => {
          g.drawImage(g0.cv, px - g0.ax, py - g0.ay + 2);
          textC(g, String(Math.ceil(p.dead)), px, py - 20, '#ffffff');
        } });
        continue;
      }
      const side = Math.abs(p.ax) >= Math.abs(p.ay) * 0.8;
      const dir = side ? 0 : p.ay > 0 ? 1 : 2;
      const flip = side && p.ax < 0;
      const fr = p.roll > 0 ? 3 : p.mv ? 1 + (Math.floor(time * (p.mv === 2 ? 11 : 8)) & 1) : 0;
      const tier = (slot: 'chest' | 'helm' | 'legs'): number => (p.eq[slot] ? (BASE[p.eq[slot]!.b]?.tier ?? 0) : -1);
      // (an older host's world can still carry a preset number)
      const hs = heroSprite(typeof p.look === 'object' && p.look ? p.look : asLook(p.look), dir, fr, tier('chest'), tier('helm'), tier('legs'));
      // what is in their hand: a weapon, or a tool (drawn in their camp's tool tier)
      const hd = held(p);
      const hb = hd ? BASE[hd.it.b] : undefined;
      const wb = hb?.tool ? { kind: hb.tool === 'axe' ? 'axe' : 'pick', tier: Math.max(0, hb.tier - 1) } : hb ?? null;
      const ws = wb ? weaponSprite(wb.kind, wb.tier) : null;
      const blink = p.inv > 0 && p.roll <= 0 && Math.floor(time * 14) % 2 === 0;
      const mine = id === v.me;
      const aim = Math.atan2(p.ay, p.ax);
      const swing = p.sw > 0 && wb && wb.kind !== 'bow' && wb.kind !== 'staff' && wb.kind !== 'spear' ? (p.sw / 0.2 - 0.5) * 2.2 * (flip ? -1 : 1) : 0;
      const poke = p.sw > 0 && wb && (wb.kind === 'spear' || !ws) ? 3 : 0;
      const lantern = p.eq.offhand && BASE[p.eq.offhand.b]?.kind === 'lantern';
      dr.push({
        y: p.y,
        f: (g) => {
          g.drawImage(shadow(12), px - 6, py - 2);
          if (blink) g.globalAlpha = 0.55;
          const behind = p.ay < -0.3;
          const drawWeapon = (): void => {
            if (!ws || p.roll > 0) return;
            g.save();
            g.translate(px + Math.round(p.ax * (4 + poke)), py - 8 + Math.round(p.ay * (3 + poke)));
            g.rotate(aim + swing);
            g.drawImage(ws.cv, -ws.ax, -ws.ay);
            g.restore();
          };
          if (behind) drawWeapon();
          if (flip) {
            g.save();
            g.translate(px, 0);
            g.scale(-1, 1);
            g.drawImage(hs.cv, -hs.ax, py - hs.ay);
            g.restore();
          } else g.drawImage(hs.cv, px - hs.ax, py - hs.ay);
          if (!behind) drawWeapon();
          if (lantern) {
            g.fillStyle = '#ffd772';
            g.fillRect(px - (flip ? -5 : 6), py - 8, 2, 3);
          }
          g.globalAlpha = 1;
          if (!mine) textC(g, p.name.slice(0, 12), px, py - 29, '#ffffff');
        },
      });
    }
    // shots
    for (const s of run.shots) {
      if (s.k === 'mark' || s.k === 'wave') continue;
      const px = Math.round(s.x * T - ox);
      const py = Math.round(s.y * T - oy);
      if (px < -8 || py < -8 || px > this.vw + 8 || py > this.vh + 8) continue;
      const ang = Math.atan2(s.vy, s.vx);
      const k = s.k;
      dr.push({
        y: s.y + 0.3,
        f: (g) => {
          if (k === 'arrow') {
            g.fillStyle = '#e6dcc0';
            for (let i = 0; i < 6; i++) g.fillRect(Math.round(px - Math.cos(ang) * i), Math.round(py - 6 - Math.sin(ang) * i), 1, 1);
            g.fillStyle = '#ffffff';
            g.fillRect(px, py - 6, 1, 1);
          } else if (k === 'axe') {
            const a = time * 20;
            g.fillStyle = '#d7dbe6';
            g.fillRect(Math.round(px + Math.cos(a) * 4) - 1, Math.round(py - 6 + Math.sin(a) * 4) - 1, 3, 3);
            g.fillRect(Math.round(px - Math.cos(a) * 4) - 1, Math.round(py - 6 - Math.sin(a) * 4) - 1, 3, 3);
            g.fillStyle = '#7a4e2b';
            g.fillRect(px - 1, py - 7, 2, 2);
          } else {
            const hostile = s.o === '';
            g.fillStyle = hostile ? (k === 'spit' ? '#b4f59a' : '#ff4a6a') : '#9be8ff';
            g.fillRect(px - 2, py - 8, 4, 4);
            g.fillRect(px - 1, py - 9, 2, 6);
            g.fillRect(px - 3, py - 7, 6, 2);
            g.fillStyle = '#ffffff';
            g.fillRect(px - 1, py - 7, 2, 2);
          }
        },
      });
    }
    dr.sort((a, b) => a.y - b.y);
    for (const d of dr) d.f(c);

    // roofs: on, unless you are indoors (in a room, in its doorway, or anywhere on a built floor); then every roof
    // comes off, so you see into every room of the house (and every other building) at once
    if (this.roofList.length) {
      const rm = rooms(run.world);
      const at = me ? String(Math.floor(me.y) * W + Math.floor(me.x)) : '';
      const fl = me ? run.world.floors[at] : undefined;
      const indoors = !!me && (rm.roof.has(at) || (!!fl && fl !== 'floorPath'));
      for (const [x, y] of this.roofList) {
        if (indoors || x < x0 || x > x1 || y < y0 || y > y1 + 1) continue;
        c.drawImage(roofSprite(y), x * T - ox, y * T - 10 - oy);
      }
    }

    // build cursor
    if (v.ghost) {
      const gx = v.ghost.x * T - ox;
      const gy = v.ghost.y * T - oy;
      c.fillStyle = v.ghost.remove ? 'rgba(255,90,90,0.4)' : v.ghost.ok ? 'rgba(140,255,160,0.35)' : 'rgba(255,90,90,0.4)';
      c.fillRect(gx, gy, T, T);
      c.strokeStyle = v.ghost.ok && !v.ghost.remove ? '#b4ffb0' : '#ff8a8a';
      c.lineWidth = 1;
      c.strokeRect(gx + 0.5, gy + 0.5, T - 1, T - 1);
      if (v.ghost.id && !v.ghost.remove) {
        const def = PIECE[v.ghost.id];
        c.globalAlpha = 0.7;
        if (def?.layer === 'floor') c.drawImage(floorSprite(v.ghost.id, 0), gx, gy);
        else {
          const s = pieceSprite(v.ghost.id);
          c.drawImage(s.cv, gx + 8 - s.ax, gy + 16 - s.ay);
        }
        c.globalAlpha = 1;
      }
    }
    if (v.target) {
      const tx = v.target.x * T - ox;
      const ty = v.target.y * T - oy;
      const b = Math.round(Math.sin(time * 5) * 1.5);
      c.fillStyle = '#ffd84a';
      c.fillRect(tx + 6, ty - 12 + b, 4, 3);
      c.fillRect(tx + 7, ty - 9 + b, 2, 1);
    }

    // swing arcs, rings, sparks
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i]!;
      a.life -= v.dt;
      if (a.life <= 0) {
        this.arcs.splice(i, 1);
        continue;
      }
      const pr = 1 - a.life / 0.14;
      c.fillStyle = `rgba(255,255,255,${0.75 * (1 - pr)})`;
      const steps = Math.max(6, Math.round(a.wide * a.r * 5));
      for (let k = 0; k <= steps; k++) {
        const ang = a.a - a.wide / 2 + (a.wide * k) / steps;
        const rr = a.r * T * (0.75 + 0.25 * pr);
        c.fillRect(Math.round(a.x * T - ox + Math.cos(ang) * rr), Math.round(a.y * T - oy - 7 + Math.sin(ang) * rr * 0.85), 2, 2);
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i]!;
      fl.life -= v.dt;
      if (fl.life <= 0) {
        this.flashes.splice(i, 1);
        continue;
      }
      const al = (fl.life / 0.22) * 0.7;
      const fx0 = fl.x * T - ox;
      const fy0 = fl.y * T - oy;
      c.fillStyle = `rgba(${fl.c},${al})`;
      if (fl.l > 0) {
        c.save();
        c.translate(fx0, fy0);
        c.rotate(fl.a);
        c.fillRect(0, (-fl.w * T) / 2, fl.l * T, fl.w * T);
        c.restore();
      } else {
        c.beginPath();
        if (fl.w < 6.28) c.moveTo(fx0, fy0);
        c.arc(fx0, fy0, fl.r * T, fl.a - fl.w / 2, fl.a + fl.w / 2);
        c.closePath();
        c.fill();
      }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]!;
      r.life -= v.dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const pr = 1 - r.life / r.max;
      c.fillStyle = `rgba(${r.c},${0.8 * (1 - pr)})`;
      const rr = r.r * T * (0.3 + 0.7 * pr);
      const steps = Math.max(10, Math.round(rr * 0.9));
      for (let k = 0; k < steps; k++) {
        const ang = (k / steps) * 6.283;
        c.fillRect(Math.round(r.x * T - ox + Math.cos(ang) * rr), Math.round(r.y * T - oy + Math.sin(ang) * rr * 0.8), 2, 2);
      }
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]!;
      p.life -= v.dt;
      if (p.life <= 0) {
        this.parts[i] = this.parts[this.parts.length - 1]!;
        this.parts.pop();
        continue;
      }
      p.vy += p.g * v.dt;
      p.x += p.vx * v.dt;
      p.y += p.vy * v.dt;
      c.fillStyle = p.c;
      c.fillRect(Math.round(p.x * T - ox), Math.round(p.y * T - oy), p.s, p.s);
    }

    this.lighting(v, ox, oy, x0, y0, x1, y1);
    this.ambient(v, me ? Math.min(5, biomeAt(seed, Math.floor(me.x), Math.floor(me.y))) : 0);

    // words that float up
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]!;
      f.life -= v.dt;
      if (f.life <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
      const pr = 1 - f.life / f.max;
      const fx = Math.round(f.x * T - ox - textW(f.s) / 2);
      const fy = Math.round(f.y * T - oy - pr * (f.big ? 16 : 12));
      c.globalAlpha = Math.min(1, f.life * 4);
      text(c, f.s, fx, fy, f.c);
      c.globalAlpha = 1;
    }
  }

  /** is a den's mini-boss home? (it comes back a day after it falls) */
  private denHome(run: Run, x: number, y: number): boolean {
    for (const p of poisNear(run.world.seed, x, y, 1)) if (p.t === 'den' && p.x === x && p.y === y) {
      const last = run.flags[`den_${p.key}`];
      return last === undefined || run.t - last >= B.mini.respawn;
    }
    return true;
  }

  private isUsed(used: Record<string, 1>, seed: number, x: number, y: number, what: string): boolean {
    // chests and spirits stand at the centre of their point of interest
    for (const p of poisNear(seed, x, y, 1)) if (p.x === x && p.y === y) return !!used[p.key + '#' + what];
    return false;
  }

  /** a circle on the ground: faint at first, filling as the wind-up runs (pr 0..1); `held`: solid, white-edged */
  private warn(c: CanvasRenderingContext2D, x: number, y: number, r: number, pr: number, rgb = '255,60,70', held = false): void {
    const s = warnSprite(rgb);
    const d = r * 2;
    c.globalAlpha = held ? 0.6 : 0.25 + 0.2 * pr;
    c.drawImage(s, Math.round(x - r), Math.round(y - r), Math.round(d), Math.round(d));
    c.globalAlpha = 0.5 + 0.4 * pr;
    const ir = r * pr;
    c.drawImage(s, Math.round(x - ir), Math.round(y - ir), Math.round(ir * 2), Math.round(ir * 2));
    c.globalAlpha = 1;
    if (held)
      this.edge(c, () => {
        c.beginPath();
        c.arc(x, y, Math.max(1, r), 0, 6.2832);
      });
  }
  /** a wedge from x, y facing `a`, `w` radians wide, `r` pixels long */
  private wedge(c: CanvasRenderingContext2D, x: number, y: number, a: number, w: number, r: number, pr: number, held: boolean): void {
    const path = (rr: number): void => {
      c.beginPath();
      if (w < 6.28) c.moveTo(x, y);
      c.arc(x, y, Math.max(1, rr), a - w / 2, a + w / 2);
      c.closePath();
    };
    c.fillStyle = `rgba(255,60,70,${held ? 0.42 : 0.14 + 0.12 * pr})`;
    path(r);
    c.fill();
    c.fillStyle = 'rgba(255,60,70,0.3)';
    path(r * pr);
    c.fill();
    if (held) this.edge(c, () => path(r));
  }
  /** a lane from x, y heading `a`, `l` pixels long and `w` wide */
  private lane(c: CanvasRenderingContext2D, x: number, y: number, a: number, l: number, w: number, pr: number, held: boolean): void {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = `rgba(255,60,70,${held ? 0.42 : 0.14 + 0.12 * pr})`;
    c.fillRect(0, -w / 2, l, w);
    c.fillStyle = 'rgba(255,60,70,0.3)';
    c.fillRect(0, -w / 2, l * pr, w);
    if (held) {
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = 1.5;
      c.strokeRect(0, -w / 2, l, w);
    }
    c.restore();
  }
  private edge(c: CanvasRenderingContext2D, path: () => void): void {
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.lineWidth = 1.5;
    path();
    c.stroke();
  }

  /** night and gloom: a darkness sheet with holes for every light, then a little coloured glow on top */
  private lighting(v: View, ox: number, oy: number, x0: number, y0: number, x1: number, y1: number): void {
    const { run, time } = v;
    const me = run.players[v.me];
    const b = me ? Math.min(5, biomeAt(run.world.seed, Math.floor(me.x), Math.floor(me.y))) : 0;
    const blighted = me ? ringDist(run.world.seed, me.x, me.y) > blightEdge(run.hunt) : false;
    const bd = BIOMES[blighted ? 5 : b]!;
    const night = darkness(clock(run.t, run.dayOff));
    const target = Math.min(0.86, Math.max(night * 0.8, bd.gloom * 0.55) + (run.king === 1 ? 0.12 : 0));
    this.dark += (target - this.dark) * Math.min(1, v.dt * 1.5);
    const d = this.dark;
    const c = this.c;
    const lights: [number, number, number, string][] = [];
    const add = (x: number, y: number, r: number, rgb: string): void => {
      if (x < x0 - r || x > x1 + r || y < y0 - r || y > y1 + r) return;
      lights.push([x * T - ox, y * T - oy, r * T, rgb]);
    };
    const flick = 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 23) * 0.02;
    for (const so of stones(run)) add(so.x, so.y - 0.8, so.clean ? 9 : 6 + Math.sin(time * 2) * 0.4, so.clean ? '190,240,255' : '195,92,255');
    for (const id in run.players) {
      const p = run.players[id]!;
      if (!p.on || p.dead > 0) continue;
      const lan = p.eq.offhand && BASE[p.eq.offhand.b]?.kind === 'lantern';
      add(p.x, p.y - 0.5, lan ? 7.5 : 4.2, lan ? '255,215,130' : '255,236,200');
    }
    for (const [x, y, r, rgb] of pieceIndex(run.world).lights) add(x + 0.5, y + 0.2, r * flick, rgb);
    for (const e of run.enemies) {
      const def = ENEMY[e.k]!;
      if (def.glow) add(e.x, e.y - 0.5, 1.6 + def.size, def.glow);
      else if (e.k === 'king') add(e.x, e.y - 2, 3, '255,40,60');
    }
    for (const s of run.shots) if (s.k !== 'wave') add(s.x, s.y - 0.4, s.k === 'mark' ? s.r + 0.6 : 1.6, s.o === '' ? '255,90,110' : '150,230,255');
    if (d > 0.03 && v.settings.light) {
      const lc = this.lc;
      const lw = this.light.width;
      const lh = this.light.height;
      lc.globalCompositeOperation = 'source-over';
      lc.clearRect(0, 0, lw, lh);
      lc.fillStyle = `rgba(${bd.night},${d})`;
      lc.fillRect(0, 0, lw, lh);
      lc.globalCompositeOperation = 'destination-out';
      const hole = glowSprite('255,255,255', 128);
      for (const [x, y, r] of lights) lc.drawImage(hole, (x - r) / 2, (y - r) / 2, r, r);
      c.imageSmoothingEnabled = true;
      c.drawImage(this.light, 0, 0, lw * 2, lh * 2);
      c.imageSmoothingEnabled = false;
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.22 * Math.min(1, d * 1.6);
      for (const [x, y, r, rgb] of lights) {
        const g = glowSprite(rgb, 64);
        c.drawImage(g, x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4);
      }
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    } else if (v.settings.light) {
      // by day only the Soulstone and magic glow a little
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.16;
      const [x, y, r, rgb] = lights[0] ?? [0, 0, 0, ''];
      if (r) c.drawImage(glowSprite(rgb, 64), x - r * 0.6, y - r * 0.6, r * 1.2, r * 1.2);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
  }

  /** drifting bits in the air: fireflies, snow, embers, ash */
  private ambient(v: View, biome: number): void {
    if (!v.settings.motion) return;
    const c = this.c;
    const night = this.dark > 0.3;
    const kind = biome === 3 ? 'snow' : biome === 4 ? 'ember' : biome === 5 ? 'ash' : biome === 2 ? 'mist' : night ? 'fly' : 'none';
    if (kind === 'none') return;
    const n = kind === 'snow' ? 40 : kind === 'fly' ? 14 : 24;
    for (let i = 0; i < n; i++) {
      const w = this.weather[i]!;
      if (kind === 'snow') {
        w.y += v.dt * 0.12 * w.v;
        w.x += v.dt * 0.03 * Math.sin(v.time + i);
      } else if (kind === 'ember') {
        w.y -= v.dt * 0.1 * w.v;
        w.x += v.dt * 0.04 * Math.sin(v.time * 2 + i);
      } else if (kind === 'ash' || kind === 'mist') {
        w.y += v.dt * 0.03 * w.v;
        w.x += v.dt * 0.05 * w.v;
      } else {
        w.x += v.dt * 0.03 * Math.sin(v.time * 0.7 + i * 2);
        w.y += v.dt * 0.03 * Math.cos(v.time * 0.9 + i);
      }
      w.x = (w.x + 1) % 1;
      w.y = (w.y + 1) % 1;
      const px = Math.round(w.x * this.vw);
      const py = Math.round(w.y * this.vh);
      if (kind === 'fly') {
        if (Math.sin(v.time * 3 + i * 1.7) < 0) continue;
        c.fillStyle = '#eaff8a';
      } else c.fillStyle = kind === 'snow' ? '#ffffff' : kind === 'ember' ? (i % 2 ? '#ff7a1a' : '#ffd26a') : kind === 'mist' ? 'rgba(200,230,210,0.5)' : 'rgba(170,150,190,0.6)';
      c.fillRect(px, py, kind === 'mist' ? 2 : 1, 1);
    }
  }
}

function warnSprite(rgb: string): HTMLCanvasElement {
  return cached(`warn:${rgb}`, () => {
    const cv = makeCanvas(64, 64);
    const g = cv.getContext('2d')!;
    g.fillStyle = `rgba(${rgb},0.55)`;
    g.beginPath();
    g.arc(32, 32, 31, 0, 6.3);
    g.fill();
    g.strokeStyle = `rgba(${rgb},1)`;
    g.lineWidth = 2;
    g.stroke();
    return { cv, ax: 32, ay: 32 };
  }).cv;
}
