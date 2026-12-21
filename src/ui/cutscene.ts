// Plays the story scenes (src/data/story.ts): a painted backdrop, little actors, and a caption.
// Any key or click moves on; Esc skips the scene. When Mister Hush raises his blade over children, the picture
// cuts to black before anything lands: the 'cutBlack' shots do that here.
import { BIOMES } from '../data/biomes';
import { ENEMY } from '../data/enemies';
import { CUTSCENES, type Actor, type Bg, type Shot } from '../data/story';
import { childSprite, creatureSprite } from '../render/actors';
import { heroSprite } from '../render/hero';
import { PRESETS } from '../data/looks';
import type { Look } from '../core/types';
import { makeCanvas, mix } from '../render/pixel';
import { type Sprite, hashN } from '../render/pen';
import { hutSprite, pieceSprite, stoneSprite, treeSprite } from '../render/sprites';
import { h } from './dom';

const W = 320;
const H = 180;
const GROUND = 132;

const backs = new Map<string, HTMLCanvasElement>();
const BG_BIOME: Record<Bg, number> = { meadow: 0, home: 0, woods: 1, mire: 2, frost: 3, cinder: 4, hollow: 5, void: 5, black: 5 };

function backdrop(bg: Bg, time: string): HTMLCanvasElement {
  const k = bg + time;
  let cv = backs.get(k);
  if (cv) return cv;
  cv = makeCanvas(W, H);
  backs.set(k, cv);
  const c = cv.getContext('2d')!;
  if (bg === 'black') {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    return cv;
  }
  const b = BG_BIOME[bg];
  const pal = BIOMES[b]!.pal;
  const sky = bg === 'void' ? ['#05020c', '#1a0a2e', '#3a1466'] : time === 'night' ? ['#0b0a24', '#1c1a4a', '#3a2f6a'] : time === 'dusk' ? ['#3a2a66', '#c2586a', '#ffb866'] : b >= 4 ? ['#2a1420', '#6a2a2a', '#c2603a'] : ['#4a9ae0', '#8fcaf5', '#d7f0ff'];
  // banded sky (flat bands read as pixel art and cost nothing)
  for (let y = 0; y < GROUND; y++) {
    const t = y / GROUND;
    c.fillStyle = t < 0.5 ? mix(sky[0]!, sky[1]!, Math.round(t * 2 * 6) / 6) : mix(sky[1]!, sky[2]!, Math.round((t - 0.5) * 2 * 6) / 6);
    c.fillRect(0, y, W, 1);
  }
  if (bg === 'void') {
    for (let i = 0; i < 90; i++) {
      c.fillStyle = hashN(i, 3, 7) > 0.8 ? '#e6a6ff' : '#6a4a9a';
      c.fillRect(Math.floor(hashN(i, 1, 7) * W), Math.floor(hashN(i, 2, 7) * H), 1, 1);
    }
    c.fillStyle = '#12081f';
    c.fillRect(0, GROUND, W, H - GROUND);
    return cv;
  }
  if (time === 'night') for (let i = 0; i < 50; i++) {
    c.fillStyle = '#fff3d0';
    c.fillRect(Math.floor(hashN(i, 1, 3) * W), Math.floor(hashN(i, 2, 3) * GROUND * 0.7), 1, 1);
  }
  // sun or moon
  c.fillStyle = time === 'night' ? '#e8ecff' : time === 'dusk' ? '#ffd27a' : '#fff3b0';
  const sx = time === 'dusk' ? 250 : 60;
  const sy = time === 'dusk' ? 96 : 34;
  for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y <= 81) c.fillRect(sx + x, sy + y, 1, 1);
  // far hills
  const dim = time === 'night' ? 0.55 : time === 'dusk' ? 0.3 : 0;
  const hill = (base: number, amp: number, col: string, seed: number): void => {
    c.fillStyle = mix(col, '#0b0a24', dim);
    for (let x = 0; x < W; x++) {
      const yy = base + Math.sin(x * 0.02 + seed) * amp + Math.sin(x * 0.053 + seed * 2) * amp * 0.4;
      c.fillRect(x, Math.round(yy), 1, GROUND - Math.round(yy));
    }
  };
  hill(96, 12, mix(pal.gd, sky[2]!, 0.5), b);
  hill(112, 8, pal.gd, b + 4);
  // ground
  c.fillStyle = mix(pal.g1, '#0b0a24', dim);
  c.fillRect(0, GROUND, W, H - GROUND);
  c.fillStyle = mix(pal.g2, '#0b0a24', dim);
  for (let i = 0; i < 260; i++) c.fillRect(Math.floor(hashN(i, 5, b) * W), GROUND + Math.floor(hashN(i, 6, b) * (H - GROUND)), 2, 1);
  c.fillStyle = mix(pal.gd, '#0b0a24', dim);
  c.fillRect(0, GROUND, W, 1);
  // trees along the back
  const put = (s: Sprite, x: number, y: number, sc = 1): void => c.drawImage(s.cv, Math.round(x - s.ax * sc), Math.round(y - s.ay * sc), s.cv.width * sc, s.cv.height * sc);
  for (let i = 0; i < 9; i++) {
    const x = 10 + i * 38 + hashN(i, 9, b) * 14;
    if (bg === 'home' && x > 90 && x < 240) continue;
    put(treeSprite(b, i % 3, bg === 'hollow'), x, GROUND + 2 + hashN(i, 8, b) * 3, 1);
  }
  if (bg === 'home') {
    put(hutSprite(0), 118, GROUND + 3, 1.5);
    put(hutSprite(1), 206, GROUND + 2, 1.5);
  }
  if (dim) {
    c.fillStyle = `rgba(11,10,36,${dim * 0.35})`;
    c.fillRect(0, 0, W, H);
  }
  return cv;
}

