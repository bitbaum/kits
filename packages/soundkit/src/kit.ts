/**
 * Drum kits and noises, drawn sample by sample from sines and noise: no
 * recordings, so nobody else has a right in them and nothing is downloaded.
 */
import type { Drum } from "./beat.js";
import { DRUMS } from "./beat.js";
import { seeded } from "./order.js";
import type { Kit } from "./project.js";

type Shape = {
  /** Kick: where it lands (Hz), how long it rings (s), how hard the beater. */
  kick: [number, number, number];
  /** Snare: skin (Hz), its ring, wires' colour (Hz), wires' ring, wires against skin. */
  snare: [number, number, number, number, number];
  hat: [number, number]; // colour, ring
  /** Overdrive, bits, sample-rate divider, and a small room. */
  drive: number;
  bits: number;
  hold: number;
  room: number;
};
const SHAPES: Record<Kit, Shape> = {
  dust: {
    kick: [52, 0.24, 0.35],
    snare: [186, 0.12, 2300, 0.17, 0.62],
    hat: [6200, 0.045],
    drive: 1.9,
    bits: 9,
    hold: 2,
    room: 0.16,
  },
  round: {
    kick: [47, 0.36, 0.22],
    snare: [205, 0.1, 2700, 0.16, 0.7],
    hat: [8200, 0.04],
    drive: 1.3,
    bits: 16,
    hold: 1,
    room: 0.08,
  },
  punch: {
    kick: [50, 0.3, 0.7],
    snare: [192, 0.16, 3000, 0.24, 0.65],
    hat: [8800, 0.045],
    drive: 1.8,
    bits: 16,
    hold: 1,
    room: 0.2,
  },
  break: {
    kick: [62, 0.17, 0.6],
    snare: [228, 0.13, 3400, 0.15, 0.6],
    hat: [6900, 0.06],
    drive: 2.3,
    bits: 11,
    hold: 1,
    room: 0.26,
  },
  tight: {
    kick: [55, 0.17, 0.8],
    snare: [218, 0.1, 3700, 0.16, 0.66],
    hat: [9400, 0.035],
    drive: 2,
    bits: 16,
    hold: 1,
    room: 0.12,
  },
  wood: {
    kick: [49, 0.2, 0.5],
    snare: [340, 0.05, 2100, 0.1, 0.5],
    hat: [7300, 0.03],
    drive: 1.5,
    bits: 11,
    hold: 1,
    room: 0.3,
  },
  brush: {
    kick: [54, 0.28, 0.12],
    snare: [176, 0.06, 4200, 0.26, 0.9],
    hat: [7600, 0.06],
    drive: 1,
    bits: 16,
    hold: 1,
    room: 0.24,
  },
  glitch: {
    kick: [44, 0.22, 0.9],
    snare: [410, 0.06, 5200, 0.09, 0.6],
    hat: [10500, 0.018],
    drive: 2.6,
    bits: 6,
    hold: 3,
    room: 0.05,
  },
};

/** Two-pole filter over an array (Chamberlin), giving low, band and high at once. */
function filtered(
  x: Float32Array,
  rate: number,
  hz: number,
  q: number,
  kind: "low" | "band" | "high",
): Float32Array {
  const f = 2 * Math.sin((Math.PI * Math.min(hz, rate / 6.5)) / rate);
  const damp = 1 / q;
  let low = 0;
  let band = 0;
  return x.map((v) => {
    let high = 0;
    for (let twice = 0; twice < 2; twice++) {
      low += (f / 2) * band;
      high = v - low - damp * band;
      band += (f / 2) * high;
    }
    return kind === "low" ? low : kind === "band" ? band : high;
  });
}

const hiss = (n: number, seed: number) => {
  let a = (seed * 2654435761) | 0;
  return Float32Array.from({ length: n }, () => {
    a = (Math.imul(a, 1664525) + 1013904223) | 0;
    return a / 2147483648;
  });
};

