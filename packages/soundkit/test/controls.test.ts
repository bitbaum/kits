import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONTROLS,
  KEYS,
  keyFor,
  keyMove,
  isControl,
  midiMap,
  midiSteps,
  readMidi,
  stepsOf,
  type MidiMessage,
} from "@bitbaum/soundkit";

const note = (n: number, v = 127, ch = 1) => readMidi([0x90 + ch - 1, n, v]) as MidiMessage;
const knob = (n: number, v: number, ch = 1) => readMidi([0xb0 + ch - 1, n, v]) as MidiMessage;
const memory = () => {
  const kept = new Map<string, string>();
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
};

test("controls: one name for each thing on the desk, for both decks", () => {
  assert.equal(CONTROLS["a.play"], "press");
  assert.equal(CONTROLS["b.low"], "balance");
  assert.equal(CONTROLS.fader, "level");
  assert.ok(isControl("b.hot8"));
  assert.ok(!isControl("c.play") && !isControl("toString"));
});

test("controls: MIDI as controllers send it", () => {
  assert.deepEqual(readMidi([0x91, 60, 127]), {
    kind: "note",
    channel: 2,
    number: 60,
    value: 1,
    raw: 127,
  });
  assert.equal(readMidi([0x80, 60, 64])?.value, 0, "let go");
  assert.equal(readMidi([0x90, 60, 0])?.value, 0, "let go, as most pads say it");
  assert.equal(readMidi([0xb0, 7, 127])?.value, 1);
  assert.ok(Math.abs((readMidi([0xe0, 0, 64])?.value ?? 0) - 0.5) < 0.001);
  assert.equal(readMidi([0xf8]), null, "the clock is nobody's hand");
  assert.equal(midiSteps(65, "around64"), 1);
  assert.equal(midiSteps(127, "around0"), -1);
  assert.equal(stepsOf([65, 65, 63]), "around64");
  assert.equal(stepsOf([1, 127, 1]), "around0");
  assert.equal(stepsOf([10, 14, 19, 30]), null, "a fader");
});

test("controls: a controller is learned by touching it, and remembered", () => {
  const kept = memory();
  const m = midiMap(kept);
  assert.equal(m.take(note(36)), null, "nothing learned yet");
  m.learn("a.play");
  assert.equal(m.take(note(36)), null, "the touch that teaches does not play");
  assert.equal(m.learning(), null);
  assert.deepEqual(m.take(note(36)), { control: "a.play", shift: false, down: true });
  assert.deepEqual(m.take(note(36, 0)), { control: "a.play", shift: false, down: false });
  // a pad learned anew moves only the new thing
  m.learn("a.play");
  m.take(note(40));
  assert.equal(m.take(note(36)), null);
  assert.deepEqual(Object.keys(midiMap(kept).bindings()), ["note:1:40"], "kept on the device");
});

test("controls: a fader, an equaliser and an endless wheel are told apart", () => {
  const m = midiMap(null);
  m.learn("fader");
  for (const v of [10, 14, 19, 30]) m.take(knob(7, v));
  assert.deepEqual(m.take(knob(7, 127)), { control: "fader", shift: false, value: 1 });
  m.learn("b.low");
  for (const v of [60, 62, 64, 66]) m.take(knob(8, v));
  assert.equal((m.take(knob(8, 0)) as { value: number }).value, -1);
  m.learn("a.wheel");
  for (const v of [65, 65, 63]) m.take(knob(9, v));
  assert.deepEqual(m.take(knob(9, 62)), { control: "a.wheel", shift: false, steps: -2 });
});

test("controls: a fader that stands elsewhere does not make the screen's leap", () => {
  const m = midiMap(null);
  m.learn("fader");
  for (const v of [0, 1, 2, 3]) m.take(knob(7, v));
  m.placed("fader", 0.8); // moved with the mouse meanwhile
  assert.equal(m.take(knob(7, 20)), null, "not there yet");
  assert.equal(m.take(knob(7, 90)), null, "still below");
  assert.ok(m.take(knob(7, 110)), "passed it: caught");
  assert.ok(m.take(knob(7, 30)), "and from now on it follows");
});

test("controls: with shift held, a pad may do something else", () => {
  const m = midiMap(null);
  m.learn("shift");
  m.take(note(1));
  m.learn("a.hot1");
  m.take(note(36));
  m.learn("a.loop", true);
  m.take(note(36));
  assert.equal((m.take(note(36)) as { control: string }).control, "a.hot1");
  m.take(note(1));
  assert.equal((m.take(note(36)) as { control: string }).control, "a.loop");
  m.take(note(1, 0));
  assert.equal((m.take(note(36)) as { control: string }).control, "a.hot1");
});

test("controls: two hands on a laptop, deck A left and deck B right, in mirrored shapes", () => {
  assert.deepEqual(keyMove("Digit1", true, false), { control: "a.pad1", shift: false, down: true });
  assert.deepEqual(keyMove("KeyP", false, false), { control: "b.pad8", shift: false, down: false });
  assert.equal(keyMove("KeyA", true, false)?.control, "a.play");
  assert.equal(keyMove("KeyL", true, false)?.control, "b.play");
  // shift chooses another control, and says no more than that
  assert.deepEqual(keyMove("Digit2", true, true), { control: "a.hot2", shift: false, down: true });
  assert.deepEqual(keyMove("KeyD", true, true), { control: "a.back", shift: true, down: true });
  assert.equal(keyMove("ArrowRight", true, false)?.control, "stepB");
  assert.equal(keyMove("ArrowRight", true, true)?.control, "toB");
  assert.equal(keyMove("F5", true, false), null);
  assert.equal(keyFor("a.loop"), "Z");
  assert.equal(keyFor("stepA"), "←");
  assert.equal(keyFor("b.slower"), ",");
  // every key does something that exists, and no control has two keys
  const seen = new Set<string>();
  for (const k of Object.values(KEYS)) {
    assert.ok(isControl(k.plain));
    assert.ok(!seen.has(k.plain), k.plain);
    seen.add(k.plain);
  }
  assert.equal(Object.keys(KEYS).length, 40);
  assert.deepEqual([keyFor("a.cutDrums"), keyFor("b.cutMusic")], ["5", "Y"]);
  assert.equal(keyFor("buildUp"), "B");
});
