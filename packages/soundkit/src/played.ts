/**
 * Instruments that people play: piano, harpsichord, harp, guitar, strings,
 * voices. A note is worked out once, sample by sample, from what such a note is
 * made of (its partials, how fast each dies away, the knock it begins with), and
 * is kept. No recording is in it, so there is nothing to download and nobody
 * else's right in it.
 *
 * Two ways. What is struck or plucked is a sum of partials that die, each in its
 * own time. What is bowed, blown or sung is a few players on nearly the same
 * note, each with a vibrato of their own, in one body: that goes round without a
 * seam for as long as a note is held.
 */
import { seeded } from "./order.js";

export const PLAYED = [
  "felt",
  "piano",
  "harpsichord",
  "music box",
  "harp",
  "guitar",
  "double bass",
  "strings",
  "violin",
  "choir",
  "organ",
  "accordion",
] as const;
export type Played = (typeof PLAYED)[number];
export const isPlayed = (x: string): x is Played => (PLAYED as readonly string[]).includes(x);

const hzOf = (note: number) => 440 * Math.pow(2, (note - 69) / 12);
const gainOf = (db: number) => Math.pow(10, db / 20);
/** The same number from -1 to 1 for the same three. */
const lean = (a: number, b: number, c = 0) =>
  seeded(Math.imul(a + 7, 7919) + Math.imul(b + 3, 104729) + c * 31) * 2 - 1;

// ---- struck and plucked

type Struck = {
  /** Seconds a low and a high note are worked out for. */
  lasts: readonly [low: number, high: number];
  /** How strings' partials lie apart: 0 exactly, more = stiffer. */
  stiff: (note: number) => number;
  /** How the strength falls: dB for each doubling, above this many Hz. */
  slope: number;
  knee: number;
  /** Below this the wood does not speak, Hz. */
  floor: number;
  /** Where on the string it is struck or plucked, as a part of its length; 0 = it does not matter. */
  at: number;
  /** dB a second at which middle C dies, and how much faster for each octave up. */
  dies: number;
  faster: number;
  /** Partials above this many Hz die twice as fast as the lowest. */
  dull: number;
  /** What goes on after the first fall: how loud, dB, and how much slower it dies. */
  after: readonly [db: number, slower: number];
  /** The knock: dB, Hz, and seconds until it is gone; and the thud of the wood under it. */
  knock: readonly [db: number, hz: number, ring: number];
  thud: number;
  /** Where the wood helps: Hz, dB, how wide as a part of it. */
  body?: readonly (readonly [hz: number, db: number, wide: number])[];
  /** A second string an octave up, dB. */
  octave?: number;
  /** Partials that are no whole multiples: ratio, dB, how much faster they die. */
  bars?: readonly (readonly [ratio: number, db: number, faster: number])[];
};

/** A piano's strings are stiffest at both ends (after Rigaud, David and Daudet 2013). */
const pianoStiff = (note: number) =>
  Math.exp(0.0926 * note - 13.64) + Math.exp(-0.0847 * note - 5.82);

