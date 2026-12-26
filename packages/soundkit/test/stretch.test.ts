// A recording at any speed: nothing is lost where nothing is changed, tones stay in tune, strokes stay strokes.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RecordPlayer, Stretcher, type ReadSound } from "../dist/record.js";

const RATE = 44100;
const PI2 = 2 * Math.PI;
const make = (seconds: number, at: (t: number) => number) =>
  Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => at(i / RATE));
const from =
  (left: Float32Array, right = left): ReadSound =>
  (at, count, L, R) => {
    for (let i = 0; i < count; i++) {
      L[i] = left[at + i] ?? 0;
      R[i] = right[at + i] ?? 0;
    }
  };
/** What it plays for so many seconds, told what to do beforehand. */
function played(read: ReadSound, orders: Parameters<Stretcher["schedule"]>[0][], seconds: number) {
  const s = new Stretcher(RATE, read);
  const L = new Float32Array(Math.round(seconds * RATE));
  const R = new Float32Array(L.length);
  for (const o of orders) s.schedule(o, 0);
  for (let i = 0; i < L.length; i += 128) s.play(i, L.subarray(i, i + 128), R.subarray(i, i + 128));
  return [L, R] as const;
}
/** How strong a tone is in a stretch of a sound. */
const tone = (x: Float32Array, hz: number, a: number, z: number) => {
  let c = 0;
  let s = 0;
  for (let i = a; i < z; i++) {
    const w = 1 - Math.cos((PI2 * (i - a)) / (z - a));
    c += w * (x[i] as number) * Math.cos((PI2 * hz * i) / RATE);
    s += w * (x[i] as number) * Math.sin((PI2 * hz * i) / RATE);
  }
  return (2 * Math.hypot(c, s)) / (z - a);
};
const loudness = (x: Float32Array, a: number, z: number) => {
  const part = x.subarray(Math.round(a), Math.round(z));
  return Math.sqrt(part.reduce((s, v) => s + v * v, 0) / part.length);
};
// a sound that never repeats itself
let seed = 7;
const noise = Float32Array.from({ length: 12 * RATE }, () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 1073741823.5 - 1;
});

