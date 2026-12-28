/**
 * Hearing a recording: where its beats fall, how fast it goes, which harmony
 * sounds when, how loud it is, and which phrases are worth taking.
 *
 * Two kinds of time. What a machine made runs on one even grid, and that grid is
 * found exactly (`pulseOf`). What a person plays breathes, so there the beat is
 * followed (dynamic programming over the onsets, after Ellis 2007) and never
 * assumed even. The phrase that comes back most often is taken for the tune:
 * that is the one people know.
 */
import { framesOf, monoAt } from "./dsp.js";
import { noteName } from "./keys.js";
import { evened, isEven } from "./grid.js";
import { BANDS, bandOf, countOf, inThrees, returnsOf } from "./groups.js";
import { EVEN, pulseOf } from "./pulse.js";
import { hardnessOf, inThirds, onStrokes, risesOf, strokesOf, surenessAlong } from "./strokes.js";
import { packTune, unpackTune } from "./tune.js";

/** A note of a tune, counted in the recording's own beats from its first; 60 is middle C. */
export type TuneNote = { at: number; beats: number; note: number };

export type Heard = {
  seconds: number;
  bpm: number;
  /** 0 = no pulse to speak of, 1 = a machine. From 0.6 on another recording can be locked to it. */
  steady: number;
  /** The seconds the beats fall on. */
  beats: number[];
  /** 0 to 1: how surely they are where it strikes. From 0.8 on somebody's playing can be drawn along a machine's beat. */
  sure?: number;
  /** The same along it: 1 or 0 for sixteen beats at a time, eight after the ones before (`surenessAlong`). */
  trust?: number[];
  /** Each beat is counted in threes, not in twos and fours. */
  thirds?: boolean;
  /** Beats to a bar, and the beats that begin one. */
  metre: 3 | 4;
  downs: number[];
  /** Per beat, twelve numbers from C to B, the strongest 1. */
  chroma: number[][];
  /** Per beat, the lowest sounding note's class (0 = C). */
  low: number[];
  /** Per beat, 0 to 1. */
  loud: number[];
  /** Per beat, 0 to 1: how much of it is bass (below 150 Hz), against the loudest of the piece. */
  bass: number[];
  /** 0 to 1: how much of the sound is notes; the rest is drums and noise. */
  tonal: number;
  /** 0 to 1: how hard it strikes, from a held chord to drums. */
  punch: number;
  /** How far its clearest strokes rise, in dB: 5 for a choir, 10 for a piano, over 20 for drums. Under 7 nothing in it can fall out of time. */
  hard?: number;
  key: { root: number; minor: boolean };
  /** The best places to take, best first: beats from–to. */
  phrases: { from: number; beats: number; score: number }[];
  /** The tune, where it was read (`tuneOf`). */
  tune?: TuneNote[];
};

// how often each degree is played in written music, of a thousand notes (Albrecht and Shanahan, "The Use of Large Corpora
// to Train a New Type of Key-Finding Algorithm", 2013)
const MAJOR = [238, 6, 111, 6, 137, 94, 16, 214, 9, 80, 8, 81];
const MINOR = [220, 6, 104, 123, 19, 103, 12, 214, 62, 22, 61, 52];

const cosine = (a: readonly number[], b: readonly number[]) => {
  let ab = 0;
  let aa = 1e-9;
  let bb = 1e-9;
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] as number) * (b[i] as number);
    aa += (a[i] as number) ** 2;
    bb += (b[i] as number) ** 2;
  }
  return ab / Math.sqrt(aa * bb);
};

function correlation(a: readonly number[], b: readonly number[]): number {
  const ma = a.reduce((x, y) => x + y, 0) / a.length;
  const mb = b.reduce((x, y) => x + y, 0) / b.length;
  return cosine(
    a.map((x) => x - ma),
    b.map((x) => x - mb),
  );
}

