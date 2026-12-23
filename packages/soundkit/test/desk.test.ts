import assert from "node:assert/strict";
import { test } from "node:test";
import { createDeck, createDesk, evenGrid, keyMove, type Strip } from "@bitbaum/soundkit";

const near = (a: number, b: number, by = 1e-6) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
function rig() {
  let clock = 0;
  const now = () => clock;
  const heard = [0, 1].map(() => ({
    gain: 0,
    low: 0,
    mid: 0,
    high: 0,
    tone: 0,
    echo: 0,
    space: 0,
    drive: 0,
    listen: false,
    bpm: 0,
  }));
  const strip = (i: number): Strip => ({
    gain: (v) => void (heard[i]!.gain = v),
    eq: (b, v) => void (heard[i]![b] = v),
    tone: (v) => void (heard[i]!.tone = v),
    effect: (n, v) => void (heard[i]![n] = v),
    tempo: (b) => void (heard[i]!.bpm = b),
    listen: (on) => void (heard[i]!.listen = on),
  });
  const decks = [120, 124].map((bpm) => {
    const d = createDeck({ stretch: { schedule() {} }, now });
    d.loaded(300, evenGrid(bpm, 300));
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const asked: string[] = [];
  const desk = createDesk({
    decks,
    strips: [strip(0), strip(1)],
    now,
    onAsk: (w, on) => asked.push(`${w}:${on}`),
  });
  const key = (code: string, shift = false) => {
    const down = keyMove(code, true, shift);
    const up = keyMove(code, false, shift);
    if (down) desk.move(down);
    if (up) desk.move(up);
  };
  return { desk, decks, heard, asked, key, wait: (s: number) => void (clock += s) };
}

test("desk: deck A is heard at the start, and the fader shares the two at even loudness", () => {
  const { desk, heard } = rig();
  near(heard[0]!.gain, 1);
  near(heard[1]!.gain, 0);
  desk.set("fader", 0.5);
  near(heard[0]!.gain ** 2 + heard[1]!.gain ** 2, 1);
  desk.set("b.level", 0.5);
  near(heard[1]!.gain, Math.SQRT1_2 / 2);
});

test("desk: a set is played from the keyboard alone", () => {
  const { desk, decks, heard, key, wait } = rig();
  key("Digit1"); // play A
  assert.ok(decks[0].state().playing);
  wait(8.1);
  key("KeyA"); // a loop of four beats
  assert.equal(decks[0].state().loop?.beats, 4);
  key("KeyS"); // half
  assert.equal(decks[0].state().loop?.beats, 2);
  key("KeyA"); // out
  assert.equal(decks[0].state().loop, null);
  key("KeyW", true); // shift: the first hot cue is put here
  assert.notEqual(decks[0].state().hot[0], null);
  key("Digit3"); // four beats back
  key("KeyC"); // the filter a step down
  near(heard[0]!.tone, -0.2);
  key("KeyV");
  near(heard[0]!.tone, 0);
  key("Digit2"); // sync: nothing to fall in with while B waits... it still takes B's tempo
  near(decks[0].state().bpm, 124, 1e-6);
  near(desk.value("a.sync"), 1);
});

test("desk: one press goes over to the other deck in time, and the old one stops", () => {
  const { desk, decks, heard, key, wait } = rig();
  key("Digit1");
  wait(10);
  key("ArrowRight");
  const g = desk.state().going;
  assert.deepEqual([g?.to, g?.style, g?.bars], [1, "fade", 8]);
  near(g?.seconds as number, 16); // eight bars at 120
  assert.ok(decks[1].state().playing, "B was started");
  near(decks[1].state().bpm, 120, 1e-6);
  wait(8);
  desk.tick();
  near(desk.value("fader"), 0.5);
  assert.ok(heard[0]!.gain > 0.7 && heard[1]!.gain > 0.7);
  wait(8.1);
  desk.tick();
  assert.equal(desk.state().going, null);
  near(desk.value("fader"), 1);
  assert.ok(!decks[0].state().playing, "A is free for the next one");
});

test("desk: the basses are swapped half way, and the knobs are as the hand left them", () => {
  const { desk, heard, key, wait } = rig();
  desk.set("a.low", 0.5);
  key("Digit1");
  desk.go(1, { style: "bass", bars: 4 });
  wait(2);
  desk.tick();
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [0.5, -1]);
  wait(4);
  desk.tick();
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [-0.5, 0]);
  wait(3);
  desk.tick();
  assert.deepEqual([heard[0]!.low, heard[1]!.low, desk.value("a.low")], [0.5, 0, 0.5]);
});

test("desk: a hand on the fader takes a going-over back; a cut is at once", () => {
  const { desk, key, wait } = rig();
  key("Digit1");
  key("ArrowRight");
  wait(4);
  desk.tick();
  desk.set("fader", 0.2);
  assert.equal(desk.state().going, null);
  desk.go(1, { style: "cut" });
  near(desk.value("fader"), 1);
  assert.equal(desk.state().going, null);
});

test("desk: what is done is written down while it records", () => {
  const { desk, asked, key, wait } = rig();
  desk.record(true);
  desk.loaded(0, "satie-gymnopedie-1");
  wait(1);
  key("Digit1");
  wait(2);
  desk.set("a.high", -1);
  desk.record(false);
  const log = desk.log();
  assert.deepEqual(log[0], { t: 0, control: "record", value: 1 });
  assert.deepEqual(log[1], { t: 0, deck: 0, load: "satie-gymnopedie-1" });
  assert.deepEqual(log[2], { t: 1, control: "a.play", value: 1 });
  assert.deepEqual(log[3], { t: 3, control: "a.high", value: -1 });
  assert.deepEqual(asked, ["record:true", "record:false"]);
});
