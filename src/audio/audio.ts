// Sound for Increment That Soul: Together! Everything is synthesized with Web Audio (no files, no network).
// Effects: play(name) runs a tiny recipe of oscillators / filtered noise bursts from the SFX table below.
// Music: a look-ahead scheduler (setInterval + AudioContext clock) plays 4-bar phrases generated from a
// seeded motif per biome (pad, plucked lead, bass, light percussion); setMood() bends it toward night/danger/dread.
// Chain: [music layers + echo + drone] -> music gain, [effects] -> sfx gain, both -> compressor -> speakers.

export interface Mood {
  biome: number; /* 0 meadow, 1 woods, 2 mire, 3 frost, 4 cinder, 5 hushwold */
  night: boolean;
  danger: number; /* 0..1 enemies near */
  dread: number; /* 0..1 how close Mister Hush is */
  boss: boolean;
  menu?: boolean;
  won?: boolean;
}

const AC: typeof AudioContext | undefined =
  typeof window !== 'undefined'
    ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
    : undefined;

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** small deterministic generator so each biome's melody is the same every time */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** attack then decay: short attacks decay exponentially (plucks), long attacks swell and fall linearly (pads, reversed swells) */
function envelope(g: AudioParam, t: number, dur: number, vol: number, atk: number): void {
  const a = Math.min(atk, dur * 0.97);
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(Math.max(vol, 0.0002), t + a);
  if (atk > 0.1) g.linearRampToValueAtTime(0, t + dur);
  else g.exponentialRampToValueAtTime(0.0001, t + dur);
}

// ---------------------------------------------------------------- effects

/** what a recipe can do; times are seconds after the effect starts, pitches already follow `rate` */
interface V {
  o(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at?: number, atk?: number): void;
  n(filter: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, at?: number, q?: number, atk?: number): void;
  seq(type: OscillatorType, midi: number[], step: number, dur: number, vol: number, at?: number): void;
  lp(freq: number): void; // soften everything that follows with a low-pass
  pick(options: number[]): number; // random choice that never repeats the previous one
}

const thud = (v: V): void => {
  v.o('sine', 190, 60, 0.12, 0.4);
  v.n('lowpass', 900, 300, 0.07, 0.25);
};

