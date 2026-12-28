/**
 * How is a piece counted: how long is its beat, and are there three to a bar?
 *
 * Beats that were followed in somebody's playing lie on notes. But where one
 * note is as long as the next, they may lie on every third of a piece that goes
 * in fours, as they did in the first prelude of the "Well-Tempered Clavier", or
 * on every second of triplets, as in the "Moonlight". Drums laid on that beat
 * would contradict every figure of the piece.
 *
 * What gives it away is where the music comes round again. So the time is laid
 * out in the beats that were followed, which takes out how somebody hurries and
 * lingers, and what begins at every moment is laid beside what begins so much
 * later. The prelude is most like itself after 2.67 of the beats that were
 * followed: that is two beats of four notes, not of three.
 */
import { evened, secondsAt, type Grid } from "./grid.js";

/** The parts of the spectrum that are looked at, from a deep bass to where a melody ends. */
export const BANDS = 48;
const LOW = 60;
const HIGH = 3000;
/** Which of them a frequency lies in, or -1. */
export const bandOf = (hz: number): number =>
  hz < LOW || hz > HIGH
    ? -1
    : Math.min(BANDS - 1, Math.floor((BANDS * Math.log2(hz / LOW)) / Math.log2(HIGH / LOW)));

/** Moments to a beat: in twelfths lie halves, thirds and quarters. */
const FINE = 12;
/** How many beats later is still looked at. */
const FAR = 8;
/** So many moments are enough to compare. */
const ENOUGH = 6000;

/**
 * How like itself a piece is so many twelfths of a beat later, from -1 to 1.
 * `rises`: how much begins in each band, frame after frame, `BANDS` numbers a
 * frame; `frameAt`: the frame a second of the recording belongs to.
 */
export function returnsOf(
  g: Grid,
  rises: Float32Array,
  frameAt: (seconds: number) => number,
): Float32Array {
  const grid = evened(g);
  const frames = rises.length / BANDS;
  const n = Math.max(0, FINE * (g.beats.length - 1));
  const curve = new Float32Array(FINE * FAR + 1);
  if (n < 4 * curve.length) return curve;
  // what begins around every moment, as one picture
  const x = new Float32Array(n * BANDS);
  for (let i = 0; i < n; i++) {
    const middle = frameAt(secondsAt(grid, i / FINE));
    const wide =
      (frameAt(secondsAt(grid, (i + 2) / FINE)) - frameAt(secondsAt(grid, (i - 2) / FINE))) / 2;
    const to = Math.min(frames - 1, middle + wide);
    for (let f = Math.max(0, Math.ceil(middle - wide)); f <= to; f++) {
      const w = 0.5 + 0.5 * Math.cos((Math.PI * (f - middle)) / wide);
      for (let b = 0; b < BANDS; b++)
        x[i * BANDS + b] = (x[i * BANDS + b] as number) + w * (rises[f * BANDS + b] as number);
    }
  }
  // what begins everywhere says nothing about where one is
  for (let b = 0; b < BANDS; b++) {
    let usual = 0;
    for (let i = 0; i < n; i++) usual += (x[i * BANDS + b] as number) / n;
    for (let i = 0; i < n; i++) x[i * BANDS + b] = (x[i * BANDS + b] as number) - usual;
  }
  const size = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 1e-9;
    for (let b = 0; b < BANDS; b++) s += (x[i * BANDS + b] as number) ** 2;
    size[i] = Math.sqrt(s);
  }
  // of a very long recording not every moment, but never always the same place in a beat
  const step = [1, 5, 7, 11, 13, 17, 19, 23].find((s) => n / s <= ENOUGH) ?? 25;
  for (let lag = 0; lag < curve.length; lag++) {
    let same = 0;
    let all = 0;
    for (let i = 0; i + lag < n; i += step) {
      const a = i * BANDS;
      const z = (i + lag) * BANDS;
      for (let b = 0; b < BANDS; b++) same += (x[a + b] as number) * (x[z + b] as number);
      all += (size[i] as number) * (size[i + lag] as number);
    }
    curve[lag] = same / (all || 1);
  }
  return curve;
}

/** The curve at so many beats, or right beside it. */
function at(curve: Float32Array, beats: number): number {
  const l = beats * FINE;
  const read = (v: number) => {
    const a = Math.floor(v);
    return (curve[a] ?? 0) + (v - a) * ((curve[a + 1] ?? curve[a] ?? 0) - (curve[a] ?? 0));
  };
  return l > curve.length - 1 ? 0 : Math.max(read(l), read(l - 1) - 0.01, read(l + 1) - 0.01);
}
/** How far it stands out there from what lies up to half a beat around it. */
function peak(curve: Float32Array, beats: number): number {
  if (beats > FAR) return 0;
  const from = Math.max(4, Math.round((beats - 0.55) * FINE));
  const to = Math.min(curve.length - 1, Math.round((beats + 0.55) * FINE));
  let sum = 0;
  for (let l = from; l <= to; l++) sum += curve[l] as number;
  return at(curve, beats) - sum / (to - from + 1);
}

/** So many of the beats that were followed may be one that is there. */
const COUNTS = [2 / 3, 3 / 4, 4 / 3, 3 / 2] as const;
/** So much clearer has another count to be than the one that was followed. */
const CLEARER = 0.025;
/** Of two that say the same, the shorter: a bar of three is three beats, not one and a half. */
const SAME = 0.005;
/** From here on there are three beats to a bar. On 84 recordings no piece in four came above 0.015. */
const THREES = 0.022;

/** How clearly the piece comes round after one, two and four beats of this length, or after one, three and six. */
const clearness = (curve: Float32Array, beat: number) => {
  const mean = (counts: readonly number[]) =>
    counts.reduce((s, k) => s + peak(curve, beat * k), 0) / counts.length;
  return Math.max(mean([1, 2, 4]), mean([1, 3, 6]));
};

/** How many of the beats that were followed make one that is there: 1 where nothing speaks clearly against them. */
export function countOf(curve: Float32Array): number {
  const own = clearness(curve, 1);
  let best = { count: 1, clear: own + CLEARER };
  for (const count of COUNTS) {
    const clear = clearness(curve, count);
    if (clear > best.clear + (best.count < 1 ? SAME : 0)) best = { count, clear };
  }
  return best.count;
}

/** Whether a bar has three beats. */
export function inThrees(curve: Float32Array): boolean {
  const mean = (counts: readonly number[]) =>
    counts.reduce((s, k) => s + at(curve, k), 0) / counts.length;
  return mean([3, 6]) - mean([2, 4, 5]) > THREES;
}
