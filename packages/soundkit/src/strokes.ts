/**
 * Where something is struck, and how hard; and whether the beats that were
 * followed in somebody's playing are really where they strike.
 *
 * A stroke is heard as a rise in every part of the sound at once, within a
 * fiftieth of a second. How far it rises tells a string that is struck from one
 * that is bowed. That matters as soon as two recordings sound together: strokes
 * out of time with each other are heard at once, and a held sound has none that
 * could fall out of time.
 */
import { framesOf } from "./dsp.js";

/** How far the sound rises from moment to moment, in dB, `fps` times a second. */
export type Rises = {
  rise: Float32Array;
  fps: number;
  /** The second the first of them belongs to. */
  first: number;
};

/** So far under its usual loudness a band counts as silent (in power): nothing is said by a rise from nothing to next to nothing. */
const SILENT = 3e-5;
/** Quieter than this against its usual loudness (dB), nothing counts as a stroke. */
const FAINT = -14;
/** Two strokes nearer than this, in seconds, are one. */
const ONE = 0.06;
/** The clearest strokes of a recording are as many as one in so many seconds. */
const CLEAREST = 1.25;

/** A stroke begins so much later, in seconds, than the moment its rise is steepest at by these windows. */
export const LATE = 0.005;

const middle = (l: ArrayLike<number>): number => {
  const s = Float64Array.from(l).sort();
  return s.length ? ((s[(s.length - 1) >> 1] as number) + (s[s.length >> 1] as number)) / 2 : 0;
};

/** How closely it is looked: so many seconds at a time, so often, and how far apart what is compared lies. */
type Look = { size: number; every: number; over: number; bands: number };
/** To tell how hard something is struck: no longer than the stroke itself. */
const SHORT: Look = { size: 0.0116, every: 0.005, over: 0.02, bands: 8 };
/** To tell where the beats are, also of bows and voices, which take longer to begin: a new note is then hardly louder, but it is another one. */
const LONG: Look = { size: 0.0464, every: 0.01, over: 0.03, bands: 32 };

/** `data`: one channel, at 8000 samples a second or more. */
export function risesOf(data: Float32Array, rate: number, look: Look = SHORT): Rises {
  const size = 2 ** Math.round(Math.log2(rate * look.size));
  const hop = Math.max(1, Math.round(rate * look.every));
  const count = Math.max(0, Math.floor((data.length - size) / hop) + 1);
  const top = Math.min(9500, 0.47 * rate);
  // which part of what an ear hears a step of the spectrum lies in: they are the wider the higher
  const of = Int8Array.from({ length: size / 2 }, (_, k) => {
    const hz = (k * rate) / size;
    if (!k || hz >= top) return -1;
    return Math.max(0, Math.floor((look.bands * Math.log(hz / 100)) / Math.log(top / 100)));
  });
  const bands = [...new Set(of)].filter((b) => b >= 0);
  const band = of.map((b) => bands.indexOf(b));
  const n = bands.length;
  const power = new Float32Array(count * n);
  const usual = new Float64Array(n).fill(1e-12);
  framesOf(data, { size, hop, count }, (p, f) => {
    for (let k = 1; k < size / 2; k++) {
      const b = band[k] as number;
      if (b < 0) continue;
      power[f * n + b] = (power[f * n + b] as number) + (p[k] as number);
      usual[b] = (usual[b] as number) + (p[k] as number) / count;
    }
  });
  const level = new Float32Array(count * n);
  const loud = new Float32Array(count);
  for (let f = 0; f < count; f++)
    for (let b = 0; b < n; b++) {
      const v = (power[f * n + b] as number) / (usual[b] as number);
      level[f * n + b] = 10 * Math.log10(v + SILENT);
      loud[f] = (loud[f] as number) + v / n;
    }
  const over = Math.round((look.over * rate) / hop);
  const rise = new Float32Array(Math.max(0, count - over));
  for (let f = 0; f < rise.length; f++) {
    if (10 * Math.log10((loud[f + over] as number) + 1e-9) < FAINT) continue;
    let s = 0;
    for (let b = 0; b < n; b++)
      s += Math.max(0, (level[(f + over) * n + b] as number) - (level[f * n + b] as number));
    rise[f] = s / n;
  }
  return { rise, fps: rate / hop, first: (size / 2 + (over / 2) * hop) / rate };
}

/** The strokes, one after the other: the second each falls on, and by how many dB it rises. */
export function strokesOf(r: Rises, least = 3): { at: number; db: number }[] {
  const { rise, fps, first } = r;
  const near = Math.round(ONE * fps);
  const out: { at: number; db: number }[] = [];
  for (let f = 1; f < rise.length - 1; f++) {
    const v = rise[f] as number;
    if (v < least || v < (rise[f - 1] as number) || v <= (rise[f + 1] as number)) continue;
    let top = true;
    for (let g = Math.max(0, f - near); top && g <= Math.min(rise.length - 1, f + near); g++)
      if ((rise[g] as number) > v || (rise[g] === v && g < f)) top = false;
    if (top) out.push({ at: first + f / fps, db: v });
  }
  return out;
}

/** How hard a recording strikes, in dB: how far its clearest strokes rise. About 5 for a choir, 14 for a piano, over 20 for a plucked string or drums. */
export function hardnessOf(r: Rises): number {
  const all = strokesOf(r, 2)
    .map((s) => s.db)
    .sort((a, b) => b - a);
  const n = Math.max(1, Math.round(r.rise.length / r.fps / CLEAREST));
  return middle(all.slice(0, n));
}