const STRUCK: Partial<Record<Played, Struck>> = {
  piano: {
    lasts: [7, 1.6],
    stiff: pianoStiff,
    slope: 16.5,
    knee: 260,
    floor: 72,
    at: 0.12,
    dies: 15,
    faster: 1.75,
    dull: 1700,
    after: [-11, 0.3],
    knock: [-34, 1500, 0.05],
    thud: -24,
  },
  felt: {
    lasts: [5, 1.4],
    stiff: pianoStiff,
    slope: 19,
    knee: 260,
    floor: 60,
    at: 0.12,
    dies: 17,
    faster: 1.7,
    dull: 1300,
    after: [-12, 0.32],
    knock: [-30, 620, 0.07],
    thud: -18,
  },
  harpsichord: {
    lasts: [4, 1.2],
    stiff: () => 0.00004,
    slope: 11.5,
    knee: 900,
    floor: 90,
    at: 0.13,
    dies: 24,
    faster: 1.45,
    dull: 5200,
    after: [-10, 0.45],
    knock: [-22, 3200, 0.02],
    thud: -26,
    octave: -9,
    body: [
      [210, 3, 0.4],
      [900, 2, 0.5],
    ],
  },
  "music box": {
    lasts: [3.4, 1.6],
    stiff: () => 0,
    slope: 0,
    knee: 1000,
    floor: 60,
    at: 0,
    dies: 17,
    faster: 1.35,
    dull: 9000,
    after: [-14, 0.5],
    knock: [-33, 5200, 0.015],
    thud: -60,
    bars: [
      [1, 0, 1],
      [2.003, -27, 1.3],
      [5.42, -17, 7],
      [6.27, -19, 6],
      [14.8, -32, 16],
    ],
  },
  harp: {
    lasts: [5, 1.4],
    stiff: () => 0.00006,
    slope: 17,
    knee: 300,
    floor: 80,
    at: 0.42,
    dies: 14,
    faster: 1.6,
    dull: 1500,
    after: [-13, 0.5],
    knock: [-30, 800, 0.035],
    thud: -24,
    body: [
      [190, 3, 0.35],
      [420, 2, 0.4],
    ],
  },
  guitar: {
    lasts: [4.4, 1.2],
    stiff: () => 0.00008,
    slope: 10,
    knee: 550,
    floor: 74,
    at: 0.16,
    dies: 24,
    faster: 1.55,
    dull: 1250,
    after: [-12, 0.5],
    knock: [-23, 2300, 0.022],
    thud: -19,
    body: [
      [104, 6, 0.14],
      [208, 5, 0.12],
      [412, 3, 0.2],
    ],
  },
  "double bass": {
    lasts: [2.8, 1.6],
    stiff: () => 0.0001,
    slope: 12.5,
    knee: 190,
    floor: 38,
    at: 0.28,
    dies: 46,
    faster: 1.4,
    dull: 520,
    after: [-13, 0.5],
    knock: [-26, 750, 0.03],
    thud: -20,
    body: [
      [62, 3, 0.3],
      [112, 4, 0.25],
      [230, 3, 0.3],
    ],
  },
};

function struck(name: Played, s: Struck, note: number, rate: number): Float32Array[] {
  const hz = hzOf(note);
  const oct = (note - 60) / 12;
  const [low, high] = s.lasts;
  const n = Math.round(rate * Math.max(high, low + ((high - low) * (note - 36)) / 54));
  const out = [new Float32Array(n), new Float32Array(n)] as [Float32Array, Float32Array];
  const B = s.stiff(note);
  const fall = s.dies * Math.pow(s.faster, oct); // dB a second
  const id = PLAYED.indexOf(name);

  /** One partial: it starts at nothing and dies; the two sides hear it a little differently. */
  const ring = (f: number, a: number, dB: number, turn: number) => {
    if (f > rate * 0.45 || a < 1e-5) return;
    const last = Math.min(n, Math.ceil(((20 * Math.log10(a) + 86) / dB) * rate));
    const w = (2 * Math.PI * f) / rate;
    const r = Math.pow(10, -dB / 20 / rate);
    const [c, d] = [r * Math.cos(w), r * Math.sin(w)];
    let x = a; // cosine and sine of it, both dying
    let y = 0;
    const side = 0.22 * lean(note, turn, id) + Math.max(-0.3, Math.min(0.3, oct * 0.09));
    const [gl, gr] = [1 - side, 1 + side];
    const apart = 0.5 * lean(note, turn, id + 40);
    const [L, R] = out;
    for (let i = 0; i < last; i++) {
      (L[i] as number) += gl * (y + apart * x * 0.5);
      (R[i] as number) += gr * (y - apart * x * 0.5);
      const next = x * c - y * d;
      y = x * d + y * c;
      x = next;
    }
  };

  const strings = s.bars
    ? s.bars.map(([ratio, db, quick]) => ({ f: hz * ratio, a: gainOf(db), quick }))
    : Array.from({ length: 72 }, (_, i) => {
        const k = i + 1;
        const f = hz * k * Math.sqrt(1 + B * k * k);
        const a =
          gainOf(-s.slope * Math.log2(1 + f / s.knee) + 2.6 * lean(note, k, id + 9)) *
          (s.at ? 0.2 + 0.8 * Math.abs(Math.sin(Math.PI * k * s.at)) : 1) *
          (f / Math.hypot(f, s.floor)) ** 2;
        return { f, a, quick: 1 + f / s.dull };
      });
  for (const [k, { f, a, quick }] of strings.entries()) {
    const wood = (s.body ?? []).reduce(
      (v, [mid, db, wide]) => v + (gainOf(db) - 1) / (1 + ((f - mid) / (mid * wide)) ** 2),
      1,
    );
    const dB = fall * quick;
    ring(f, a * wood, dB, k);
    // the strings of one note are never quite together: the slow end of it floats
    ring(
      f * (1 + 0.00022 * (1 + lean(note, k, 5))) + 0.12,
      a * wood * gainOf(s.after[0]),
      dB * s.after[1],
      k + 200,
    );
    if (s.octave !== undefined && k < 30)
      ring(f * 2.0011, a * wood * gainOf(s.octave), dB * 1.25, k + 400);
  }

  // level: what is heard of it in its first half second
  let sum = 0;
  const half = Math.min(n, Math.round(0.5 * rate));
  for (const c of out) for (let i = 0; i < half; i++) sum += (c[i] as number) ** 2;
  const by = (0.16 * Math.pow(0.93, Math.max(0, oct))) / Math.sqrt(sum / (2 * half) || 1);
  const [knock, mid, gone] = s.knock;
  const hiss = noise(Math.round(gone * 2.4 * rate), note * 13 + id);
  const near = tuned(hiss, rate, mid, 0.7);
  const thud = 0.16 * gainOf(s.thud) * 3;
  const wood = 2 * Math.PI * (88 + 14 * lean(note, 1, 77));
  for (const [side, c] of out.entries())
    for (let i = 0; i < n; i++) {
      let v = (c[i] as number) * by;
      const t = i / rate;
      if (i < near.length)
        v +=
          (near[side ? near.length - 1 - i : i] as number) *
          gainOf(knock) *
          Math.exp((-6.9 * t) / gone);
      if (t < 0.25) v += thud * Math.sin(wood * t) * Math.exp(-t / 0.032);
      // it neither begins nor ends with a click
      const from = Math.min(1, i / (0.0012 * rate));
      const to = Math.min(1, (n - 1 - i) / (0.25 * n));
      c[i] = v * from * to * to;
    }
  return out;
}

