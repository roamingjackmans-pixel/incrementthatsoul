// Maps as data: a world's fog of war is FOG_N x FOG_N cells (8 x 8 tiles each), seen or not, kept as runs of unseen
// and seen cells in base 36 ("12a,3,40..."). Your own fog lives in your save (src/ui/fog.ts); a Map Table keeps the
// charts brought to it on its piece (Piece.m), the union of everyone's who used it.
import { W } from './world';

/** cells a side */
export const FOG_N = 256;
/** tiles a cell side */
export const FOG_STEP = W / FOG_N;

/** runs of hidden and seen cells, alternating and starting with hidden, in base 36 */
export function encodeFog(seen: Uint8Array): string {
  const out: string[] = [];
  let cur = 0;
  let n = 0;
  for (let i = 0; i < seen.length; i++) {
    const v = seen[i] ? 1 : 0;
    if (v === cur) n++;
    else {
      out.push(n.toString(36));
      cur = v;
      n = 1;
    }
  }
  out.push(n.toString(36));
  return out.join(',');
}

export function decodeFog(s: string | undefined, size = FOG_N * FOG_N): Uint8Array {
  const seen = new Uint8Array(size);
  if (!s) return seen;
  let i = 0;
  let v = 0;
  for (const part of s.split(',')) {
    const n = parseInt(part, 36);
    if (!(n >= 0)) break;
    if (v) seen.fill(1, i, Math.min(size, i + n));
    i += n;
    v ^= 1;
    if (i >= size) break;
  }
  return seen;
}

/** every cell seen on either chart */
export function mergeCharts(a: string | undefined, b: string | undefined): string {
  const x = decodeFog(a);
  const y = decodeFog(b);
  for (let i = 0; i < x.length; i++) if (y[i]) x[i] = 1;
  return encodeFog(x);
}

/** how many cells a chart shows */
export const chartCells = (s: string | undefined): number => decodeFog(s).reduce((t, v) => t + v, 0);