/** The moment near `t` at which the sound rises most: where a finger fell. */
function attack(d: Float32Array, rate: number, t: number): number {
  const by = Math.round(0.004 * rate);
  const wide = Math.round(0.02 * rate);
  const mid = Math.round(t * rate);
  const reach = Math.round(0.075 * rate);
  let best = t;
  let top = 0;
  for (let x = mid - reach; x <= mid + reach; x += by) {
    if (x - wide < 0 || x + wide >= d.length) continue;
    let after = 1e-9;
    let before = 1e-9;
    for (let i = 0; i < wide; i += 2) {
      after += (d[x + i] as number) ** 2;
      before += (d[x - i - 1] as number) ** 2;
    }
    const rise =
      (Math.sqrt(after) - Math.sqrt(before)) * Math.exp(-0.5 * ((x - mid) / rate / 0.045) ** 2);
    if (rise > top) {
      top = rise;
      best = x / rate;
    }
  }
  return Math.max(0, best);
}

/**
 * The 24 keys, the likeliest first, for the notes of every beat (`Heard.chroma`)
 * and the lowest one (`Heard.low`). A key is heard by how often its notes are
 * played: in all of it, and once more in the first 48 beats, before it goes
 * elsewhere; and by its keynote, which the bass comes to rest on in the last 16.
 *
 * How far the first one is ahead (`score`) says how sure that is: by less than
 * 0.05, and the second may as well be right. Held against 64 recordings whose
 * scores are known, 62 of the first ones are.
 */
export function keysOf(
  chroma: readonly (readonly number[])[],
  low: readonly number[] = [],
): { root: number; minor: boolean; score: number }[] {
  const sum = (rows: typeof chroma) =>
    Array.from({ length: 12 }, (_, k) => rows.reduce((s, c) => s + (c[k] ?? 0), 0));
  const all = sum(chroma);
  const first = sum(chroma.slice(0, 48));
  const last = low.slice(-16);
  return Array.from({ length: 24 }, (_, n) => {
    const [root, minor] = [n % 12, n > 11];
    const key = all.map((_, i) => (minor ? MINOR : MAJOR)[(i - root + 12) % 12] as number);
    const rests = last.filter((x) => x === root).length / Math.max(1, last.length);
    return {
      root,
      minor,
      score: correlation(all, key) + 0.2 * correlation(first, key) + 0.15 * rests,
    };
  }).sort((a, b) => b.score - a.score);
}

/** By so much the likeliest key has to be ahead before it is called the key of a piece. */
const CLEAR = 0.05;
/** The key a piece is in, by its name ("C# minor"), or null where another one may as well be right (`keysOf`). */
export function clearKey(h: Pick<Heard, "chroma" | "low">): string | null {
  const [a, b] = keysOf(h.chroma, h.low);
  if (!a || !b || a.score - b.score < CLEAR) return null;
  const { root, minor } = a;
  return `${noteName(root, { tonic: root, minor })} ${minor ? "minor" : "major"}`;
}

const keyIn = (chroma: Parameters<typeof keysOf>[0], low: readonly number[]): Heard["key"] => {
  const { root, minor } = keysOf(chroma, low)[0] as Heard["key"];
  return { root, minor };
};
/** Which key twelve strengths speak for, C to B. */
export const keyOf = (chroma: readonly number[], low: readonly number[] = []): Heard["key"] =>
  keyIn([chroma], low);

