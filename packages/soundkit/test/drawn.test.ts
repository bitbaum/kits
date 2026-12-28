import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDeck,
  createDesk,
  evened,
  evenGrid,
  keepsTime,
  phaseOff,
  type Deck,
  type Grid,
  type StretchOrder,
  type Strip,
} from "@bitbaum/soundkit";
import { RecordPlayer } from "@bitbaum/soundkit/record";

/** Somebody's playing: it hurries and lingers over some twenty beats, and every beat is a little beside its place. */
function played(beat = 0.62, seconds = 90, stumbles = 0.018): Grid {
  const beats: number[] = [];
  for (let t = 0.4, i = 0; t < seconds; i++) {
    beats.push(t + stumbles * Math.sin(i * 2.7));
    t += beat * (1 + 0.1 * Math.sin(i / 3.4));
  }
  return {
    beats,
    downs: beats.map((_, i) => i).filter((i) => i % 4 === 0),
    bpm: 60 / beat,
    steady: 0.1,
    sure: 0.97,
  };
}
const off = (a: Deck, b: Deck, t: number, times = 1) =>
  phaseOff(
    { grid: evened(a.grid() as Grid), seconds: a.positionAt(t) },
    { grid: evened(b.grid() as Grid), seconds: b.positionAt(t) },
    false,
    times,
  );
/** A deck is told so long ahead: what is pressed now is heard then. */
const AHEAD = 0.03;
function pair(grids: [Grid, Grid], seconds = 90) {
  const c = { t: 0 };
  const told: StretchOrder[][] = [[], []];
  const decks = grids.map((g, i) => {
    const d = createDeck({
      stretch: { schedule: (o) => told[i]!.push(o) },
      now: () => c.t,
      ahead: AHEAD,
    });
    d.loaded(seconds, g);
    return d;
  }) as [Deck, Deck];
  const run = (s: number, each: () => void = () => {}) => {
    for (const to = c.t + s; c.t < to - 1e-9;) {
      c.t += 0.05;
      each();
    }
  };
  return { c, decks, told, run };
}
const strip = (): Strip => ({
  gain() {},
  eq() {},
  tone() {},
  effect() {},
  tempo() {},
  listen() {},
  chop() {},
  motion() {},
});

test("drawn: a person's beats are drawn smooth, and a machine's stay as they are", () => {
  const g = played();
  const e = evened(g);
  assert.notEqual(e, g);
  assert.equal(evened(g), e, "worked out once");
  const uneven = (b: readonly number[]) =>
    b
      .slice(2)
      .reduce((s, x, i) => s + Math.abs(x - 2 * (b[i + 1] as number) + (b[i] as number)), 0);
  assert.ok(uneven(e.beats) < 0.55 * uneven(g.beats), "it stumbles less than half as much");
  for (const [i, b] of e.beats.entries())
    assert.ok(
      Math.abs(b - (g.beats[i] as number)) < 0.035,
      "and no beat is far from where it was struck",
    );
  const m = evenGrid(120, 60);
  assert.equal(evened(m), m);
  assert.ok(keepsTime(m) && keepsTime(g) && !keepsTime({ ...g, sure: 0.4 }));
});

test("drawn: somebody's playing keeps time with a machine, beat after beat", () => {
  const { c, decks, run, told } = pair([evenGrid(100, 90), played()]);
  const [machine, person] = decks;
  machine.play();
  run(3.1);
  assert.ok(person.sync(machine, true));
  person.start({ at: 3.6 + AHEAD, from: evened(person.grid() as Grid).beats[4] as number });
  assert.ok(person.drawn());
  let worst = 0;
  run(40, () => {
    person.follow();
    if (c.t > 3.7) worst = Math.max(worst, Math.abs(off(machine, person, c.t)));
  });
  assert.ok(worst < 0.012, `never further off than a hundredth of a beat: ${worst}`);
  assert.equal(told[0]!.length, 2, "and the machine never hears of it");
  assert.ok(person.state().bpm - 100 < 1e-6, "both go at one tempo");
  const speeds = told[1]!.map((o) => o.rate as number);
  assert.ok(Math.max(...speeds) < 1.3 && Math.min(...speeds) > 0.78, "bent, not broken");
});

