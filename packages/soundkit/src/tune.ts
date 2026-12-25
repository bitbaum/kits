/**
 * Reading the tune out of a recording: which notes sound in each part of a
 * beat, and which of them one would sing.
 *
 * The notes: every note is a comb of partials. The comb that explains most of a
 * spectrum is a note that sounds; it is taken out, and the next one is looked
 * for in what is left (after Klapuri 2006). The tune: the way through those
 * notes that is strong, lies high, and goes in small steps.
 *
 * It is right about three times in four, and where it is wrong it has taken a
 * note that does sound there, from the accompaniment: it never clashes with the
 * harmony it came from.
 */
import { fft, hann, monoAt } from "./dsp.js";
import type { Heard, TuneNote } from "./hear.js";

/** A note that sounds in a part of a beat: how strongly, and how much of it is new there (0–1). */
type Sounding = { note: number; strong: number; fresh: number };
type Cell = { at: number; beats: number; found: Sounding[] };

const RATE = 22050;
const SIZE = 4096;
const HOP = 1024;
/** From a low C to a high D: below it is bass, above it are only partials. */
const LOWEST = 36;
const HIGHEST = 98;
const PARTIALS = 14;
/** Above this no partial is looked at, in Hz. */
const TOP = 8000;

/** Bands a third of an octave wide, and wider below: the ear's. Where each is highest, in bins. */
const bandsFor = (rate: number): number[] => {
  const out: number[] = [];
  for (let b = 1; b < 34; b++) {
    const hz = 229 * (Math.pow(10, (b + 1) / 21.4) - 1);
    if (hz < TOP) out.push((hz * SIZE) / rate);
  }
  return out;
};

/** A spectrum with its colour taken off, so that a bright instrument and a dull one look alike. */
function whitened(m: Float32Array, bands: readonly number[]): Float32Array {
  const strong = bands.map((mid, b) => {
    const lo = b ? (bands[b - 1] as number) : 0;
    const hi = bands[b + 1] ?? m.length - 1;
    let sum = 0;
    let of = 1e-9;
    for (let k = Math.max(1, Math.ceil(lo)); k <= Math.min(m.length - 1, hi); k++) {
      const h = 1 - Math.abs(k - mid) / (k < mid ? mid - lo : hi - mid || 1);
      sum += h * (m[k] as number) ** 2;
      of += h;
    }
    return Math.sqrt(sum / of);
  });
  const least = Math.max(...strong) * 0.01 || 1;
  const out = new Float32Array(m.length);
  let b = 0;
  for (let k = 1; k < m.length; k++) {
    while (b < bands.length - 2 && k > (bands[b + 1] as number)) b++;
    const [a, z] = [bands[b] as number, bands[b + 1] as number];
    const x = Math.min(1, Math.max(0, (k - a) / (z - a)));
    const s = (strong[b] as number) * (1 - x) + (strong[b + 1] as number) * x;
    out[k] = (m[k] as number) * Math.pow(Math.max(s, least), -0.67);
  }
  return out;
}

/** Where a partial may lie, from bin to bin, and how much it says for its note. */
type Tooth = readonly [from: number, to: number, says: number];
const combsFor = (rate: number, bins: number, tuning: number): Tooth[][] =>
  Array.from({ length: HIGHEST - LOWEST + 1 }, (_, i) => {
    const hz = 440 * Math.pow(2, (i + LOWEST + tuning - 69) / 12);
    const teeth: Tooth[] = [];
    for (let h = 1; h <= PARTIALS; h++) {
      // strings are stiff: their partials lie a little higher than they should
      const k = (hz * h * Math.sqrt(1 + 0.0003 * h * h) * SIZE) / rate;
      const by = Math.max(1, k * 0.017);
      if (k + by >= bins - 1) break;
      teeth.push([Math.max(1, Math.round(k - by)), Math.round(k + by), (hz + 52) / (h * hz + 320)]);
    }
    return teeth;
  });

