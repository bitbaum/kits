/**
 * Is there a beat one could lock to, how fast is it, and where does it fall?
 *
 * Music made on a machine puts every stroke on one even grid from the first bar
 * to the last. Nobody who plays an instrument does, however well they keep time:
 * after a minute they are a stroke or two away from where a machine would be.
 * So the attacks of the whole recording are laid around a circle that turns once
 * a step. On an even grid they all fall in one place and add up; played by hand
 * they spread around it and cancel. How much is left over is `even`.
 *
 * On the recordings of Klangy that came to 0.4–0.95 for machines and 0–0.3 for
 * people, with the tempo exact to a hundredth (128.00 for a piece its composer
 * calls 128). Asking instead how evenly the beats one has already found follow
 * each other, as was done before, gave a nocturne 0.8 and called it steady.
 */
import { fft, framesOf } from "./dsp.js";
import { LATE, risesOf, type Rises } from "./strokes.js";

/** From here on a recording is taken to run on a machine's grid. */
export const EVEN = 0.4;

export type Pulse = {
  /** 0–1: how much of all attacks falls on one even grid from start to finish. */
  even: number;
  /** Beats a minute of that grid. Exact when `even` is above `EVEN`, a guess below it. */
  bpm: number;
  /** The second its first beat falls on. */
  first: number;
  /** 0–1: how hard it strikes, from a held chord to drums. */
  punch: number;
};

type Attacks = { all: Float32Array; low: Float32Array; fps: number; reach: number };

const mel = (hz: number) => 2595 * Math.log10(1 + hz / 700);

/** How much the sound rises, about 86 times a second: everywhere, and in the bass alone. */
function attacksOf(x: Float32Array, rate: number): Attacks {
  const size = 2 ** Math.round(Math.log2(rate * 0.046));
  const hop = size / 4;
  const frames = Math.max(0, Math.floor((x.length - size) / hop));
  const bands = 24;
  const top = mel(Math.min(9000, rate * 0.49));
  const band = Int32Array.from({ length: size / 2 }, (_, k) =>
    Math.min(bands - 1, Math.floor((mel((k * rate) / size) / top) * bands)),
  );
  const all = new Float32Array(frames);
  const low = new Float32Array(frames);
  let last = new Float32Array(bands);
  let now = new Float32Array(bands);
  framesOf(x, { size, hop, count: frames }, (power, f) => {
    now.fill(0);
    for (let k = 1; k < size / 2; k++) {
      const b = band[k] as number;
      now[b] = (now[b] as number) + (power[k] as number);
    }
    for (let b = 0; b < bands; b++) {
      now[b] = Math.log10(1 + 100 * (now[b] as number));
      const up = Math.max(0, (now[b] as number) - (last[b] as number));
      if (!f) continue;
      all[f] = (all[f] as number) + up;
      if (b < 3) low[f] = (low[f] as number) + up;
    }
    [last, now] = [now, last];
  });
  const fps = rate / hop;
  return { all: standing(all, fps), low: standing(low, fps), fps, reach: (0.7 * size) / rate };
}

/** What stands out from the third of a second around it. */
function standing(e: Float32Array, fps: number): Float32Array {
  const n = e.length;
  const by = Math.round(fps * 0.35);
  const run = new Float64Array(n + 1);
  for (let f = 0; f < n; f++) run[f + 1] = (run[f] as number) + (e[f] as number);
  return e.map((v, f) => {
    const a = Math.max(0, f - by);
    const z = Math.min(n, f + by);
    return Math.max(0, v - ((run[z] as number) - (run[a] as number)) / (z - a));
  });
}

/** Where the attacks of each of `parts` stretches fall on a circle that turns `hz` times a second, added up, and how much of them there was. */
function around(e: Float32Array, fps: number, hz: number, parts = 1): [number, number, number][] {
  const out: [number, number, number][] = [];
  const long = Math.ceil(e.length / parts);
  const turn = (-2 * Math.PI * hz) / fps;
  const cr = Math.cos(turn);
  const ci = Math.sin(turn);
  let r = 1;
  let i = 0;
  let sr = 0;
  let si = 0;
  let all = 0;
  for (let f = 0; f < e.length; f++) {
    const v = e[f] as number;
    sr += v * r;
    si += v * i;
    all += v;
    const t = r * cr - i * ci;
    i = r * ci + i * cr;
    r = t;
    // the turning loses a little length with every step
    if ((f & 1023) === 1023) {
      const l = Math.hypot(r, i);
      r /= l;
      i /= l;
    }
    if ((f + 1) % long === 0 || f === e.length - 1) {
      out.push([sr, si, all]);
      sr = si = all = 0;
    }
  }
  return out;
}

/** How much of the attacks falls together there, 0–1. */
function together(e: Float32Array, fps: number, hz: number): number {
  const [r, i, all] = around(e, fps, hz)[0] ?? [0, 0, 0];
  return all ? Math.hypot(r, i) / all : 0;
}

/** The same, part by part: how much falls where the whole says it should, in the middle part and in the worst but one. */
function throughout(e: Float32Array, fps: number, hz: number): { usual: number; worst: number } {
  const parts = around(e, fps, hz, 12);
  const r = parts.reduce((s, p) => s + p[0], 0);
  const i = parts.reduce((s, p) => s + p[1], 0);
  const l = Math.hypot(r, i) || 1;
  // where next to nothing strikes (a long held chord) nothing can be told
  const much = parts.map((p) => p[2]).sort((a, b) => a - b)[parts.length >> 1] ?? 0;
  const on = parts
    .filter((p) => p[2] > much * 0.2)
    .map((p) => (p[0] * r + p[1] * i) / l / p[2])
    .sort((a, b) => a - b);
  return { usual: on[on.length >> 1] ?? 0, worst: on[Math.floor(on.length / 10)] ?? 0 };
}