describe("at any speed", () => {
  it("is the recording itself, sample for sample, where nobody changed anything", () => {
    const [L, R] = played(
      from(noise, noise.slice().reverse()),
      [{ output: 0.1, active: true, input: 2, rate: 1 }],
      1,
    );
    for (let i = 0.12 * RATE; i < RATE; i += 1) {
      const k = Math.round(i);
      const at = 2 * RATE + k - 0.1 * RATE;
      assert.equal(L[k], noise[at]);
      assert.equal(R[k], noise[noise.length - 1 - at]);
    }
    assert.equal(loudness(L, 0, 0.1 * RATE - 1), 0, "and silent until its moment");
  });

  it("keeps every tone of a chord in tune and as loud as it was, slower and faster", () => {
    const chord = [220, 277.2, 329.6, 440];
    const sound = make(12, (t) =>
      chord.reduce((s, f, k) => s + 0.1 * Math.sin(PI2 * f * t + k), 0),
    );
    for (const rate of [0.85, 0.97, 1.03, 1.2]) {
      const [L] = played(from(sound), [{ output: 0, active: true, input: 1, rate }], 4);
      for (const f of chord) {
        const v = tone(L, f, RATE, 4 * RATE);
        assert.ok(v > 0.097 && v < 0.103, `${f} Hz at ${rate}: ${v}`);
      }
    }
  });

  it("moves the pitch and leaves the speed", () => {
    const sound = make(8, (t) => 0.2 * Math.sin(PI2 * 440 * t));
    const [L] = played(
      from(sound),
      [{ output: 0, active: true, input: 1, rate: 1, semitones: 3 }],
      3,
    );
    assert.ok(tone(L, 440 * 2 ** (3 / 12), RATE, 3 * RATE) > 0.19);
    assert.ok(tone(L, 440, RATE, 3 * RATE) < 0.002);
  });

  it("puts every stroke on its moment, whole", () => {
    const strokes = [0.5, 0.87, 1.31, 1.62, 2.05, 2.5, 2.93];
    const sound = make(5, (t) => {
      const s = strokes.find((k) => t >= k && t < k + 0.004);
      return s === undefined ? 0 : Math.exp((s - t) / 0.0006) * Math.sin(PI2 * 3000 * (t - s));
    });
    for (const rate of [0.9, 1.04]) {
      const [L] = played(from(sound), [{ output: 0, active: true, input: 0, rate }], 3.3);
      for (const s of strokes) {
        const at = Math.round((s / rate) * RATE);
        if (at > 3.2 * RATE) continue;
        let peak = 0;
        let where = 0;
        for (let i = at - 2000; i < at + 2000; i++)
          if (Math.abs(L[i] as number) > peak) {
            peak = Math.abs(L[i] as number);
            where = i;
          }
        assert.ok(
          Math.abs(where - at) < 0.0012 * RATE,
          `${s} s at ${rate}: ${where - at} samples off`,
        );
        assert.ok(peak > 0.5, `${s} s at ${rate}: ${peak}`);
        assert.ok(loudness(L, at - 1500, at - 80) < 0.03, "nothing of it is heard before it");
      }
    }
  });

  it("leaves both channels as they were to each other", () => {
    const left = make(8, (t) => 0.3 * Math.sin(PI2 * 330 * t) + 0.1 * Math.sin(PI2 * 1210 * t));
    const [L, R] = played(
      from(
        left,
        left.map((v) => v * 0.4),
      ),
      [{ output: 0, active: true, input: 0.5, rate: 1.05 }],
      3,
    );
    for (let i = RATE; i < 3 * RATE; i += 101)
      assert.ok(Math.abs((R[i] as number) - 0.4 * (L[i] as number)) < 1e-4);
  });

  it("comes back to the recording itself once it runs as recorded again", () => {
    const [L] = played(
      from(noise),
      [
        { output: 0, active: true, input: 1, rate: 1.05 },
        { output: 1, active: true, input: 2.05, rate: 1 },
      ],
      3,
    );
    // which place it is may differ by a hair: that is looked for, and then every sample is the same
    let best = 0;
    for (let off = -600; off <= 600; off++) {
      let same = 0;
      for (let i = 2.5 * RATE; i < 2.5 * RATE + 64; i++)
        same += L[i] === noise[i + 1.05 * RATE + off] ? 1 : 0;
      if (same > best) best = same;
    }
    assert.equal(best, 64);
  });

  it("goes round without a gap and exactly as long as it was told", () => {
    const sound = make(6, (t) => 0.3 * Math.sin(PI2 * 100 * t) * (1 + Math.floor(t * 4) / 10));
    const [L] = played(
      from(sound),
      [{ output: 0, active: true, input: 1, rate: 1, loopStart: 1, loopEnd: 1.5 }],
      3,
    );
    for (let i = 0.6 * RATE; i < 2.4 * RATE; i++) {
      const k = Math.round(i);
      const at = RATE + (k % (0.5 * RATE));
      if (at - RATE > 0.02 * RATE)
        assert.ok(Math.abs((L[k] as number) - (sound[at] as number)) < 1e-6);
      if (k % 441 === 0) assert.ok(loudness(L, k, k + 441) > 0.2);
    }
  });

  it("takes several orders for later, and only the last one for the same moment", () => {
    const [L] = played(
      from(noise),
      [
        { output: 0.2, active: true, input: 5 },
        { output: 0.5, active: false },
        { output: 0.2, active: true, input: 3 },
        { output: 0.4, active: false },
      ],
      1,
    );
    const k = Math.round(0.3 * RATE);
    assert.equal(L[k], noise[3 * RATE + k - 0.2 * RATE]);
    assert.equal(loudness(L, 0.42 * RATE, RATE), 0);
  });

  it("is where it would have been when an order comes too late", () => {
    const s = new Stretcher(RATE, from(noise));
    const L = new Float32Array(1280);
    s.schedule({ output: 1, active: true, input: 4 }, 2 * RATE);
    s.play(2 * RATE, L, new Float32Array(1280));
    assert.equal(L[1000], noise[5 * RATE + 1000]);
    assert.ok(Math.abs(s.at(3 * RATE) - 6) < 1e-6);
  });
});

