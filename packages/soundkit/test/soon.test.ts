import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearKey,
  compose,
  createStudio,
  keyOfTrack,
  keysOf,
  makeSound,
  projectFrom,
  seeded,
  soundsInTime,
  takesFrom,
  type Project,
  type Recipe,
  type Samples,
} from "@bitbaum/soundkit";

/** What makes that a press is answered at once: less of a recording, and first what is heard first. And the key of a piece. */

const RATE = 11025;
/** Half a minute that is nowhere the same: two gliding tones and clicks. */
const recording: Samples = {
  rate: RATE,
  channels: [0, 1].map((side) =>
    Float32Array.from({ length: 30 * RATE }, (_, i) => {
      const t = i / RATE;
      const click = Math.exp(-40 * (t % 0.5)) * (seeded(i) - 0.5);
      return 0.3 * Math.sin((220 + 9 * t) * t * (side ? 6.2 : 6.4)) + 0.4 * click;
    }),
  ),
};
const from = { name: "it", source: "it" } as const;
const recipes: Recipe[] = [
  {
    ...from,
    semitones: 0,
    make: "loop",
    per: 1,
    marks: Array.from({ length: 9 }, (_, i) => 12 + i * 0.51),
  },
  { ...from, semitones: 3, make: "loop", per: 2, marks: [20.1, 21.2, 22.2, 23.3] },
  { ...from, semitones: -2, make: "cloud", from: 9.5, to: 11, beats: 16, seed: 4 },
  { ...from, semitones: 0, make: "take", from: 7.25, seconds: 3 },
];

test("a sound takes one stretch of its recording, and is made from that as from all of it", () => {
  for (const r of recipes) {
    const [a, z] = takesFrom(r) as [number, number];
    assert.ok(a >= 0 && z - a < 7, `${r.make}: ${a} to ${z}`);
    const [i, k] = [Math.floor(a * RATE), Math.ceil(z * RATE)];
    const part = {
      rate: RATE,
      channels: recording.channels.map((c) => c.slice(i, k)),
      from: i / RATE,
    };
    const [whole, some] = [makeSound(r, 100, recording, RATE), makeSound(r, 100, part, RATE)];
    assert.equal(some.rate, whole.rate);
    whole.channels.forEach((c, n) => {
      const d = some.channels[n] as Float32Array;
      assert.equal(d.length, c.length);
      let off = 0;
      let all = 0;
      c.forEach((v, j) => {
        off += (v - (d[j] as number)) ** 2;
        all += v * v;
      });
      assert.ok(all > 1 && off < 1e-3 * all, `${r.make}: ${off} of ${all}`);
    });
  }
  assert.equal(
    takesFrom({ ...from, semitones: 0, make: "noise", kind: "rain", seconds: 4, seed: 1 }),
    null,
  );
});

/** A piece with a held sound under it from its first beat, and one that comes in at the 60th. */
const under = (piece: Project): Project => ({
  ...piece,
  sounds: {
    ...piece.sounds,
    pad: recipes[2] as Recipe,
    late: { ...(recipes[1] as Recipe), name: "late" },
  },
  tracks: piece.tracks.map((t, i) =>
    i
      ? t
      : {
          ...t,
          clips: [
            ...t.clips,
            {
              id: "a",
              kind: "sound",
              sound: "pad",
              at: 0,
              beats: 40,
              from: 0,
              gain: 1,
              in: 0,
              out: 0,
            },
            {
              id: "b",
              kind: "sound",
              sound: "late",
              at: 60,
              beats: 8,
              from: 0,
              gain: 1,
              in: 0,
              out: 0,
            },
          ],
        },
  ),
});
const written = (style: string) =>
  under(projectFrom(compose("Tender", { seed: 3, seconds: 90 }), style, "A piece"));
/** Somebody plays its piano: every note of it is a sound to be made. */
const held = written("slow waltz");