test("drawn: a beat that comes in under somebody's playing leads, and is itself never bent", () => {
  const { c, decks, run, told } = pair([played(), evenGrid(104, 90)]);
  const [person, machine] = decks;
  const desk = createDesk({ decks, strips: [strip(), strip()], now: () => c.t });
  person.play();
  run(8, () => desk.tick());
  const before = told[0]!.length;
  assert.ok(desk.join(1, { seconds: 2, from: 0 }));
  assert.equal(told[0]!.length, before, "who plays plays on as they did until the beat is there");
  const rate = machine.state().rate;
  assert.ok(Math.abs(rate - 1) < 0.12, "it comes at the tempo the other one has there");
  const at = machine.positionAt(c.t + 5) > 0 ? c.t : 0;
  assert.ok(at);
  let worst = 0;
  let sounds = 0;
  run(40, () => {
    desk.tick();
    if (machine.positionAt(c.t) < 0.02) return;
    sounds++;
    worst = Math.max(worst, Math.abs(off(machine, person, c.t)));
  });
  assert.ok(sounds > 700);
  assert.ok(worst < 0.03, `the beat falls on theirs from the first one on: ${worst}`);
  assert.equal(machine.state().rate, rate, "a beat that is steady stays steady");
  // the beat goes: they are left to themselves
  machine.pause();
  person.unsync();
  const last = told[0]!.at(-1) as StretchOrder;
  const n = told[0]!.length;
  run(3, () => desk.tick());
  assert.equal(told[0]!.length, n, "nobody leads any more");
  assert.ok(Math.abs((last.rate as number) - 1) < 0.15);
});

test("drawn: it follows when the leader is made faster, jumps, or goes round", () => {
  const { c, decks, run } = pair([evenGrid(98, 200), played(0.62, 200)], 200);
  const [machine, person] = decks;
  machine.play();
  person.sync(machine, true);
  person.start({ at: 0.6, from: 1 });
  const settle = (s: number) => run(s, () => person.follow());
  const is = () => Math.abs(off(machine, person, c.t));
  settle(6);
  assert.ok(is() < 0.012);
  machine.setRate(1.06);
  settle(5);
  assert.ok(is() < 0.012, `faster: ${is()}`);
  machine.seek(machine.state().position + 7.13);
  settle(14);
  assert.ok(is() < 0.03, `after a jump: ${is()}`);
  machine.loop(4);
  settle(9);
  assert.ok(is() < 0.03, `while it goes round: ${is()}`);
  // and going round itself it takes as long as so many beats of the other one
  machine.loop();
  settle(1);
  person.loop(4);
  const { loop } = person.state();
  const speed = (person.positionAt(c.t + 0.1) - person.positionAt(c.t + 0.05)) / 0.05;
  const lasts = ((loop?.to ?? 0) - (loop?.from ?? 0)) / speed;
  assert.ok(Math.abs(lasts - (4 * 60) / (98 * 1.06)) < 0.01, `four beats: ${lasts}`);
});

test("drawn: what comes out has its strokes on the machine's beats", () => {
  const rate = 24000;
  const g = played(0.6, 40);
  const n = 40 * rate;
  const sound = new Float32Array(n);
  // a struck string on every beat: a click, and a tone that dies away
  for (const [k, b] of g.beats.entries())
    for (let i = 0, a = Math.round(b * rate); i < 0.3 * rate && a + i < n; i++)
      sound[a + i] =
        (sound[a + i] as number) +
        0.4 *
          Math.exp(-i / (0.09 * rate)) *
          Math.sin((2 * Math.PI * [262, 330, 392][k % 3]! * i) / rate) +
        (i < 24 ? 0.5 * (i % 2 ? 1 : -1) * (1 - i / 24) : 0);
  let clock = 0;
  const now = () => clock / rate;
  const record = new RecordPlayer(rate);
  record.tell({ layOut: n, size: n }, 0);
  record.tell({ part: 0, channels: [sound] }, 0);
  const machine = createDeck({ stretch: { schedule() {} }, now, ahead: AHEAD });
  const person = createDeck({
    stretch: { schedule: (o) => record.tell({ schedule: o }, clock) },
    now,
    ahead: AHEAD,
  });
  machine.loaded(60, evenGrid(103, 60));
  person.loaded(40, g);
  machine.play();
  person.sync(machine, true);
  const first = evened(g).beats[4] as number;
  person.start({ at: 60 / 103 + AHEAD, from: first });
  const L = new Float32Array(25 * rate);
  const R = new Float32Array(L.length);
  for (; clock + 128 <= L.length; clock += 128) {
    if (clock % (128 * 40) === 0) person.follow();
    record.play(clock, L.subarray(clock, clock + 128), R.subarray(clock, clock + 128));
  }
  // where the clicks came out
  const strokes: number[] = [];
  for (let i = 1; i < L.length; i++) {
    const jump = Math.abs((L[i] as number) - (L[i - 1] as number));
    if (jump > 0.45 && i / rate - (strokes.at(-1) ?? -1) > 0.2) strokes.push(i / rate);
  }
  assert.ok(strokes.length > 36, `they are all there: ${strokes.length}`);
  const beat = 60 / 103;
  const beats = strokes.map((s) => (s - AHEAD) / beat);
  const apart = beats.map((b) => Math.abs(b - Math.round(b)) * beat * 1000);
  const mean = apart.reduce((a, b) => a + b, 0) / apart.length;
  assert.ok(mean < 14, `on the beat but for the player's own freedom: ${mean} ms`);
  assert.ok(Math.max(...apart) < 40, `none far from it: ${Math.max(...apart)} ms`);
});
