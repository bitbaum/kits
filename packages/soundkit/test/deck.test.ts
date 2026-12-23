import assert from "node:assert/strict";
import { test } from "node:test";
import { createDeck, evenGrid, type StretchOrder } from "@bitbaum/soundkit";

const near = (a: number, b: number, by = 1e-6) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
function rig(bpm = 120, first = 0, ahead = 0, clockOf?: { t: number }) {
  const c = clockOf ?? { t: 0 };
  const told: StretchOrder[] = [];
  const deck = createDeck({ stretch: { schedule: (o) => told.push(o) }, now: () => c.t, ahead });
  deck.loaded(200, evenGrid(bpm, 200, first));
  return {
    deck,
    told,
    last: () => told.at(-1) as StretchOrder,
    wait: (s: number) => void (c.t += s),
  };
}

test("deck: plays from the first one, and knows where it is", () => {
  const { deck, last, wait } = rig(120, 0.5);
  assert.equal(deck.state().cue, 0.5, "the cue waits on the first beat");
  deck.play();
  assert.deepEqual([last().active, last().input, last().rate, last().semitones], [true, 0.5, 1, 0]);
  wait(2);
  near(deck.state().position, 2.5);
  near(deck.state().beat, 4);
  near(deck.state().bpm, 120);
  deck.pause();
  wait(5);
  near(deck.state().position, 2.5);
  assert.equal(last().active, false);
});

test("deck: faster without changing the pitch, or with it, as on a record", () => {
  const { deck, last, wait } = rig();
  deck.play();
  deck.setRate(1.1);
  assert.equal(last().semitones, 0, "key lock is on from the start");
  wait(10);
  near(deck.state().position, 11);
  near(deck.state().bpm, 132);
  deck.setKeylock(false);
  near(last().semitones as number, 12 * Math.log2(1.1));
  deck.setRate(9);
  assert.equal(deck.state().rate, 1.5, "no further than it stays itself");
  deck.setTranspose(-3);
  near(last().semitones as number, -3 + 12 * Math.log2(1.5));
});

test("deck: the cue button of a CD deck", () => {
  const { deck, wait } = rig();
  deck.play();
  wait(3.1);
  deck.pause();
  deck.cue(true); // stopped elsewhere: the cue is put here, on the beat
  deck.cue(false);
  near(deck.state().cue, 3);
  deck.cue(true); // on the cue: plays while held
  assert.ok(deck.state().playing);
  wait(1);
  deck.cue(false);
  assert.ok(!deck.state().playing);
  near(deck.state().position, 3);
  deck.play();
  wait(4);
  deck.cue(true); // playing: back to the cue, and stop
  assert.ok(!deck.state().playing);
  near(deck.state().position, 3);
});

test("deck: hot cues, set by the first press and jumped to by the next", () => {
  const { deck, wait } = rig();
  deck.play();
  wait(8.02);
  deck.hot(0);
  near(deck.state().hot[0] as number, 8, 1e-6);
  wait(10);
  deck.hot(0);
  near(deck.state().position, 8);
  assert.ok(deck.state().playing, "it goes on playing from there");
  deck.setHot(0, null);
  assert.equal(deck.state().hot[0], null);
});

test("deck: a loop holds, grows, shrinks and lets go", () => {
  const { deck, last, wait } = rig();
  deck.play();
  wait(4.2);
  deck.loop(4);
  assert.deepEqual([last().loopStart, last().loopEnd], [4, 6]);
  wait(5); // 9.2 without the loop
  near(deck.state().position, 5.2);
  deck.loopScale(0.5);
  assert.deepEqual(deck.state().loop, { from: 4, to: 5, beats: 2 });
  near(deck.state().position, 4.2);
  deck.loopScale(2);
  deck.loopScale(2);
  assert.equal(deck.state().loop?.beats, 8);
  deck.loop();
  assert.equal(deck.state().loop, null);
  assert.equal(last().loopStart, last().loopEnd, "the stretcher is told the loop is over");
});

test("deck: jumps keep the place in the beat; pushing and holding back move it", () => {
  const { deck, last, wait } = rig();
  deck.play();
  wait(10.1);
  deck.jump(-8);
  near(deck.state().position, 6.1);
  deck.bend(1);
  near(last().rate as number, 1.04);
  wait(1);
  deck.bend(0);
  near(deck.state().position, 7.14);
  assert.equal(last().rate, 1);
});

test("deck: falls into step with the other deck", () => {
  const c = { t: 0 };
  const a = rig(120, 0, 0, c);
  const b = rig(126, 0.2, 0, c);
  a.deck.play();
  a.wait(10.1); // a fifth of a beat past a beat
  b.deck.play();
  b.deck.seek(0.2 + 60 / 126); // exactly on its beat 1
  assert.ok(b.deck.sync(a.deck));
  near(b.deck.state().rate, 120 / 126);
  near(b.deck.state().position, 0.2 + (1.2 * 60) / 126, 1e-6);
  near(b.deck.state().bpm, 120, 1e-6);
  assert.ok(b.deck.state().synced);
  b.deck.setRate(1);
  assert.ok(!b.deck.state().synced, "a hand on the speed takes it out of step");
  const far = rig(84);
  assert.equal(rig(120).deck.sync(far.deck), false, "too far apart to still be itself");
});

test("deck: the stretcher is told a little ahead, and nothing is heard twice or skipped", () => {
  const { deck, last, wait } = rig(120, 0, 0.1);
  deck.play();
  assert.deepEqual([last().output, last().input], [0.1, 0]);
  wait(10);
  near(deck.state().position, 9.9);
  deck.setRate(1.1);
  // heard from 10.1 on: by then the recording is at 10.0, and goes on from there
  near(last().output as number, 10.1);
  near(last().input as number, 10);
  near(deck.state().position, 9.9);
  wait(1.1);
  near(deck.state().position, 10 + 1.1);
  deck.pause();
  near(last().input as number, 11.1);
  assert.equal(last().output, 11.1);
});

test("deck: a waiting deck in step starts on the other one's beat, whenever the hand comes down", () => {
  const c = { t: 0 };
  const a = rig(120, 0, 0.1, c);
  const b = rig(120, 0, 0.1, c);
  a.deck.play();
  a.wait(7.33);
  assert.ok(b.deck.sync(a.deck));
  a.wait(3); // the hand comes down at any moment: a is 0.44 of a beat past a beat when b is heard
  b.deck.play();
  const beat = (x: number) => (((x / 0.5) % 1) + 1) % 1;
  near(beat(b.told.at(-1)?.input as number), beat(a.deck.positionAt(c.t + 0.1)), 1e-6);
  a.wait(5);
  near(beat(b.deck.state().position), beat(a.deck.state().position), 1e-6);
});
