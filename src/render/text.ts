// A complete 3×5 pixel font for the little words drawn in the world (damage numbers, names, "Freed!").
const G: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111',
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
  '.': '000000000000010', ',': '000000000010100', '+': '000010111010000', '-': '000000111000000', '!': '010010010000010', '?': '111001011000010',
  '/': '001001010100100', ':': '000010000010000', "'": '010010000000000', '%': '101001010100101', '…': '000000000000101', ' ': '000000000000000',
};

export const textW = (s: string): number => s.length * 4 - 1;

export function text(ctx: CanvasRenderingContext2D, str: string, x: number, y: number, color: string, outline: string | null = '#1a1020'): void {
  const s = str.toUpperCase();
  x = Math.round(x);
  y = Math.round(y);
  const draw = (ox: number, oy: number, c: string): void => {
    ctx.fillStyle = c;
    let cx = x + ox;
    for (const ch of s) {
      const g = G[ch] ?? G['?']!;
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g.charCodeAt(j * 3 + i) === 49) ctx.fillRect(cx + i, y + oy + j, 1, 1);
      cx += 4;
    }
  };
  if (outline) {
    draw(-1, 0, outline);
    draw(1, 0, outline);
    draw(0, -1, outline);
    draw(0, 1, outline);
  }
  draw(0, 0, color);
}

export const textC = (ctx: CanvasRenderingContext2D, s: string, cx: number, y: number, color: string, outline: string | null = '#1a1020'): void => text(ctx, s, cx - textW(s) / 2, y, color, outline);

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'Ud', 'Dd', 'Td'];
/** 1234 -> 1.23K, up to tredecillions, then powers of ten */
export function fmt(n: number): string {
  if (!isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n);
  if (n < 10) {
    const r = Math.floor(n * 10 + 1e-6) / 10;
    return r % 1 ? r.toFixed(1) : String(r);
  }
  if (n < 1000) return String(Math.floor(n + 1e-6));
  const e = Math.floor(Math.log10(n) / 3);
  if (e >= UNITS.length) return n.toExponential(2).replace('+', '');
  const v = n / Math.pow(1000, e);
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + UNITS[e];
}

export function fmtTime(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