/** `told`: what is known of the work and need not be guessed. */
export function hear(
  channels: readonly Float32Array[],
  sampleRate: number,
  told: {
    metre?: 3 | 4;
    key?: { root: number; minor: boolean };
    /** It was made at this tempo, evenly, from its first moment on: its beats need not be looked for. */
    bpm?: number;
  } = {},
): Heard {
  const { data, rate } = monoAt(channels, sampleRate, 11025);
  const seconds = data.length / rate;
  const size = 2048;
  const hop = 256;
  const frames = Math.max(1, Math.floor((data.length - size) / hop));
  const fps = rate / hop;
  let last = new Float32Array(size / 2);
  let now = new Float32Array(size / 2);
  const onset = new Float32Array(frames);
  const energy = new Float32Array(frames);
  const under = new Float32Array(frames); // what of it lies in the bass
  const under150 = Math.floor((150 * size) / rate);
  let inNotes = 0;
  let inAll = 1e-9;
  // how much begins in each part of the spectrum: what a figure is known by when it comes round again
  const rising = new Float32Array(frames * BANDS);
  const bands = Int8Array.from({ length: size / 2 }, (_, k) => bandOf((k * rate) / size));
  const spectra = [new Float32Array(BANDS), new Float32Array(BANDS)] as const;
  const tones = Array.from({ length: frames }, () => new Float32Array(12));
  const lows = Array.from({ length: frames }, () => new Float32Array(12));
  // the peaks of the spectrum, in thirds of a semitone: an old orchestra or a gamelan is not tuned to 440
  const fine = Array.from({ length: frames }, () => new Float32Array(36));
  const deep = Array.from({ length: frames }, () => new Float32Array(36));
  const first = Math.max(2, Math.floor((55 * size) / rate));
  const top3 = Math.floor((2000 * size) / rate);
  framesOf(data, { size, hop, count: frames }, (power, f) => {
    let flux = 0;
    let e = 0;
    const tone = fine[f] as Float32Array;
    const low = deep[f] as Float32Array;
    const [there, was] = spectra;
    there.fill(0);
    for (let k = 1; k < size / 2; k++) {
      const p = power[k] as number;
      const band = bands[k] as number;
      if (band >= 0) there[band] = (there[band] as number) + p;
      const m = Math.log(1 + 20 * Math.sqrt(p));
      now[k] = m;
      flux += Math.max(0, m - (last[k] as number));
      e += p;
      if (k === under150) under[f] = Math.sqrt(e);
    }
    for (let k = first; k < top3; k++) {
      const a = now[k - 1] as number;
      const b = now[k] as number;
      const c = now[k + 1] as number;
      if (k > first) inAll += power[k] as number;
      if (b <= a || b < c || b < 0.15) continue;
      // a note stands far above what is a few steps beside it; a drum fills the whole neighbourhood
      const beside = Math.max(now[k - 4] as number, now[k + 4] as number);
      if (b > beside + 0.7)
        inNotes += (power[k - 1] as number) + (power[k] as number) + (power[k + 1] as number);
      const hz = ((k + (0.5 * (a - c)) / (a - 2 * b + c || -1)) * rate) / size;
      const third = 3 * (69 + 12 * Math.log2(hz / 440)) + 1;
      const v = Math.sqrt(Math.sqrt(power[k] as number)) * (hz > 900 ? 900 / hz : 1);
      const slot = ((Math.round(third) % 36) + 36) % 36;
      tone[slot] = (tone[slot] as number) + v;
      // a peak may be the third partial of a note a twelfth below
      const under = (((Math.round(third) - 57) % 36) + 36) % 36;
      tone[under] = (tone[under] as number) + v * 0.3;
      if (hz < 270) low[slot] = (low[slot] as number) + v * (hz < 150 ? 1.5 : 1);
    }
    onset[f] = f ? flux : 0;
    energy[f] = Math.sqrt(e);
    for (let b = 0; b < BANDS; b++) {
      const v = Math.log(1 + 30 * Math.sqrt(there[b] as number));
      rising[f * BANDS + b] = f ? Math.max(0, v - (was[b] as number)) : 0;
      was[b] = v;
    }
    [last, now] = [now, last];
  });
  // the tuning is the third that holds most
  const held = [0, 0, 0];
  for (const f of fine) f.forEach((v, k) => (held[k % 3] = (held[k % 3] as number) + v * v));
  const turn = held.indexOf(Math.max(...held)) - 1;
  for (let f = 0; f < frames; f++)
    for (let k = 0; k < 36; k++) {
      const c = Math.floor(((((k - turn) % 36) + 36) % 36) / 3);
      const side = (((k - turn) % 3) + 3) % 3 === 1 ? 1 : 0.5;
      const t = tones[f] as Float32Array;
      const l = lows[f] as Float32Array;
      t[c] = (t[c] as number) + side * ((fine[f] as Float32Array)[k] as number);
      l[c] = (l[c] as number) + side * ((deep[f] as Float32Array)[k] as number);
    }
  // what stands out from its neighbourhood
  const round = Math.round(fps * 0.6);
  let sum = 0;
  const run = new Float32Array(frames + 1);
  for (let f = 0; f < frames; f++) run[f + 1] = sum += onset[f] as number;
  const sharp = onset.map((v, f) => {
    const a = Math.max(0, f - round);
    const b = Math.min(frames, f + round);
    return Math.max(0, v - ((run[b] as number) - (run[a] as number)) / (b - a));
  });
  const spread = Math.sqrt(sharp.reduce((a, b) => a + b * b, 0) / frames) || 1;
  for (let f = 0; f < frames; f++) sharp[f] = (sharp[f] as number) / spread;

  // the tempo: how well the onsets agree with themselves a beat later, near a walking pace
  let period = fps / 1.5;
  let top = -1;
  for (let lag = Math.floor(fps * 0.3); lag <= Math.ceil(fps * 1.35); lag++) {
    let a = 0;
    for (let f = lag; f < frames; f++) a += (sharp[f] as number) * (sharp[f - lag] as number);
    let b = 0;
    for (let f = lag * 2; f < frames; f++)
      b += (sharp[f] as number) * (sharp[f - lag * 2] as number);
    const bpm = (60 * fps) / lag;
    const score = (a + 0.5 * b) * Math.exp(-0.5 * (Math.log2(bpm / 92) / 0.9) ** 2);
    if (score > top) {
      top = score;
      period = lag;
    }
  }
  /** The beats: each on an onset if it can be, each about a period after the last. */
  const follow = (period: number): number[] => {
    const best = new Float32Array(frames);
    const back = new Int32Array(frames).fill(-1);
    const tight = 60;
    for (let f = 0; f < frames; f++) {
      let v = 0;
      let from = -1;
      for (let p = Math.max(0, Math.round(f - 1.8 * period)); p <= f - 0.55 * period; p++) {
        const s = (best[p] as number) - tight * Math.log((f - p) / period) ** 2;
        if (s > v) {
          v = s;
          from = p;
        }
      }
      best[f] = (sharp[f] as number) + v;
      back[f] = from;
    }
    let at = 0;
    for (let f = Math.max(0, Math.floor(frames - period * 1.5)); f < frames; f++)
      if ((best[f] as number) >= (best[at] as number)) at = f;
    const marks: number[] = [];
    for (; at >= 0; at = back[at] as number) marks.push(at);
    return marks.reverse();
  };
  // a frame shows an onset when it comes in at its far end
  const late = 0.8 * (size / rate);
  const rises = risesOf(data, rate);
  const strokes = strokesOf(rises);
  const struck = (marks: number[]) =>
    onStrokes(
      marks.map((f) => attack(data, rate, f / fps + late)),
      strokes,
    );
  /** Where it comes round again, counted in these beats. */
  const returns = (beats: readonly number[]) =>
    returnsOf({ beats, downs: [0], bpm: 60, steady: 0 }, rising, (t) => (t - late) * fps);
  let curve: Float32Array | undefined;
  const byEar = (): number[] => {
    const beats = struck(follow(period));
    curve = returns(beats);
    const count = countOf(curve);
    if (count === 1) return beats;
    const others = struck(follow(period * count));
    curve = returns(others);
    return others;
  };
  const found = pulseOf(data, rate, rises);
  const pulse = told.bpm ? { ...found, even: 1, bpm: told.bpm, first: 0 } : found;
  const machine = pulse.even >= EVEN;
  const beats = machine ? gridFrom(pulse.first, pulse.bpm, seconds) : byEar();
  if (beats.length < 2) beats.splice(0, beats.length, 0, Math.min(seconds, 0.7));

  const gaps = beats.slice(1).map((b, i) => b - (beats[i] as number));
  const typical = [...gaps].sort((a, b) => a - b)[gaps.length >> 1] as number;
  const chroma: number[][] = [];
  const low: number[] = [];
  const loud: number[] = [];
  const bass: number[] = [];
  for (let i = 0; i < beats.length; i++) {
    const a = Math.min(frames - 1, Math.max(0, Math.round(((beats[i] as number) - late) * fps)));
    const z = Math.min(
      frames,
      Math.max(a + 1, Math.round(((beats[i + 1] ?? (beats[i] as number) + typical) - late) * fps)),
    );
    const c = new Array<number>(12).fill(0);
    const l = new Array<number>(12).fill(0);
    let e = 0;
    let u = 0;
    for (let f = a; f < z; f++) {
      u += under[f] as number;
      for (let k = 0; k < 12; k++) {
        c[k] = (c[k] as number) + ((tones[f] as Float32Array)[k] as number);
        l[k] = (l[k] as number) + ((lows[f] as Float32Array)[k] as number);
      }
      e += energy[f] as number;
    }
    const floor = Math.min(...c);
    const m = Math.max(...c) - floor || 1;
    chroma.push(c.map((x) => (x - floor) / m));
    low.push(l.indexOf(Math.max(...l)));
    loud.push(e / (z - a));
    bass.push(u / (z - a));
  }
  const most = [...loud].sort((a, b) => a - b)[Math.floor(loud.length * 0.95)] || 1;
  for (let i = 0; i < loud.length; i++) {
    loud[i] = Math.min(1, (loud[i] as number) / most);
    bass[i] = Math.min(1, (bass[i] as number) / most);
  }

  const metre = told.metre ?? 4;
  const counted = told.metre ?? (curve && inThrees(curve) ? 3 : undefined);
  const bars = told.bpm
    ? { metre, downs: beats.map((_, i) => i).filter((i) => i % metre === 0) }
    : machine
      ? evenBars(chroma, low, loud, bass, told.metre)
      : barsOf(chroma, low, loud, counted);
  const bpm = machine ? pulse.bpm : 60 / typical;
  // a person's time is never taken for a machine's: 0.6 is where locking on to it begins
  const steady = machine
    ? Math.min(1, 0.7 + (0.3 * (pulse.even - EVEN)) / 0.5)
    : 0.55 * Math.min(1, pulse.even / EVEN);
  const { trust, thirds } = trustOf({ beats, downs: bars.downs, bpm, steady }, data, rate, strokes);
  return {
    seconds,
    metre: bars.metre,
    downs: bars.downs,
    trust,
    ...(thirds ? { thirds } : {}),
    bpm,
    steady,
    beats,
    sure: machine ? 1 : trust.length ? trust.reduce((a, b) => a + b, 0) / trust.length : 0,
    chroma,
    low,
    loud,
    bass,
    tonal: Math.min(1, inNotes / inAll),
    punch: pulse.punch,
    hard: hardnessOf(rises),
    key: told.key ?? keyIn(chroma, low),
    phrases: phrasesOf(chroma, loud, gaps, typical, bars.metre, bars.downs),
  };
}

