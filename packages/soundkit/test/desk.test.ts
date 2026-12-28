import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AS_IT_IS,
  createDeck,
  createDesk,
  evenGrid,
  keyMove,
  type Climb,
  type Strip,
} from "@bitbaum/soundkit";

const near = (a: number, b: number, by = 1e-6) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
function rig(floats = false) {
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
    chop: 0,
    swirl: 0,
    sway: 0,
    wobble: 0,
  }));
  const strip = (i: number): Strip => ({
    gain: (v) => void (heard[i]!.gain = v),
    eq: (b, v) => void (heard[i]![b] = v),
    tone: (v) => void (heard[i]!.tone = v),
    effect: (n, v) => void (heard[i]![n] = v),
    tempo: (b) => void (heard[i]!.bpm = b),
    listen: (on) => void (heard[i]!.listen = on),
    chop: (c) => void (heard[i]!.chop = c ? c.every : 0),
    motion: (n, v) => void (heard[i]![n] = v),
  });
  const decks = [120, 124].map((bpm, i) => {
    const d = createDeck({ stretch: { schedule() {} }, now });
    const grid = evenGrid(bpm, 300);
    d.loaded(300, i === 0 && floats ? { ...grid, steady: 0.2 } : grid);
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const asked: string[] = [];
  const over: number[] = [];
  const spun: [number, number][] = [];
  const rose: (Climb | null)[] = [];
  const parts = [
    { drums: 1, music: 1 },
    { drums: 1, music: 1 },
  ];
  const desk = createDesk({
    decks,
    strips: [strip(0), strip(1)],
    now,
    onAsk: (w, on) => asked.push(`${w}:${on}`),
    onOver: (to) => over.push(to),
    onSpin: (deck, seconds) => spun.push([deck, seconds]),
    onRise: (c) => rose.push(c),
    onApart: (deck, loud) => (parts[deck] = loud),
  });
  const key = (code: string, shift = false) => {
    const down = keyMove(code, true, shift);
    const up = keyMove(code, false, shift);
    if (down) desk.move(down);
    if (up) desk.move(up);
  };
  /** Let time go by as a page does, a frame after the other. */
  const wait = (s: number) => {
    const end = clock + s;
    while (clock < end - 1e-9) {
      clock = Math.min(end, clock + 0.05);
      desk.tick();
    }
  };
  return { desk, decks, heard, asked, over, spun, rose, parts, key, wait, now };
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
  key("KeyA"); // play A
  assert.ok(decks[0].state().playing);
  wait(8.1);
  key("KeyZ"); // a loop of four beats
  assert.equal(decks[0].state().loop?.beats, 4);
  key("KeyX", true); // half
  assert.equal(decks[0].state().loop?.beats, 2);
  key("KeyZ"); // out
  assert.equal(decks[0].state().loop, null);
  key("Digit1", true); // shift: the first place to come back to is put here
  assert.notEqual(decks[0].state().hot[0], null);
  key("KeyD"); // four beats back
  key("Digit3"); // a tap: under water, and it stays
  wait(1);
  assert.ok(heard[0]!.tone < -0.4);
  key("Digit3");
  near(heard[0]!.tone, 0);
  key("KeyV"); // in step: nothing to fall in with while B waits, it still takes B's tempo
  near(decks[0].state().bpm, 124, 1e-6);
  near(desk.value("a.sync"), 1);
  key("ArrowRight");
  near(desk.value("fader"), 0.05);
});

test("desk: one press goes over to the other deck on the next bar, and the old one stops", () => {
  const { desk, decks, heard, over, key, wait } = rig();
  key("KeyA");
  wait(9);
  key("ArrowRight", true);
  const g = desk.state().going;
  // a blend of two that have a beat swaps their basses
  assert.deepEqual([g?.to, g?.style, g?.bars], [1, "bass", 8]);
  near(g?.seconds as number, 16); // eight bars at 120
  near(g?.startsIn as number, 1, 0.01); // a bar is two seconds: the next begins at ten
  assert.ok(decks[1].state().playing, "B was started");
  near(decks[1].state().bpm, 120, 1e-6);
  wait(1);
  near(decks[1].state().position, 0, 0.051);
  wait(8);
  near(desk.value("fader"), 0.5, 0.01);
  assert.ok(heard[0]!.gain > 0.7 && heard[1]!.gain > 0.7);
  near(decks[1].off() ?? 1, 0, 0.01);
  wait(8.1);
  assert.equal(desk.state().going, null);
  near(desk.value("fader"), 1);
  assert.ok(!decks[0].state().playing, "A is free for the next one");
  assert.deepEqual(over, [1]);
});

