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

test("deck: begins at a moment of the clock, and a change before that does not hurry it", () => {
  const { deck, last, wait } = rig(120, 0, 0.1);
  wait(10);
  deck.start({ at: 12.5, from: 4 });
  assert.deepEqual([last().output, last().input, last().active], [12.5, 4, true]);
  assert.ok(deck.state().playing);
  wait(1);
  near(deck.state().position, 4);
  deck.setTranspose(2);
  assert.deepEqual([last().output, last().input, last().semitones], [12.5, 4, 2]);
  wait(3.5);
  near(deck.state().position, 6);
  // one that is stopped while it waits never begins
  deck.pause();
  deck.start({ at: 20, from: 0 });
  deck.pause();
  wait(10);
  near(deck.state().position, 0);
  assert.equal(last().active, false);
});

test("deck: half and double time are in step on every beat they share", () => {
  for (const [a, b] of [
    [140, 70],
    [70, 140],
    [86, 174],
  ] as const) {
    const c = { t: 0 };
    const one = rig(a, 0, 0, c).deck;
    const two = rig(b, 0.13, 0, c).deck;
    one.play();
    c.t += 7.3;
    two.play();
    c.t += 2.1;
    assert.ok(two.sync(one));
    near(two.off() as number, 0, 1e-6);
    for (let i = 0; i < 20; i++) {
      c.t += 1.7;
      near(two.off() as number, 0, 0.02);
    }
  }
});

test("deck: follows somebody whose time breathes, by a hair at a time", () => {
  const breathing = { beats: [] as number[], downs: [] as number[], bpm: 100 };
  for (let t = 0, i = 0; t < 190; i++) {
    breathing.beats.push(t);
    if (i % 4 === 0) breathing.downs.push(i);
    t += 0.6 * (1 + 0.05 * Math.sin(i / 11));
  }
  const drift = (follows: boolean) => {
    const c = { t: 0 };
    const { deck: person } = rig(100, 0, 0.1, c);
    person.loaded(190, breathing);
    const machine = rig(104, 0, 0.1, c);
    person.play();
    c.t += 4;
    machine.deck.play();
    assert.ok(machine.deck.sync(person, true));
    let most = 0;
    let bent = 0;
    const speeds: number[] = [];
    for (let i = 0; i < 480; i++) {
      c.t += 0.25;
      if (follows) machine.deck.follow();
      if (i > 8) most = Math.max(most, Math.abs(machine.deck.off() as number));
      speeds.push(machine.deck.state().rate);
    }
    for (let i = 1; i < speeds.length; i++)
      bent = Math.max(bent, Math.abs((speeds[i] as number) - (speeds[i - 1] as number)));
    return { most, bent };
  };
  assert.ok(drift(false).most > 0.3, "left alone it is soon beside the beat");
  const { most, bent } = drift(true);
  assert.ok(most < 0.12, `never far off: ${most}`);
  assert.ok(bent < 0.03, `never a jerk: ${bent}`);
});

test("deck: a roll repeats a piece, and then it is where it would have been", () => {
  const { deck, last, wait } = rig(120, 0, 0.1);
  const plain = rig(120, 0, 0.1);
  deck.play();
  plain.deck.play();
  wait(10.6);
  deck.roll(0.5);
  near((last().loopEnd as number) - (last().loopStart as number), 0.25);
  wait(1);
  const at = deck.state().position;
  assert.ok(at >= 10 && at < 11, `held at ${at}`);
  deck.roll(0.25);
  near((last().loopEnd as number) - (last().loopStart as number), 0.125);
  wait(1);
  deck.roll(0);
  assert.equal(deck.state().loop, null);
  wait(1);
  plain.wait(13.6);
  near(deck.state().position, plain.deck.state().position, 1e-6);
});
