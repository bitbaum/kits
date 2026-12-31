import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseNext,
  hasArrived,
  headingBy,
  headingFor,
  matcher,
  readWish,
  steerIn,
  wayThere,
  type Catalogue,
  type Track,
} from "../dist/index.js";
import { energyOf } from "../dist/sound.js";

/** A small shelf that has a way from a piano to a techno club: `awake` 0–1, a tempo, what it is, how it sounds. */
const record = (
  name: string,
  i: number,
  genres: string[],
  bpm: number,
  awake: number,
  colour: number,
  plays = "synthesizer",
): Track =>
  ({
    id: `${name}-${i}`,
    title: `${name} ${i}`,
    composer: `Somebody ${name} ${i}`,
    seconds: 300,
    mood: awake < 0.3 ? "Serene" : "Night",
    genres,
    era: genres.includes("Classical") ? "Romantic" : "Contemporary",
    instruments: [plays],
    vocals: false,
    sound: {
      motion: awake,
      bright: awake,
      range: awake,
      timbre: [colour, 1 - colour, colour / 2, 0.3],
      key: 9,
      bpm,
      tempo: bpm,
      steady: bpm ? 0.95 : 0,
      hard: bpm ? 0.8 : 0,
      punch: bpm ? 0.9 : 0.1,
      notes: [0.2, 0, 0.1, 0.1, 0, 0.1, 0, 0.2, 0, 0.2, 0.1, 0],
      tonal: 0.5,
      low: 0.5,
      from: 0,
      to: 300,
    },
  }) as unknown as Track;
const many = (n: number, make: (i: number) => Track) =>
  Array.from({ length: n }, (_, i) => make(i));
const tracks = [
  ...many(8, (i) => record("piano", i, ["Piano", "Classical"], 0, 0.15 + i / 60, 0.1, "piano")),
  ...many(6, (i) => record("soft", i, ["Ambient", "Piano"], 0, 0.2 + i / 60, 0.3, "piano")),
  ...many(6, (i) =>
    record("air", i, ["Ambient", "Electronic"], i > 2 ? 118 : 0, 0.28 + i / 50, 0.55),
  ),
  ...many(6, (i) => record("house", i, ["House", "Electronic"], 120 + i, 0.36 + i / 50, 0.75)),
  ...many(8, (i) => record("techno", i, ["Techno", "Electronic"], 124 + i, 0.44 + i / 40, 0.9)),
];
const cat = {
  moods: ["Serene", "Night"],
  vibes: ["Dark", "Playful"],
  genres: ["Piano", "Classical", "Ambient", "Electronic", "House", "Techno"],
  regions: [],
  eras: ["Romantic", "Contemporary"],
  tracks,
} as unknown as Catalogue;
const m = matcher(tracks);
const one = (id: string) => tracks.find((t) => t.id === id) as Track;
const piano = one("piano-0");
const techno = headingFor(cat, readWish("techno", cat), { from: piano });

test("a heading says of every piece how near it is", () => {
  assert.ok(techno);
  assert.equal(techno.near(one("techno-3")), 1);
  const [far, between, close] = ["piano-2", "soft-2", "house-2"].map((id) => techno.near(one(id)));
  assert.ok(far! < between! && between! < close! && close! < 1, `${far} ${between} ${close}`);
  assert.equal(headingFor(cat, readWish("", cat)), null, "nothing asked, nowhere to go");
  assert.equal(headingFor(cat, readWish("gamelan", cat))?.near(piano) ?? 0, 0);
});

test("the next record is a step nearer, and not the place itself", () => {
  assert.ok(techno);
  const plain = chooseNext(piano, tracks, { matcher: m })[0];
  assert.ok(
    plain && plain.track.genres.includes("Piano"),
    "without a heading it stays at the piano",
  );
  const next = chooseNext(piano, tracks, { matcher: m, heading: techno })[0];
  assert.ok(next?.nears && next.nears.by > 0.04, "a step");
  assert.ok(!next.track.genres.includes("Techno"), `no leap: ${next.track.id}`);
  assert.ok(Math.abs(energyOf(next.track) - energyOf(piano)) < 0.2, "and no jolt");
});

test("the way there is several records long, each one nearer, and the last one is there", () => {
  assert.ok(techno);
  const way = wayThere(piano, tracks, { matcher: m, heading: techno });
  assert.ok(way.length >= 3 && way.length <= 8, `${way.map((x) => x.track.id)}`);
  for (const stop of way) assert.ok((stop.nears?.by ?? 0) > 0, `${stop.track.id} goes on`);
  let last = piano;
  for (const stop of way) {
    assert.ok(
      Math.abs(energyOf(stop.track) - energyOf(last)) < 0.2,
      `${last.id} > ${stop.track.id}`,
    );
    last = stop.track;
  }
  assert.ok(hasArrived(techno, last), last.id);
  assert.deepEqual(
    wayThere(last, tracks, { matcher: m, heading: techno }),
    [],
    "there, there is no way to go",
  );
});

test("once there, it stays", () => {
  assert.ok(techno);
  let a = one("techno-0");
  const before: Track[] = [];
  for (let i = 0; i < 4; i++) {
    const next = chooseNext(a, tracks, {
      matcher: m,
      heading: techno,
      before,
      without: before.map((t) => t.id),
    })[0];
    assert.ok(next && hasArrived(techno, next.track), `${a.id} > ${next?.track.id}`);
    before.unshift(a);
    a = next.track;
  }
});

test("a little is less far than all the way", () => {
  const some = headingFor(cat, readWish("techno", cat), { from: piano, by: 0.5 });
  assert.ok(some && techno && some.goal < techno.goal && some.goal > some.near(piano));
  const way = wayThere(piano, tracks, { matcher: m, heading: some });
  assert.ok(
    way.length >= 1 && way.length < wayThere(piano, tracks, { matcher: m, heading: techno }).length,
  );
  assert.ok(!way.at(-1)!.track.genres.includes("Techno"), "a little more techno is not techno yet");
});

test("calmer is a place too, and several records away", () => {
  const from = one("techno-7");
  const steer = steerIn("much calmer", cat);
  assert.ok(steer);
  const calm = headingBy(cat, steer, from);
  assert.equal(calm.near(from), 0);
  assert.ok(calm.near(one("air-1")) > calm.near(one("techno-2")));
  const way = wayThere(from, tracks, { matcher: m, heading: calm });
  assert.ok(way.length >= 2, `${way.map((x) => x.track.id)}`);
  assert.ok(energyOf(way.at(-1)!.track) < energyOf(from) - 0.1);
});