const SFX: Record<string, (v: V) => void> = {
  blip: (v) => v.o('sine', 660, 880, 0.06, 0.08),
  // --- the Soulstone
  strike: (v) => {
    const f = v.pick([1568, 1760, 1976, 2093, 2349]);
    v.o('sine', f, f, 0.22, 0.2);
    v.o('sine', f * 2.76, f * 2.76, 0.09, 0.05);
    v.o('triangle', f / 2, f / 2, 0.07, 0.08);
    v.n('highpass', 5000, 5000, 0.03, 0.05);
  },
  strikeBig: (v) => {
    const f = v.pick([784, 880, 988, 1175]);
    v.o('sine', f, f, 0.5, 0.28);
    v.o('sine', f * 1.5, f * 1.5, 0.4, 0.13);
    v.o('sine', f * 2.76, f * 2.76, 0.2, 0.09);
    v.o('sine', 160, 50, 0.25, 0.4);
    v.n('highpass', 3000, 6000, 0.12, 0.12);
  },
  souls: (v) => {
    v.seq('sine', [84, 88, 91], 0.05, 0.3, 0.11);
    v.o('sine', 3136, 3136, 0.25, 0.03, 0.1);
  },
  gain: (v) => v.o('sine', 420, 880, 0.09, 0.2),
  // --- combat
  swing: (v) => v.n('bandpass', 600, 2400, 0.14, 0.25, 0, 1.2, 0.04),
  swing_heavy: (v) => {
    v.n('bandpass', 300, 1500, 0.24, 0.35, 0, 1, 0.08);
    v.o('sine', 140, 70, 0.2, 0.15);
  },
  bow: (v) => {
    v.o('triangle', 320, 180, 0.12, 0.2);
    v.n('highpass', 2500, 5000, 0.1, 0.12, 0.01);
  },
  bolt: (v) => {
    v.o('square', 1200, 300, 0.14, 0.09);
    v.n('highpass', 4000, 2000, 0.08, 0.1);
  },
  hit: thud,
  crit: (v) => {
    thud(v);
    v.o('square', 1320, 1760, 0.1, 0.07);
    v.o('sine', 2640, 2640, 0.2, 0.09, 0.03);
  },
  hurt: (v) => {
    v.o('sawtooth', 300, 110, 0.22, 0.14);
    v.o('square', 150, 80, 0.2, 0.09);
    v.n('lowpass', 700, 200, 0.12, 0.25);
  },
  dodge: (v) => v.n('bandpass', 400, 3200, 0.22, 0.22, 0, 0.7, 0.1),
  skill: (v) => {
    v.o('sawtooth', 220, 880, 0.25, 0.08);
    v.o('sine', 440, 1760, 0.3, 0.14);
    v.n('highpass', 2000, 8000, 0.25, 0.08, 0, 1, 0.15);
  },
  ehit: (v) => {
    v.o('square', 240, 120, 0.08, 0.1);
    v.n('bandpass', 1200, 600, 0.06, 0.15);
  },
  slam: (v) => {
    v.o('sine', 110, 30, 0.5, 0.6);
    v.n('lowpass', 500, 80, 0.4, 0.4);
  },
  eshot: (v) => {
    v.o('square', 700, 350, 0.12, 0.08);
    v.o('sine', 1400, 700, 0.1, 0.06);
  },
  nova: (v) => {
    v.n('bandpass', 200, 4000, 0.6, 0.3, 0, 0.6, 0.25);
    v.o('sine', 880, 110, 0.6, 0.2);
  },
  charge: (v) => {
    v.o('sawtooth', 90, 420, 0.6, 0.1, 0, 0.5);
    v.o('sine', 180, 840, 0.6, 0.12, 0, 0.5);
  },
  summon: (v) => {
    v.seq('triangle', [50, 53, 56, 62], 0.09, 0.4, 0.13);
    v.n('bandpass', 300, 900, 0.5, 0.1, 0, 2, 0.3);
  },
  die: (v) => {
    v.o('square', 520, 140, 0.12, 0.11);
    v.n('highpass', 1500, 4000, 0.08, 0.12, 0.02);
  },
  death: (v) => {
    v.seq('triangle', [72, 69, 65, 60, 53], 0.2, 0.5, 0.18);
    v.o('sine', 130, 50, 1.2, 0.2, 0.8);
  },
  // --- gathering
  tree: (v) => {
    v.n('bandpass', 900, 400, 0.07, 0.35, 0, 1.5);
    v.o('triangle', 180, 110, 0.08, 0.25);
  },
  rock: (v) => {
    v.o('square', 900, 500, 0.04, 0.1);
    v.n('bandpass', 2600, 1800, 0.05, 0.3, 0, 3);
  },
  bush: (v) => {
    v.n('highpass', 2500, 4500, 0.08, 0.12);
    v.n('highpass', 3500, 2500, 0.1, 0.1, 0.07);
  },
  nodeBreak: (v) => {
    v.n('lowpass', 2400, 300, 0.3, 0.35);
    v.o('sine', 160, 55, 0.25, 0.3);
    v.seq('sine', [88, 84, 79], 0.04, 0.12, 0.06, 0.05);
  },
  clank: (v) => {
    v.o('square', 620, 600, 0.07, 0.09);
    v.o('square', 933, 900, 0.1, 0.06);
    v.n('highpass', 4000, 4000, 0.03, 0.1);
  },
  // --- crafting and building
  craft: (v) => {
    v.o('triangle', 500, 300, 0.06, 0.2);
    v.o('triangle', 540, 320, 0.06, 0.2, 0.12);
    v.seq('sine', [76, 83], 0.08, 0.3, 0.12, 0.24);
  },
  craftBig: (v) => {
    v.seq('triangle', [72, 76, 79, 84, 88], 0.09, 0.5, 0.16);
    v.seq('sine', [48, 55], 0.18, 0.7, 0.16);
    v.o('sine', 2093, 2093, 1, 0.07, 0.45);
    v.n('highpass', 5000, 9000, 0.8, 0.05, 0.4, 1, 0.2);
  },
  temper: (v) => {
    v.n('highpass', 3000, 9000, 0.5, 0.14, 0, 1, 0.02);
    v.o('sine', 1800, 2400, 0.4, 0.06);
  },
  equip: (v) => {
    v.n('bandpass', 1800, 2600, 0.05, 0.15);
    v.o('triangle', 660, 990, 0.09, 0.14, 0.04);
  },
  salvage: (v) => {
    v.n('bandpass', 1500, 500, 0.2, 0.2);
    v.seq('square', [79, 74, 69], 0.05, 0.08, 0.05);
  },
  build: (v) => {
    v.o('sine', 160, 90, 0.1, 0.35);
    v.n('bandpass', 1100, 700, 0.06, 0.25);
    v.o('triangle', 392, 392, 0.1, 0.1, 0.08);
  },
  remove: (v) => {
    v.o('triangle', 330, 165, 0.14, 0.2);
    v.n('bandpass', 800, 400, 0.1, 0.15);
  },
  crash: (v) => {
    v.n('lowpass', 3000, 150, 0.6, 0.5);
    v.o('sine', 120, 35, 0.5, 0.45);
    v.n('bandpass', 1800, 600, 0.3, 0.2, 0.08);
  },
  cannon: (v) => {
    v.o('sine', 150, 30, 0.7, 0.7);
    v.n('lowpass', 1800, 100, 0.6, 0.5);
    v.n('highpass', 2000, 2000, 0.05, 0.2);
  },
  // --- progress
  buy: (v) => v.seq('square', [83, 88], 0.07, 0.18, 0.08),
  upgrade: (v) => v.seq('triangle', [72, 76, 79, 84], 0.06, 0.25, 0.14),
  pact: (v) => {
    v.lp(1200);
    for (const f of [110, 130.8, 155.6, 185]) v.o('sawtooth', f, f * 0.98, 1.6, 0.08, 0, 0.3);
    v.o('sine', 55, 52, 1.8, 0.3, 0, 0.2);
  },
  ach: (v) => {
    v.seq('square', [79, 84, 88, 91], 0.08, 0.2, 0.07);
    v.seq('sine', [91, 96], 0.1, 0.5, 0.12, 0.32);
  },
  levelup: (v) => {
    v.seq('square', [72, 76, 79, 84, 88, 91], 0.07, 0.22, 0.07);
    v.o('sine', 1568, 1568, 0.8, 0.1, 0.42);
  },
  chest: (v) => {
    v.n('bandpass', 500, 900, 0.15, 0.2, 0, 2, 0.05);
    v.seq('sine', [76, 79, 84], 0.07, 0.3, 0.12, 0.15);
  },
  drink: (v) => {
    for (let i = 0; i < 3; i++) v.o('sine', 300 + i * 20, 520 + i * 30, 0.07, 0.18, i * 0.11);
  },
  roll: (v) => {
    for (let i = 0; i < 6; i++) {
      const f = rnd(600, 1500);
      v.o('square', f, f, 0.03, 0.045, i * 0.045);
    }
    v.o('sine', 1318, 1318, 0.2, 0.1, 0.3);
  },
  // --- world and story
  freed: (v) => {
    v.seq('sine', [60, 64, 67, 72, 76, 79], 0.1, 0.6, 0.14);
    v.seq('triangle', [48, 55, 60], 0.2, 0.7, 0.1);
  },
  spirit: (v) => {
    v.seq('sine', [84, 79, 81, 76, 79, 84], 0.16, 0.7, 0.12);
    v.seq('sine', [96, 91, 93, 88, 91, 96], 0.16, 0.25, 0.025);
  },
  shrine: (v) => {
    v.o('sine', 528, 528, 1.4, 0.16, 0, 0.05);
    v.o('sine', 792, 792, 1.4, 0.1, 0, 0.1);
    v.o('sine', 1056, 1060, 1.2, 0.06, 0.1);
  },
  sleep: (v) => v.seq('sine', [76, 72, 69, 64], 0.28, 0.8, 0.12),
  warp: (v) => {
    v.o('sine', 200, 1600, 0.45, 0.15, 0, 0.2);
    v.o('sine', 1600, 200, 0.4, 0.12, 0.35);
    v.n('bandpass', 500, 5000, 0.5, 0.12, 0, 2, 0.3);
  },
  horn: (v) => {
    v.lp(900);
    v.o('sawtooth', 146.8, 146.8, 1.3, 0.2, 0, 0.15);
    v.o('sawtooth', 220, 218, 1.3, 0.12, 0, 0.2);
    v.o('sine', 73.4, 73.4, 1.4, 0.2, 0, 0.15);
  },
  king: (v) => {
    v.lp(1400);
    v.o('sawtooth', 41, 38, 3.2, 0.3, 0, 1.2);
    v.o('sawtooth', 43.5, 40, 3.2, 0.25, 0, 1.2);
    v.o('sine', 82, 80, 3, 0.25, 0, 0.8);
    v.n('bandpass', 300, 1300, 1.8, 0.3, 0.6, 1.5, 1.76); // rises then cuts: sounds reversed
    v.o('triangle', 233, 220, 1.8, 0.12, 0.6, 1.76);
  },
  bossDown: (v) => {
    v.o('sine', 90, 25, 1.4, 0.5);
    v.n('lowpass', 2500, 100, 1.4, 0.35);
    v.seq('triangle', [67, 72, 76, 79], 0.12, 0.6, 0.14, 0.5);
  },
  shatter: (v) => {
    v.n('highpass', 2500, 7000, 0.5, 0.4);
    v.n('bandpass', 6000, 3000, 2, 0.1, 0, 0.8);
    v.o('sine', 300, 60, 0.4, 0.3);
    for (let i = 0; i < 14; i++) {
      const f = rnd(1800, 5800);
      v.o('sine', f, f * 0.97, rnd(0.25, 0.7), 0.06, rnd(0, 1.3));
    }
  },
  win: (v) => {
    v.seq('triangle', [60, 64, 67, 72, 71, 72, 76, 79, 84], 0.17, 0.6, 0.15);
    v.seq('sine', [36, 43, 48], 0.5, 0.9, 0.2);
    for (const m of [72, 76, 79, 84]) v.o('sine', hz(m), hz(m), 1.4, 0.09, 1.6, 0.02);
    v.o('triangle', hz(48), hz(48), 1.4, 0.16, 1.6, 0.02);
  },
  // --- interface
  click: (v) => v.o('square', 880, 660, 0.035, 0.05),
  hover: (v) => v.o('sine', 1320, 1320, 0.03, 0.02),
  error: (v) => {
    v.o('square', 196, 185, 0.1, 0.08);
    v.o('square', 196, 185, 0.1, 0.08, 0.12);
  },
  note: (v) => {
    v.n('highpass', 1800, 3500, 0.12, 0.12, 0, 0.5, 0.03);
    v.n('highpass', 3000, 1500, 0.1, 0.08, 0.1, 0.5, 0.02);
  },
  step: (v) => v.n('lowpass', 500, 250, 0.05, 0.05),
};