test("desk: a waiting deck joins the one that plays, and both stay heard", () => {
  const { desk, decks, heard, over, key, wait } = rig();
  key("KeyA");
  wait(4.5);
  assert.ok(desk.join(1, { seconds: 2, from: 31 }));
  wait(1.5);
  near(decks[1].state().position, 31, 0.051);
  wait(6);
  near(desk.value("fader"), 0.5);
  assert.ok(decks[0].state().playing && decks[1].state().playing);
  near(heard[0]!.gain, heard[1]!.gain);
  assert.equal(desk.state().going, null);
  assert.deepEqual(over, [], "nobody has left");
  // with nothing playing there is nobody to join: it is heard at once
  const alone = rig();
  alone.desk.join(1);
  near(alone.heard[1]!.gain, 1);
});

test("desk: what makes room lasts while both are heard, and the knobs stay as the hand left them", () => {
  const { desk, heard, key, wait } = rig();
  desk.set("a.low", 0.5);
  const as = AS_IT_IS;
  key("KeyA");
  wait(1);
  desk.fit([as, { ...as, low: -1, mid: -0.25, level: 0.8 }]);
  desk.join(1, { seconds: 1 });
  wait(5);
  assert.deepEqual([heard[0]!.low, heard[1]!.low, heard[1]!.mid], [0.5, -1, -0.25]);
  near(heard[1]!.gain, Math.SQRT1_2 * 0.8);
  // slid to one side by hand, the one that is left is itself again, and back in the middle it is not
  desk.set("fader", 1);
  assert.deepEqual([heard[1]!.low, heard[1]!.mid, heard[1]!.gain], [0, 0, 1]);
  desk.set("fader", 0.5);
  assert.equal(heard[1]!.low, -1);
  // the basses change places half way through going over
  desk.go(1, { style: "bass", bars: 4 });
  wait(3);
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [0.5, -1]);
  wait(2);
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [-0.5, 0]);
  wait(4);
  assert.deepEqual([heard[0]!.low, heard[1]!.low, desk.value("a.low")], [0.5, 0, 0.5]);
});

test("desk: a going-over waits while everything stands still, and goes on from where it was", () => {
  const { desk, decks, key, wait } = rig();
  key("KeyA");
  wait(1);
  desk.go(1, { style: "fade", seconds: 8 });
  wait(2);
  const was = desk.state();
  const on = decks.filter((d) => d.state().playing);
  desk.hold();
  on.forEach((d) => d.pause());
  wait(30);
  const still = desk.state();
  assert.equal(still.going?.style, "fade", "it is still going over");
  near(still.values.fader, was.values.fader);
  near(still.going!.progress, was.going!.progress);
  // nobody has to say that it goes on: a record that plays again is enough
  on.forEach((d) => d.play());
  wait(2);
  near(desk.state().going!.progress, was.going!.progress + 0.25, 0.03);
  wait(8);
  assert.equal(desk.state().going, null);
  assert.equal(desk.state().values.fader, 1);
});

