// A tiny pixel-art toolkit: rasters of colours with shape fills, automatic outlines and soft shading, turned into
// cached canvases. All of the game's art is drawn with this in code (src/render/sprites/*).

export type Px = string | 0;

export class Raster {
  w: number;
  h: number;
  px: Px[];
  /** which pixels belong to the main body (for shading) */
  body: Uint8Array;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(0);
    this.body = new Uint8Array(w * h);
  }
  get(x: number, y: number): Px {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.px[y * this.w + x]!;
  }
  set(x: number, y: number, c: Px, body = false): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
    if (body) this.body[y * this.w + x] = 1;
  }
  /** only where something is already drawn */
  paint(x: number, y: number, c: Px): void {
    if (this.get(Math.round(x), Math.round(y))) this.set(x, y, c);
  }
  rect(x: number, y: number, w: number, h: number, c: Px, body = false): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c, body);
  }
  /** filled ellipse centred at (cx, cy) with radii (rx, ry), pixel centres tested */
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Px, body = false, onlyOver = false): void {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) {
          if (onlyOver) this.paint(x, y, c);
          else this.set(x, y, c, body);
        }
      }
  }
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, c: Px, body = false): void {
    const minX = Math.floor(Math.min(ax, bx, cx));
    const maxX = Math.ceil(Math.max(ax, bx, cx));
    const minY = Math.floor(Math.min(ay, by, cy));
    const maxY = Math.ceil(Math.max(ay, by, cy));
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const w0 = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
        const w1 = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 >= -0.01 && w1 >= -0.01 && w2 >= -0.01) this.set(x, y, c, body);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Px): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  /** 1px outline around everything drawn */
  outline(c: string): void {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
      }
    for (const i of add) this.px[i] = c;
  }
  /** shade the body: darker toward the bottom-right edge, a little lighter top-left */
  shade(cx: number, cy: number, rx: number, ry: number, base: string, dark: string, light: string): void {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const i = y * this.w + x;
        if (!this.body[i] || this.px[i] !== base) continue;
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const r = Math.sqrt(dx * dx + dy * dy);
        if (r > 0.72 && dx * 0.6 + dy > 0.45) this.px[i] = dark;
        else if (r > 0.55 && dx * 0.6 + dy < -0.75) this.px[i] = light;
      }
  }
  flipX(): Raster {
    const r = new Raster(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) r.px[y * this.w + x] = this.px[y * this.w + (this.w - 1 - x)]!;
    return r;
  }
  /** a solid-colour copy (silhouettes, shadows) */
  solid(c: string): Raster {
    const r = new Raster(this.w, this.h);
    for (let i = 0; i < this.px.length; i++) if (this.px[i]) r.px[i] = c;
    return r;
  }
  toCanvas(scale = 1): HTMLCanvasElement {
    const cv = makeCanvas(this.w * scale, this.h * scale);
    const ctx = cv.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    for (let i = 0; i < this.px.length; i++) {
      const c = this.px[i];
      if (!c) continue;
      const [r, g, b, a] = rgba(c);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = a;
    }
    if (scale === 1) ctx.putImageData(img, 0, 0);
    else {
      const tmp = makeCanvas(this.w, this.h);
      tmp.getContext('2d')!.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, this.w * scale, this.h * scale);
    }
    return cv;
  }
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

const rgbaCache = new Map<string, [number, number, number, number]>();
export function rgba(c: string): [number, number, number, number] {
  let v = rgbaCache.get(c);
  if (v) return v;
  let s = c.replace('#', '');
  if (s.length === 3) s = s.split('').map((x) => x + x).join('');
  const r = parseInt(s.slice(0, 2), 16);
  const g = parseInt(s.slice(2, 4), 16);
  const b = parseInt(s.slice(4, 6), 16);
  const a = s.length >= 8 ? parseInt(s.slice(6, 8), 16) : 255;
  v = [r, g, b, a];
  rgbaCache.set(c, v);
  return v;
}

/** mix a colour toward black (amt < 0) or white (amt > 0) */
export function tint(c: string, amt: number): string {
  const [r, g, b] = rgba(c);
  const f = (x: number): number => Math.round(amt < 0 ? x * (1 + amt) : x + (255 - x) * amt);
  return '#' + [f(r), f(g), f(b)].map((x) => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('');
}

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgba(a);
  const [r2, g2, b2] = rgba(b);
  const f = (x: number, y: number): string => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return '#' + f(r1, r2) + f(g1, g2) + f(b1, b2);
}

/** deterministic noise for scenery */
export function noise(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** a cache of generated canvases */
export class SpriteCache {
  private map = new Map<string, HTMLCanvasElement>();
  get(key: string, make: () => HTMLCanvasElement): HTMLCanvasElement {
    let c = this.map.get(key);
    if (!c) {
      c = make();
      this.map.set(key, c);
      if (this.map.size > 3000) {
        // drop the oldest quarter
        const keys = [...this.map.keys()].slice(0, 750);
        for (const k of keys) this.map.delete(k);
      }
    }
    return c;
  }
  clear(): void {
    this.map.clear();
  }
}

export const sprites = new SpriteCache();

// ---- a 3×5 pixel font for numbers and short words drawn on the canvas

const GLYPHS: Record<string, string> = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
  '.': '000000000000010', '+': '000010111010000', '-': '000000111000000', '×': '000101010101000', '!': '010010010000010',
  K: '101110100110101', M: '101111111101101', B: '110101110101110', T: '111010010010010', Q: '111101101111011',
  a: '000011101101011', i: '010000010010010', x: '000101010101000', S: '111100111001111', p: '000110101110100',
  c: '000111100100111', d: '001011101101011', e: '000111111100011', g: '000111101011110', n: '000110101101101', o: '000111101101111',
  r: '000111100100100', s: '000011110011110', t: '010111010010011', u: '000101101101111', v: '000101101101010', y: '000101111001110',
  z: '000111011110111', ' ': '000000000000000', '?': '111001011000010', '/': '001001010100100', ':': '000010000010000',
};

export function textWidth(s: string): number {
  return s.length * 4 - 1;
}

export function drawText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, outline?: string): void {
  const draw = (ox: number, oy: number, c: string): void => {
    ctx.fillStyle = c;
    let cx = x + ox;
    for (const ch of s) {
      const g = GLYPHS[ch] ?? GLYPHS['?']!;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === '1') ctx.fillRect(cx + i, y + oy + j, 1, 1);
      cx += 4;
    }
  };
  if (outline) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) draw(ox, oy, outline);
  draw(0, 0, color);
}

/**
 * How big to draw a W×H pixel scene in a box. Whole device pixels per art pixel when that fills the box well (crisp);
 * when it would waste a lot of room (low-density screens), fill the box and let the browser upscale with nearest
 * neighbour (pixelated) from the next whole scale up.
 */
export function fitScale(box: { w: number; h: number }, dpr: number, W: number, H: number): { s: number; cssW: number; cssH: number } {
  // always fill the space (full width on a phone, owner's request): draw at the next whole scale up and let the
  // browser scale it down to fit, pixelated, so it stays crisp
  const fit = Math.min((box.w * dpr) / W, (box.h * dpr) / H);
  const s = Math.max(1, Math.ceil(fit - 0.001));
  return { s, cssW: (W * fit) / dpr, cssH: (H * fit) / dpr };
}
