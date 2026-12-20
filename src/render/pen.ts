// A tiny pixel-art pen. All of the game's art is drawn with it in code and cached as small canvases
// (src/render/sprites.ts, actors.ts); nothing is loaded from image files.
import { makeCanvas } from './pixel';

export interface Sprite {
  cv: HTMLCanvasElement;
  /** where the feet are (the point that sits on the ground) */
  ax: number;
  ay: number;
}

export class Pen {
  cv: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  constructor(w: number, h: number) {
    this.cv = makeCanvas(w, h);
    this.c = this.cv.getContext('2d')!;
  }
  px(x: number, y: number, col: string): void {
    this.c.fillStyle = col;
    this.c.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  rect(x: number, y: number, w: number, h: number, col: string): void {
    this.c.fillStyle = col;
    this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  ell(cx: number, cy: number, rx: number, ry: number, col: string): void {
    this.c.fillStyle = col;
    for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++)
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.c.fillRect(x, y, 1, 1);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, col: string): void {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    this.c.fillStyle = col;
    for (let i = 0; i < 400; i++) {
      this.c.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * e;
      if (e2 >= dy) {
        e += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        e += dx;
        y0 += sy;
      }
    }
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, col: string): void {
    this.c.fillStyle = col;
    const x0 = Math.floor(Math.min(ax, bx, cx));
    const x1 = Math.ceil(Math.max(ax, bx, cx));
    const y0 = Math.floor(Math.min(ay, by, cy));
    const y1 = Math.ceil(Math.max(ay, by, cy));
    const ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (!ar) return;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const p = x + 0.5;
        const q = y + 0.5;
        const w0 = ((bx - ax) * (q - ay) - (p - ax) * (by - ay)) / ar;
        const w1 = ((cx - bx) * (q - by) - (p - bx) * (cy - by)) / ar;
        const w2 = ((ax - cx) * (q - cy) - (p - cx) * (ay - cy)) / ar;
        if (w0 >= 0 && w1 >= 0 && w2 >= 0) this.c.fillRect(x, y, 1, 1);
      }
  }
  /** rows of characters, one colour per character ('.' is empty); k draws each pixel k×k */
  spr(rows: readonly string[], pal: Record<string, string>, x: number, y: number, flip = false, k = 1): void {
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r]!;
      for (let c = 0; c < row.length; c++) {
        const ch = row[flip ? row.length - 1 - c : c]!;
        const col = pal[ch];
        if (ch !== '.' && col) {
          this.c.fillStyle = col;
          this.c.fillRect(Math.round(x + c * k), Math.round(y + r * k), k, k);
        }
      }
    }
  }
  alpha(a: number): void {
    this.c.globalAlpha = a;
  }
  /** a 1-pixel outline around everything drawn so far */
  outline(col: string): void {
    const { width: w, height: h } = this.cv;
    const img = this.c.getImageData(0, 0, w, h);
    const d = img.data;
    const solid = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3]! > 100;
    const add: number[] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) add.push(x, y);
    this.c.fillStyle = col;
    for (let i = 0; i < add.length; i += 2) this.c.fillRect(add[i]!, add[i + 1]!, 1, 1);
  }
  sprite(ax: number, ay: number): Sprite {
    return { cv: this.cv, ax, ay };
  }
}

const cache = new Map<string, Sprite>();
export function cached(key: string, make: () => Sprite): Sprite {
  let s = cache.get(key);
  if (!s) {
    s = make();
    cache.set(key, s);
  }
  return s;
}

/** a white (or coloured) silhouette of a sprite, for hurt flashes */
export function silhouette(s: Sprite, col = '#ffffff'): Sprite {
  const cv = makeCanvas(s.cv.width, s.cv.height);
  const c = cv.getContext('2d')!;
  c.drawImage(s.cv, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = col;
  c.fillRect(0, 0, cv.width, cv.height);
  return { cv, ax: s.ax, ay: s.ay };
}

export function flipped(s: Sprite): Sprite {
  const cv = makeCanvas(s.cv.width, s.cv.height);
  const c = cv.getContext('2d')!;
  c.translate(cv.width, 0);
  c.scale(-1, 1);
  c.drawImage(s.cv, 0, 0);
  return { cv, ax: s.cv.width - s.ax, ay: s.ay };
}

/** a soft round glow, drawn once and reused for every light of that colour */
export function glowSprite(rgb: string, size = 64): HTMLCanvasElement {
  return cached(`glow:${rgb}:${size}`, () => {
    const cv = makeCanvas(size, size);
    const c = cv.getContext('2d')!;
    const g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.45, `rgba(${rgb},0.5)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    return { cv, ax: size / 2, ay: size / 2 };
  }).cv;
}

export function hashN(x: number, y: number, s = 0): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
