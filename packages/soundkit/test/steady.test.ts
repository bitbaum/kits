import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDeck,
  evenGrid,
  soundBreaks,
  soundCount,
  type StretchOrder,
} from "@bitbaum/soundkit";
import { RecordPlayer } from "@bitbaum/soundkit/record";

test("sound that breaks is told from sound that is whole", () => {
  const at = (played: number, lost: number, breaks: number) => ({ played, lost, breaks });
  assert.equal(soundBreaks(at(10, 0, 0), at(11, 0.5, 20)), null, "too little heard to say");
  assert.equal(soundBreaks(at(10, 0, 0), at(14, 0, 0)), false);
  assert.equal(
    soundBreaks(at(10, 0.4, 3), at(14, 0.411, 4)),
    false,
    "one break at a start is nothing",
  );
  assert.equal(soundBreaks(at(10, 0, 0), at(14, 0.4, 38)), true, "a tenth of it missing");
  // what was measured on a laptop with forty things to do: two records in step, 112 breaks in 15 seconds
  assert.equal(soundBreaks(at(20, 0.1, 9), at(35, 1.295, 121)), true);
});

test("what a browser counts is read under either of its names, and nothing where it does not count", () => {
  assert.equal(soundCount({}), null);
  assert.equal(soundCount(null), null);
  const old = { totalFramesDuration: 12, fallbackFramesDuration: 0.5, fallbackFramesEvents: 7 };
  assert.deepEqual(soundCount({ playbackStats: old }), { played: 12, lost: 0.5, breaks: 7 });
  const later = { totalDuration: 3, underrunDuration: 0, underrunEvents: 0 };
  assert.deepEqual(soundCount({ playbackStats: later }), { played: 3, lost: 0, breaks: 0 });
});

test("a record that is to give only its drums never comes in whole where they are not taken out yet", () => {
  const rate = 48000;
  const size = 4096;
  const p = new RecordPlayer(rate);
  p.tell({ layOut: 3 * size, size }, 0);
  for (let k = 0; k < 3; k++) {
    const full = new Float32Array(size).fill(0.5);
    p.tell({ part: k, channels: [full, full.slice()] }, 0);
  }
  // the drums of the first part are here, a quarter as loud as everything; those of the second are not
  const drums = new Int16Array(size).fill(0.125 * 16384);
  p.tell({ drums: 0, channels: [drums, drums.slice()] }, 0);
  p.tell({ loud: { drums: 1, music: 0 } }, 0);
  p.tell({ schedule: { output: 0, active: true, input: 0, rate: 1, semitones: 0 } }, 0);
  const out = new Float32Array(2 * size);
  const L = new Float32Array(128);
  const R = new Float32Array(128);
  for (let s = 0; s < out.length; s += 128) {
    L.fill(0);
    R.fill(0);
    p.play(s, L, R);
    out.set(L, s);
  }
  const loudest = (from: number, to: number) =>
    out.slice(from, to).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(Math.abs(loudest(2048, 4000) - 0.125) < 0.01, "only the drums where they are known");
  assert.ok(
    loudest(size + 256, 2 * size) < 0.01,
    `silent where they are not, and not the whole record: ${loudest(size + 256, 2 * size)}`,
  );
});

test("a deck follows another one only as far as it is let: a record without key lock is not turned into another piece", () => {
  const c = { t: 0 };
  const make = (bpm: number) => {
    const told: StretchOrder[] = [];
    const deck = createDeck({
      stretch: { schedule: (o) => told.push(o) },
      now: () => c.t,
      ahead: 0,
    });
    deck.loaded(200, evenGrid(bpm, 200, 0));
    return { deck, told };
  };
  const lead = make(128);
  const near = make(133);
  const far = make(150);
  lead.deck.play();
  assert.equal(near.deck.sync(lead.deck, true, 0.08), true);
  assert.ok(Math.abs(near.deck.state().rate - 128 / 133) < 1e-6);
  assert.equal(
    far.deck.sync(lead.deck, true, 0.08),
    false,
    "15 in a hundred slower is too much for a real record",
  );
  assert.equal(
    far.deck.sync(lead.deck, true),
    true,
    "and possible where speed and pitch come apart",
  );
  // without key lock that limit is its own, and what was held far from its speed goes back to it
  far.deck.setKeylock(false);
  assert.deepEqual([far.deck.state().synced, far.deck.state().rate], [false, 1]);
  assert.equal(far.deck.sync(lead.deck, true), false);
  // without key lock the pitch goes with the speed, so nothing has to be worked out
  near.deck.setKeylock(false);
  const o = near.told.at(-1) as StretchOrder;
  assert.ok(Math.abs((o.rate as number) / 2 ** ((o.semitones as number) / 12) - 1) < 1e-9);
});