// ---------------------------------------------------------------- music themes

interface Theme {
  root: number; // midi note of the key
  scale: number[]; // semitones above the root
  bpm: number;
  lead: OscillatorType;
  oct: number; // lead octave above the root
  bell: boolean; // add an inharmonic partial so plucks ring like a bell / music box
  detune: number; // cents of random wobble on the lead
  density: number; // how many steps carry a note
  perc: number; // base percussion level
  drums: boolean; // low tom pattern (cinder)
  rest: number; // silent bars at the end of each 4-bar phrase
  echo: number; // feedback of the delay
  vol: number;
  seed: number;
  prog: number[]; // pad chord root per bar (semitones)
  third: number[]; // 4 major, 3 minor
}

const THEMES: Theme[] = [
  /* meadow */ { root: 60, scale: [0, 2, 4, 7, 9], bpm: 84, lead: 'triangle', oct: 1, bell: false, detune: 0, density: 0.75, perc: 0.3, drums: false, rest: 0, echo: 0.25, vol: 1, seed: 11, prog: [0, 9, 5, 7], third: [4, 3, 4, 4] },
  /* woods  */ { root: 62, scale: [0, 2, 3, 5, 7, 9, 10], bpm: 78, lead: 'triangle', oct: 1, bell: false, detune: 3, density: 0.6, perc: 0.25, drums: false, rest: 0, echo: 0.35, vol: 1, seed: 23, prog: [0, 5, 10, 0], third: [3, 4, 4, 3] },
  /* mire   */ { root: 57, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 66, lead: 'sine', oct: 1, bell: true, detune: 4, density: 0.32, perc: 0.1, drums: false, rest: 0, echo: 0.45, vol: 1, seed: 37, prog: [0, 8, 0, 7], third: [3, 4, 3, 3] },
  /* frost  */ { root: 65, scale: [0, 2, 4, 6, 7, 9, 11], bpm: 60, lead: 'sine', oct: 2, bell: false, detune: 2, density: 0.45, perc: 0, drums: false, rest: 0, echo: 0.5, vol: 0.9, seed: 41, prog: [0, 2, 0, 7], third: [4, 4, 4, 4] },
  /* cinder */ { root: 52, scale: [0, 1, 3, 5, 7, 8, 10], bpm: 92, lead: 'triangle', oct: 1, bell: false, detune: 5, density: 0.6, perc: 0.55, drums: true, rest: 0, echo: 0.3, vol: 1, seed: 53, prog: [0, 1, 0, 10], third: [3, 4, 3, 3] },
  /* hushwold */ { root: 58, scale: [0, 2, 3, 5, 7, 8, 10], bpm: 56, lead: 'sine', oct: 2, bell: true, detune: 22, density: 0.5, perc: 0, drums: false, rest: 2, echo: 0.5, vol: 0.9, seed: 67, prog: [0, 0, 8, 7], third: [3, 3, 4, 3] },
];
const MENU: Theme = { ...THEMES[0], perc: 0.1, vol: 0.75 };
const WON: Theme = { ...THEMES[0], bpm: 72, oct: 2, perc: 0, echo: 0.4, vol: 0.85, seed: 79 };