const highest = (y: Float32Array, [a, b]: Tooth): number => {
  let at = a;
  for (let k = a + 1; k <= b; k++) if ((y[k] as number) > (y[at] as number)) at = k;
  return at;
};

/** The notes that sound in a spectrum, as places in `combs`, the strongest first. */
function notesIn(y: Float32Array, combs: readonly Tooth[][]): { i: number; strong: number }[] {
  const found: { i: number; strong: number }[] = [];
  let last = 0;
  let sum = 0;
  for (let n = 1; n <= 6; n++) {
    let best = -1;
    let top = 0;
    for (let i = 0; i < combs.length; i++) {
      let s = 0;
      for (const tooth of combs[i] as Tooth[]) s += tooth[2] * (y[highest(y, tooth)] as number);
      if (s > top) {
        top = s;
        best = i;
      }
    }
    sum += top;
    // one more voice has to say more than a voice more costs
    const total = sum / Math.pow(n, 0.7);
    if (best < 0 || total <= last || found.some((x) => x.i === best)) break;
    last = total;
    found.push({ i: best, strong: top });
    for (const tooth of combs[best] as Tooth[]) {
      const at = highest(y, tooth);
      const v = 0.89 * Math.min(1, tooth[2] * 3) * (y[at] as number);
      // a sine stands in the bins beside it too, by this window
      for (const [by, much] of [
        [0, 1],
        [-1, 0.5],
        [1, 0.5],
        [-2, 0.06],
        [2, 0.06],
      ] as const)
        if (at + by > 0 && at + by < y.length)
          y[at + by] = Math.max(0, (y[at + by] as number) - v * much);
    }
  }
  return found;
}

/** The spectra of a recording, each made when it is asked for and kept for a while. */
function spectraOf(data: Float32Array, rate: number) {
  const w = hann(SIZE);
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  const bins = Math.ceil((TOP * SIZE) / rate);
  const count = Math.max(1, Math.floor((data.length - SIZE) / HOP));
  const kept = new Map<number, Float32Array>();
  const frame = (at: number): Float32Array => {
    const f = Math.min(count - 1, Math.max(0, at));
    let m = kept.get(f);
    if (m) return m;
    for (let i = 0; i < SIZE; i++) {
      re[i] = (data[f * HOP + i] ?? 0) * (w[i] as number);
      im[i] = 0;
    }
    fft(re, im);
    m = new Float32Array(bins);
    for (let k = 1; k < bins; k++) m[k] = Math.hypot(re[k] as number, im[k] as number);
    if (kept.size > 48) kept.delete(kept.keys().next().value as number);
    kept.set(f, m);
    return m;
  };
  /** The frame whose middle is at that second. */
  const near = (t: number) => Math.round((t * rate - SIZE / 2) / HOP);
  return { frame, near, bins, count };
}
type Spectra = ReturnType<typeof spectraOf>;