/** The eight drums of a kit; `turn` gives another strike of the same drum, so no two in a row are alike. */
export function drumSounds(kit: Kit, rate: number, turn = 0): Record<Drum, Float32Array> {
  const s = SHAPES[kit];
  const near = (i: number) => 1 + (seeded(turn * 31 + i * 7 + 3) - 0.5) * 0.03;
  const long = (seconds: number) => new Float32Array(Math.ceil(seconds * rate));
  const fall = (i: number, ring: number) => Math.exp((-6.9 * i) / (ring * rate));
  const swept = (seconds: number, high: number, low: number, glide: number, ring: number) => {
    const o = long(seconds);
    let turnOf = 0;
    for (let i = 0; i < o.length; i++) {
      const hz = low + (high - low) * Math.exp(-i / (glide * rate));
      turnOf += hz / rate;
      o[i] = Math.sin(2 * Math.PI * turnOf) * fall(i, ring) * Math.min(1, i / (0.0008 * rate));
    }
    return o;
  };
  const mix = (o: Float32Array, x: Float32Array, by: number, ring: number, late = 0) => {
    const d = Math.round(late * rate);
    for (let i = 0; i < x.length && i + d < o.length; i++)
      o[i + d] = (o[i + d] as number) + (x[i] as number) * by * fall(i, ring);
    return o;
  };
  const metal = (seconds: number, base: number, seed: number) => {
    const o = long(seconds);
    const parts = [2, 3.01, 4.16, 5.43, 6.79, 8.21].map((r) => (base * r * near(seed)) / 5);
    for (let i = 0; i < o.length; i++)
      for (const hz of parts)
        o[i] = (o[i] as number) + (((i * hz) / rate) % 1 < 0.5 ? 0.12 : -0.12);
    return o;
  };
  /** Overdrive, coarse steps, a small room, and an even peak. */
  const done = (o: Float32Array, level: number, room = s.room) => {
    const steps = Math.pow(2, s.bits - 1);
    const tail = room ? Math.round(rate * 0.11) : 0;
    const out = new Float32Array(o.length + tail);
    let kept = 0;
    for (let i = 0; i < o.length; i++) {
      if (i % s.hold === 0)
        kept = Math.round(Math.tanh((o[i] as number) * s.drive) * steps) / steps;
      out[i] = kept;
    }
    if (room)
      for (const [ms, by] of [
        [7.1, 0.5],
        [13.7, 0.42],
        [23.3, 0.34],
        [37.9, 0.25],
        [61.3, 0.16],
        [89.7, 0.1],
      ] as const) {
        const d = Math.round((ms / 1000) * rate);
        for (let i = 0; i < o.length && i + d < out.length; i++)
          out[i + d] = (out[i + d] as number) + (o[i] as number) * by * room;
      }
    let peak = 1e-6;
    for (const x of out) peak = Math.max(peak, Math.abs(x));
    const fade = Math.round(0.004 * rate);
    for (let i = 0; i < out.length; i++)
      out[i] = ((out[i] as number) / peak) * level * Math.min(1, (out.length - i) / fade);
    return out;
  };
  const noise = (seconds: number, seed: number) =>
    hiss(Math.ceil(seconds * rate), seed + turn * 101);

  const [land, ring, beater] = s.kick;
  const kick = swept(ring * 1.35, land * 5.2, land * near(1), 0.021, ring);
  mix(kick, filtered(noise(0.02, 1), rate, 3600, 0.8, "low"), beater, 0.012);
  const [skin, skinRing, wires, wireRing, share] = s.snare;
  const snare = swept(wireRing * 1.5, skin * 1.7, skin * near(2), 0.008, skinRing);
  for (let i = 0; i < snare.length; i++)
    snare[i] =
      (snare[i] as number) * (1 - share * 0.55) +
      Math.sin((2 * Math.PI * i * skin * 1.72) / rate) * fall(i, skinRing * 0.6) * 0.22;
  mix(
    snare,
    filtered(noise(wireRing * 1.5, 2), rate, wires * near(3), 0.7, "band"),
    share * 1.5,
    wireRing,
  );
  mix(
    snare,
    filtered(noise(wireRing, 3), rate, wires * 1.9, 0.7, "high"),
    share * 0.35,
    wireRing * 0.6,
  );
  const clap = long(0.24);
  for (const [late, r, by] of [
    [0, 0.02, 0.8],
    [0.0105, 0.02, 0.7],
    [0.0215, 0.022, 0.75],
    [0.031, 0.17, 1],
  ] as const)
    mix(clap, filtered(noise(0.2, 4 + late * 1000), rate, 1450, 1.6, "band"), by, r, late);
  const [colour, hatRing] = s.hat;
  const hatOf = (r: number, seed: number) => {
    const x = metal(r * 1.5, colour, seed);
    mix(x, noise(r * 1.5, 5 + seed), 0.5, 99);
    return mix(long(r * 1.5), filtered(x, rate, colour, 0.9, "high"), 1, r);
  };
  const tom = swept(0.36, 210, 92 * near(4), 0.05, 0.3);
  mix(tom, filtered(noise(0.03, 7), rate, 2000, 0.8, "low"), 0.2, 0.02);
  const rim = swept(0.06, 1900, 1650 * near(5), 0.004, 0.035);
  mix(rim, filtered(noise(0.04, 8), rate, 2700, 2.5, "band"), 0.9, 0.022);
  const ride = mix(long(0.7), filtered(metal(0.7, 4300, 6), rate, 5200, 1.2, "high"), 0.7, 0.6);
  mix(ride, filtered(noise(0.1, 9), rate, 6000, 1, "band"), 0.4, 0.03);
  const sounds: Record<Drum, Float32Array> = {
    kick: done(kick, 0.95, s.room * 0.3),
    snare: done(snare, 0.72),
    clap: done(clap, 0.6),
    hat: done(hatOf(hatRing, 1), 0.42, 0),
    open: done(hatOf(hatRing * 6, 2), 0.4, 0),
    tom: done(tom, 0.7),
    rim: done(rim, 0.42),
    ride: done(ride, 0.34, 0),
  };
  return Object.fromEntries(DRUMS.map((d) => [d, sounds[d]])) as Record<Drum, Float32Array>;
}