test("desk: the bass changes places, and how long going over takes can be said in seconds", () => {
  const { desk, decks, heard, key, wait } = rig();
  const as = AS_IT_IS;
  key("KeyA");
  wait(1);
  assert.equal(desk.swapBass(), null, "nobody to give it to");
  desk.fit([as, { ...as, low: -1 }]);
  desk.join(1, { seconds: 1 });
  wait(5);
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [0, -1]);
  desk.set("a.low", 0.5);
  assert.equal(desk.swapBass(), 1);
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [-1, 0], "all of it, wherever the knob stands");
  desk.set("a.low", -1);
  assert.equal(desk.swapBass(), 0);
  assert.deepEqual([heard[0]!.low, heard[1]!.low], [0, -1]);
  desk.go(1, { style: "fade", seconds: 6 });
  wait(3);
  near(desk.value("fader"), 0.75, 0.01);
  wait(3.1);
  assert.ok(!decks[0].state().playing);
  // a new record on the deck is moved by nothing
  desk.set("b.swirl", 0.6);
  assert.equal(heard[1]!.swirl, 0.6);
  desk.loaded(1, "another");
  assert.equal(heard[1]!.swirl, 0);
});

test("desk: the drums in a recording and the rest of it go with a tap, or for as long as they are held", () => {
  const { desk, parts, key, wait } = rig();
  const [down, up] = [true, false].map((d) => keyMove("Digit5", d, false)!);
  key("Digit5"); // a tap
  assert.deepEqual(parts, [
    { drums: 0, music: 1 },
    { drums: 1, music: 1 },
  ]);
  key("Digit5");
  assert.equal(parts[0]!.drums, 1);
  // a page that hears late of a tap does not take it for a hold
  for (const [control, is] of [
    ["a.cutMusic", () => parts[0]!.music],
    ["b.pad5", () => desk.pads.on(1).radio],
  ] as const) {
    const was = is();
    desk.move({ control, shift: false, down: true, ago: 0.02 });
    wait(0.8);
    desk.move({ control, shift: false, down: false, ago: 0.7 });
    assert.notEqual(is(), was, control);
    desk.move({ control, shift: false, down: true });
    desk.move({ control, shift: false, down: false });
    assert.equal(is(), was, control);
  }
  desk.set("a.drums", 0.4);
  desk.move(down!);
  wait(1);
  assert.equal(parts[0]!.drums, 0);
  desk.move(up!);
  assert.equal(parts[0]!.drums, 0.4, "as loud as before");
  // held where it is out, it is heard for as long
  key("KeyT");
  assert.equal(parts[0]!.music, 0);
  const [on, off] = [true, false].map((d) => keyMove("KeyT", d, false)!);
  desk.move(on!);
  wait(1);
  assert.equal(parts[0]!.music, 1);
  desk.move(off!);
  assert.equal(parts[0]!.music, 0);
  key("Digit6");
  assert.equal(parts[1]!.drums, 0);
  desk.loaded(0, "another");
  assert.deepEqual(parts[0], { drums: 1, music: 1 }, "a new record is all there");
});

test("desk: one leaves its drums behind while two are heard, and they can change places", () => {
  const { desk, parts, key, wait } = rig();
  key("KeyA");
  wait(1);
  assert.equal(desk.swapDrums(), null, "nobody to give them to");
  desk.fit([AS_IT_IS, { ...AS_IT_IS, drums: -1 }]);
  desk.join(1, { seconds: 1 });
  wait(5);
  assert.deepEqual([parts[0]!.drums, parts[1]!.drums], [1, 0]);
  assert.equal(desk.swapDrums(), 1);
  assert.deepEqual([parts[0]!.drums, parts[1]!.drums], [0, 1]);
  assert.equal(desk.swapDrums(), 0);
  // they are there again at a press, and gone at the next
  assert.equal(parts[1]!.drums, 0);
  key("Digit6");
  assert.equal(parts[1]!.drums, 1);
  key("Digit6");
  assert.equal(parts[1]!.drums, 0);
  desk.set("b.drums", 1);
  desk.fit([AS_IT_IS, { ...AS_IT_IS, drums: -1 }]);
  // slid over by hand it has them again once it is all but alone
  desk.set("fader", 0.75);
  assert.equal(parts[1]!.drums, 0);
  desk.set("fader", 1);
  assert.deepEqual(parts, [
    { drums: 1, music: 1 },
    { drums: 1, music: 1 },
  ]);
  desk.set("fader", 0.5);
  // on the way over the drums change hands half way, in one stroke
  for (const style of ["fade", "bass"] as const) {
    desk.fit([AS_IT_IS, { ...AS_IT_IS, drums: -1 }]);
    desk.set("fader", 0.2);
    desk.go(1, { style, seconds: 4 });
    wait(1.9);
    assert.deepEqual([desk.apart(0).drums, desk.apart(1).drums], [1, 0], style);
    wait(0.3);
    assert.deepEqual([desk.apart(0).drums, desk.apart(1).drums], [0, 1], style);
    desk.set("fader", 0.6);
    assert.deepEqual(
      [desk.apart(0).drums, desk.apart(1).drums],
      [0, 1],
      "also when a hand goes on",
    );
  }
  desk.go(1, { style: "fade", seconds: 2 });
  wait(4);
  assert.deepEqual([desk.value("fader"), parts[1]!.drums], [1, 1]);
});