/** Where along a recording (one channel of it) its beats are sure, and whether each is counted in threes. */
export function trustOf(
  h: Pick<Heard, "beats" | "downs" | "bpm" | "steady">,
  data: Float32Array,
  rate: number,
  strokes = strokesOf(risesOf(data, rate)),
): { trust: number[]; thirds?: true } {
  const { beats } = isEven(h) ? h : evened(h);
  const trust = surenessAlong(data, rate, beats);
  return { trust, ...(inThirds(strokes, beats) ? { thirds: true as const } : {}) };
}

/** The seconds the beats of a machine fall on. */
function gridFrom(first: number, bpm: number, seconds: number): number[] {
  const out: number[] = [];
  for (let i = 0; ; i++) {
    const t = first + (i * 60) / bpm;
    if (t >= seconds) return out;
    out.push(t);
  }
}

/** How much changes on each beat: a new harmony, another bass note, a push. High on the first of a bar. */
function news(chroma: number[][], low: number[], loud: number[]): number[] {
  const n = chroma.length;
  const raw = chroma.map((c, i) => {
    if (!i) return 0;
    const before = chroma[i - 1] as number[];
    const two = chroma[i + 1] ? c.map((x, k) => x + ((chroma[i + 1] as number[])[k] as number)) : c;
    const past =
      i > 1 ? before.map((x, k) => x + ((chroma[i - 2] as number[])[k] as number)) : before;
    return (
      1 -
      cosine(c, before) +
      1.5 * (1 - cosine(two, past)) +
      (low[i] !== low[i - 1] ? 0.2 : 0) +
      0.5 * Math.max(0, (loud[i] as number) - (loud[i - 1] as number))
    );
  });
  const mean = raw.reduce((a, b) => a + b, 0) / Math.max(1, n);
  const spread = Math.sqrt(raw.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n)) || 1;
  return raw.map((x) => Math.max(-1.5, Math.min(2.5, (x - mean) / spread)));
}