/** How far from 440 it is tuned, in semitones, -0.5 to 0.5. */
function tuningOf({ frame, count }: Spectra, rate: number): number {
  let x = 0;
  let y = 0;
  const step = Math.max(1, Math.floor(count / 240));
  for (let f = 0; f < count; f += step) {
    const m = frame(f);
    for (let k = 20; k < 380; k++) {
      const [a, b, c] = [m[k - 1] as number, m[k] as number, m[k + 1] as number];
      if (b <= a || b < c) continue;
      const hz = ((k + (0.5 * (a - c)) / (a - 2 * b + c || 1)) * rate) / SIZE;
      const turn = 2 * Math.PI * 12 * Math.log2(hz / 440);
      x += Math.sqrt(b) * Math.cos(turn);
      y += Math.sqrt(b) * Math.sin(turn);
    }
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}

/** Moments at which something begins, and how clearly: the spectrum rises, in a window short enough to say when. */
function onsetsOf(
  data: Float32Array,
  rate: number,
  [begin, end]: readonly [number, number],
): { t: number; much: number }[] {
  const size = 1024;
  const hop = 256;
  const w = hann(size);
  const re = new Float32Array(size);
  const im = new Float32Array(size);
  let last = new Float32Array(size / 2);
  let now = new Float32Array(size / 2);
  const start = Math.max(0, Math.floor((begin - 0.5) * rate));
  const stop = Math.min(data.length, Math.ceil((end + 0.5) * rate));
  const count = Math.max(0, Math.floor((stop - start - size) / hop));
  const rise = new Float32Array(count);
  for (let f = 0; f < count; f++) {
    for (let i = 0; i < size; i++) {
      re[i] = (data[start + f * hop + i] as number) * (w[i] as number);
      im[i] = 0;
    }
    fft(re, im);
    let up = 0;
    for (let k = 2; k < size / 2; k++) {
      now[k] = Math.log1p(10 * Math.hypot(re[k] as number, im[k] as number));
      up += Math.max(0, (now[k] as number) - (last[k] as number));
    }
    rise[f] = f ? up : 0;
    [last, now] = [now, last];
  }
  const out: { t: number; much: number; rise: number }[] = [];
  const reach = Math.round((0.35 * rate) / hop);
  for (let f = 1; f < count - 1; f++) {
    const v = rise[f] as number;
    if (v <= (rise[f - 1] as number) || v < (rise[f + 1] as number)) continue;
    let sum = 0;
    let top = 0;
    const [a, z] = [Math.max(0, f - reach), Math.min(count, f + reach)];
    for (let i = a; i < z; i++) {
      sum += rise[i] as number;
      top = Math.max(top, rise[i] as number);
    }
    const usual = sum / (z - a);
    if (v > 1.6 * usual && v > 0.25 * top)
      out.push({ t: (start + (f + 0.5) * hop + size / 2) / rate, much: v / usual, rise: v });
  }
  // a note that dies away flickers: next to a real beginning that is nothing
  const real = out.map((x) => x.rise).sort((x, y) => y - x)[Math.floor(out.length / 6)] ?? 0;
  return out.filter((x) => x.rise > 0.16 * real);
}

/**
 * Where its beats are to be cut: where something begins, moved to the nearest
 * quarter or, where it goes in triplets, third of a beat. What swells instead of
 * being struck shows no beginning, so a long beat is cut in halves anyway.
 */
function cutsOf(data: Float32Array, rate: number, h: Heard, from: number, to: number): number[] {
  const onsets = onsetsOf(data, rate, [h.beats[from] as number, h.beats[to] as number]);
  const inBeat: { i: number; x: number; much: number }[] = [];
  let i = from;
  for (const { t, much } of onsets) {
    while (i < to && t >= (h.beats[i + 1] as number)) i++;
    if (i >= to) break;
    const a = h.beats[i] as number;
    if (t >= a) inBeat.push({ i, x: (t - a) / ((h.beats[i + 1] as number) - a), much });
  }
  const near = (parts: number, by: number) =>
    inBeat.reduce((n, o) => {
      const q = Math.round(o.x * parts);
      return n + (q > 0 && q < parts && Math.abs(o.x - q / parts) < by ? o.much : 0);
    }, 0);
  const parts = near(3, 0.07) > near(4, 0.05) ? 3 : 4;
  const cuts = new Set<number>();
  for (let b = from; b <= to; b++) cuts.add(b);
  const seen = new Set<number>();
  for (const { i: b, x } of inBeat) {
    const long = (h.beats[b + 1] as number) - (h.beats[b] as number);
    // a slow beat may hold eight
    const by = parts * 2 * 0.09 < long ? parts * 2 : parts;
    const q = Math.round(x * by);
    if (q > 0 && q < by && long / by > 0.07) {
      cuts.add(b + q / by);
      seen.add(b);
    }
  }
  for (let b = from; b < to; b++)
    if (!seen.has(b) && (h.beats[b + 1] as number) - (h.beats[b] as number) > 0.45)
      cuts.add(b + 0.5);
  return [...cuts].sort((a, b) => a - b);
}

/** What counts for how much on the way through the notes; found on tunes that everybody knows, against their scores. */
const WAY = {
  strong: 0.47,
  high: 0.08,
  low: 0.55,
  key: 0.28,
  rest: 0.175,
  step: 0.016,
  leap: 0.096,
  octave: 0.51,
  still: 0.117,
  again: 0.24,
} as const;
const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10, 11] } as const;

