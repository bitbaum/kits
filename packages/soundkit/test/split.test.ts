import assert from "node:assert/strict";
import { test } from "node:test";
import {
  drumsAt,
  drumShare,
  drumsOf,
  hasDrums,
  SPLIT_PART,
  SPLIT_REACH,
  SPLIT_STEP,
} from "../dist/index.js";

const RATE = 44100;
const SECONDS = 7;
/** The same chance every time. */
function dice(seed: number) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}
/** A bass drum on every beat, a snare on every second and a hat on every half one, at 120 a minute. */
function drums(): Float32Array {
  const out = new Float32Array(SECONDS * RATE);
  const noise = dice(7);
  const strike = (at: number, seconds: number, sound: (t: number) => number) => {
    const from = Math.round(at * RATE);
    for (let i = 0; i < seconds * RATE && from + i < out.length; i++)
      out[from + i] = (out[from + i] as number) + sound(i / RATE);
  };
  for (let beat = 0; beat * 0.5 < SECONDS; beat++) {
    strike(beat * 0.5, 0.3, (t) => {
      const turns = 50 * t + (120 / 40) * (1 - Math.exp(-40 * t));
      return 0.6 * Math.sin(2 * Math.PI * turns) * Math.exp(-14 * t);
    });
    if (beat % 2) strike(beat * 0.5, 0.2, (t) => 0.3 * noise() * Math.exp(-28 * t));
    let was = 0;
    strike(beat * 0.5 + 0.25, 0.06, (t) => {
      const now = noise();
      const bright = now - was;
      was = now;
      return 0.12 * bright * Math.exp(-70 * t);
    });
  }
  return out;
}
/** Held chords with their overtones over a held bass, a new one every two seconds. */
function chords(side = 0): Float32Array {
  const out = new Float32Array(SECONDS * RATE);
  const played = [
    [55, 220, 277.2, 329.6],
    [73.4, 220, 293.7, 370],
    [82.4, 207.7, 246.9, 329.6],
    [55, 220, 277.2, 440],
  ];
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const notes = played[Math.floor(t / 2)] as number[];
    const within = t % 2;
    const soft = Math.min(1, within / 0.05, (2 - within) / 0.05);
    let v = 0;
    notes.forEach((hz, n) => {
      const loud = n ? 0.07 + (side && n === 1 ? 0.05 : 0) : 0.2;
      for (let h = 1; h <= 5; h++) v += (loud / h) * Math.sin(2 * Math.PI * hz * h * t + n + h);
    });
    out[i] = soft * v;
  }
  return out;
}
const sum = (a: Float32Array, b: Float32Array, by = 1) =>
  a.map((v, i) => v + by * (b[i] as number));
/** How much of `is` is in `got` against all that is not, in dB. */
function clean(is: Float32Array, got: Float32Array): number {
  let same = 0;
  let own = 0;
  is.forEach((v, i) => {
    same += v * (got[i] as number);
    own += v * v;
  });
  const by = same / own;
  let wrong = 0;
  is.forEach((v, i) => (wrong += ((got[i] as number) - by * v) ** 2));
  return 10 * Math.log10((by * by * own) / wrong);
}
const energy = (x: Float32Array) => x.reduce((s, v) => s + v * v, 0);

const beat = drums();
const held = chords();
const both = sum(beat, held);
const [taken] = drumsOf([both], RATE) as [Float32Array];

test("drums and held notes come apart", () => {
  const rest = sum(both, taken, -1);
  const [drumsWere, drumsAre] = [clean(beat, both), clean(beat, taken)];
  const [restWas, restIs] = [clean(held, both), clean(held, rest)];
  assert.ok(drumsAre > drumsWere + 10, `the drums: ${drumsWere} to ${drumsAre} dB`);
  assert.ok(restIs > restWas + 6 && restIs > 11, `the rest: ${restWas} to ${restIs} dB`);
});

test("where there are no drums next to nothing is taken, and drums alone stay whole", () => {
  assert.ok(energy(drumsOf([held], RATE)[0] as Float32Array) < 0.01 * energy(held));
  assert.ok(energy(drumsOf([beat], RATE)[0] as Float32Array) > 0.8 * energy(beat));
  assert.equal(energy(drumsOf([new Float32Array(20000)], RATE)[0] as Float32Array), 0);
});

test("both sides stay where they are, and one channel gives one", () => {
  const right = sum(sum(beat, beat, -0.5), chords(1));
  const [l, r] = drumsOf([both, right], RATE) as [Float32Array, Float32Array];
  assert.ok(clean(beat, l) > 5 && clean(beat, r) > 5);
  assert.ok(Math.abs(Math.sqrt(energy(r) / energy(l)) - 0.5) < 0.12, "the right half as loud");
  assert.equal(drumsOf([both], RATE).length, 1);
});

test("done in parts it comes out as it does in one", () => {
  const long = new Float32Array(3 * SPLIT_PART);
  for (let i = 0; i < long.length; i++) long[i] = both[i % both.length] as number;
  const [whole] = drumsOf([long], RATE) as [Float32Array];
  // the second part, cut out with what lies around it
  const from = SPLIT_PART + 2 * SPLIT_STEP;
  const cut = long.subarray(from - SPLIT_REACH, from + SPLIT_PART + SPLIT_REACH);
  const [part] = drumsOf([cut], RATE, SPLIT_REACH, SPLIT_REACH + SPLIT_PART) as [Float32Array];
  assert.equal(part.length, SPLIT_PART);
  let most = 0;
  part.forEach((v, i) => (most = Math.max(most, Math.abs(v - (whole[from + i] as number)))));
  assert.ok(most < 1e-6, `off by ${most}`);
});

test("how much of a piece is drums, and whether that is worth a button", () => {
  const [all, some, none] = [beat, both, held].map((x) => drumShare([x], RATE)) as [
    number,
    number,
    number,
  ];
  assert.ok(all > 0.8 && some > 0.3 && some < all && none < 0.02, `${all} ${some} ${none}`);
  assert.equal(drumShare([new Float32Array(9000)], RATE), 0);
  // in a recording one listens in three places, and never past its end
  assert.deepEqual(drumsAt(200), [
    [50, 60],
    [100, 110],
    [144, 154],
  ]);
  assert.ok(drumsAt(12).every(([from, to]) => from < to && to <= 12));
  assert.equal(hasDrums({ drums: some, steady: 0.9 }), true);
  assert.equal(hasDrums({ drums: 0.28, steady: 0.1 }), false, "a zither's hard strokes");
  assert.equal(hasDrums({ drums: none, steady: 0.9 }), false);
  assert.equal(hasDrums(undefined), false);
});
