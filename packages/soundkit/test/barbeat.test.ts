import test from "node:test";
import assert from "node:assert/strict";
import {
  barBeatOf,
  barFit,
  barKind,
  barsAlike,
  floorOf,
  packBarBeat,
  unpackBarBeat,
  type BarBeat,
} from "@bitbaum/soundkit";

const RATE = 22050;
const BEAT = 0.5; // 120 beats a minute

/** A drum machine: which of the sixteen steps of a bar the low drum, the snare and the high one strike on. */
function drums(low: number[], snare: number[], high: number[], bars = 16, late = 0): Float32Array {
  const x = new Float32Array(Math.round(bars * 4 * BEAT * RATE));
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const strike = (at: number, of: (i: number) => number, lasts: number) => {
    const from = Math.round(at * RATE);
    for (let i = 0; i < lasts * RATE && from + i < x.length; i++) x[from + i]! += of(i);
  };
  for (let bar = 0; bar < bars; bar++) {
    const at = (s: number) => (bar * 16 + s) * (BEAT / 4) + late;
    for (const s of low)
      strike(
        at(s),
        (i) => 0.9 * Math.sin((2 * Math.PI * 60 * i) / RATE) * Math.exp(-i / (0.05 * RATE)),
        0.25,
      );
    for (const s of snare) strike(at(s), (i) => 0.5 * noise() * Math.exp(-i / (0.03 * RATE)), 0.15);
    let was = 0;
    for (const s of high)
      strike(
        at(s),
        (i) => {
          const now = noise();
          const v = 0.25 * (now - was) * Math.exp(-i / (0.008 * RATE));
          was = now;
          return v;
        },
        0.04,
      );
  }
  return x;
}
const grid = (bars = 16) => {
  const beats = Array.from({ length: bars * 4 + 1 }, (_, i) => i * BEAT);
  return { beats, downs: Array.from({ length: bars }, (_, i) => 4 * i), metre: 4 as const };
};
const heard = (low: number[], snare: number[], high: number[], late = 0) =>
  barBeatOf(drums(low, snare, high, 16, late), RATE, grid()) as BarBeat;

const TECHNO = heard([0, 4, 8, 12], [4, 12], [2, 6, 10, 14]);
const HOUSE = heard([0, 4, 8, 12], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14]);
const DUBSTEP = heard([0], [8], [0, 4, 8, 12]);
const JUNGLE = heard([0, 10], [4, 12], [0, 2, 4, 6, 8, 10, 12, 14]);

test("the drums of a bar are heard where they strike", () => {
  const strong = (l: number[]) => l.flatMap((v, s) => (v > 0.5 * Math.max(...l) ? [s] : []));
  assert.deepEqual(strong(TECHNO.low), [0, 4, 8, 12]);
  assert.deepEqual(strong(DUBSTEP.low), [0]);
  assert.deepEqual(strong(DUBSTEP.snare), [8]);
  assert.deepEqual(strong(JUNGLE.low), [0, 10]);
});

test("what kind of bar it is: four on the floor, a backbeat, half time", () => {
  assert.deepEqual([TECHNO, HOUSE, DUBSTEP, JUNGLE].map(barKind), ["four", "four", "half", "back"]);
  assert.ok(floorOf(TECHNO) > 0.7 && floorOf(HOUSE) > 0.7, "the low drum stands on the floor");
  assert.ok(floorOf(DUBSTEP) < 0.3 && floorOf(JUNGLE) < 0.3, "and here it does not");
});

test("it is read the same whichever beat the bar begins on, and with a grid a sixteenth off", () => {
  const turned = { low: [], snare: [], high: [] } as BarBeat;
  for (const k of ["low", "snare", "high"] as const)
    turned[k] = JUNGLE[k].map((_, s) => JUNGLE[k][(s + 8) % 16] as number);
  assert.equal(barKind(turned), "back");
  const late = heard([0, 4, 8, 12], [4, 12], [2, 6, 10, 14], BEAT / 4);
  assert.equal(barKind(late), "four");
  assert.ok(
    (late.low[0] as number) > 0.5 && (late.low[1] as number) < 0.2,
    "and it is kept with its drums on the beats",
  );
  assert.ok(Math.abs(floorOf(late) - floorOf(TECHNO)) < 0.15);
});

test("two that stand on the floor are alike, and one that does not is not like them", () => {
  assert.ok(barFit(TECHNO, HOUSE) > 0.85);
  assert.ok(barFit(TECHNO, DUBSTEP) < 0.3);
  assert.ok(barFit(TECHNO, JUNGLE) < 0.3);
  assert.ok(
    barFit(DUBSTEP, JUNGLE) > barFit(DUBSTEP, TECHNO),
    "half time is nearer to a backbeat than to the floor",
  );
});

test("as 48 characters it says the same, and what is not a pattern is none", () => {
  const kept = unpackBarBeat(packBarBeat(DUBSTEP)) as BarBeat;
  assert.equal(barKind(kept), "half");
  assert.ok(Math.abs(floorOf(kept) - floorOf(DUBSTEP)) < 0.1);
  assert.equal(unpackBarBeat("123"), null);
  assert.equal(unpackBarBeat(undefined), null);
  const [a, b] = [
    { sound: { bar: packBarBeat(TECHNO) } },
    { sound: { bar: packBarBeat(DUBSTEP) } },
  ];
  assert.deepEqual(barsAlike(a, b)?.kinds, ["four", "half"]);
  assert.equal(barsAlike(a, {}), null);
});

test("no pattern where a bar has three beats, or too few bars are known", () => {
  const x = drums([0, 4, 8, 12], [4, 12], []);
  assert.equal(barBeatOf(x, RATE, { ...grid(), metre: 3 }), null);
  assert.equal(barBeatOf(x, RATE, grid(6)), null);
});