function actorSprite(a: Actor, t: number, i: number): { s: Sprite; sc: number } {
  const fr = Math.floor(t * 4) % 2;
  const who = a.who;
  if (who === 'hero') return { s: heroSprite(heroLook, a.flip ? 3 : 1, a.to !== undefined ? fr : 0, -1, -1, -1), sc: 2 };
  if (who === 'villager') return { s: heroSprite(PRESETS[(i * 3 + 5) % 8]!, a.flip ? 3 : 1, a.to !== undefined ? fr : 0, -1, -1, -1), sc: 2 };
  if (who === 'child') return { s: childSprite(i % 3, false), sc: 2 };
  if (who === 'ghost') return { s: childSprite(i % 3, true), sc: 2 };
  if (who === 'stone') return { s: stoneSprite(2, false), sc: 1.5 };
  if (who === 'cleanstone') return { s: stoneSprite(0, true), sc: 1.5 };
  if (who === 'rift') return { s: pieceSprite('rift'), sc: 2 };
  if (who === 'cannon') return { s: pieceSprite('cannon'), sc: 2 };
  const id = who.startsWith('boss:') ? who.slice(5) : who;
  const def = ENEMY[id] ?? ENEMY.thrall!;
  const cs = creatureSprite(def, a.anim === 'windup' ? 2 : fr);
  return { s: a.flip ? cs.sf : cs.s, sc: id === 'king' ? 1 : def.boss ? 1 : 2 };
}

let heroLook: Look = PRESETS[0]!;

export class CutscenePlayer {
  private el: HTMLElement | null = null;
  private cv!: HTMLCanvasElement;
  private cap!: HTMLElement;
  private ttl!: HTMLElement;
  private shots: Shot[] = [];
  private i = 0;
  private t = 0;
  private done: (() => void) | null = null;
  private queue: [string, () => void][] = [];
  private armed = 0;
  onSfx: (name: string) => void = () => {};
  /** after a scene ends and the next one queued (if any) has started */
  onEnd: () => void = () => {};