/** The bars of a machine: never a beat dropped, so only the count and the first one are asked for. */
function evenBars(
  chroma: number[][],
  low: number[],
  loud: number[],
  bass: number[],
  told?: 3 | 4,
): { metre: 3 | 4; downs: number[] } {
  const w = news(chroma, low, loud);
  // a bar begins with a kick more often than any other beat does
  const kick = news(
    chroma.map((c) => c.map(() => 1)),
    low.map(() => 0),
    bass,
  );
  const n = w.length;
  let metre: 3 | 4 = told ?? 4;
  let from = 0;
  let top = -Infinity;
  for (const m of told ? [told] : ([4, 3] as const))
    for (let k = 0; k < m; k++) {
      let s = 0;
      for (let i = k; i < n; i += m) s += (w[i] as number) + 0.5 * (kick[i] as number);
      // nearly everything made on a machine counts four, and such a file begins where its first bar does
      const v = (s / Math.sqrt(Math.max(1, n / m))) * (m === 4 ? 1.25 : 1) + (k ? 0 : 1.5);
      if (v > top) {
        top = v;
        metre = m;
        from = k;
      }
    }
  const downs: number[] = [];
  for (let i = from; i < n; i += metre) downs.push(i);
  return { metre, downs: downs.length ? downs : [0] };
}