/** `rises`: where it rises, if that was measured already (`risesOf`). */
export function pulseOf(x: Float32Array, rate: number, rises?: Rises): Pulse {
  const a = attacksOf(x, rate);
  const n = a.all.length;
  const sum = a.all.reduce((p, q) => p + q, 0);
  const punch = n ? Math.min(1, sum / n / 1.1) : 0;
  const seconds = x.length / rate;
  if (n < a.fps * 8 || sum <= 0) return { even: 0, bpm: 90, first: 0, punch };

  // every speed at once: one long transform of the attacks
  const size = 2 ** Math.max(16, Math.ceil(Math.log2(n)) + 2);
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  re.set(a.all);
  fft(re, im);
  const bin = (hz: number) => (hz * size) / a.fps;
  const at = (hz: number) => {
    const k = Math.round(bin(hz));
    let m = 0;
    for (let j = k - 2; j <= k + 2; j++)
      m = Math.max(m, Math.hypot(re[j] as number, im[j] as number));
    return m / sum;
  };

  // the beat is the speed that has the most on it together with its halves and quarters, near a dancing pace
  let hz = 1.5;
  let top = -1;
  for (let k = Math.floor(bin(70 / 60)); k < bin(185 / 60); k++) {
    const f = (k * a.fps) / size;
    const near = Math.exp(-0.5 * (Math.log2((f * 60) / 118) / 0.8) ** 2);
    const v = (at(f) + at(2 * f) + 0.4 * at(3 * f) + at(4 * f)) * near;
    if (v > top) {
      top = v;
      hz = f;
    }
  }

  // finer than the transform can say: over five minutes a thousandth of a beat a minute counts
  let by = a.fps / size;
  const strength = (f: number) => together(a.all, a.fps, 4 * f) + together(a.all, a.fps, 2 * f);
  let best = strength(hz);
  for (let round = 0; round < 12; round++, by /= 2)
    for (const f of [hz - by, hz + by]) {
      const s = strength(f);
      if (s > best) {
        best = s;
        hz = f;
      }
    }
  // On its smallest steps, the eighths and the sixteenths, a machine shows best. Somebody who slows down and
  // makes up for it again is on that grid for a while too, but then also on the wrong side of it; a machine never is.
  const eighths = throughout(a.all, a.fps, 2 * hz);
  const sixteenths = throughout(a.all, a.fps, 4 * hz);
  const even = Math.max(
    0,
    Math.max(eighths.usual, sixteenths.usual) - 3 * Math.max(0, -sixteenths.worst),
  );
  if (even < EVEN) return { even, bpm: hz * 60, first: 0, punch };

  // people type whole numbers into such machines
  const bpm = Math.abs(hz * 60 - Math.round(hz * 60)) < 0.03 ? Math.round(hz * 60) : hz * 60;
  const period = 60 / bpm;

  // which of its steps is the beat: the one the bass falls on, and most else
  let first = 0;
  let most = -1;
  for (let off = 0; off < period; off += 0.005) {
    let s = 0;
    for (let t = off; ; t += period) {
      const f = Math.round(t * a.fps);
      if (f >= n) break;
      s += (a.all[f] as number) + 2 * (a.low[f] as number);
    }
    if (s > most) {
      most = s;
      first = off;
    }
  }
  first += a.reach;
  first = onset(x, rate, first, period, rises ?? risesOf(x, rate));
  first %= period;
  return { even, bpm, first: first < seconds ? first : 0, punch };
}

/** So far, in seconds, the grid is moved at most to where the strokes are. */
const MOVED = 0.06;
/**
 * The same grid moved to where most begins, all beats asked together. The lows
 * of a bass drum swell for a while after it was struck, and a grid that lies
 * where they are loudest is 40 ms late: heard beside another beat, that is one
 * stumbling over the other. So every part of the sound is asked, each for how
 * far it rises, and then where exactly the click of it begins.
 */
function onset(x: Float32Array, rate: number, first: number, period: number, r: Rises): number {
  const { rise, fps, first: from } = r;
  const beats: number[] = [];
  for (let t = first; t * rate < x.length; t += period) beats.push(t);
  const best = (by: readonly number[], how: (t: number) => number) => {
    let at = 0;
    let top = -1;
    for (const b of by) {
      let s = 0;
      for (const t of beats) s += how(t + b);
      if (s > top) {
        top = s;
        at = b;
      }
    }
    return at;
  };
  const steps = (wide: number, step: number, at = 0) =>
    Array.from(
      { length: 2 * Math.round(wide / step) + 1 },
      (_, i) => at + (i - Math.round(wide / step)) * step,
    );
  const near = best(steps(MOVED, 0.0025), (t) => {
    const f = (t - from) * fps;
    const k = Math.floor(f);
    if (k < 0 || k + 1 >= rise.length) return 0;
    return (rise[k] as number) * (k + 1 - f) + (rise[k + 1] as number) * (f - k);
  });
  // how much more happens in the few thousandths of a second after it than before
  const wide = Math.round(0.008 * rate);
  const exact = best(steps(0.012, 0.001, near + LATE), (t) => {
    const at = Math.round(t * rate);
    if (at <= wide || at + wide >= x.length) return 0;
    let before = 0;
    let after = 0;
    for (let i = 0; i < wide; i++) {
      after += ((x[at + i] as number) - (x[at + i - 1] as number)) ** 2;
      before += ((x[at - 1 - i] as number) - (x[at - 2 - i] as number)) ** 2;
    }
    return Math.max(0, Math.sqrt(after) - Math.sqrt(before));
  });
  const at = (first + exact) % period;
  return at < 0 ? at + period : at;
}