  constructor(private parent: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (!this.el || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.stopPropagation();
      e.preventDefault();
      if (e.code === 'Escape') this.finish();
      else this.next();
    }, true);
  }

  get playing(): boolean {
    return !!this.el;
  }

  /** play a scene (queued behind any scene already showing); `then` runs when it ends or is skipped */
  play(id: string, look: Look, then: () => void = () => {}): void {
    if (!CUTSCENES[id]) {
      then();
      return;
    }
    if (this.el) {
      if (this.queue.length < 3) this.queue.push([id, then]);
      else then();
      return;
    }
    heroLook = look;
    const sc = CUTSCENES[id]!;
    this.shots = sc.shots;
    this.i = 0;
    this.t = 0;
    this.done = then;
    this.cv = h('canvas', { width: W, height: H });
    this.cap = h('div', { class: 'cap', role: 'status' });
    this.ttl = h('div', { class: 'ttl', text: sc.title ?? '' });
    this.el = this.parent.appendChild(h('div', { id: 'cut', click: () => this.next() }, this.cv, this.ttl, this.cap,
      h('button', { class: 'skip small', text: 'Skip (Esc)', click: (e) => {
        e.stopPropagation();
        this.finish();
      } })));
    this.armed = performance.now() + 350;
    this.enter();
  }

  private enter(): void {
    const s = this.shots[this.i];
    if (!s) return;
    this.cap.textContent = s.text;
    if (this.i > 0) this.ttl.textContent = '';
    if (s.sfx) this.onSfx(s.sfx);
  }

  private dur(s: Shot): number {
    return s.dur ?? Math.max(3.2, 1.6 + s.text.length * 0.055);
  }

  /** a controller button or key was pressed */
  next(): void {
    if (!this.el || performance.now() < this.armed) return;
    this.armed = performance.now() + 250;
    const s = this.shots[this.i];
    // a first press on a cut-to-black shot goes to the black, not past it
    if (s?.fx === 'cutBlack' && this.t < this.dur(s) * 0.62) {
      this.t = this.dur(s) * 0.62;
      return;
    }
    this.i++;
    this.t = 0;
    if (this.i >= this.shots.length) this.finish();
    else this.enter();
  }

  finish(): void {
    if (!this.el) return;
    this.el.remove();
    this.el = null;
    const d = this.done;
    this.done = null;
    d?.();
    const q = this.queue.shift();
    if (q) this.play(q[0], heroLook, q[1]);
    this.onEnd();
  }

  frame(dt: number): void {
    if (!this.el) return;
    const s = this.shots[this.i];
    if (!s) return;
    this.t += dt;
    const d = this.dur(s);
    const c = this.cv.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    const k = Math.min(1, this.t / d);
    const black = s.fx === 'cutBlack' && k >= 0.62;
    if (black || s.bg === 'black') {
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
    } else {
      const sh = s.fx === 'shake' ? Math.round(Math.sin(this.t * 40) * 2) : 0;
      c.drawImage(backdrop(s.bg, s.time ?? 'day'), sh, 0);
      (s.actors ?? []).forEach((a, i) => {
        const { s: sp, sc } = actorSprite(a, this.t, i);
        let x = (a.to !== undefined ? a.x + (a.to - a.x) * Math.min(1, k * 1.25) : a.x) * W + sh;
        let y = GROUND + 4 + (i % 3) * 3;
        let alpha = 1;
        if (a.anim === 'float' || a.who === 'ghost') y -= 6 + Math.sin(this.t * 2 + i) * 3;
        if (a.anim === 'shake' || a.anim === 'cower') x += Math.round(Math.sin(this.t * 30 + i) * 1);
        if (a.anim === 'cheer') y -= Math.abs(Math.sin(this.t * 6 + i)) * 4;
        if (a.anim === 'kneel' || a.anim === 'cower') y += 3;
        if (a.anim === 'windup') y -= Math.min(4, k * 8);
        if (a.anim === 'fade') alpha = Math.max(0, 1 - k * 1.2);
        if (a.who === 'ghost') alpha *= 0.8;
        c.globalAlpha = alpha;
        c.drawImage(sp.cv, Math.round(x - sp.ax * sc), Math.round(y - sp.ay * sc), sp.cv.width * sc, sp.cv.height * sc);
        c.globalAlpha = 1;
      });
      if (s.fx === 'red') {
        c.fillStyle = 'rgba(120,0,20,0.28)';
        c.fillRect(0, 0, W, H);
      }
      if (s.fx === 'flash' && this.t < 0.5) {
        c.fillStyle = `rgba(255,255,255,${1 - this.t * 2})`;
        c.fillRect(0, 0, W, H);
      }
      if (s.fx === 'fadeIn' && this.t < 1.2) {
        c.fillStyle = `rgba(0,0,0,${1 - this.t / 1.2})`;
        c.fillRect(0, 0, W, H);
      }
    }
    if (this.t >= d + (this.i === this.shots.length - 1 ? 1.5 : 0.4)) {
      this.armed = 0;
      this.next();
    }
  }
}