test("desk: two that would be noise at once are heard one after the other", () => {
  for (const style of ["blend", "fade", "filter", "echo"] as const) {
    const { desk, decks, heard, key, wait } = rig();
    key("KeyA");
    wait(1);
    desk.go(1, { style, seconds: 6, from: 20, apart: true });
    const both: number[] = [];
    let first: number | null = null;
    for (let i = 0; i < 200; i++) {
      wait(0.05);
      const [a, b] = [heard[0]!.gain, heard[1]!.gain];
      if (decks[1].state().playing && decks[1].state().position > 20.05 && b > 0.5)
        first ??= decks[1].state().position;
      both.push(Math.min(a, decks[1].state().position > 20.01 ? b : 0));
    }
    assert.ok(Math.max(...both) < 0.05, `${style}: ${Math.max(...both)}`);
    assert.ok(first !== null && first < 20.2, `${style}: its first moment is heard, ${first}`);
    assert.deepEqual([decks[0].state().playing, heard[1]!.gain > 0.9], [false, true], style);
  }
});

test("desk: a drop comes on the bar; a hand on the fader takes a going-over back", () => {
  const { desk, key, wait } = rig();
  key("KeyA");
  wait(1);
  desk.go(1, { style: "fade" });
  wait(4);
  assert.ok(desk.value("fader") > 0.05);
  desk.set("fader", 0.2);
  assert.equal(desk.state().going, null);
  wait(0.3); // 5.3 seconds in: the next bar begins at six
  desk.go(1, { style: "cut" });
  wait(0.5);
  near(desk.value("fader"), 0.2);
  wait(0.3);
  near(desk.value("fader"), 1);
  assert.equal(desk.state().going, null);
});

test("desk: a record thrown back stops at once, and the new one drops on the bar", () => {
  const { desk, decks, spun, over, key, wait } = rig();
  key("KeyA");
  wait(4.4);
  key("KeyL"); // B plays along
  desk.go(1, { style: "spin" });
  assert.equal(spun.length, 1);
  assert.equal(spun[0]![0], 0);
  assert.ok(spun[0]![1] >= 0.9 && spun[0]![1] < 2.9);
  assert.ok(!decks[0].state().playing);
  wait(3);
  near(desk.value("fader"), 1);
  assert.deepEqual(over, [1]);
});

test("desk: a build-up gets thinner and shorter, holds its breath for a beat, and drops on the bar", () => {
  const { desk, decks, heard, rose, key, wait, now } = rig();
  key("KeyA");
  wait(3);
  const at = desk.build(0);
  // four bars of two seconds from the next one that is not nearly over: 3 → 12, not 10
  near(at, 12, 1e-6);
  near(rose[0]!.every, 0.5);
  wait(4.5);
  const half = heard[0]!.tone;
  assert.ok(half > 0.1 && half < 0.5, `half way it is ${half}`);
  assert.equal(decks[0].state().loop, null);
  assert.equal(desk.state().building?.deck, 0);
  wait(1); // the last eight beats go round
  assert.equal(decks[0].state().loop?.beats, 1);
  wait(2);
  assert.equal(decks[0].state().loop?.beats, 0.5);
  wait(0.7);
  assert.ok(heard[0]!.gain > 0.9);
  wait(0.4); // the last beat before the drop
  near(heard[0]!.gain, 0);
  wait(12 - now());
  assert.equal(desk.state().building, null);
  assert.deepEqual([heard[0]!.gain, heard[0]!.tone, heard[0]!.echo], [1, 0, 0]);
  assert.equal(decks[0].state().loop, null);
  // and the record is where it would have been anyway
  wait(0.5);
  near(decks[0].state().position, 12.5, 0.06);
  assert.equal(rose.length, 1);

  // stopped in the middle, or called off, nothing of it stays
  desk.build(0, { bars: 2 });
  wait(2);
  assert.equal(desk.build(0, { bars: 0 }), 0);
  assert.equal(rose.at(-1), null);
  near(heard[0]!.tone, 0);
  desk.build(0, { bars: 2 });
  wait(2);
  key("KeyA");
  wait(0.1);
  assert.equal(desk.state().building, null);
  near(heard[0]!.tone, 0);
});