/**
 * Harmony changes and basses fall on the first of a bar. The bars are followed
 * beat by beat, with a beat dropped or added where the playing (or the ear)
 * does so; the count that explains the piece better is its metre.
 */
function barsOf(
  chroma: number[][],
  low: number[],
  loud: number[],
  told?: 3 | 4,
): { metre: 3 | 4; downs: number[] } {
  const n = chroma.length;
  const w = news(chroma, low, loud);
  let best: { metre: 3 | 4; downs: number[] } = { metre: told ?? 4, downs: [0] };
  let top = -Infinity;
  for (const metre of told ? [told] : ([4, 3] as const)) {
    const slip = 3.2;
    let score = Array.from({ length: metre }, (_, k) => (k ? 0 : (w[0] ?? 0)));
    const back: number[][] = [];
    for (let i = 1; i < n; i++) {
      const next: number[] = [];
      const from: number[] = [];
      const any = score.indexOf(Math.max(...score));
      for (let k = 0; k < metre; k++) {
        const usual = (k - 1 + metre) % metre;
        const jump = (score[any] as number) - slip > (score[usual] as number);
        from.push(jump ? any : usual);
        next.push(
          (jump ? (score[any] as number) - slip : (score[usual] as number)) +
            (k ? -(w[i] as number) / (metre - 1) : (w[i] as number)),
        );
      }
      back.push(from);
      score = next;
    }
    // more places to choose from win a little by chance alone
    const total = Math.max(...score) / Math.sqrt((n / metre) * (1 + 1 / (metre - 1)));
    if (total > top) {
      top = total;
      const downs: number[] = [];
      let k = score.indexOf(Math.max(...score));
      for (let i = n - 1; i >= 0; i--) {
        if (!k) downs.push(i);
        if (i) k = (back[i - 1] as number[])[k] as number;
      }
      best = { metre, downs: downs.reverse() };
    }
  }
  if (!best.downs.length) best.downs.push(0);
  return best;
}