/** The way through the cells that sounds like one voice; null is a rest. `solo`: over an accompaniment that lies higher than it. */
function wayThrough(cells: readonly Cell[], h: Heard, solo: boolean): (Sounding | null)[] {
  const inKey = new Set(SCALE[h.key.minor ? "minor" : "major"].map((x) => (x + h.key.root) % 12));
  const tops = cells.map((c) => Math.max(1e-9, ...c.found.map((x) => x.strong)));
  type State = { x: Sounding | null; worth: number };
  const states = cells.map((c, i): State[] => {
    const top = tops[i] as number;
    // against what is usual around it, so that a quiet place is not all rests
    const near = Math.max(...tops.slice(Math.max(0, i - 4), i + 5));
    return [
      ...c.found.map((x) => ({
        x,
        worth:
          WAY.strong * Math.pow(x.strong / (0.6 * top + 0.4 * near), 0.78) +
          (solo
            ? 0
            : WAY.high * (Math.min(88, x.note) - 66) - (WAY.low * Math.max(0, 57 - x.note)) / 12) -
          (inKey.has(x.note % 12) ? 0 : WAY.key),
      })),
      { x: null, worth: WAY.rest },
    ];
  });
  let score = (states[0] ?? []).map((s) => s.worth);
  const back: number[][] = [score.map(() => 0)];
  for (let i = 1; i < states.length; i++) {
    const next: number[] = [];
    const from: number[] = [];
    for (const s of states[i] as State[]) {
      let best = -Infinity;
      let at = 0;
      (states[i - 1] as State[]).forEach((q, k) => {
        let cost = s.x === q.x ? 0 : 0.15;
        if (s.x && q.x) {
          const far = Math.abs(s.x.note - q.x.note);
          cost = far
            ? WAY.step +
              WAY.leap * Math.max(0, far - 2) +
              (far % 12 ? 0 : WAY.octave) +
              (s.x.fresh < 0.15 ? WAY.still : 0)
            : 0;
        }
        const v = (score[k] as number) - cost;
        if (v > best) {
          best = v;
          at = k;
        }
      });
      next.push(best + s.worth);
      from.push(at);
    }
    score = next;
    back.push(from);
  }
  let j = score.indexOf(Math.max(...score));
  const way: (Sounding | null)[] = [];
  for (let i = states.length - 1; i >= 0; i--) {
    way.push(((states[i] as State[])[j] as State).x);
    j = (back[i] as number[])[j] as number;
  }
  return way.reverse();
}

/** What sounds in each part of each beat, from one beat to another. */
export function cellsOf(
  channels: readonly Float32Array[],
  sampleRate: number,
  h: Heard,
  o: { from?: number; to?: number } = {},
): Cell[] {
  const { data, rate } = monoAt(channels, sampleRate, RATE);
  const from = Math.max(0, o.from ?? 0);
  const to = Math.min(h.beats.length - 1, o.to ?? h.beats.length - 1);
  if (to <= from) return [];
  const spectra = spectraOf(data, rate);
  const { frame, near, bins } = spectra;
  const combs = combsFor(rate, bins, tuningOf(spectra, rate));
  const bands = bandsFor(rate);
  const cuts = cutsOf(data, rate, h, from, to);
  /** The second a place in the beats is at. */
  const second = (x: number) => {
    const i = Math.min(h.beats.length - 2, Math.floor(x));
    const a = h.beats[i] as number;
    return a + (x - i) * ((h.beats[i + 1] as number) - a);
  };

  const mean = new Float32Array(bins);
  return cuts.slice(0, -1).map((at, i): Cell => {
    const [t, end] = [second(at), second(cuts[i + 1] as number)];
    const first = near(t + 0.05);
    // the window is wide: near its end it would hear the next note already
    const last = Math.max(first, near(end - Math.min(0.09, 0.3 * (end - t))));
    mean.fill(0);
    for (let f = first; f <= last; f++) {
      const m = frame(f);
      for (let k = 1; k < bins; k++) mean[k] = (mean[k] as number) + (m[k] as number);
    }
    const [was, is] = [frame(near(t - 0.07)), frame(near(t + 0.075))];
    return {
      at,
      beats: (cuts[i + 1] as number) - at,
      found: notesIn(whitened(mean, bands), combs).map(({ i: n, strong }) => {
        // most of its partials have to rise: some of them belong to a neighbour as well
        const rises = (combs[n] as Tooth[])
          .slice(0, 5)
          .map((tooth) => {
            const a = was[highest(was, tooth)] as number;
            const b = is[highest(is, tooth)] as number;
            return Math.max(0, b - a) / Math.max(a, b, 1e-9);
          })
          .sort((a, b) => a - b);
        return { note: n + LOWEST, strong, fresh: rises[rises.length >> 1] ?? 0 };
      }),
    };
  });
}

