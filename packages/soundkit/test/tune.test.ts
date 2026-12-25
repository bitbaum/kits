import assert from "node:assert/strict";
import { test } from "node:test";
import { noteSound } from "../dist/played.js";
import { packHeard, tuneOf, unpackHeard, type Heard, type TuneNote } from "../dist/index.js";

const RATE = 44100;
/** Beats at a steady pace, as if a recording had been heard. */
const heardAt = (bpm: number, count: number, root: number, minor: boolean): Heard => ({
  seconds: (count * 60) / bpm,
  bpm,
  steady: 1,
  beats: Array.from({ length: count }, (_, i) => 0.2 + (i * 60) / bpm),
  metre: 4,
  downs: Array.from({ length: Math.ceil(count / 4) }, (_, i) => i * 4),
  chroma: Array.from({ length: count }, () => new Array<number>(12).fill(0)),
  low: new Array<number>(count).fill(0),
  loud: new Array<number>(count).fill(0.5),
  bass: new Array<number>(count).fill(0.3),
  tonal: 1,
  punch: 0.3,
  key: { root, minor },
  phrases: [],
});
/** The notes on a piano, one after the other and at once. */
function onPiano(h: Heard, notes: readonly (TuneNote & { loud: number })[]): Float32Array {
  const out = new Float32Array(Math.ceil((h.seconds + 2) * RATE));
  for (const n of notes) {
    const from = Math.round((0.2 + (n.at * 60) / h.bpm) * RATE);
    const long = Math.round(((n.beats * 60) / h.bpm + 0.15) * RATE);
    const [l] = noteSound("piano", n.note, RATE) as [Float32Array];
    for (let i = 0; i < Math.min(l.length, long) && from + i < out.length; i++)
      (out[from + i] as number) +=
        (l[i] as number) * n.loud * Math.min(1, (long - i) / (0.1 * RATE)) * 0.4;
  }
  return out;
}

// "Ode to Joy": E E F G G F E D C C D E E D D
const ODE = [64, 64, 65, 67, 67, 65, 64, 62, 60, 60, 62, 64, 64, 62, 62];
const LONG = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, 0.5, 2];

test("the tune is read out of a piano that plays a tune over broken chords", () => {
  const h = heardAt(84, 18, 0, false);
  let at = 0;
  const tune = ODE.map((n, i) => {
    const x = { at, beats: LONG[i] as number, note: n + 12, loud: 0.9 };
    at += x.beats;
    return x;
  });
  const left = Array.from({ length: 16 }, (_, b) =>
    (b % 8 < 4 ? [48, 55, 60, 55] : [43, 53, 59, 53]).map((n, i) => ({
      at: b + i / 4,
      beats: 0.25,
      note: n,
      loud: 0.4,
    })),
  ).flat();
  const read = tuneOf([onPiano(h, [...tune, ...left])], RATE, h, { to: 16 });
  assert.deepEqual(
    read.map((n) => n.note - 12),
    ODE,
  );
  const at16 = (l: readonly TuneNote[], x: number) =>
    l.find((n) => n.at <= x + 1e-6 && n.at + n.beats > x + 1e-6)?.note;
  const places = Array.from({ length: 32 }, (_, i) => i / 2 + 0.05);
  const right = places.filter((x) => at16(read, x) === at16(tune, x)).length;
  assert.ok(right >= 24, `${right} of 32 halves of a beat`);
});

test("notes struck again are heard as struck again, a held one is one note", () => {
  const h = heardAt(80, 10, 9, true);
  const tune = [
    { at: 0, beats: 1, note: 72, loud: 0.9 },
    { at: 1, beats: 1, note: 72, loud: 0.9 },
    { at: 2, beats: 4, note: 76, loud: 0.9 },
    { at: 6, beats: 1, note: 74, loud: 0.9 },
    { at: 7, beats: 1, note: 71, loud: 0.9 },
  ];
  const read = tuneOf([onPiano(h, tune)], RATE, h, { to: 8 });
  assert.deepEqual(
    read.map((n) => n.note),
    [72, 72, 76, 74, 71],
  );
  assert.ok((read[2]?.beats ?? 0) >= 3, "the long note is one");
});

test("a tune survives being packed, with rests and very long notes", () => {
  const h = heardAt(90, 64, 0, false);
  const tune: TuneNote[] = [
    { at: 0.5, beats: 0.25, note: 60 },
    { at: 0.75, beats: 1 / 3, note: 98 },
    { at: 12, beats: 9.5, note: 36 },
    { at: 21.5, beats: 1, note: 36 },
    { at: 40, beats: 0.125, note: 71 },
  ];
  const packed = JSON.parse(JSON.stringify(packHeard({ ...h, tune })));
  const back = unpackHeard(packed).tune ?? [];
  assert.equal(back.length, tune.length);
  back.forEach((n, i) => {
    const was = tune[i] as TuneNote;
    assert.equal(n.note, was.note);
    assert.ok(Math.abs(n.at - was.at) < 0.03 && Math.abs(n.beats - was.beats) < 0.05);
  });
  assert.equal(unpackHeard(JSON.parse(JSON.stringify(packHeard(h)))).tune, undefined);
});
