import test from "node:test";
import assert from "node:assert/strict";
import {
  aimAfter,
  chooseNext,
  djPlan,
  leaveAt,
  matcher,
  wayOver,
  type Heard,
  type Sound,
  type Track,
} from "@bitbaum/soundkit";

const NOTES = [90, 5, 40, 5, 70, 50, 5, 80, 5, 60, 5, 30];
const track = (id: string, energy: number, more: Partial<Sound> = {}, of: Partial<Track> = {}) =>
  ({
    id,
    title: id,
    composer: id,
    era: "Contemporary",
    seconds: 300,
    sound: {
      motion: energy,
      bright: energy,
      range: energy,
      timbre: [energy, 0, 0],
      notes: NOTES,
      tonal: 0.6,
      from: 0,
      to: 295,
      ...more,
    },
    ...of,
  }) as unknown as Track;
const BEAT = { bpm: 124, steady: 0.95, drums: 0.5, punch: 0.9, hard: 20 };
const techno = (id: string, energy: number) => track(id, energy, BEAT);
const heard = (bpm: number, loud: (beat: number) => number = () => 0.7): Heard => {
  const n = Math.floor((300 * bpm) / 60);
  return {
    seconds: 300,
    bpm,
    metre: 4,
    beats: Array.from({ length: n }, (_, i) => (i * 60) / bpm),
    downs: Array.from({ length: Math.floor(n / 4) }, (_, i) => 4 * i),
    loud: Array.from({ length: n }, (_, i) => loud(i)),
  } as unknown as Heard;
};

test("a set breathes: up, up, a rest, and up again", () => {
  const [low, mid, high] = [techno("a", 0.3), techno("b", 0.5), techno("c", 0.7)];
  assert.equal(aimAfter([low]), "flows", "nothing is known of where it goes");
  assert.equal(aimAfter([mid, low]), "lifts");
  assert.equal(aimAfter([high, mid, low]), "rests");
  assert.equal(aimAfter([mid, high]), "lifts");
  assert.equal(aimAfter([mid, techno("d", 0.5), techno("e", 0.5)]), "turns", "before it gets dull");
});

test("it goes where the set wants to go, and offers others that go elsewhere", () => {
  const pool = [techno("lower", 0.3), techno("same", 0.5), techno("higher", 0.66)];
  const o = { matcher: matcher([techno("now", 0.5), ...pool]) };
  for (const [aim, id] of [
    ["lifts", "higher"],
    ["rests", "lower"],
    ["flows", "same"],
  ] as const) {
    const [first, ...others] = chooseNext(techno("now", 0.5), pool, { ...o, aim });
    assert.equal(first?.track.id, id);
    assert.equal(first?.feel, aim);
    assert.ok(first?.because.includes("together"), "both have a beat of one speed");
    assert.ok(others.every((x) => x.feel !== aim));
  }
});

test("two clocks are never heard together, and what was composed to end may end", () => {
  const beat = techno("a", 0.5);
  const clash = wayOver(beat, track("b", 0.4), { beat: "apart", comes: "after" });
  assert.deepEqual([clash.why, clash.apart], ["trail", true]);
  const old = track("nocturne", 0.3, {}, { era: "Romantic" });
  assert.equal(wayOver(old, beat, { beat: "floats", comes: "whole" }).why, "breath");
  assert.equal(wayOver(track("drone", 0.2), old, { beat: "floats", comes: "under" }).why, "veil");
});

test("not the same way twice in a row", () => {
  const step = { beat: "step", comes: "drums" } as const;
  const [a, b] = [techno("a", 0.4), techno("b", 0.6)];
  const first = wayOver(a, b, step);
  const second = wayOver(a, b, step, { ways: [first.style] });
  const third = wayOver(a, b, step, { ways: [second.style, first.style] });
  assert.equal(new Set([first.style, second.style, third.style]).size, 3);
});

test("it leaves where a phrase begins and the music thins out, never too soon", () => {
  // from the beat 288 on, two minutes and 19 seconds in, only half as loud
  const h = heard(124, (i) => (i >= 288 && i < 352 ? 0.3 : 0.8));
  const { at, why } = leaveAt(techno("a", 0.5), h);
  assert.equal(why, "thins");
  assert.ok(Math.abs(at - (288 * 60) / 124) < 0.01, `${at} s`);
  assert.ok(leaveAt(techno("a", 0.5), h, { from: 100 }).at >= 180, "counted from where it came in");
  assert.equal(leaveAt(track("nocturne", 0.3), h).why, "ending");
});

test("a plan has all of it, and an end where nothing can follow", () => {
  const a = techno("a", 0.4);
  const pool = [techno("b", 0.56), techno("c", 0.4)];
  const o = { matcher: matcher([a, ...pool]), before: [techno("z", 0.6)] };
  const plan = djPlan(a, heard(124), pool, o);
  assert.equal(plan?.next.track.id, "b");
  assert.equal(plan?.way.why, "climb");
  assert.ok((plan?.leave.at ?? 0) >= 80);
  assert.equal(djPlan(a, heard(124), [a], o), null);
});