/**
 * The tune of a recording, on its own beats. `solo` for one instrument in front
 * of others that play higher: a cello, a viola, a man's voice. `from` and `to`
 * are beats; without them it is read from beginning to end.
 */
export function tuneOf(
  channels: readonly Float32Array[],
  sampleRate: number,
  h: Heard,
  o: { solo?: boolean; from?: number; to?: number } = {},
): TuneNote[] {
  const cells = cellsOf(channels, sampleRate, h, o);
  if (!cells.length) return [];
  const notes: TuneNote[] = [];
  wayThrough(cells, h, o.solo ?? false).forEach((x, i) => {
    if (!x) return;
    const { at, beats } = cells[i] as Cell;
    const last = notes[notes.length - 1];
    // the same note goes on, unless it is struck again; also when a chord has covered it for a moment
    if (last?.note === x.note && at - last.at - last.beats < 0.8 && x.fresh < WAY.again)
      last.beats = at + beats - last.at;
    else notes.push({ at, beats, note: x.note });
  });
  return notes;
}

// Three letters a note: how long after the last one ended, how long it is, how high. Time in 24ths of a beat, which
// halves, thirds, quarters, sixths and eighths all are.
const PER = 24;
const LETTERS = 89;
const letter = (v: number) => String.fromCharCode(v + (v < 57 ? 35 : 36)); // neither " nor \\
const value = (s: string, i: number) => {
  const c = s.charCodeAt(i);
  return c - (c < 92 ? 35 : 36);
};
export function packTune(tune: readonly TuneNote[]): string {
  let out = "";
  let end = 0;
  for (const n of tune) {
    let gap = Math.round(n.at * PER) - end;
    let long = Math.max(1, Math.round((n.at + n.beats) * PER) - end - gap);
    end += gap + long;
    // what is longer than a letter can say goes on in the next one; note 0 is a rest
    for (; gap > LETTERS; gap -= LETTERS) out += letter(LETTERS) + letter(0) + letter(0);
    for (; long > LETTERS; long -= LETTERS, gap = 0)
      out += letter(gap) + letter(LETTERS) + letter(n.note - LOWEST + 1);
    out += letter(gap) + letter(long) + letter(n.note - LOWEST + 1);
  }
  return out;
}
export function unpackTune(s: string): TuneNote[] {
  const out: TuneNote[] = [];
  let end = 0;
  for (let i = 0; i + 2 < s.length; i += 3) {
    const [gap, long, high] = [value(s, i), value(s, i + 1), value(s, i + 2)];
    const at = end + gap;
    end = at + long;
    if (!high) continue;
    const last = out[out.length - 1];
    const note = high + LOWEST - 1;
    if (!gap && last?.note === note && Math.round(last.beats * PER) % LETTERS === 0)
      last.beats += long / PER;
    else out.push({ at: at / PER, beats: long / PER, note });
  }
  return out;
}