/** Dust on a record, a tape's breath, or rain: two sides, to be looped. */
export function noiseSound(
  kind: "crackle" | "hiss" | "rain",
  rate: number,
  seconds: number,
  seed: number,
): Float32Array[] {
  return [0, 1].map((side) => {
    const n = Math.ceil(seconds * rate);
    const white = hiss(n, seed + side * 77 + 5);
    if (kind === "hiss")
      return filtered(filtered(white, rate, 1400, 0.7, "high"), rate, 6000, 0.6, "low").map(
        (x) => x * 0.05,
      );
    const out =
      kind === "rain"
        ? filtered(white, rate, 2600, 0.5, "band").map((x) => x * 0.045)
        : filtered(white, rate, 900, 0.6, "band").map((x) => x * 0.012);
    const drops = Math.round(seconds * (kind === "rain" ? 90 : 9));
    for (let k = 0; k < drops; k++) {
      // clicks are on both sides, a little louder on one
      const at = Math.floor(seeded(seed * 13 + k * 3 + (kind === "rain" ? side * 9999 : 0)) * n);
      const size =
        Math.pow(seeded(seed + k * 5 + 1), 5) *
        (kind === "rain" ? 0.16 : 0.5) *
        (seeded(k + side * 3) * 0.6 + 0.4);
      const ring = (kind === "rain" ? 0.004 : 0.0007 + 0.0016 * seeded(k * 11)) * rate;
      const hz = kind === "rain" ? 1800 + 4200 * seeded(k * 17 + 2) : 1500 + 3000 * seeded(k * 19);
      for (let i = 0; i < ring * 5 && at + i < n; i++)
        out[at + i] =
          (out[at + i] as number) +
          Math.sin((2 * Math.PI * hz * i) / rate + 1) * Math.exp(-i / ring) * size;
    }
    return out;
  });
}
