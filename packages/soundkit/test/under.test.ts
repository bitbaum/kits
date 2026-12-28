import test from "node:test";
import assert from "node:assert/strict";
import {
  hear,
  packHeard,
  planUnder,
  rootsOf,
  trustIn,
  unpackHeard,
  type Heard,
} from "@bitbaum/soundkit";

const triad = (root: number) =>
  Array.from({ length: 12 }, (_, k) => ([0, 4, 7].includes((k - root + 12) % 12) ? 1 : 0.1));
/** Sixteen bars, two chords a bar, in the time of a machine unless told otherwise. */
const heard = (more: Partial<Heard> = {}): Heard => {
  const n = 64;
  const roots = Array.from({ length: n }, (_, i) => [0, 9, 5, 7][Math.floor(i / 2) % 4] as number);
  return {
    seconds: n / 2,
    bpm: 120,
    steady: 0.95,
    sure: 1,
    beats: Array.from({ length: n }, (_, i) => i / 2),
    metre: 4,
    downs: Array.from({ length: n / 4 }, (_, i) => i * 4),
    chroma: roots.map(triad),
    low: roots,
    loud: roots.map(() => 0.7),
    bass: roots.map(() => 0.4),
    tonal: 0.8,
    punch: 0.5,
    hard: 14,
    key: { root: 0, minor: false },
    phrases: [],
    ...more,
  };
};
const hand = { steady: 0.2, bpm: 88, sure: 0.9 };

test("the bass stands on the chord of the moment, not on the home note", () => {
  const h = heard();
  assert.deepEqual(rootsOf(h).slice(0, 4), [0, 9, 5, 7]);
  const plan = planUnder(null, h);
  assert.equal(plan.at(18).root, 9);
  assert.equal(plan.at(20.5).root, 5);
});

test("a record with drums and a bass of its own gets no second bass", () => {
  const t = { id: "x", sound: { drums: 0.4, steady: 0.95, bpm: 120 } } as never;
  const plan = planUnder(t, heard());
  assert.ok(plan.ownBass);
  assert.equal(plan.at(20).root, null);
});

test("they come in with what ticks, and all of them where the next part begins", () => {
  const plan = planUnder(null, heard());
  assert.equal(plan.allIn(5), 16);
  assert.ok(plan.at(6, 5).full <= 0.3);
  assert.ok(plan.at(15.5, 5).fill, "the snare runs towards it");
  assert.equal(plan.at(16, 5).full, 1);
  assert.equal(plan.allIn(16), 16, "begun with a part they are all there");
});

test("they go with how loud a passage is, and fewer of them play where it is soft", () => {
  const loud = Array.from({ length: 64 }, (_, i) => (i >= 16 && i < 32 ? 0.2 : 0.8));
  const plan = planUnder(null, heard({ loud }));
  const soft = plan.at(20);
  const full = plan.at(40);
  const by = 20 * Math.log10(soft.loud / full.loud);
  assert.ok(Math.abs(by + 12) < 1.5, `${by} dB`);
  assert.ok(soft.full < 0.5 && full.full === 1);
});

test("nor do they drown an ending that dies away under a pianist's hands", () => {
  const loud = Array.from({ length: 64 }, (_, i) => (i >= 48 ? 0.1 : 0.8));
  const plan = planUnder(null, heard({ ...hand, loud }));
  const last = plan.parts.at(-1)!;
  const beside = 20 * Math.log10(plan.at(last.from).loud) - last.dB;
  assert.ok(beside < -5, `${beside} dB beside it`);
});

test("the time: a machine's, a person's, none to fall out of, and one nobody knows", () => {
  assert.equal(planUnder(null, heard()).why, "same time");
  const played = planUnder(null, heard(hand));
  assert.equal(played.why, "drawn");
  assert.ok(played.at(40).loud < 1, "behind who plays");
  assert.equal(planUnder(null, heard({ steady: 0.1, sure: 0.3, hard: 5 })).why, "floats");
  const lost = planUnder(null, heard({ steady: 0.1, sure: 0.3, hard: 14 }));
  assert.deepEqual([lost.why, lost.times], ["lost", null]);
});

test("where a player's beats are not sure the drums wait", () => {
  const trust = [1, 1, 0, 0, 0, 0, 1, 1];
  const plan = planUnder(null, heard({ ...hand, trust }));
  assert.equal(trustIn({ trust }, 32, 48), 0);
  assert.equal(trustIn({ trust }, 48, 64), 2 / 3);
  assert.equal(plan.at(40).full, 0);
  assert.ok(plan.at(4).full > 0);
});

test("a click track is sure all along, and that is kept with it", () => {
  const rate = 11025;
  const x = Float32Array.from({ length: rate * 24 }, (_, i) => Math.sin(i * i) / 500); // no room is silent
  for (let b = 0; b < 48; b++)
    for (let i = 0; i < 600; i++)
      x[Math.round((b * rate) / 2) + i]! += Math.sin(i * (b % 4 ? 0.5 : 0.25)) * Math.exp(-i / 120);
  const h = hear([x], rate);
  assert.ok(h.trust?.length && h.trust.every((v) => v === 1), String(h.trust));
  assert.deepEqual(unpackHeard(packHeard(h)).trust, h.trust);
});