/** The phrases worth taking: often repeated, clearly sounding, evenly played, and closing where they began. */
function phrasesOf(
  chroma: number[][],
  loud: number[],
  gaps: number[],
  typical: number,
  metre: number,
  downs: number[],
): Heard["phrases"] {
  const n = chroma.length;
  const bars = n >= metre * 10 ? 4 : n >= metre * 5 ? 2 : 1;
  const long = metre * bars;
  const start = new Set(downs);
  // whole bars only: no beat lost or added on the way
  const firsts = downs.filter(
    (a) =>
      a + long < n &&
      Array.from({ length: bars }, (_, b) => a + b * metre).every((x) => start.has(x)),
  );
  const likeness = (a: number, b: number) => {
    let s = 0;
    for (let i = 0; i < long; i += 2)
      s += cosine(chroma[a + i] as number[], chroma[b + i] as number[]);
    return s / Math.ceil(long / 2);
  };
  const found: Heard["phrases"] = [];
  for (const a of firsts) {
    const others: number[] = [];
    for (const b of firsts) if (Math.abs(a - b) >= long) others.push(likeness(a, b));
    others.sort((x, y) => y - x);
    const again = others.length
      ? ((others[0] as number) + (others[Math.min(2, others.length - 1)] as number)) / 2
      : 0;
    const part = loud.slice(a, a + long);
    const level = part.reduce((x, y) => x + y, 0) / long;
    const quiet = Math.min(...part);
    const even = gaps.slice(a, a + long).reduce((x, g) => x + Math.abs(g / typical - 1), 0) / long;
    const change =
      chroma
        .slice(a, a + long - 1)
        .reduce((x, c, i) => x + 1 - cosine(c, chroma[a + i + 1] as number[]), 0) / long;
    const round = cosine(chroma[a] as number[], chroma[a + long] as number[]);
    const starts = (loud[a] as number) - (loud[a - 1] ?? 0);
    found.push({
      from: a,
      beats: long,
      score:
        1.6 * again +
        0.5 * Math.min(1, level * 1.6) +
        0.3 * Math.min(1, quiet * 4) -
        1.2 * Math.min(1, even * 2) +
        1.2 * Math.min(0.4, change) +
        0.35 * round +
        0.5 * Math.max(-0.4, Math.min(0.5, starts)),
    });
  }
  if (!found.length)
    return [
      {
        from: Math.min(downs[0] ?? 0, Math.max(0, n - 2)),
        beats: Math.max(1, Math.min(long, n - 1 - Math.min(downs[0] ?? 0, Math.max(0, n - 2)))),
        score: 0,
      },
    ];
  found.sort((a, b) => b.score - a.score);
  const kept: Heard["phrases"] = [];
  for (const f of found) {
    if (kept.every((k) => Math.abs(k.from - f.from) >= long)) kept.push(f);
    if (kept.length === 6) break;
  }
  return kept;
}

// ---- small enough to travel: about 20 bytes a beat

