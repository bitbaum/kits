import { test } from "node:test";
import assert from "node:assert/strict";
import {
  hear,
  measure,
  packRim,
  scaleOf,
  seeded,
  soundDistance,
  soundOf,
  unpackRim,
  type Measured,
  type Track,
} from "@bitbaum/soundkit";

/**
 * Sixteen seconds of a chord that is struck `lively` times a second and goes on
 * sounding, as bright as `high` partials, louder and softer by `swell` dB.
 */
function piece(o: { lively?: number; high?: number; swell?: number; root?: number }, rate = 22050) {
  const { lively = 2, high = 3, swell = 0, root = 57 } = o;
  const n = 16 * rate;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const since = t % (1 / lively);
    let v = 0;
    for (const step of [0, 4, 7])
      for (let k = 1; k <= high; k++)
        v += Math.sin(2 * Math.PI * k * 440 * 2 ** ((root + step - 69) / 12) * t) / k;
    out[i] =
      0.08 *
      v *
      (0.6 + 0.4 * Math.exp(-12 * since)) *
      10 ** ((swell * Math.sin((2 * Math.PI * t) / 16)) / 20);
  }
  return out;
}
const measured = (x: Float32Array, rate = 22050) => {
  const h = hear([x], rate);
  return { h, m: measure([x], rate, h) };
};
const KINDS = [
  { lively: 1, high: 2, swell: 1 },
  { lively: 2, high: 3, swell: 3 },
  { lively: 2, high: 6, swell: 6 },
  { lively: 4, high: 8, swell: 9 },
  { lively: 6, high: 12, swell: 14 },
];

test("what is livelier, brighter and wider than the rest of a catalogue says so", () => {
  const all = KINDS.map((k) => measured(piece(k)));
  const scale = scaleOf(all.map((x) => x.m));
  const of = (k: Parameters<typeof piece>[0]) => {
    const { h, m } = measured(piece(k));
    return soundOf(h, m, scale);
  };
  const calm = of({ lively: 1, high: 2, swell: 1 });
  const wild = of({ lively: 6, high: 12, swell: 14 });
  assert.deepEqual([calm.motion, calm.bright, calm.range], [0, 0, 0]);
  assert.deepEqual([wild.motion, wild.bright, wild.range], [1, 1, 1]);
  // one that is not of the catalogue stands between them, or at the end where it goes beyond
  const between = of({ lively: 3, high: 5, swell: 5 });
  for (const what of ["motion", "bright", "range"] as const)
    assert.ok(between[what] > 0.1 && between[what] < 0.95, `${what} ${between[what]}`);
  assert.equal(of({ lively: 9, high: 20, swell: 20 }).bright, 1);
  assert.equal(calm.key, "A major");
  const track = (sound: Track["sound"]) => ({ sound }) as Track;
  const near = soundDistance(track(between), track(of({ lively: 3, high: 5, swell: 4 })));
  const far = soundDistance(track(calm), track(wild));
  assert.ok((near as number) < 0.1 && (far as number) > 0.5, `${near} and ${far}`);
});

test("it measures the same at another rate and in two channels", () => {
  const k = { lively: 2, high: 4, swell: 4 };
  const one = measured(piece(k)).m;
  const same = (m: Measured, what: string) => {
    for (const n of ["attacks", "centre", "spread"] as const)
      assert.ok(
        Math.abs(m.beside[n] / one.beside[n] - 1) < 0.04,
        `${what}: ${n} ${m.beside[n]} for ${one.beside[n]}`,
      );
    assert.equal(m.from, one.from);
    assert.ok(Math.abs(m.to - one.to) <= 0.5);
    const off = [...m.wave].filter(
      (c, i) => Math.abs(c.charCodeAt(0) - one.wave.charCodeAt(i)) > 1,
    ).length;
    assert.ok(off < 3, `${what}: ${m.wave} for ${one.wave}`);
  };
  for (const rate of [44100, 48000]) {
    const x = piece(k, rate);
    const h = hear([x, x], rate);
    same(measure([x, x], rate, h), String(rate));
  }
});

test("where it begins and leaves, and in which key", () => {
  const rate = 22050;
  const [a, b] = [piece({ root: 57 }), piece({ root: 60 })];
  const x = new Float32Array(3 * rate + a.length * 6 + 6 * rate);
  // three seconds of nothing, 48 in A, 48 in C, and six of nothing
  [a, a, a, b, b, b].forEach((p, i) => x.set(p, 3 * rate + i * a.length));
  for (let i = 0; i < x.length; i++) x[i] = (x[i] as number) + 1e-4 * (seeded(i % 9973) - 0.5);
  const { h, m } = measured(x);
  assert.equal(m.from, 3);
  assert.equal(m.to, 99);
  assert.equal(m.keyIn, "A major");
  assert.equal(m.keyOut, "C major");
  assert.equal(m.wave.length, 96);
  assert.equal(m.notesIn.indexOf(99), 9);
  assert.equal(measure([x], rate, h, 0.3333).drums, 0.33);
  // a score knows it better; and where nobody can tell, nothing is said
  const scale = scaleOf([m]);
  assert.equal(soundOf(h, m, scale, "F# minor").key, "F# minor");
  assert.ok(!("key" in soundOf(h, m, scale, null)));
});

test("the outline of a recording in one short line", () => {
  // half a minute that swells to 0.8 and ends at once
  const x = Float32Array.from({ length: 22050 * 30 }, (_, i) => {
    const t = i / 22050;
    return t < 24 ? 0.8 * (t / 24) * Math.sin(2 * Math.PI * 220 * t) : 0;
  });
  const rim = packRim(x, 60);
  assert.match(rim, /^\d+ [0-9a-z]{60}$/);
  const { top, steps } = unpackRim(rim);
  assert.ok(Math.abs(top - 0.8) < 0.01, String(top));
  assert.equal(steps[47], 1);
  assert.ok(Math.abs((steps[23] as number) - 0.5) < 0.03);
  assert.deepEqual(steps.slice(48), Array(12).fill(0));
  // what is all but silent is drawn small
  assert.deepEqual(unpackRim(packRim(new Float32Array(9000), 4)), {
    top: 0.05,
    steps: [0, 0, 0, 0],
  });
});

test("what is silent, or over at once, is measured too", () => {
  for (const x of [new Float32Array(22050 * 8), new Float32Array(500)]) {
    const { h, m } = measured(x);
    const s = soundOf(h, m, scaleOf([m]));
    for (const v of [s.motion, s.bright, s.range, s.to, s.enters, s.leaves, ...s.timbre])
      assert.ok(Number.isFinite(v), JSON.stringify(s));
  }
});
