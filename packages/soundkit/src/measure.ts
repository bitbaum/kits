/**
 * What a recording measures like beside its beats and its harmony (hear.ts): how
 * much happens in it, how dark it is, how even, the colour of its sound, and how
 * it begins and ends.
 *
 * Some of these numbers say something only beside those of other recordings. So
 * a catalogue is measured once, `scaleOf` says what is little and what is much
 * in it, and `soundOf` puts a recording on that scale: one of the catalogue, or
 * somebody's own, which can then be held against all of them.
 *
 *   const h = hear([mono], 22050);
 *   track.sound = soundOf(h, measure([mono], 22050, h), scale);
 *
 * Measurements, not judgements: what a piece feels like is a person's word.
 */
import { LOCKS, notesOf } from "./fit.js";
import { KNOWN } from "./grid.js";
import { framesOf, monoAt, resample } from "./dsp.js";
import { clearKey, type Heard } from "./hear.js";
import type { Sound } from "./sound.js";

export type Measured = {
  /** What is little or much only beside other recordings. */
  beside: {
    /** How much begins from one moment to the next. */
    attacks: number;
    /** Where the middle of what sounds is, in hertz: low is dark. */
    centre: number;
    /** What lies between its quiet and its loud moments, in dB. */
    spread: number;
    /** The shape of its sound from low to high, in twelve numbers. */
    colour: number[];
  };
} & Required<Pick<Sound, "from" | "to" | "wave" | "enters" | "leaves" | "notesIn" | "notesOut">> &
  Pick<Sound, "keyIn" | "keyOut" | "drums">;

/** What is little and what is much in a catalogue. */
export type Scale = {
  motion: [little: number, much: number];
  bright: [little: number, much: number];
  range: [little: number, much: number];
  timbre: [middle: number, spread: number][];
};

const RATE = 22050;
const SIZE = 2048;
const HOP = 512;
const BANDS = 26;
/** Up to so many hertz: the ear tells apart what is low far better than what is high (mel). */
const TOP = 8000;
const mel = (hz: number) => 2595 * Math.log10(1 + hz / 700);