test("the sounds of a piece stand in the order in which they are heard, from wherever it is heard", () => {
  const { list, first } = soundsInTime(held);
  const notes = list.filter(([, r]) => r.make === "note").map(([id]) => id);
  assert.deepEqual(
    new Set(list.map(([id]) => id)),
    new Set([...Object.keys(held.sounds), ...notes]),
  );
  assert.equal(new Set(list.map(([id]) => id)).size, list.length);
  assert.ok(first > 0 && first < list.length, `${first} of ${list.length} at first`);
  const soon = (at: number) => {
    const s = soundsInTime(held, at);
    return s.list.slice(0, s.first).map(([id]) => id);
  };
  assert.ok(!soon(0).includes("late"));
  assert.ok(soon(58).includes("late"));
  assert.ok(
    !soon(0).includes("pad"),
    "a held sound takes long to make, and may join in a little later",
  );
  // drums and circuits sound at once: there is nothing to wait for
  assert.equal(soundsInTime(written("deep house")).first, 0);
  // where nothing else sounds, it is what is waited for
  const alone = {
    ...held,
    tracks: held.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => c.id === "a") })),
  };
  assert.deepEqual(soundsInTime(alone).list[0]?.[0], "pad");
  assert.equal(soundsInTime(alone).first, 1);
});

/** A sound engine that takes everything and makes no sound. */
const anything: unknown = new Proxy(function () {}, {
  get: (_, k) => (k === "then" ? undefined : k === Symbol.toPrimitive ? () => 0 : anything),
  set: () => true,
  apply: () => anything,
});
const engine = () =>
  new Proxy(
    { currentTime: 0, sampleRate: RATE, destination: anything },
    {
      get: (me, k) => (k in me ? me[k as keyof typeof me] : () => anything),
    },
  ) as unknown as AudioContext;

test("a studio plays as soon as it has what is heard first, and the rest joins in", async () => {
  const waiting = new Map<string, () => void>();
  const order: string[] = [];
  const s = createStudio({
    context: engine,
    make: (r) =>
      new Promise((ok) => {
        const id = `${r.make} ${r.name} ${r.make === "note" ? r.note : ""}`;
        order.push(id);
        waiting.set(id, () =>
          ok({ rate: RATE, channels: [new Float32Array(10), new Float32Array(10)] }),
        );
      }),
  });
  const turn = () => new Promise((ok) => setTimeout(ok, 1));
  const { list, first } = soundsInTime(held, 0);
  let there = false;
  const set = s.set(held, { from: 0 }).then(() => (there = true));
  await turn();
  assert.equal(order.length, first, "only those are begun that are waited for");
  assert.deepEqual(s.state().making, { done: 0, of: first });
  [...waiting.values()].forEach((go) => go());
  await set;
  assert.ok(there);
  assert.equal(s.state().making, null);
  let all = false;
  const rest = s.sounds().then((x) => (all = x.size === list.length));
  await turn();
  assert.equal(order.length, list.length, "the rest is begun by itself, each sound once");
  assert.equal(all, false);
  [...waiting.values()].forEach((go) => go());
  await rest;
  assert.equal(all, true);

  // as before, where nobody says from where it is heard: all of it is waited for
  const t = createStudio({
    context: engine,
    make: async () => ({ rate: RATE, channels: [new Float32Array(10)] }),
  });
  await t.set(held);
  assert.equal((await t.sounds()).size, list.length);
});

/** A chord a beat, as `Heard` has them: its notes loud, the others hardly there. */
const chords = (...list: number[][]) =>
  Array.from({ length: 64 }, (_, i) => {
    const c = list[(i >> 2) % list.length] as number[];
    return Array.from({ length: 12 }, (_, k) => (c.includes(k) ? 0.9 : 0.05));
  });

test("a key is the one whose notes are played, and none where two are as likely", () => {
  const flat = chords([3, 7, 10], [8, 0, 3], [10, 2, 5, 8], [3, 7, 10]); // Eb, Ab, Bb7, Eb
  const bass = Array.from({ length: 64 }, (_, i) => [3, 8, 10, 3][(i >> 2) % 4] as number);
  assert.equal(clearKey({ chroma: flat, low: bass }), "Eb major");
  const sad = chords([0, 3, 7], [5, 8, 0], [7, 11, 2], [0, 3, 7]); // Cm, Fm, G, Cm
  assert.equal(clearKey({ chroma: sad, low: [] }), "C minor");
  const [a, b] = keysOf(sad);
  assert.ok(a && b && a.root === 0 && a.minor && a.score > b.score);
  const all = chords([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.equal(clearKey({ chroma: all, low: [] }), null);
});

test("what is written in the catalogue goes before what is heard, and all of a piece before its beginning", () => {
  const sound = { keyIn: "A major" } as never;
  assert.equal(keyOfTrack({ key: "D major", sound }), "D major");
  assert.equal(keyOfTrack({ sound: { ...(sound as object), key: "G major" } as never }), "G major");
  assert.equal(keyOfTrack({ sound }), "A major");
  assert.equal(keyOfTrack({}), null);
  assert.equal(keyOfTrack(null), null);
});