describe("a record", () => {
  const SIZE = 4096;
  /** A record with a recording on it, in parts. */
  function record(
    left: Float32Array,
    right = left,
    say?: ConstructorParameters<typeof RecordPlayer>[1],
  ) {
    const r = new RecordPlayer(RATE, say);
    r.tell({ layOut: left.length, size: SIZE }, 0);
    for (let p = 0; p * SIZE < left.length; p++)
      r.tell({ part: p, channels: [left, right].map((c) => c.slice(p * SIZE, (p + 1) * SIZE)) }, 0);
    return r;
  }
  const run = (r: RecordPlayer, a: number, z: number) => {
    const L = new Float32Array(z - a);
    const R = new Float32Array(z - a);
    for (let i = a; i < z; i += 128)
      r.play(i, L.subarray(i - a, i - a + 128), R.subarray(i - a, i - a + 128));
    return [L, R] as const;
  };

  it("plays what is there and is silent where nothing is yet", () => {
    const r = new RecordPlayer(RATE);
    r.tell({ layOut: noise.length, size: SIZE }, 0);
    r.tell({ part: 1, channels: [noise.slice(SIZE, 2 * SIZE)] }, 0);
    r.tell({ schedule: { output: 0, active: true, input: 0 } }, 0);
    const [L, R] = run(r, 0, 3 * SIZE);
    assert.equal(loudness(L, 0, SIZE), 0);
    assert.equal(L[SIZE + 9], noise[SIZE + 9]);
    assert.equal(R[SIZE + 9], noise[SIZE + 9], "one channel is heard on both sides");
    assert.equal(loudness(L, 2 * SIZE, 3 * SIZE), 0);
  });

  it("gives the drums in it and the rest of it a loudness of their own", () => {
    const drums = make(1, (t) => (t % 0.25 < 0.02 ? 0.5 * Math.sin(PI2 * 900 * t) : 0));
    const rest = make(1, (t) => 0.2 * Math.sin(PI2 * 330 * t));
    const r = record(drums.map((v, i) => v + (rest[i] as number)));
    for (let p = 0; p * SIZE < drums.length; p++)
      r.tell(
        {
          drums: p,
          channels: [Int16Array.from(drums.slice(p * SIZE, (p + 1) * SIZE), (v) => v * 16384)],
        },
        0,
      );
    r.tell({ loud: { drums: 0, music: 1 } }, 0);
    r.tell({ schedule: { output: 0, active: true, input: 0 } }, 0);
    const [L] = run(r, 0, RATE - 2000);
    let most = 0;
    for (let i = 0.3 * RATE; i < 0.9 * RATE; i++)
      most = Math.max(
        most,
        Math.abs((L[Math.round(i)] as number) - (rest[Math.round(i)] as number)),
      );
    assert.ok(most < 1e-3, `${most}`);
  });

  it("follows a hand forwards and backwards, and says where it is", () => {
    const said: { at: number; speed: number }[] = [];
    const sound = make(6, (t) => 0.3 * Math.sin(PI2 * 440 * t));
    const r = record(sound, sound, (m) => "hand" in m && said.push(m.hand));
    r.tell({ hand: { hold: 2 } }, 0);
    const [still] = run(r, 0, 8192);
    assert.ok(loudness(still, 4096, 8192) < 1e-3, "one that is held still makes no sound");
    r.tell({ hand: { to: 1 } }, 8192);
    run(r, 8192, 8192 + RATE);
    const last = said[said.length - 1] as { at: number; speed: number };
    assert.ok(Math.abs(last.at - 1) < 0.01, `${last.at}`);
    assert.ok(
      said.some((s) => s.speed < -2),
      "it went backwards",
    );
  });

  it("runs backwards as high as it sounds forwards, and says when it is at its beginning", () => {
    let end = 0;
    const sound = make(6, (t) => 0.3 * Math.sin(PI2 * 440 * t));
    const r = record(sound, sound, (m) => "hand" in m && m.hand.end && end++);
    r.tell({ hand: { run: -1, from: 2, was: -1 } }, 0);
    const [L] = run(r, 0, 128 * 800);
    assert.ok(tone(L, 440, RATE / 4, RATE) > 0.28);
    assert.equal(end, 1);
    assert.ok(loudness(L, 2.2 * RATE, 2.3 * RATE) < 1e-3);
  });

  it("lets the one before fade out when another is laid on it", () => {
    const low = make(3, (t) => 0.5 * Math.sin(PI2 * 60 * t));
    const r = record(low);
    r.tell({ schedule: { output: 0, active: true, input: 0 } }, 0);
    const at = 128 * 100;
    run(r, 0, at);
    r.tell({ schedule: { active: false, input: 0 } }, at);
    r.tell({ layOut: 0, size: 1 }, at);
    const [L] = run(r, at, at + 1280);
    let step = Math.abs((L[0] as number) - (low[at - 1] as number));
    for (let i = 1; i < L.length; i++)
      step = Math.max(step, Math.abs((L[i] as number) - (L[i - 1] as number)));
    assert.ok(step < 0.01, `a crack of ${step}`);
    assert.equal(L[1000], 0);
  });

  it("gives back a piece of itself", () => {
    let got: Float32Array[] = [];
    const r = record(noise, noise, (m) => "ask" in m && (got = m.channels));
    r.tell({ ask: 1, from: SIZE - 100, count: 300 }, 0);
    assert.deepEqual(got[0], noise.slice(SIZE - 100, SIZE + 200));
  });
});
