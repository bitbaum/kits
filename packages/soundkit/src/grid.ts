/**
 * The beat grid of a recording: where one is in it, counted in beats.
 *
 * Everything a deck does in time is said in beats: jump four, loop eight, start
 * on the one, run as fast as the other deck. Recordings of people playing
 * breathe, so the grid is the beats that were heard (`Heard.beats`), never a
 * tempo multiplied out. Between two beats time runs evenly; before the first
 * and after the last it runs at the tempo of the nearest few.
 *
 * Two that sound together need one time between them. A machine's grid has it. A
 * person's has it once it is known where their beats are (`KNOWN`): then others
 * can keep to them, or they can be drawn onto a machine's beats, one after the
 * other (deck.ts).
 */
import type { Heard } from "./hear.js";

/** From this much steadiness on a machine keeps the time, and another recording can be locked to it. */
export const LOCKS = 0.6;
/** From here on it is known where a person's beats are: so much of the recording is struck on them (`Heard.sure`). */
export const KNOWN = 0.85;

export type Grid = {
  /** The seconds the beats fall on, rising. */
  beats: readonly number[];
  /** Which beats begin a bar. */
  downs: readonly number[];
  bpm: number;
  /** 0–1: is it a machine's? From 0.6 on another recording can be locked to it. */
  steady?: number;
  /** 0–1: how surely the beats are where a person has them. */
  sure?: number;
};

export const gridOf = (
  h: Pick<Heard, "beats" | "downs" | "bpm"> & { steady?: number; sure?: number },
): Grid => ({
  beats: h.beats,
  downs: h.downs,
  bpm: h.bpm,
  ...(h.steady === undefined ? {} : { steady: h.steady }),
  ...(h.sure === undefined ? {} : { sure: h.sure }),
});

type Kept = { steady?: number; sure?: number } | null | undefined;
/** Is it the time of a machine? A grid that does not say is one somebody chose to put there. */
export const isEven = (g: Kept): boolean => !!g && (g.steady ?? 1) >= LOCKS;
/** Is there a time in it that something else can be brought into: a machine's, or a person's whose beats are known? */
export const keepsTime = (g: Kept): boolean => isEven(g) || (g?.sure ?? 0) >= KNOWN;

const smooth = new WeakMap<Grid, Grid>();
/** Beats to each side that a person's beat is evened out over. */
const AROUND = 3;
/**
 * The grid others keep to. A machine's is as it is. A person's is evened out: a
 * chord that is rolled, a tune a little behind its bass, and what the ear was
 * off are not its time, and nobody can follow a time that stumbles from beat to
 * beat. How it hurries and lingers over a few beats stays. Over 92 recordings
 * the beats then lie 24 thousandths of a second from where they were struck, as
 * far apart as people who play together are.
 */
export function evened(g: Grid): Grid {
  if (isEven(g) || g.beats.length < 5) return g;
  let out = smooth.get(g);
  if (!out) {
    const { beats } = g;
    const n = beats.length;
    out = {
      ...g,
      beats: beats.map((_, i) => {
        // the curve that lies nearest to the beats around it, those close by counting most; near an end a line
        const a = Math.max(0, i - AROUND);
        const z = Math.min(n - 1, i + AROUND);
        const bent = i - a > 1 && z - i > 1;
        let [w0, w1, w2, w3, w4, y0, y1, y2] = [0, 0, 0, 0, 0, 0, 0, 0];
        const here = beats[i] as number;
        for (let k = a; k <= z; k++) {
          const x = k - i;
          const y = (beats[k] as number) - here;
          const w = 1 - (x / (AROUND + 1)) ** 2;
          w0 += w;
          w1 += w * x;
          w2 += w * x * x;
          w3 += w * x ** 3;
          w4 += w * x ** 4;
          y0 += w * y;
          y1 += w * x * y;
          y2 += w * x * x * y;
        }
        if (!bent) return here + (w2 * y0 - w1 * y1) / (w0 * w2 - w1 * w1);
        const down = w0 * (w2 * w4 - w3 * w3) - w1 * (w1 * w4 - w3 * w2) + w2 * (w1 * w3 - w2 * w2);
        return (
          here +
          (y0 * (w2 * w4 - w3 * w3) - w1 * (y1 * w4 - w3 * y2) + w2 * (y1 * w3 - w2 * y2)) / down
        );
      }),
    };
    smooth.set(g, out);
  }
  return out;
}

/** A grid for something made by a machine: even, from `first` on. */
export function evenGrid(bpm: number, seconds: number, first = 0, metre = 4): Grid {
  const beats: number[] = [];
  for (let t = first; t < seconds; t += 60 / bpm) beats.push(t);
  return { beats, downs: beats.map((_, i) => i).filter((i) => i % metre === 0), bpm, steady: 1 };
}

/** Seconds to a beat at the edge of the grid, from up to four beats there. */
function edge(g: Grid, end: boolean): number {
  const n = g.beats.length;
  if (n < 2) return 60 / (g.bpm || 120);
  const k = Math.min(4, n - 1);
  const [a, b] = end ? [n - 1 - k, n - 1] : [0, k];
  return ((g.beats[b] as number) - (g.beats[a] as number)) / k;
}

/** Where `seconds` is, in beats: 12.5 is halfway between beat 12 and beat 13. Before the first beat it is negative. */
export function beatAt(g: Grid, seconds: number): number {
  const b = g.beats;
  const n = b.length;
  if (!n) return (seconds * (g.bpm || 120)) / 60;
  const first = b[0] as number;
  const last = b[n - 1] as number;
  if (seconds <= first) return (seconds - first) / edge(g, false);
  if (seconds >= last) return n - 1 + (seconds - last) / edge(g, true);
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((b[mid] as number) <= seconds) lo = mid;
    else hi = mid;
  }
  return lo + (seconds - (b[lo] as number)) / ((b[hi] as number) - (b[lo] as number));
}