const noise = (n: number, seed: number) => {
  let a = (Math.imul(seed + 11, 2654435761) | 0) ^ 0x5bd1e995;
  return Float32Array.from({ length: n }, () => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return a / 2147483648;
  });
};

type Biquad = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];
/** Lets a band through (its middle as loud as it was). */
const band = (rate: number, hz: number, q: number): Biquad => {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const al = Math.sin(w) / (2 * q);
  return [al / (1 + al), 0, -al / (1 + al), (-2 * Math.cos(w)) / (1 + al), (1 - al) / (1 + al)];
};
/** Lifts or lowers a band by so many dB. */
const lift = (rate: number, hz: number, q: number, db: number): Biquad => {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const g = Math.pow(10, db / 40);
  const al = Math.sin(w) / (2 * q);
  const a0 = 1 + al / g;
  const c = -2 * Math.cos(w);
  return [(1 + al * g) / a0, c / a0, (1 - al * g) / a0, c / a0, (1 - al / g) / a0];
};
const lowpass = (rate: number, hz: number): Biquad => {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const al = Math.sin(w) / Math.SQRT2;
  const c = Math.cos(w);
  const a0 = 1 + al;
  return [(1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0];
};
/** `x` through a filter, added to `into` or, without it, in its own place. */
function through(x: Float32Array, [b0, b1, b2, a1, a2]: Biquad, by = 1, into = x): void {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  const add = into === x ? 0 : 1;
  for (let i = 0; i < x.length; i++) {
    const v = x[i] as number;
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = y;
    into[i] = add * (into[i] as number) + y * by;
  }
}
function tuned(x: Float32Array, rate: number, hz: number, q: number): Float32Array {
  through(x, band(rate, hz, q));
  return x;
}

// ---- held

type Held = {
  players: (note: number) => number;
  /** How far apart they tune, in cents. */
  apart: number;
  /** Turns a second, and how deep, in cents. */
  vibrato: readonly [rate: number, cents: number];
  /** How strong each partial of the string, the reed or the throat is, before the body. */
  strength: (k: number, hz: number) => number;
  /** The body: where it speaks (Hz, dB, Q). `voice`: only there. */
  body: (note: number) => readonly (readonly [hz: number, db: number, q: number])[];
  voice?: true;
  /** Nothing above this, Hz. */
  top: number;
  /** Breath, or the bow's hiss: dB, Hz. */
  air: readonly [db: number, hz: number];
  /** How wide they sit, 0–1. */
  wide: number;
};

const HELD: Partial<Record<Played, Held>> = {
  strings: {
    players: (note) => (note < 50 ? 6 : 9),
    apart: 7,
    vibrato: [5.5, 18],
    strength: (k) => 1 / k,
    body: (note) =>
      note < 50
        ? [
            [105, 4, 1.4],
            [190, 3, 1.6],
            [420, 2, 1.2],
            [1500, -3, 0.9],
            [2300, 2, 1.2],
          ]
        : [
            [285, 4, 1.8],
            [470, 4, 2],
            [900, -2, 1.4],
            [1400, -4, 1.2],
            [2700, 5, 1],
          ],
    top: 4300,
    air: [-37, 3600],
    wide: 0.85,
  },
  violin: {
    players: () => 1,
    apart: 0,
    vibrato: [5.8, 30],
    strength: (k) => 1 / k,
    body: (note) =>
      note < 52
        ? [
            [110, 3, 2],
            [215, 5, 2.4],
            [460, 3, 2],
            [1300, -5, 1],
            [2100, 4, 1.3],
          ]
        : [
            [280, 6, 3],
            [460, 5, 3.4],
            [560, 4, 3.4],
            [1300, -6, 1.1],
            [2600, 7, 1.1],
          ],
    top: 6500,
    air: [-30, 4200],
    wide: 0.12,
  },
  choir: {
    players: (note) => (note < 48 ? 7 : 9),
    apart: 14,
    vibrato: [5.6, 34],
    strength: (k, hz) => 1 / (k * (1 + ((k * hz) / 1300) ** 1.05)),
    // "a", from the tables singers were measured for: a man's below, a woman's above
    body: (note) =>
      note < 55
        ? [
            [610, 0, 8],
            [1050, -6, 11],
            [2450, -11, 19],
            [2800, -13, 21],
          ]
        : note < 64
          ? [
              [700, 0, 8],
              [1110, -5, 11],
              [2700, -13, 20],
              [3200, -18, 22],
            ]
          : [
              [Math.max(780, hzOf(note) * 1.02), 0, 7],
              [Math.max(1170, hzOf(note) * 2.02), -7, 10],
              [2900, -20, 20],
              [3800, -20, 24],
            ],
    voice: true,
    top: 7000,
    air: [-35, 3400],
    wide: 0.9,
  },
  organ: {
    players: () => 1,
    apart: 0,
    vibrato: [0, 0],
    // the stops: eight foot, four, two and two thirds, two, one; each pipe with a little of its own
    strength: (k) =>
      ({ 1: 1, 2: 0.62, 3: 0.3, 4: 0.36, 5: 0.05, 6: 0.12, 8: 0.16, 12: 0.03, 16: 0.03 })[k] ?? 0,
    body: () => [],
    top: 7000,
    air: [-46, 1800],
    wide: 0.3,
  },
  accordion: {
    players: () => 2,
    apart: 3,
    vibrato: [5.1, 2],
    // two reeds an octave apart
    strength: (k) => (0.9 / Math.pow(k, 0.72)) * (k % 2 ? 1 : 1.5),
    body: () => [
      [330, -3, 1],
      [820, 5, 1.4],
      [1650, 3, 1.6],
      [3100, 2, 1.4],
    ],
    top: 4300,
    air: [-42, 2600],
    wide: 0.35,
  },
};

/** Seconds before it goes round, and one round. */
export const HEAD = 0.7;
const ROUND = 4;

function heldNote(name: Played, h: Held, note: number, rate: number): Float32Array[] {
  const hz = hzOf(note);
  const id = PLAYED.indexOf(name);
  const head = Math.round(HEAD * rate);
  const round = ROUND * rate;
  const n = head + round;
  /** What goes round fits into it a whole number of times, so there is no seam. */
  const whole = (perSecond: number) => Math.max(1, Math.round(perSecond * ROUND)) / ROUND;

  const SIZE = 2048;
  const cycle = new Float32Array(SIZE + 1);
  for (let k = 1; k * hz < Math.min(rate * 0.42, h.top * 1.6) && k < 160; k++) {
    const a = h.strength(k, hz);
    if (!a) continue;
    const from = name === "organ" ? lean(k, 1, id) * Math.PI : 0;
    for (let i = 0; i <= SIZE; i++)
      (cycle[i] as number) += a * Math.sin((2 * Math.PI * k * i) / SIZE + from);
  }
  const dry = [new Float32Array(n), new Float32Array(n)] as [Float32Array, Float32Array];
  const many = h.players(note);
  for (let p = 0; p < many; p++) {
    const f = whole(hz * Math.pow(2, (h.apart * (many > 1 ? lean(p, note, id) : 0)) / 1200));
    const turns = h.vibrato[0] ? whole(h.vibrato[0] * (1 + 0.09 * lean(p, note, id + 1))) : 0;
    const deep = Math.log(2) * ((h.vibrato[1] * (1 + 0.3 * lean(p, 2, id))) / 1200);
    const start = Math.PI * lean(p, note, id + 2);
    const drift = many > 1 ? Math.log(2) * (3 / 1200) : 0;
    const place = many > 1 ? (h.wide * (2 * p - many + 1)) / (many - 1) : 0;
    const angle = (Math.PI / 4) * (1 + place);
    const [gl, gr] = [Math.cos(angle), Math.sin(angle)];
    const swell = many > 1 ? 0.16 : 0.05;
    const slow = whole(0.6 + 0.4 * lean(p, 5, id));
    const [L, R] = dry;
    let at = 0.5 + 0.5 * lean(p, note, id + 3);
    for (let i = 0; i < n; i++) {
      const t = (i - head) / rate;
      if (i % 16 === 0) {
        // slow things are worked out sixteen samples at a time
        const in16 = i / rate;
        const more = many > 1 ? 1 : Math.min(1, Math.max(0, (in16 - 0.12) / 0.4)); // one player begins without it
        const s = turns ? Math.sin(2 * Math.PI * turns * t + start) : 0;
        const d = Math.sin(2 * Math.PI * slow * t + start * 2);
        step = (f / rate) * (1 + deep * more * s + drift * d);
        amp = 1 + swell * d + (many > 1 ? 0 : 0.06 * more * s);
      }
      at += step;
      if (at >= 1) at -= 1;
      const x = at * SIZE;
      const j = x | 0;
      const a = cycle[j] as number;
      const v = amp * (a + (x - j) * ((cycle[j + 1] as number) - a));
      (L[i] as number) += gl * v;
      (R[i] as number) += gr * v;
    }
  }
  const out = dry.map((x, side) => {
    const near = 1 + 0.018 * (side ? 1 : -1); // two halves of a choir, or of an orchestra, are not one body
    const parts = h.body(note);
    let y = x;
    if (h.voice) {
      y = new Float32Array(n);
      for (const [f, db, q] of parts) through(x, band(rate, f * near, q), gainOf(db), y);
      through(x, lowpass(rate, 420), 0.1, y);
    } else for (const [f, db, q] of parts) through(y, lift(rate, f * near, q, db));
    through(y, lowpass(rate, h.top));
    return y;
  });
  // level: as loud all along as it is in the round
  let sum = 0;
  for (const c of out) for (let i = head; i < n; i += 3) sum += (c[i] as number) ** 2;
  const by = 0.13 / Math.sqrt((3 * sum) / (2 * round) || 1);
  out.forEach((c, side) => {
    // the air goes round too: its end runs into its beginning
    const air = noise(n + 2048, id * 7 + side);
    through(air, band(rate, h.air[1], 0.8));
    const much = 0.13 * gainOf(h.air[0]) * 4;
    for (let i = 0; i < n; i++) {
      const left = n - i;
      const x = left > 2048 ? 0 : 1 - left / 2048;
      const a = (air[i] as number) * Math.sqrt(1 - x) + (air[head + 0 - left] ?? 0) * Math.sqrt(x);
      c[i] = (c[i] as number) * by + a * much;
    }
  });
  return out;
}
let step = 0;
let amp = 1;

/** Notes are worked out for every third key; the ones between are those, a little faster or slower. */
export const sampleOf = (note: number): number =>
  Math.max(24, Math.min(108, Math.round(note / 3) * 3));

/** The sound of one note, two sides. */
export function noteSound(name: Played, note: number, rate = 44100): Float32Array[] {
  const s = STRUCK[name];
  if (s) return struck(name, s, note, rate);
  return heldNote(name, HELD[name] as Held, note, rate);
}
export const holds = (name: Played): boolean => !!HELD[name];

// ---- played

/** Samples a second they are worked out at: what has nothing up there needs no room for it. */
export const rateOf = (name: Played): number =>
  name === "felt" || name === "choir" || name === "double bass" || name === "harp" ? 22050 : 32000;
/** The name under which the sound of a note is kept. */
export const noteKey = (name: Played, note: number): string => `note:${name}:${sampleOf(note)}`;

type Touch = {
  gain: number;
  /** How much louder a hard touch is: 1 as much as it says, 0 not at all. */
  touch: number;
  /** Where the sound ends for the softest touch, and how much further for the hardest, Hz. */
  dark: number;
  bright: number;
  /** Seconds until it is there (only what is held), and until it is gone when it is let go. */
  rise: number;
  fall: number;
  /** How much a long note grows and sinks. */
  swell: number;
};
const TOUCH: Record<Played, Touch> = {
  felt: { gain: 1.72, touch: 1.1, dark: 700, bright: 5200, rise: 0, fall: 0.28, swell: 0 },
  piano: { gain: 1.65, touch: 1.15, dark: 900, bright: 5500, rise: 0, fall: 0.3, swell: 0 },
  harpsichord: { gain: 1.25, touch: 0.3, dark: 9500, bright: 0, rise: 0, fall: 0.1, swell: 0 },
  "music box": { gain: 1.2, touch: 0.9, dark: 3000, bright: 13000, rise: 0, fall: 2.4, swell: 0 },
  harp: { gain: 1.5, touch: 1.1, dark: 900, bright: 5000, rise: 0, fall: 1.6, swell: 0 },
  guitar: { gain: 1.7, touch: 1.05, dark: 1000, bright: 9000, rise: 0, fall: 0.5, swell: 0 },
  "double bass": { gain: 1.95, touch: 1, dark: 500, bright: 4500, rise: 0, fall: 0.2, swell: 0 },
  strings: { gain: 1.27, touch: 1.1, dark: 900, bright: 5500, rise: 0.16, fall: 0.45, swell: 0.12 },
  violin: { gain: 1.27, touch: 1.1, dark: 1400, bright: 9000, rise: 0.07, fall: 0.22, swell: 0.14 },
  choir: { gain: 1.42, touch: 1, dark: 2400, bright: 8000, rise: 0.3, fall: 0.7, swell: 0.12 },
  organ: { gain: 1.12, touch: 0.15, dark: 9000, bright: 3000, rise: 0.035, fall: 0.16, swell: 0 },
  accordion: { gain: 1.12, touch: 1, dark: 1500, bright: 7000, rise: 0.05, fall: 0.14, swell: 0.1 },
};

/** Plays a note from its sound, at `t` for `len` seconds; gives back when it has died away. */
export function playNote(
  ctx: BaseAudioContext,
  to: AudioNode,
  name: Played,
  b: AudioBuffer,
  note: number,
  t: number,
  len: number,
  loud: number,
): number {
  const by = TOUCH[name];
  const src = ctx.createBufferSource();
  const g = ctx.createGain();
  const soft = ctx.createBiquadFilter();
  const pace = Math.pow(2, (note - sampleOf(note)) / 12);
  src.buffer = b;
  src.playbackRate.value = pace;
  soft.type = "lowpass";
  soft.Q.value = 0;
  soft.frequency.value = Math.min(
    ctx.sampleRate * 0.45,
    by.dark + by.bright * loud * loud + 2 * hzOf(note),
  );
  src.connect(soft).connect(g).connect(to);
  const top = by.gain * Math.pow(Math.max(0.01, loud), by.touch);
  if (!holds(name)) {
    const end = t + Math.max(0.05, len);
    const ends = Math.min(t + b.duration / pace, end + by.fall * 1.8);
    g.gain.setValueAtTime(top, t);
    g.gain.setTargetAtTime(0, end, by.fall / 4);
    src.start(t);
    src.stop(ends);
    return ends;
  }
  const rise = Math.min(by.rise, len * 0.25);
  const end = t + Math.max(len, rise);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(top * (1 - by.swell), t + rise);
  if (by.swell && len > 1) {
    g.gain.linearRampToValueAtTime(top * (1 + by.swell), t + len * 0.45);
    g.gain.linearRampToValueAtTime(top * (1 - by.swell), end);
  }
  g.gain.setTargetAtTime(0, end, by.fall / 4);
  src.loop = true;
  src.loopStart = HEAD;
  src.loopEnd = b.duration;
  // one player begins a note; many are in the middle of theirs, each time somewhere else
  const alone = HELD[name]?.players(note) === 1 && name !== "organ";
  src.start(t, alone ? 0 : HEAD + seeded(Math.round(t * 997) + note) * ROUND);
  const ends = end + by.fall * 1.6;
  src.stop(ends);
  return ends;
}
