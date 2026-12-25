import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compose,
  projectFrom,
  projectSeconds,
  renderAlong,
  renderProject,
  soundsFor,
  type Part,
} from "@bitbaum/soundkit";

/**
 * A browser's sound engine that makes no sound: every node takes everything, and
 * what is "rendered" is a ramp that says which sample it is, counted from where
 * the stretch began. So a seam can be checked to the sample.
 */
const asked: number[] = [];
let going = 0;
let most = 0;
class PretendBuffer {
  data: Float32Array[];
  length: number;
  sampleRate: number;
  duration: number;
  constructor(o: { numberOfChannels: number; length: number; sampleRate: number }) {
    this.data = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length));
    this.length = o.length;
    this.sampleRate = o.sampleRate;
    this.duration = o.length / o.sampleRate;
  }
  get numberOfChannels() {
    return this.data.length;
  }
  getChannelData(k: number) {
    return this.data[k] as Float32Array;
  }
  copyToChannel(d: Float32Array, k: number, at = 0) {
    (this.data[k] as Float32Array).set(d, at);
  }
}
const anything: unknown = new Proxy(function () {}, {
  get: (_, k) => (k === "then" ? undefined : k === Symbol.toPrimitive ? () => 0 : anything),
  set: () => true,
  apply: () => anything,
});
const STEP = 1e-7;
class PretendContext {
  currentTime = 0;
  destination = anything;
  length: number;
  sampleRate: number;
  constructor(_: number, length: number, sampleRate: number) {
    this.length = length;
    this.sampleRate = sampleRate;
    asked.push(sampleRate);
    return new Proxy(this, {
      get: (me, k) =>
        k in me
          ? (me as unknown as Record<PropertyKey, unknown>)[k]
          : typeof k === "string" && k.startsWith("create")
            ? () => anything
            : undefined,
    });
  }
  createBuffer = (numberOfChannels: number, length: number, sampleRate: number) =>
    new PretendBuffer({ numberOfChannels, length, sampleRate });
  suspend = () => new Promise(() => {});
  startRendering = async () => {
    most = Math.max(most, ++going);
    await new Promise((ok) => setTimeout(ok, 5));
    going--;
    const b = new PretendBuffer({
      numberOfChannels: 2,
      length: this.length,
      sampleRate: this.sampleRate,
    });
    for (const d of b.data) for (let i = 0; i < d.length; i++) d[i] = i * STEP;
    return b;
  };
}
Object.assign(globalThis, { OfflineAudioContext: PretendContext, AudioBuffer: PretendBuffer });

const RATE = 8000;
const p = projectFrom(compose("Dreamlike", { seed: 3, seconds: 150 }), "deep house", "A piece");
const silent = async () => ({
  channels: [new Float32Array(100), new Float32Array(100)],
  rate: RATE,
});

test("every sound of a piece is made once, and said how many there are", async () => {
  const told: string[] = [];
  const p = projectFrom(compose("Tender", { seed: 3, seconds: 90 }), "slow waltz", "A waltz");
  const sounds = await soundsFor(p, silent, (done, of) => told.push(`${done}/${of}`));
  assert.ok(sounds.size > 10, "a note for every key that is pressed");
  assert.equal(told.at(-1), `${sounds.size}/${sounds.size}`);
});

test("a piece is handed over in parts: the first one alone, each beginning where the last one ended", async () => {
  going = most = 0;
  asked.length = 0;
  const parts: Part[] = [];
  const far: number[] = [];
  const all = renderAlong(p, new Map(), {
    sampleRate: RATE,
    first: 20,
    each: 30,
    atOnce: 2,
    level: 0,
  });
  for await (const x of all) {
    // while the first is made only the look at the fullest passage runs beside it
    if (!parts.length) far.push(asked.filter((r) => r === RATE).length);
    parts.push(x);
  }
  assert.equal(far[0], 1);
  assert.ok(most <= 2 + 1, `${most} at once`);
  assert.ok(parts.length > 3);
  const seconds = Math.ceil((projectSeconds(p) + 4) * RATE) / RATE;
  let at = 0;
  for (const x of parts) {
    assert.equal(Math.round(x.from * RATE), at);
    assert.equal(x.seconds, seconds);
    assert.equal(x.channels[0].length, x.channels[1].length);
    at += x.channels[0].length;
  }
  assert.equal(at, Math.round(seconds * RATE));
  assert.ok(
    Math.abs((parts[0] as Part).channels[0].length / RATE - 20) < 5,
    "about as long as asked",
  );
  // the ramp rises by the same step everywhere but where two stretches meet: there one fades into the other
  for (const [n, x] of parts.entries()) {
    const d = x.channels[0];
    const step = ((d[9000] as number) - (d[4000] as number)) / 5000;
    assert.ok(step > 0);
    if (n) {
      const was = (parts[n - 1] as Part).channels[0];
      const first = d[0] as number;
      assert.ok(Math.abs(first - (was.at(-1) as number) - step) < step * 0.6, `part ${n} goes on`);
      const end = (d[4000] as number) - 3488 * step; // where the new stretch is at the end of the seam
      assert.ok(
        Math.abs((d[512] as number) - end) < step * 2,
        `part ${n} is itself after the seam`,
      );
    }
  }
});

test("a whole file is as long as the piece and its rooms", async () => {
  const b = await renderProject(p, new Map(), { sampleRate: RATE, atOnce: 3, level: null });
  assert.equal(b.length, Math.ceil((projectSeconds(p) + 4) * RATE));
  const d = b.getChannelData(0);
  assert.ok((d.at(-1) as number) > 0);
});