/** The second a beat falls on; the opposite of `beatAt`. */
export function secondsAt(g: Grid, beat: number): number {
  const b = g.beats;
  const n = b.length;
  if (!n) return (beat * 60) / (g.bpm || 120);
  if (beat <= 0) return (b[0] as number) + beat * edge(g, false);
  if (beat >= n - 1) return (b[n - 1] as number) + (beat - (n - 1)) * edge(g, true);
  const i = Math.floor(beat);
  return (b[i] as number) + (beat - i) * ((b[i + 1] as number) - (b[i] as number));
}

/** How fast it goes around `seconds`, in beats a minute, over the `over` beats around it. */
export function tempoAt(g: Grid, seconds: number, over = 8): number {
  const at = beatAt(g, seconds);
  const from = Math.round(at - over / 2);
  const span = secondsAt(g, from + over) - secondsAt(g, from);
  return span > 0 ? (60 * over) / span : g.bpm;
}

/** The nearest beat to `seconds`; with `every` 4 the nearest beginning of a bar, counted from the first one. */
export function snap(g: Grid, seconds: number, every = 1): number {
  const at = beatAt(g, seconds);
  if (every <= 1) return secondsAt(g, Math.round(at / every) * every);
  const one = g.downs[0] ?? 0;
  return secondsAt(g, one + Math.round((at - one) / every) * every);
}

/** `by` beats on (or back), keeping one's place within the beat: what a beat jump does. */
export const jump = (g: Grid, seconds: number, by: number): number =>
  Math.max(0, secondsAt(g, beatAt(g, seconds) + by));

/** A loop of `beats` beginning on the beat one is in (a loop shorter than a beat begins where one is). */
export function loopAt(g: Grid, seconds: number, beats: number): { from: number; to: number } {
  const at = beatAt(g, seconds);
  // a hand is a little late: just before a beat means that beat
  const from = beats < 1 ? at : Math.floor(at + 0.12);
  return { from: secondsAt(g, from), to: secondsAt(g, from + beats) };
}

/** Where a looping deck is, given where it would be without the loop. */
export function inLoop(seconds: number, loop: { from: number; to: number }): number {
  const length = loop.to - loop.from;
  if (length <= 0 || seconds < loop.to) return seconds;
  return loop.from + ((seconds - loop.from) % length);
}

/**
 * The speed at which a deck at `own` beats a minute keeps time with one at
 * `other`. Half and double time count as in time, so a piece at 70 is put
 * beside one at 140 untouched; the nearest of the three is taken. `null` when
 * even that is further than `most` (0.25 = a quarter faster or slower), because a
 * recording bent that far is no longer itself.
 */
export function syncRate(own: number, other: number, most = 0.25): number | null {
  if (!(own > 0) || !(other > 0)) return null;
  let best = other / own;
  for (const times of [0.5, 2]) {
    const r = (other * times) / own;
    if (Math.abs(Math.log(r)) < Math.abs(Math.log(best))) best = r;
  }
  return Math.abs(best - 1) <= most ? best : null;
}

/** Beats since the last beginning of a bar. */
function inBar(g: Grid, beat: number): number {
  let lo = 0;
  let hi = g.downs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((g.downs[mid] as number) <= beat + 1e-6) lo = mid + 1;
    else hi = mid;
  }
  return beat - (g.downs[lo - 1] ?? (g.downs[0] ?? 0) - barOf(g));
}

/**
 * How many beats off its place deck `b` is, beside deck `a`: 0 when they fall
 * together, above 0 when it is behind and has to move on. `times` is how many of
 * its beats go by during one of `a`'s: a half when it runs at half time (70
 * beside 140), two at double. With `bars` its ones are to fall on `a`'s ones.
 */
export function phaseOff(
  a: { grid: Grid; seconds: number },
  b: { grid: Grid; seconds: number },
  bars = false,
  times = 1,
): number {
  const x = beatAt(a.grid, a.seconds);
  const y = beatAt(b.grid, b.seconds);
  const round = bars ? Math.min(barOf(b.grid), barOf(a.grid) * times) : Math.min(1, times);
  const off = (bars ? inBar(a.grid, x) : x) * times - (bars ? inBar(b.grid, y) : y);
  const within = ((off % round) + round) % round;
  return within > round / 2 ? within - round : within;
}

/**
 * By how many seconds (of its own recording) deck `b` has to move so that its
 * beats fall with deck `a`'s: at most half a beat either way. With `bars`,
 * its ones fall on `a`'s ones.
 */
export function phaseShift(
  a: { grid: Grid; seconds: number },
  b: { grid: Grid; seconds: number },
  bars = false,
  times = 1,
): number {
  const by = phaseOff(a, b, bars, times);
  return secondsAt(b.grid, beatAt(b.grid, b.seconds) + by) - b.seconds;
}

/** The second on which the next bar begins, at least `least` seconds on. */
export function nextBar(g: Grid, seconds: number, least = 0): number {
  const from = seconds + least;
  for (const d of g.downs) {
    const t = secondsAt(g, d);
    if (t >= from - 1e-6) return t;
  }
  return from;
}

/** How many beats of a recording at `own` go by during one at `other`: a half, one or two. */
export function timesOf(own: number, other: number): number {
  const r = own / (other || 1);
  return r < Math.SQRT1_2 ? 0.5 : r > Math.SQRT2 ? 2 : 1;
}

/** Beats to a bar, from the distance between the first two ones. */
export function barOf(g: Grid): number {
  const [a, b] = g.downs;
  return a !== undefined && b !== undefined && b > a ? b - a : 4;
}