const HEX = "0123456789abcdef";
export type PackedHeard = {
  s: number;
  b: number;
  t: number;
  m: 3 | 4;
  /** Beats in hundredths of a second, each from the last. Empty when `g` says them all. */
  at: number[];
  /** The grid of a machine: the second of its first beat, and how many beats there are; `b` is exact then. */
  g?: [number, number];
  /** How surely these are its beats, and how far its strokes rise, in dB. */
  q?: number;
  h?: number;
  /** Where along it they are surely its beats, a 1 or a 0 for every eight; and 3 where each beat is counted in threes. */
  r?: string;
  w?: 3;
  /** How much of the sound is notes, how hard it strikes, and the bass of each beat. */
  o?: number;
  n?: number;
  u?: string;
  d: number[];
  c: string;
  l: string;
  v: string;
  k: string;
  p: [number, number, number][];
  /** The tune, three letters a note: `packTune`. */
  a?: string;
};
export function packHeard(h: Heard): PackedHeard {
  let last = 0;
  const digit = (x: number) => HEX[Math.round(Math.min(1, Math.max(0, x)) * 15)] as string;
  const first = h.beats[0] ?? 0;
  const even = h.beats.every((t, i) => Math.abs(t - first - (i * 60) / h.bpm) < 1e-6);
  return {
    s: Math.round(h.seconds * 10) / 10,
    b: even ? h.bpm : Math.round(h.bpm * 10) / 10,
    t: Math.round(h.steady * 100) / 100,
    m: h.metre,
    at: even
      ? []
      : h.beats.map((x) => {
          const by = Math.round(x * 100) - last;
          last += by;
          return by;
        }),
    ...(even ? { g: [Math.round(first * 1e4) / 1e4, h.beats.length] as [number, number] } : {}),
    ...(h.sure === undefined ? {} : { q: Math.round(h.sure * 100) / 100 }),
    ...(h.hard === undefined ? {} : { h: Math.round(h.hard * 10) / 10 }),
    ...(h.trust ? { r: h.trust.join("") } : {}),
    ...(h.thirds ? { w: 3 as const } : {}),
    o: Math.round(h.tonal * 100) / 100,
    n: Math.round(h.punch * 100) / 100,
    u: h.bass.map(digit).join(""),
    d: h.downs.map((x, i) => (i ? x - (h.downs[i - 1] as number) : x)),
    c: h.chroma.map((c) => c.map(digit).join("")).join(""),
    l: h.low.map((x) => HEX[x]).join(""),
    v: h.loud.map(digit).join(""),
    k: `${h.key.root}${h.key.minor ? "m" : ""}`,
    p: h.phrases.map((p) => [p.from, p.beats, Math.round(p.score * 100) / 100]),
    ...(h.tune ? { a: packTune(h.tune) } : {}),
  };
}
export function unpackHeard(p: PackedHeard): Heard {
  let last = 0;
  let down = 0;
  const g = p.g;
  const beats = g
    ? Array.from({ length: g[1] }, (_, i) => g[0] + (i * 60) / p.b)
    : p.at.map((x) => (last += x) / 100);
  return {
    seconds: p.s,
    bpm: p.b,
    steady: p.t,
    metre: p.m,
    beats,
    ...(p.q === undefined ? {} : { sure: p.q }),
    ...(p.r === undefined ? {} : { trust: Array.from(p.r, Number) }),
    ...(p.w ? { thirds: true } : {}),
    downs: p.d.map((x) => (down += x)),
    chroma: beats.map((_, i) =>
      Array.from(p.c.slice(i * 12, i * 12 + 12), (x) => parseInt(x, 16) / 15),
    ),
    low: Array.from(p.l, (x) => parseInt(x, 16)),
    loud: Array.from(p.v, (x) => parseInt(x, 16) / 15),
    // a file from before these were measured: nothing is claimed
    bass: p.u ? Array.from(p.u, (x) => parseInt(x, 16) / 15) : beats.map(() => 0.3),
    tonal: p.o ?? 0.7,
    punch: p.n ?? 0.5,
    ...(p.h === undefined ? {} : { hard: p.h }),
    key: { root: parseInt(p.k, 10), minor: p.k.endsWith("m") },
    phrases: p.p.map(([from, beats, score]) => ({ from, beats, score })),
    ...(p.a ? { tune: unpackTune(p.a) } : {}),
  };
}
