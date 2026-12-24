import assert from "node:assert/strict";
import { test } from "node:test";
import {
  barOf,
  beatAt,
  evenGrid,
  inLoop,
  jump,
  loopAt,
  nextBar,
  phaseShift,
  secondsAt,
  snap,
  syncRate,
  tempoAt,
  timesOf,
  type Grid,
} from "@bitbaum/soundkit";

const near = (a: number, b: number, by = 1e-6) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
// somebody playing: slowing down as it goes
const played: Grid = {
  beats: [1, 1.5, 2, 2.6, 3.2, 3.9, 4.6, 5.4, 6.2],
  downs: [0, 4, 8],
  bpm: 90,
};

test("grid: seconds to beats and back, also where the playing breathes", () => {
  near(beatAt(played, 2.3), 2.5);
  near(secondsAt(played, 2.5), 2.3);
  for (const t of [0, 0.4, 1, 3.33, 6.2, 9]) near(secondsAt(played, beatAt(played, t)), t);
  near(beatAt(played, 0.45), -1, 1e-9); // before the first beat: at the tempo it begins with
  assert.ok(beatAt(played, 7) > 8 && beatAt(played, 7) < 9.1); // after the last: at the tempo it ends with
});

test("grid: a machine's grid is even", () => {
  const g = evenGrid(120, 10, 0.25);
  near(beatAt(g, 1.25), 2);
  near(tempoAt(g, 5), 120);
  assert.equal(barOf(g), 4);
  assert.ok(tempoAt(played, 1.5) > tempoAt(played, 5.5), "the played one slows down");
});

test("grid: snapping, jumping and looping are said in beats", () => {
  near(snap(played, 2.55), 2.6);
  near(snap(played, 2.9, 4), 3.2); // the nearest one
  near(jump(played, 1.25, 2), 2.3); // halfway through a beat stays halfway through a beat
  assert.equal(jump(played, 1, -40), 0);
  assert.deepEqual(loopAt(played, 2.7, 4), { from: 2.6, to: 5.4 });
  assert.deepEqual(
    loopAt(played, 2.55, 1),
    { from: 2.6, to: 3.2 },
    "a hand just early means the coming beat",
  );
  const half = loopAt(evenGrid(120, 10), 1.1, 0.5);
  near(half.from, 1.1);
  near(half.to, 1.35);
  near(inLoop(5.6, { from: 2.6, to: 5.4 }), 2.8);
  assert.equal(inLoop(3, { from: 2.6, to: 5.4 }), 3);
});

test("grid: in time with the other deck, in half or double time if that is nearer", () => {
  near(syncRate(120, 126) as number, 1.05);
  near(syncRate(70, 140) as number, 1);
  near(syncRate(150, 80) as number, 160 / 150);
  assert.equal(syncRate(100, 130), null, "too far to still be itself");
  assert.equal(syncRate(0, 100), null);
});

test("grid: one deck moved onto the other's beats, and onto its ones", () => {
  const a = evenGrid(120, 60);
  const b = evenGrid(100, 60, 0.3);
  // a is 0.1 s past a beat (a fifth of one); b is exactly on one
  const by = phaseShift({ grid: a, seconds: 10.1 }, { grid: b, seconds: 6.3 });
  near(by, 0.2 * 0.6);
  near(phaseShift({ grid: a, seconds: 10.45 }, { grid: b, seconds: 6.3 }), -0.1 * 0.6); // the shorter way is back
  // a is on beat 2 of its bar, b on its one: two beats on
  near(phaseShift({ grid: a, seconds: 11 }, { grid: b, seconds: 0.3 }, true), 2 * 0.6);
});

test("grid: the next bar, and never one that is too near to be told in time", () => {
  const g = evenGrid(120, 60, 0.5);
  near(nextBar(g, 0), 0.5);
  near(nextBar(g, 0.6), 2.5);
  near(nextBar(g, 2.4, 0.2), 4.5);
  assert.deepEqual([timesOf(70, 140), timesOf(100, 97), timesOf(174, 86)], [0.5, 1, 2]);
});
