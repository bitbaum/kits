import assert from "node:assert/strict";
import { test } from "node:test";
import { matcher, NIGHT, nightIn, planNight, type Catalogue, type Track } from "../dist/index.js";
import { energyOf } from "../dist/sound.js";

/** A small club's worth of records: `awake` 0–1, a tempo, a kind. */
const record = (i: number, genre: string, bpm: number, awake: number): Track =>
  ({
    id: `${genre}-${i}`,
    title: `${genre} ${i}`,
    composer: `Somebody ${i % 7}`,
    seconds: 300,
    mood: "Night",
    genres: [genre],
    era: "Contemporary",
    instruments: ["synthesizer"],
    vocals: false,
    sound: {
      motion: awake,
      bright: awake,
      range: awake,
      timbre: [0.2, 0.4, 0.1, 0.3],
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
const tracks = [
  ...Array.from({ length: 16 }, (_, i) => record(i, "Techno", 124 + (i % 9), 0.3 + i / 32)),
  ...Array.from({ length: 10 }, (_, i) => record(i, "Drum & Bass", 172 + (i % 4), 0.4 + i / 25)),
  ...Array.from({ length: 12 }, (_, i) => record(i, "Classical", 0, 0.1 + i / 20)),
];
const cat = {
  moods: ["Night"],
  vibes: ["Dark", "Playful"],
  genres: ["Techno", "Drum & Bass", "Classical"],
  regions: [],
  eras: ["Contemporary"],
  tracks,
} as unknown as Catalogue;
const m = matcher(tracks);

test("a sentence that asks for a set is told from one that does not", () => {
  const asks: [string, "en" | "de" | "fr" | "es" | "pt", string | undefined][] = [
    ["an hour-long DJ set for a techno club", "en", undefined],
    ["warm-up set for a rooftop", "en", "opens"],
    ["a drum and bass set, peak time", "en", "peaks"],
    ["ein zweistündiges Set für einen Technoclub", "de", undefined],
    ["un set d'une heure pour finir la nuit", "fr", "closes"],
    ["una sesión de una hora para una azotea", "es", undefined],
    ["um set para o começo da noite", "pt", "opens"],
  ];
  for (const [said, lang, shape] of asks) {
    const night = nightIn(said, lang);
    assert.ok(night, said);
    assert.equal(night.shape, shape, said);
  }
  for (const said of ["set the tempo to 120", "a tango", "louder", "a mix of piano and violin"])
    assert.equal(nightIn(said, "en"), null, said);
});

test("the length and the place stay in the words", () => {
  assert.match(
    nightIn("an hour-long DJ set for a techno club", "en")?.words ?? "",
    /hour.*techno club/,
  );
  assert.match(
    nightIn("ein zweistündiges Set für einen Technoclub", "de")?.words ?? "",
    /zwei stunden.*techno club/,
  );
});

test("a set for a club is as long as it should be, keeps its beat, and never repeats", () => {
  const night = planNight(cat, "an hour for a techno club", { matcher: m });
  assert.ok(night);
  assert.ok(Math.abs(night.seconds - 3600) < 120, `${night.seconds} s`);
  assert.equal(new Set(night.stops.map((s) => s.track.id)).size, night.stops.length);
  assert.ok(night.stops.every((s) => s.track.genres[0] !== "Classical"));
  assert.ok(night.stops.slice(1).every((s) => s.way && s.feel && s.because.length));
  assert.ok(night.stops.every((s) => s.stays <= s.track.seconds));
});

test("techno comes before what is only like it", () => {
  const night = planNight(cat, "techno, 30 minutes", { matcher: m });
  assert.ok(night?.stops.every((s) => s.track.genres[0] === "Techno"));
});

test("an opening rises, a closing falls", () => {
  const half = (l: number[], at: 0 | 1) => {
    const own = at ? l.slice(l.length >> 1) : l.slice(0, l.length >> 1);
    return own.reduce((a, b) => a + b, 0) / own.length;
  };
  for (const [shape, way] of [
    ["opens", 1],
    ["closes", -1],
  ] as const) {
    const night = planNight(cat, "techno, 45 minutes", { matcher: m, shape });
    const awake = (night?.stops ?? []).map((s) => energyOf(s.track));
    assert.ok(
      way * (half(awake, 1) - half(awake, 0)) > 0.03,
      `${shape}: ${awake.map((x) => x.toFixed(2))}`,
    );
  }
  for (const at of Object.values(NIGHT))
    for (let i = 0; i <= 20; i++) assert.ok(at(i / 20) >= 0 && at(i / 20) <= 1.001);
});

test("the same day the same set, and another one is another", () => {
  const ids = (take: number) =>
    planNight(cat, "techno, 30 minutes", { matcher: m, day: 5, take })?.stops.map(
      (s) => s.track.id,
    );
  assert.deepEqual(ids(0), ids(0));
  assert.notDeepEqual(ids(0), ids(1));
});

test("where nothing is asked of the music, a set is for a floor", () => {
  const night = planNight(cat, "", { matcher: m, minutes: 30 });
  assert.ok(night?.stops.every((s) => (s.track.sound?.bpm ?? 0) > 0));
});