const REST = -99;
const WALK = [-2, -1, -1, 1, 1, 2, 0];
const VARIANTS = [0, 1, 0, 2]; // A A' A B
const OSTINATO = [0, 0, 12, 0, 0, 10, 0, 12];

/** one 4-bar phrase (32 eighth-notes) of scale degrees: a seeded 2-bar motif, an answering bar, a cadence */
function makePhrase(th: Theme, variant: number): number[] {
  const r = rng(th.seed);
  const n = th.scale.length;
  const motif: number[] = [];
  let d = 0;
  for (let i = 0; i < 16; i++) {
    const p = i % 4 === 0 ? 0.95 : i % 2 === 0 ? th.density : th.density * 0.4;
    if (r() < p) {
      motif.push(d);
      d = clamp(d + WALK[Math.floor(r() * WALK.length)], -2, n + 2);
    } else motif.push(REST);
  }
  const v = rng(th.seed * 7919 + variant * 104729 + 1);
  const out = motif.slice();
  const shift = variant === 0 ? 0 : variant === 1 ? 2 : -1;
  for (let i = 0; i < 8; i++) {
    let x = motif[i];
    if (x !== REST) {
      x += shift;
      if (variant > 0 && v() < 0.25) x += v() < 0.5 ? 1 : -1;
    } else if (variant === 2 && v() < 0.3) x = shift + Math.floor(v() * 3);
    out.push(x);
  }
  if (variant === 1) out.push(3, REST, 2, REST, 1, REST, REST, REST); // ends unresolved, the next phrase answers
  else if (variant === 2) out.push(4, 3, 2, REST, 0, REST, REST, REST);
  else out.push(2, REST, 1, REST, 0, REST, REST, REST);
  return out;
}