test("desk: a record builds up while the other one joins it, and not while it goes over", () => {
  const { desk, rose, key, wait } = rig();
  key("KeyA");
  wait(1);
  desk.join(1, { seconds: 30 });
  wait(3);
  assert.ok(desk.build(0) > 0);
  assert.equal(rose.length, 1);
  assert.equal(desk.build(0, { bars: 0 }), 0);
  desk.go(1, { style: "fade", seconds: 20 });
  wait(1);
  assert.equal(desk.build(0), 0);
  assert.equal(desk.state().building, null);
});

test("desk: building up as the way over drops the other record, and one that floats is cut in the time of what comes", () => {
  const { desk, decks, heard, over, rose, key, wait, now } = rig();
  key("KeyA");
  wait(4.1);
  assert.ok(desk.go(1, { style: "rise", from: 30 }));
  const at = rose[0]!.at;
  near(at, 12);
  wait(at - 0.3 - now());
  assert.deepEqual([heard[0]!.gain, heard[1]!.gain], [0, 0]);
  assert.deepEqual(over, []);
  wait(0.35);
  near(heard[1]!.gain, 1);
  near(heard[0]!.tone, 0);
  assert.ok(!decks[0].state().playing);
  near(decks[1].state().position, 30, 0.11);
  assert.deepEqual(over, [1]);

  const slow = rig(true);
  slow.key("KeyA");
  slow.wait(1);
  slow.desk.go(1, { style: "rise" });
  near(slow.rose[0]!.every, 60 / 124, 1e-6);
  slow.wait(4.6);
  assert.equal(slow.decks[0].state().loop, null);
  near(slow.heard[0]!.chop, 60 / 124 / 2, 1e-6);
  slow.wait(3.3);
  assert.equal(slow.heard[0]!.chop, 0);
  near(slow.heard[1]!.gain, 1);
});

test("desk: a pad that is tapped stays, one that is held goes with the hand", () => {
  const { desk, decks, heard, wait } = rig();
  const pad = (n: number, down: boolean) =>
    desk.move({ control: `a.pad${n}` as "a.pad1", shift: false, down });
  desk.set("a.echo", 0.1);
  pad(1, true);
  wait(1);
  assert.ok(heard[0]!.echo > 0.6);
  pad(1, false);
  near(heard[0]!.echo, 0.1);
  pad(2, true);
  wait(0.1);
  pad(2, false);
  wait(5);
  assert.ok(heard[0]!.drive > 0.5 && desk.pads.stays(0, "distort"));
  pad(2, true);
  wait(0.1);
  pad(2, false);
  near(heard[0]!.drive, 0);
  // the hand says how much, and the pad remembers it
  desk.pads.set(0, "distort", 1);
  near(heard[0]!.drive, 0.95);
  desk.pads.set(0, "distort", 0);
  pad(2, true);
  near(heard[0]!.drive, 0.95);
  pad(2, false);
  // chopped in time with the beat, half a beat at a time
  desk.move({ control: "a.play", shift: false, down: true });
  desk.pads.set(0, "chop", 0.5);
  near(heard[0]!.chop, 0.25);
  // pulled down like a record under a hand, and up again
  desk.pads.set(0, "slow", 1);
  wait(1);
  near(decks[0].state().bpm, 84, 0.01);
  desk.pads.clear(0);
  assert.equal(heard[0]!.chop, 0);
  wait(1);
  near(decks[0].state().bpm, 120, 0.01);
  assert.ok(Object.values(desk.pads.on(0)).every((v) => v === 0));
});