/** So near to a beat, in seconds, a stroke may belong to it, and so near it is taken for it. */
const NEAR = 0.09;
const SAME = 0.04;
/**
 * Beats that were followed in somebody's playing, moved to where is struck.
 * How far beside them the strokes lie changes slowly, so the dozen beats around
 * each say by how much; and one that is itself struck is then put on its stroke.
 * There a loop begins, and there another recording is laid over it.
 */
export function onStrokes(
  beats: readonly number[],
  strokes: { at: number; db: number }[],
): number[] {
  let from = 0;
  const own = beats.map((b) => {
    while (from < strokes.length && (strokes[from] as { at: number }).at < b - NEAR) from++;
    let best: { at: number; db: number } | undefined;
    for (let k = from; k < strokes.length; k++) {
      const s = strokes[k] as { at: number; db: number };
      if (s.at > b + NEAR) break;
      if (!best || s.db > best.db) best = s;
    }
    return best && best.at - b;
  });
  const known = (l: (number | undefined)[]) => l.filter((d): d is number => d !== undefined);
  const all = middle(known(own));
  const out: number[] = [];
  for (const [i, b] of beats.entries()) {
    const around = known(own.slice(Math.max(0, i - 6), i + 7));
    const by = around.length < 4 ? all : middle(around);
    const d = own[i];
    const at = b + (d !== undefined && Math.abs(d - by) < SAME ? d : by) + LATE;
    out.push(Math.max(0, at, (out[i - 1] ?? -1) + 0.05));
  }
  return out;
}

/** Beats are looked at sixteen at a time, at so many places from one to the next. */
const PLACES = 24;
const WINDOW = 16;

/** By so much more has to begin on the beats than there is everywhere: a third of how far it goes up and down in a second. */
const CLEAR = 0.3;

/** What stands out of the second around it, by how much: a choir is measured by a choir. */
function outOf({ rise, fps }: Rises): Float32Array {
  const n = rise.length;
  const half = Math.round(fps / 2);
  const sum = new Float64Array(n + 1);
  const squares = new Float64Array(n + 1);
  for (let f = 0; f < n; f++) {
    const v = rise[f] as number;
    sum[f + 1] = (sum[f] as number) + v;
    squares[f + 1] = (squares[f] as number) + v * v;
  }
  const all = Math.sqrt((squares[n] as number) / Math.max(1, n));
  return rise.map((v, f) => {
    const a = Math.max(0, f - half);
    const z = Math.min(n, f + half + 1);
    const mean = ((sum[z] as number) - (sum[a] as number)) / (z - a);
    const wide = Math.sqrt(
      Math.max(0, ((squares[z] as number) - (squares[a] as number)) / (z - a) - mean * mean),
    );
    return Math.min(6, Math.max(-1, (v - mean) / (wide + 0.05 * all + 1e-6)));
  });
}

/**
 * How surely these are the beats of a recording (one channel of it, as for
 * `risesOf`), along it: 1 where more begins on them than nearly anywhere between
 * them and 0 where not, for sixteen beats at a time, eight after the ones before.
 */
export function surenessAlong(
  data: Float32Array,
  rate: number,
  beats: readonly number[],
): number[] {
  const n = beats.length - 1;
  if (n < WINDOW) return [];
  const r = risesOf(data, rate, LONG);
  const { fps, first } = r;
  const rise = outOf(r);
  const wide = Math.round(0.02 * fps);
  const at = new Float32Array(n * PLACES);
  for (let i = 0; i < n; i++) {
    const from = beats[i] as number;
    const long = (beats[i + 1] as number) - from;
    for (let u = 0; u < PLACES; u++) {
      const f = Math.round((from + (u / PLACES) * long - first) * fps);
      let top = -1;
      for (let g = Math.max(0, f - wide); g <= Math.min(rise.length - 1, f + wide); g++)
        if ((rise[g] as number) > top) top = rise[g] as number;
      at[i * PLACES + u] = top;
    }
  }
  const out: number[] = [];
  const mean = new Float64Array(PLACES);
  for (let from = 0; from + WINDOW <= n; from += WINDOW / 2) {
    mean.fill(0);
    for (let i = from; i < from + WINDOW; i++)
      for (let u = 0; u < PLACES; u++)
        mean[u] = (mean[u] as number) + (at[i * PLACES + u] as number) / WINDOW;
    const on = mean[0] as number;
    const more = mean.reduce((s, v) => s + (v > on ? 1 : 0), 0);
    out.push(more <= 0.15 * PLACES && on - middle(mean) >= CLEAR ? 1 : 0);
  }
  return out;
}

/** So near to a third of a beat a stroke belongs to it, in seconds and in beats. */
const THIRD = [0.035, 0.07] as const;
/** Is each beat counted in threes, as in a jig or a nocturne? Then more begins on its thirds than on its half and its quarters. */
export function inThirds(strokes: { at: number; db: number }[], beats: readonly number[]): boolean {
  let two = 0;
  let three = 0;
  let all = 0;
  let i = 0;
  for (const s of strokes) {
    while (i < beats.length - 2 && (beats[i + 1] as number) <= s.at) i++;
    const from = beats[i] as number;
    const long = (beats[i + 1] as number) - from;
    const at = (s.at - from) / long;
    if (!(at >= 0 && at < 1)) continue;
    const wide = Math.min(THIRD[0] / long, THIRD[1]);
    const near = (q: number) => Math.abs(at - q) < wide;
    all += s.db;
    if (near(0.5)) two += s.db;
    if (near(0.25) || near(0.75)) two += s.db / 2;
    if (near(1 / 3) || near(2 / 3)) three += s.db;
  }
  return three > 0.1 * all && three > 1.25 * two;
}
