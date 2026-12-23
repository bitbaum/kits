import assert from "node:assert/strict";
import { test } from "node:test";
import { createDeck, evenGrid, type StretchOrder } from "@bitbaum/soundkit";

const near = (a: number, b: number, by = 1e-6) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
function rig(bpm = 120, first = 0) {
  let clock = 0;
  const told: StretchOrder[] = [];
  const deck = createDeck({ stretch: { schedule: (o) => told.push(o) }, now: () => clock });
  deck.loaded(200, evenGrid(bpm, 200, first));
  return {
    deck,
    told,
    last: () => told.at(-1) as StretchOrder,
    wait: (s: number) => void (clock += s),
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
  const a = rig(120);
  const b = rig(126, 0.2);
  a.deck.play();
  a.wait(10.1); // a fifth of a beat past a beat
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
