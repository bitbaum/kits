import test from "node:test";
import assert from "node:assert/strict";
import {
  aimAfter,
  chooseNext,
  djPlan,
  leaveAt,
  matcher,
  tricksFor,
  wayCase,
  wayOver,
  waysFor,
  waysOver,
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
  const pool = [techno("lower", 0.38), techno("same", 0.5), techno("higher", 0.66)];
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

test("two whose notes would rub change drums first and music after, and a way gone lately waits", () => {
  const [a, b] = [techno("a", 0.5), techno("b", 0.5)];
  assert.equal(wayOver(a, b, { beat: "step", comes: "whole" }).why, "swap");
  const fit = { beat: "step", comes: "drums", notes: "rub" } as const;
  const rub = waysFor(a, b, fit);
  assert.deepEqual([rub[0]!.way.why, rub[0]!.way.style], ["stems", "stems"]);
  assert.ok(rub.length >= 4, "the others stay on offer");
  assert.notEqual(waysFor(a, b, fit, { ways: ["stems"] })[0]!.way.why, "stems");
  // a desk that cannot take records apart is not asked to
  assert.ok(
    !waysFor(a, b, { beat: "step", comes: "drums" }, { cannot: ["stems"] }).some(
      (x) => x.way.style === "stems",
    ),
  );
});

test("how playful a set is decides whether beats are taken in turns", () => {
  const c = wayCase(techno("a", 0.4), techno("b", 0.6), { beat: "step", comes: "whole" });
  assert.equal(c.feel, "lifts");
  assert.ok(!waysOver({ ...c, play: 0.3 }).some((x) => x.way.why === "chase"));
  assert.equal(waysOver({ ...c, play: 1 })[0]!.way.why, "chase");
  assert.equal(waysOver({ ...c, play: 0 })[0]!.way.why, "climb");
});

test("two clocks: it leaves in its echo, or runs down where the kind of music changes", () => {
  const tech = track("t", 0.6, BEAT, { genres: ["Electronic", "Techno"] });
  const dub = track("d", 0.6, { ...BEAT, bpm: 140 }, { genres: ["Electronic", "Dubstep"] });
  const fit = { beat: "apart", comes: "after" } as const;
  assert.equal(wayOver(tech, techno("x", 0.6), fit).why, "trail");
  const ways = waysFor(tech, dub, fit, { play: 0.8, ways: ["echo"] });
  assert.deepEqual([ways[0]!.way.why, ways[0]!.way.apart], ["brake", true]);
});

test("a level that is held is held, and a change of kind is told and can be refused", () => {
  const of = (id: string, energy: number, genre: string) =>
    track(id, energy, BEAT, { genres: ["Electronic", genre] });
  const a = of("a", 0.5, "Techno");
  const pool = [of("up", 0.68, "Techno"), of("same", 0.5, "Techno"), of("dub", 0.52, "Dubstep")];
  const o = { matcher: matcher([a, ...pool]), before: [of("z", 0.5, "Techno")] };
  assert.equal(chooseNext(a, pool, { ...o, level: 0.5 })[0]?.track.id, "same");
  assert.deepEqual(chooseNext(a, [pool[2]!], o)[0]?.crosses, { from: "Techno", to: "Dubstep" });
  assert.equal(chooseNext(a, [pool[1]!], o)[0]?.crosses, undefined);
  const only = [pool[2]!, pool[1]!];
  assert.ok(chooseNext(a, only, { ...o, keep: true }).every((x) => !x.crosses));
  assert.equal(
    chooseNext(a, [pool[2]!], { ...o, keep: true })[0]?.track.id,
    "dub",
    "where there is nothing else",
  );
});

test("a record is played with where its loudness turns, as much as was asked", () => {
  // louder from the beat 256 on, quieter from 384 on, and then nothing happens
  const h = heard(124, (i) => (i >= 256 && i < 384 ? 0.9 : 0.5));
  assert.deepEqual(tricksFor(h, { play: 0 }), []);
  const some = tricksFor(h, { play: 0.5 });
  const into = some.find((x) => x.why === "into");
  const rings = some.find((x) => x.why === "rings");
  assert.ok(into && Math.abs(into.at - (254 * 60) / 124) < 0.01 && into.pad === "stutter");
  assert.ok(rings && Math.abs(rings.at - (383 * 60) / 124) < 0.01 && rings.pad === "echo");
  assert.ok(
    some.some((x) => x.why === "air"),
    "sixteen bars of the same get air",
  );
  assert.ok(!tricksFor(h, { play: 0.2 }).some((x) => x.why === "air"));
  assert.ok(tricksFor(h, { play: 0.5, from: 130 }).every((x) => x.at >= 138));
  const gaps = some.slice(1).map((x, i) => x.at - some[i]!.at);
  assert.ok(
    gaps.every((g) => g > 25),
    "never one right after the other",
  );
});

test("a set stays with its kind and takes small steps, unless it is asked to roam", () => {
  const of = (id: string, energy: number, genre: string, bpm = 124) =>
    track(id, energy, { ...BEAT, bpm }, { genres: ["Electronic", genre] });
  const a = of("a", 0.5, "Techno");
  const o = { matcher: matcher([a]), before: [of("z", 0.5, "Techno")] };
  // the dubstep record is as awake as this one, the techno record a jolt away: it is still the techno record
  const pool = [of("dub", 0.5, "Dubstep"), of("tech", 0.7, "Techno")];
  assert.equal(chooseNext(a, pool, o)[0]?.track.id, "tech");
  assert.equal(chooseNext(a, pool, { ...o, keep: false, aim: "flows" })[0]?.track.id, "dub");
  // a jolt is paid for: of two of its kind the nearer one in how awake it is
  const steps = [of("far", 0.9, "Techno"), of("near", 0.62, "Techno")];
  assert.equal(chooseNext(a, steps, { ...o, aim: "lifts" })[0]?.track.id, "near");
  // and going back to where the set was a record ago leaves nothing
  const house = of("h", 0.5, "House");
  const back = chooseNext(house, [of("t2", 0.5, "Techno")], { ...o, before: [a] });
  assert.equal(back[0]?.crosses, undefined);
});