test("desk: a new record begins at its own speed, and is slowed down like the one before", () => {
  const { desk, decks, wait } = rig();
  desk.pads.set(0, "slow", 1);
  wait(1);
  near(decks[0].state().bpm, 84, 0.01);
  decks[0].loaded(300, evenGrid(120, 300));
  desk.loaded(0, "satie-gymnopedie-1");
  desk.tick();
  near(decks[0].state().bpm, 120, 0.01);
  decks[0].loaded(300, evenGrid(120, 300));
  desk.loaded(0, "satie-gymnopedie-3");
  desk.pads.set(0, "slow", 1);
  wait(1);
  near(decks[0].state().bpm, 84, 0.01);
});

test("desk: what is done is written down while it records", () => {
  const { desk, asked, key, wait } = rig();
  desk.record(true);
  desk.loaded(0, "satie-gymnopedie-1");
  wait(1);
  key("KeyA");
  wait(2);
  desk.set("a.high", -1);
  desk.record(false);
  const log = desk.log();
  assert.deepEqual(log[0], { t: 0, control: "record", value: 1 });
  assert.deepEqual(log[1], { t: 0, deck: 0, load: "satie-gymnopedie-1" });
  const said = log.slice(2).map((e) => ({ ...e, t: Math.round(e.t * 100) / 100 }));
  assert.deepEqual(said[0], { t: 1, control: "a.play", value: 1 });
  assert.deepEqual(said[1], { t: 3, control: "a.high", value: -1 });
  assert.deepEqual(asked, ["record:true", "record:false"]);
});

test("desk: stems change hands, the drums on the bar and the music half way", () => {
  const { desk, parts, over, key, wait } = rig();
  key("KeyA");
  wait(4.4);
  assert.ok(desk.go(1, { style: "stems", bars: 4 }));
  wait(desk.state().going!.startsIn + 1);
  // the old one's music over the new one's drums
  assert.deepEqual(parts, [
    { drums: 0, music: 1 },
    { drums: 1, music: 0 },
  ]);
  near(desk.value("fader"), 0.5);
  wait(4);
  assert.equal(parts[1]!.music, 1);
  assert.equal(parts[0]!.drums, 0);
  assert.ok(desk.value("fader") > 0.5);
  wait(4);
  near(desk.value("fader"), 1);
  assert.deepEqual(over, [1]);
  assert.deepEqual(parts[1], { drums: 1, music: 1 });
});

test("desk: a chase takes the two beat for beat, and ends on the new one", () => {
  const { desk, over, key, wait } = rig();
  key("KeyA");
  wait(4.4);
  assert.ok(desk.go(1, { style: "chase", bars: 2 }));
  wait(desk.state().going!.startsIn + 0.25);
  const heardOn: number[] = [];
  for (let k = 0; k < 8; k++) {
    heardOn.push(desk.value("fader"));
    wait(0.5);
  }
  assert.deepEqual(heardOn, [0, 1, 0, 1, 1, 0, 1, 1]);
  near(desk.value("fader"), 1);
  assert.deepEqual(over, [1]);
});

test("desk: a record that is braked runs down and goes quiet, and the new one begins after it", () => {
  const { desk, decks, heard, over, key, wait } = rig();
  key("KeyA");
  wait(4.4);
  assert.ok(desk.go(1, { style: "brake" }));
  const left = desk.state().going!.startsIn;
  assert.ok(left >= 2 && left < 4.1, `${left} s`);
  wait(left - 1.5);
  const full = heard[0]!.gain;
  wait(1.35);
  assert.ok(heard[0]!.gain < 0.3 * full, "all but gone a moment before");
  assert.deepEqual(over, []);
  wait(0.4);
  assert.deepEqual(over, [1]);
  assert.ok(!decks[0].state().playing);
  near(desk.value("fader"), 1);
});