interface Layer {
  bus: GainNode; // pad, bass, percussion
  lead: GainNode; // plucks: also feeds the echo
}

// ---------------------------------------------------------------- the engine

export class GameAudio {
  private ctx: AudioContext | null = null;
  private failed = false;
  private hidden = false;
  private musicVol = 0.6;
  private sfxVol = 0.8;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private echoIn: DelayNode | null = null;
  private echoFb: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private layer: Layer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  // effects bookkeeping
  private last = new Map<string, number>();
  private ends: number[] = [];
  private lastPick = -1;
  // music state
  private mood: Mood = { biome: 0, night: false, danger: 0, dread: 0, boss: false, menu: true };
  private key = 'menu';
  private theme: Theme = MENU;
  private danger = 0;
  private dread = 0;
  private step = 0;
  private nextT = 0;
  private phrases = new Map<string, number[]>();

  constructor() {
    /* nothing is created until unlock(): browsers need a click first, and node has no audio at all */
  }

  /** call from the first click/keypress; safe to call many times */
  unlock(): void {
    if (this.failed || !AC) return;
    try {
      if (!this.ctx) this.init(new AC());
      if (!this.hidden && this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
      this.startTimer();
    } catch {
      this.failed = true;
    }
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVol = clamp(Number.isFinite(music) ? music : 0, 0, 1);
    this.sfxVol = clamp(Number.isFinite(sfx) ? sfx : 0, 0, 1);
    const c = this.ctx;
    if (!c) return;
    this.musicGain?.gain.setTargetAtTime(this.musicVol * 0.6, c.currentTime, 0.06);
    this.sfxGain?.gain.setTargetAtTime(this.sfxVol, c.currentTime, 0.06);
  }

  /** play a named effect. pan -1..1, vol multiplier, rate pitch multiplier */
  play(name: string, o?: { pan?: number; vol?: number; rate?: number }): void {
    const c = this.ctx;
    if (!c || !this.sfxGain || c.state !== 'running' || this.sfxVol <= 0) return;
    try {
      const now = c.currentTime;
      if (now - (this.last.get(name) ?? -1) < 0.08) return; // about 12 a second per sound
      this.ends = this.ends.filter((e) => e > now);
      if (this.ends.length >= 24) return; // voice cap
      this.last.set(name, now);
      const rate = clamp(o?.rate ?? 1, 0.25, 4) * rnd(0.97, 1.03);
      const out = c.createGain();
      out.gain.value = clamp(o?.vol ?? 1, 0, 2);
      const pan = clamp(o?.pan ?? 0, -1, 1);
      if (pan !== 0 && typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner();
        p.pan.value = pan;
        out.connect(p).connect(this.sfxGain);
      } else out.connect(this.sfxGain);
      let dest: AudioNode = out;
      let end = now;
      const t0 = now + 0.004;
      const v: V = {
        o: (type, f0, f1, dur, vol, at = 0, atk = 0.005) => {
          this.osc(dest, type, f0 * rate, f1 * rate, t0 + at, dur, vol, atk);
          end = Math.max(end, t0 + at + dur);
        },
        n: (filter, f0, f1, dur, vol, at = 0, q = 0.8, atk = 0.003) => {
          this.noise(dest, filter, f0 * rate, f1 * rate, t0 + at, dur, vol, q, atk);
          end = Math.max(end, t0 + at + dur);
        },
        seq: (type, midi, stepLen, dur, vol, at = 0) => {
          midi.forEach((m, i) => v.o(type, hz(m), hz(m), dur, vol, at + i * stepLen));
        },
        lp: (freq) => {
          const f = c.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = freq;
          f.connect(out);
          dest = f;
        },
        pick: (options) => {
          let i = Math.floor(Math.random() * options.length);
          if (i === this.lastPick) i = (i + 1) % options.length;
          this.lastPick = i;
          return options[i];
        },
      };
      (Object.hasOwn(SFX, name) ? SFX[name] : SFX.blip)(v);
      this.ends.push(end);
    } catch {
      /* sound must never break the game */
    }
  }

  /** call about once a second; the music adapts. Identical values change nothing. */
  setMood(m: Mood): void {
    this.mood = { ...m, danger: clamp(m.danger || 0, 0, 1), dread: clamp(m.dread || 0, 0, 1) };
    const key = m.won ? 'won' : m.menu ? 'menu' : 'b' + clamp(Math.floor(m.biome) || 0, 0, THEMES.length - 1);
    if (key === this.key) return;
    this.key = key;
    this.theme = m.won ? WON : m.menu ? MENU : THEMES[Number(key.slice(1))];
    if (this.ctx) {
      try {
        this.swapLayer();
      } catch {
        /* ignore */
      }
    }
  }

  suspend(): void {
    this.hidden = true;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
  }

  resume(): void {
    this.hidden = false;
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    this.startTimer();
  }

  // -------------------------------------------------------------- set-up

  private init(c: AudioContext): void {
    this.ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    comp.connect(c.destination);
    const music = (this.musicGain = c.createGain());
    music.gain.value = this.musicVol * 0.6;
    music.connect(comp);
    const sfx = (this.sfxGain = c.createGain());
    sfx.gain.value = this.sfxVol;
    sfx.connect(comp);
    // two seconds of white noise shared by every noise burst
    const buf = (this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate));
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // echo: a feedback delay standing in for reverb
    const delay = (this.echoIn = c.createDelay(1));
    delay.delayTime.value = 0.36;
    const tone = c.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2400;
    const fb = (this.echoFb = c.createGain());
    fb.gain.value = 0.25;
    const wet = c.createGain();
    wet.gain.value = 0.5;
    delay.connect(tone).connect(fb).connect(delay);
    delay.connect(wet).connect(music);
    // dread drone: always running, silent until Mister Hush is near
    const dg = (this.droneGain = c.createGain());
    dg.gain.value = 0;
    const dlp = c.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 170;
    dlp.connect(dg).connect(music);
    for (const f of [46.25, 46.9]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.connect(dlp);
      o.start();
    }
    this.swapLayer();
  }

