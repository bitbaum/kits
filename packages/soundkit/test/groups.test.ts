import test from "node:test";
import assert from "node:assert/strict";
import { hear, seeded } from "@bitbaum/soundkit";

const RATE = 11025;

/**
 * Broken chords by somebody who plays: `figure` notes to a beat, a new harmony
 * and a bass note every `bar` beats. The time wanders, and the first note of
 * every figure is a little stronger, as fingers do it.
 */
function broken(bpm: number, figure: number, bar: number, seconds: number, down = 0.2) {
  const d = new Float32Array(seconds * RATE);
  const tone = (at: number, midi: number, loud: number, len: number) => {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const from = Math.floor(at * RATE);
    for (let i = 0; i < len * RATE && from + i < d.length; i++) {
      const turn = (2 * Math.PI * hz * i) / RATE;
      const v = Math.sin(turn) + 0.4 * Math.sin(2 * turn) + 0.2 * Math.sin(3 * turn);
      d[from + i] = (d[from + i] as number) + v * loud * Math.exp((-5 * i) / (len * RATE));
    }
  };
  const chords = [
    [56, 61, 64, 68],
    [57, 61, 64, 69],
    [57, 62, 66, 69],
    [56, 60, 66, 68],
  ];
  const beats: number[] = [];
  let t = 0.4;
  let pace = 1;
  for (let i = 0; t < seconds - 2; i++) {
    beats.push(t);
    const chord = chords[Math.floor(i / bar) % 4] as number[];
    pace += 0.05 * (seeded(i * 7 + 3) - 0.5) - 0.04 * (pace - 1);
    const beat = (60 / bpm) * pace;
    tone(t, (chord[0] as number) - (i % bar ? 12 : 19), i % bar ? down / 2 : down, beat);
    for (let k = 0; k < figure; k++)
      tone(t + (k * beat) / figure, chord[k % chord.length] as number, k ? 0.07 : 0.12, 0.4);
    t += beat;
  }
  return { d, beats };
}
/** How many of the first are met by one of the second. */
const met = (a: readonly number[], b: readonly number[], within = 0.06) =>
  a.filter((x) => b.some((y) => Math.abs(x - y) < within)).length / a.length;

const times = (h: number, bpm: number) => [0.5, 1, 2].find((k) => Math.abs(h / bpm / k - 1) < 0.07);

test("triplets: the beat they are counted in, not every second note of them", () => {
  for (const bpm of [54, 62]) {
    const { d, beats } = broken(bpm, 3, 4, 80);
    const h = hear([d], RATE);
    assert.equal(times(h.bpm, bpm), 1, `${bpm}: ${h.bpm}`);
    assert.ok(met(h.beats, beats) > 0.9, `${met(h.beats, beats)}`);
  }
});

test("figures of four: not every third note of them", () => {
  for (const bpm of [56, 72]) {
    const { d, beats } = broken(bpm, 4, 4, 80);
    const h = hear([d], RATE);
    const k = times(h.bpm, bpm);
    assert.ok(k, `${bpm}: ${h.bpm}`);
    // where it is counted twice as fast, every written beat is one of those that were heard
    const all = k > 1 ? met(beats, h.beats) : met(h.beats, beats);
    assert.ok(all > 0.9, `${bpm}: ${all}`);
  }
});

test("three beats to a bar are found by what comes round again", () => {
  const { d } = broken(104, 2, 3, 80);
  assert.equal(hear([d], RATE).metre, 3);
  assert.equal(hear([broken(104, 2, 4, 80).d], RATE).metre, 4);
  assert.equal(hear([d], RATE, { metre: 4 }).metre, 4, "what is told is believed");
});