const mean = (a: readonly number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const quantile = (a: readonly number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0;
};
const rounded = (v: number, digits = 2) => Number(v.toFixed(digits));

/** The key of a stretch of it, by its beats, where that is clear. */
function keyBetween(h: Heard, from: number, to: number): string | null {
  const a = h.beats.findIndex((b) => b >= from);
  const n = h.beats.filter((b) => b >= from && b < to).length;
  return n < 8 ? null : clearKey({ chroma: h.chroma.slice(a, a + n), low: h.low.slice(a, a + n) });
}
/** Twelve strengths, C to B, 0 to 99: what sounds between two seconds. */
function notesBetween(h: Heard, from: number, to: number): number[] {
  const sum = new Array<number>(12).fill(0);
  h.beats.forEach((b, i) => {
    if (b < from || b > to) return;
    const by = 0.3 + (h.loud[i] ?? 0);
    h.chroma[i]?.forEach((v, k) => (sum[k] = (sum[k] as number) + v * by));
  });
  const most = Math.max(...sum) || 1;
  return sum.map((v) => Math.round((99 * v) / most));
}

/** Measures a recording. `drums` is how much of it is drums (`drumShare`), where that was measured. */
export function measure(
  channels: readonly Float32Array[],
  sampleRate: number,
  h: Heard,
  drums?: number,
): Measured {
  const m = monoAt(channels, sampleRate, RATE);
  const x = Math.abs(m.rate / RATE - 1) < 0.002 ? m.data : resample(m.data, m.rate / RATE);
  const seconds = x.length / RATE;
  const hz = (k: number) => (k * RATE) / SIZE;
  const band = Int32Array.from({ length: SIZE / 2 }, (_, k) =>
    Math.floor((mel(hz(k)) / mel(TOP)) * BANDS),
  );
  const waves = Array.from({ length: 12 }, (_, c) =>
    Float32Array.from({ length: BANDS }, (__, i) =>
      Math.cos((Math.PI * (c + 1) * (i + 0.5)) / BANDS),
    ),
  );
  const colour = new Array<number>(12).fill(0);
  const centres: number[] = [];
  let last = new Float32Array(BANDS);
  let now = new Float32Array(BANDS);
  let begins = 0;
  const count = Math.max(0, Math.floor((x.length - SIZE) / HOP) + 1);
  framesOf(x, { size: SIZE, hop: HOP, count }, (power) => {
    now.fill(0);
    let all = 0;
    let at = 0;
    for (let k = 2; k < SIZE / 2; k++) {
      const p = power[k] as number;
      const b = band[k] as number;
      all += p;
      at += p * hz(k);
      if (b < BANDS) now[b] = (now[b] as number) + p;
    }
    let more = 0;
    for (let i = 0; i < BANDS; i++) {
      now[i] = Math.log10((now[i] as number) + 1e-3);
      more += Math.max(0, (now[i] as number) - (last[i] as number));
    }
    begins += more / BANDS;
    if (all > 1e-2) {
      centres.push(at / all);
      waves.forEach((w, c) => {
        let sum = 0;
        for (let i = 0; i < BANDS; i++) sum += (now[i] as number) * (w[i] as number);
        colour[c] = (colour[c] as number) + sum;
      });
    }
    [last, now] = [now, last];
  });

  // how loud it is every half second; it has begun, and has not left yet, where it is within 9 dB of its usual level
  const half = RATE / 2;
  const level: number[] = [];
  for (let i = 0; i + half <= x.length; i += half) {
    let e = 0;
    for (let k = i; k < i + half; k++) e += (x[k] as number) ** 2;
    level.push(10 * Math.log10(e / half + 1e-9));
  }
  const usual = quantile(level, 0.5);
  const there = (v: number) => v > usual - 9;
  const until = level.reduce((last, v, i) => (there(v) ? i + 1 : last), 0);
  const loud = (some: readonly number[]) =>
    rounded(10 * Math.log10(mean(some.map((v) => 10 ** (v / 10))) || 1e-9) - usual, 1);
  const wave = Array.from({ length: 96 }, (_, i) => {
    const [a, z] = [Math.floor((i * x.length) / 96), Math.floor(((i + 1) * x.length) / 96)];
    let e = 0;
    for (let k = a; k < z; k++) e += (x[k] as number) ** 2;
    return Math.sqrt(e / (z - a || 1));
  });
  const loudest = Math.max(...wave) || 1;

  const first = h.beats[0] ?? 0;
  const end = h.beats.at(-1) ?? h.seconds;
  const keyIn = keyBetween(h, first, first + 45);
  const keyOut = keyBetween(h, end - 45, end + 1);
  return {
    beside: {
      attacks: begins / (count || 1),
      centre: quantile(centres, 0.5),
      spread: quantile(level, 0.9) - quantile(level, 0.1),
      colour: colour.map((v) => v / (centres.length || 1)),
    },
    ...(keyIn && { keyIn }),
    ...(keyOut && { keyOut }),
    notesIn: notesBetween(h, first, first + 20),
    notesOut: notesBetween(h, end - 20, end),
    enters: loud(level.slice(0, 20)),
    leaves: loud(level.slice(-20)),
    ...(drums !== undefined && { drums: rounded(drums) }),
    from: rounded(Math.min(Math.max(0, level.findIndex(there)) / 2, 20), 1),
    to: rounded(Math.max(until / 2, seconds - 25), 1),
    wave: wave.map((v) => String.fromCharCode(97 + Math.round((25 * v) / loudest))).join(""),
  };
}

/**
 * The outline of a recording in one short line, for drawing it before it is
 * here: its loudest moment in thousandths, and how loud each part of it is, from
 * 0 to z. `x` is one of its channels.
 */
export function packRim(x: Float32Array, steps = 168): string {
  const loud = Array.from({ length: steps }, (_, k) => {
    let most = 0;
    const end = Math.floor(((k + 1) * x.length) / steps);
    for (let i = Math.floor((k * x.length) / steps); i < end; i += 6)
      most = Math.max(most, Math.abs(x[i] as number));
    return most;
  });
  const top = Math.max(0.05, ...loud);
  return `${Math.round(1000 * top)} ${loud.map((v) => Math.round((35 * v) / top).toString(36)).join("")}`;
}
/** The same in numbers: its loudest moment, and each part of it beside that, 0 to 1. */
export function unpackRim(rim: string): { top: number; steps: number[] } {
  const [top = "50", line = ""] = rim.split(" ");
  return { top: Number(top) / 1000, steps: [...line].map((c) => parseInt(c, 36) / 35) };
}

const PLACE = {
  motion: ({ beside }: Measured) => beside.attacks,
  bright: ({ beside }: Measured) => Math.log2(beside.centre || 1),
  range: ({ beside }: Measured) => beside.spread,
};
/** What is little and much in these recordings: the ends are where one in twenty lies beyond. */
export function scaleOf(all: readonly Measured[]): Scale {
  const ends = (of: (m: Measured) => number): [number, number] => {
    const v = all.map(of);
    return [rounded(quantile(v, 0.05), 4), rounded(quantile(v, 0.95), 4)];
  };
  return {
    motion: ends(PLACE.motion),
    bright: ends(PLACE.bright),
    range: ends(PLACE.range),
    timbre: Array.from({ length: 12 }, (_, i) => {
      const v = all.map((m) => m.beside.colour[i] ?? 0);
      const middle = mean(v);
      return [
        rounded(middle, 4),
        rounded(Math.sqrt(mean(v.map((y) => (y - middle) ** 2))) || 1, 4),
      ];
    }),
  };
}

/** A recording as the matcher, the mix and a table of music want it. `key`: the one of its score, where that is known. */
export function soundOf(h: Heard, m: Measured, scale: Scale, key = clearKey(h)): Sound {
  const on = (what: keyof typeof PLACE) => {
    const [little, much] = scale[what];
    return rounded(Math.min(1, Math.max(0, (PLACE[what](m) - little) / (much - little || 1))));
  };
  const { beside, from, to, wave, ...rest } = m;
  return {
    motion: on("motion"),
    bright: on("bright"),
    range: on("range"),
    timbre: beside.colour.map((v, i) => {
      const [middle, spread] = scale.timbre[i] ?? [0, 1];
      return rounded((v - middle) / spread, 1);
    }),
    ...(key && { key }),
    ...(h.steady >= LOCKS
      ? { bpm: rounded(h.bpm, 3) }
      : (h.sure ?? 0) >= KNOWN && { tempo: rounded(h.bpm, 1) }),
    steady: rounded(h.steady),
    ...(h.metre === 3 && (h.steady >= LOCKS || (h.sure ?? 0) >= KNOWN) && { metre: 3 as const }),
    notes: notesOf(h).map((v) => Math.round(99 * v)),
    tonal: rounded(h.tonal),
    punch: rounded(h.punch),
    ...(h.hard !== undefined && { hard: rounded(h.hard, 1) }),
    low: rounded(mean(h.bass)),
    ...rest,
    from,
    to,
    wave,
  };
}