  private startTimer(): void {
    if (this.timer !== null || this.hidden || !this.ctx) return;
    this.timer = setInterval(() => this.tick(), 100);
  }

  /** fade the current music out over ~2 s while a fresh layer fades in for the new theme */
  private swapLayer(): void {
    const c = this.ctx;
    if (!c || !this.musicGain || !this.echoIn) return;
    const now = c.currentTime;
    const old = this.layer;
    if (old) {
      for (const g of [old.bus, old.lead]) {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0, now, 0.5);
      }
      setTimeout(() => {
        old.bus.disconnect();
        old.lead.disconnect();
      }, 4000);
    }
    const bus = c.createGain();
    const lead = c.createGain();
    for (const g of [bus, lead]) {
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(this.theme.vol, now + 2);
    }
    bus.connect(this.musicGain);
    lead.connect(this.musicGain);
    lead.connect(this.echoIn);
    this.layer = { bus, lead };
    this.step = 0; // the new theme starts at the top of its phrase
    this.nextT = Math.max(this.nextT, now + 0.1);
  }

  // -------------------------------------------------------------- building blocks

  private osc(dest: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, atk = 0.005, detune = 0, bend = 0): void {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(clamp(f0, 20, 16000), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(clamp(f1, 20, 16000), t + dur);
    if (detune || bend) o.detune.setValueAtTime(detune, t);
    if (bend) o.detune.linearRampToValueAtTime(detune + bend, t + dur);
    envelope(g.gain, t, dur, vol, atk);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise(dest: AudioNode, filter: BiquadFilterType, f0: number, f1: number, t: number, dur: number, vol: number, q = 0.8, atk = 0.003): void {
    const c = this.ctx;
    if (!c || !this.noiseBuf) return;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(clamp(f0, 20, 16000), t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(clamp(f1, 20, 16000), t + dur);
    const g = c.createGain();
    envelope(g.gain, t, dur, vol, atk);
    s.connect(f).connect(g).connect(dest);
    s.start(t, Math.random() * 1.5);
    s.stop(t + dur + 0.03);
  }

  // -------------------------------------------------------------- the score

  private tick(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.layer) return;
    try {
      const calm = !!(this.mood.menu || this.mood.won);
      this.danger += ((calm ? 0 : this.mood.danger) - this.danger) * 0.1;
      this.dread += ((calm ? 0 : this.mood.dread) - this.dread) * 0.1;
      const now = c.currentTime;
      const night = this.mood.night && !calm;
      this.droneGain?.gain.setTargetAtTime(this.dread * this.dread * 0.5, now, 0.5);
      this.echoFb?.gain.setTargetAtTime(Math.min(0.7, this.theme.echo + (night ? 0.22 : 0) + this.dread * 0.1), now, 0.5);
      if (this.musicVol <= 0) {
        this.nextT = now + 0.1; // muted: keep time but schedule nothing
        return;
      }
      if (this.nextT < now) this.nextT = now + 0.05; // after a pause, pick up from here
      while (this.nextT < now + 0.3) {
        const bpm = this.theme.bpm * (1 + 0.1 * this.danger + (this.mood.boss && !calm ? 0.08 : 0)) * (night ? 0.94 : 1);
        const eighth = 30 / bpm;
        this.schedule(this.step, this.nextT, eighth, night, calm);
        this.nextT += eighth;
        this.step++;
      }
    } catch {
      /* never let the score take the game down */
    }
  }

  private phrase(index: number): number[] {
    const variant = VARIANTS[index % VARIANTS.length];
    const k = this.theme.seed + ':' + variant;
    let p = this.phrases.get(k);
    if (!p) this.phrases.set(k, (p = makePhrase(this.theme, variant)));
    return p;
  }

  /** dread strips the brightness out of a pitch: major thirds first, then sixths and sevenths */
  private darken(semi: number): number {
    const pc = ((semi % 12) + 12) % 12;
    if (this.dread > 0.35 && pc === 4) return semi - 1;
    if (this.dread > 0.7 && (pc === 9 || pc === 11)) return semi - 1;
    return semi;
  }

  private schedule(step: number, t: number, eighth: number, night: boolean, calm: boolean): void {
    const L = this.layer;
    if (!L) return;
    const th = this.theme;
    const s = step % 32;
    const bar = s >> 3;
    const i = s & 7;
    const dread = this.dread;
    const boss = this.mood.boss && !calm;
    const barDur = eighth * 8;
    const resting = th.rest > 0 && bar >= 4 - th.rest; // Hushwold leaves silence between phrases
    const chordRoot = th.root + th.prog[bar];

    if (i === 0 && !resting) {
      // pad: root, fifth and (while there is still hope) the third
      const pv = 0.05 * (night ? 0.8 : 1);
      const third = th.third[bar];
      this.osc(L.bus, 'triangle', hz(chordRoot - 12), hz(chordRoot - 12), t, barDur * 1.05, pv, barDur * 0.35);
      this.osc(L.bus, 'sine', hz(chordRoot - 5), hz(chordRoot - 5), t, barDur * 1.05, pv, barDur * 0.4, dread * 14);
      if (dread > 0.7) this.osc(L.bus, 'sine', hz(chordRoot + 3), hz(chordRoot + 3), t, barDur * 1.05, pv * 0.7, barDur * 0.5, -dread * 18);
      else if (!(dread > 0.35 && third === 4)) this.osc(L.bus, 'sine', hz(chordRoot + third), hz(chordRoot + third), t, barDur * 1.05, pv * 0.8, barDur * 0.45);
      if (dread > 0.8) this.osc(L.bus, 'sine', hz(chordRoot + 6), hz(chordRoot + 6), t, barDur, pv * 0.5, barDur * 0.6); // tritone
    }
    if (i === 0 && dread > 0.3 && Math.random() < dread * 0.3) {
      // a swell that rises through the bar and cuts dead on the next downbeat, like a sound played backwards
      this.noise(L.lead, 'bandpass', 200, 1500, t, barDur, 0.1 * dread, 2, barDur - 0.04);
      this.osc(L.bus, 'triangle', hz(th.root + 6), hz(th.root + 5), t, barDur, 0.05 * dread, barDur - 0.04);
    }

    // lead: plucked music box / kalimba
    const deg = this.phrase(Math.floor(step / 32))[s];
    const thin = (night && (i & 1) === 1) || (dread > 0.85 && Math.random() < 0.3);
    if (deg !== REST && !resting && !thin) {
      const n = th.scale.length;
      const semi = this.darken(th.scale[((deg % n) + n) % n]) + 12 * Math.floor(deg / n);
      const f = hz(th.root + 12 * (th.oct - (night ? 1 : 0)) + semi);
      const wobble = th.detune + dread * dread * 45;
      const det = wobble ? rnd(-wobble, wobble) : 0;
      const bend = dread > 0.6 && Math.random() < dread * 0.4 ? -70 * dread : 0;
      const dur = eighth * (th.bell ? 5 : 3);
      const vol = (i % 4 === 0 ? 0.13 : 0.1) * (night ? 0.85 : 1);
      this.osc(L.lead, th.lead, f, f, t, dur, vol, 0.006, det, bend);
      if (th.bell) this.osc(L.lead, 'sine', f * 2.756, f * 2.756, t, dur * 0.4, vol * 0.22, 0.004, det);
      else this.osc(L.lead, 'sine', f * 2, f * 2, t, dur * 0.5, vol * 0.2, 0.004, det);
    }

    // bass: two notes a bar, or a driving ostinato during a boss fight
    const bassF = hz(chordRoot - 24);
    if (boss) {
      const bf = hz(th.root - 24 + this.darken(OSTINATO[i]));
      this.osc(L.bus, 'triangle', bf, bf, t, eighth * 0.9, 0.22);
      this.osc(L.bus, 'square', bf, bf, t, eighth * 0.5, 0.035);
    } else if (!resting && (i === 0 || (i === 5 && !night && th.density > 0.4))) {
      this.osc(L.bus, 'triangle', bassF, bassF, t, eighth * 3, i === 0 ? 0.17 : 0.11, 0.01);
    }

    // percussion grows with danger
    let p = calm ? th.perc : th.perc + this.danger * 0.6 + (boss ? 0.4 : 0);
    if (night) p *= 0.6;
    if (resting && !boss) p *= this.danger;
    if (p > 0.2 && (i === 0 || i === 4)) this.osc(L.bus, 'sine', 120, 45, t, 0.16, 0.22 * Math.min(1, p + 0.2));
    if (p > 0.15 && i === 4) this.noise(L.bus, 'highpass', 3000, 3000, t, 0.05, 0.05 * Math.min(1, p + 0.3));
    if ((p > 0.5 && (i & 1) === 1) || p > 0.9) this.noise(L.bus, 'highpass', 6500, 6500, t, 0.035, 0.035 * Math.min(1.2, p));
    if (th.drums && (i === 0 || i === 3 || i === 6 || (i === 5 && p > 0.7))) {
      const tom = i === 0 ? 82 : i === 3 ? 98 : 73;
      this.osc(L.bus, 'sine', tom * 1.5, tom * 0.7, t, 0.28, 0.2 * Math.min(1, p + 0.3));
    }
  }
}
