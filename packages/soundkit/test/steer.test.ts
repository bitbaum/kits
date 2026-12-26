/**
 * Steering: "calmer", "a bit darker", said while something plays. That it is
 * heard in five languages and nothing else is taken for it, that it goes on from
 * what plays and stays near it, and that one can go on from there.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answerFind,
  defineCatalogue,
  furtherThan,
  LANGS,
  makeSet,
  readSay,
  saidIn,
  steered,
  steerIn,
  steerOnward,
  withSound,
  type Steer,
  type Track,
} from "@bitbaum/soundkit";

/** Two shelves, piano and drums, each with dark, serene, playful and sad pieces: how a piece feels is heard on one side of its numbers, what it is played on, on the other. */
const FEELS = {
  Dark: [90, 0, 0, 0],
  Serene: [0, 90, 0, 0],
  Playful: [0, 0, 90, 0],
  Melancholic: [0, 0, 0, 90],
} as const;
const made = (["Piano", "Techno"] as const).flatMap((genre) =>
  Object.entries(FEELS).flatMap(([vibe, ear]) =>
    [0, 1, 2, 3].map((n) => ({
      id: `${genre}-${vibe}-${n}`.toLowerCase(),
      vibe,
      genre,
      sound: {
        // the later ones have more of it
        ear: [...ear.map((v) => v * (0.7 + 0.2 * n)), genre === "Piano" ? 60 : -60, 4 * n],
        timbre: [genre === "Piano" ? 1 : -1, n / 10],
        motion: vibe === "Serene" ? 0.1 : vibe === "Playful" ? 0.7 : 0.4,
        bright: 0.5,
        range: 0.5,
        steady: genre === "Techno" ? 0.9 : 0,
        punch: genre === "Techno" ? 0.9 : 0.2,
        bpm: genre === "Techno" ? 120 + 4 * n : 70,
      },
    })),
  ),
);
const cat = withSound(
  defineCatalogue({
    tracks: made.map((m) => ({
      id: m.id,
      file: `${m.id}.mp3`,
      title: m.id,
      composer: `Somebody ${m.id}`,
      performer: "Somebody",
      licence: { id: "CC0 1.0" },
      seconds: 200,
      source: "https://example.org/",
      mood: "Night",
      vibes: [m.vibe],
      region: "Europe",
      era: "Contemporary",
      vocals: false,
      genres: [m.genre],
    })),
    moods: ["Night"],
    vibes: Object.keys(FEELS),
    genres: ["Piano", "Techno"],
    regions: ["Europe"],
    eras: ["Contemporary"],
  } as unknown as Parameters<typeof defineCatalogue>[0]),
  Object.fromEntries(made.map((m) => [m.id, m.sound])) as unknown as Parameters<
    typeof withSound
  >[1],
);
const get = (id: string): Track => cat.tracks.find((t) => t.id === id) as Track;
/** Which way it goes, and how far: "+Dark -awake 0.5". */
const ways = (s: Steer | null) =>
  s
    ? [
        ...Object.entries(s.feel).filter(([v]) => v in FEELS),
        ...(["awake", "pace", "bright", "low"] as const).flatMap((k) =>
          s[k] === undefined ? [] : [[k, s[k]] as [string, number]],
        ),
      ]
        .map(([k, n]) => `${n < 0 ? "-" : "+"}${k}`)
        .concat(s.by === 1 ? [] : [String(s.by)])
        .join(" ")
    : "-";

test("steering: how the music should be other than now, in five languages", () => {
  const wrong = `
    +Dark             | darker               | dunkler               | plus sombre            | más oscuro            | mais escuro
    +Dark 0.5         | a bit darker         | ein bisschen dunkler  | un peu plus sombre     | un poco más oscuro    | um pouco mais escuro
    +Playful +awake 1.8 | much happier       | viel fröhlicher       | beaucoup plus joyeux   | mucho más alegre      | muito mais alegre
    +Serene -awake    | something calmer     | etwas Ruhigeres       | quelque chose de plus calme | algo más tranquilo | algo mais calmo
    -awake -pace      | slower, please       | langsamer bitte       | plus lent              | más lento             | mais lento
    +awake            | with more energy     | mit mehr Energie      | avec plus d'énergie    | con más energía       | com mais energia
    -Dark             | less dark            | weniger dunkel        | moins sombre           | menos oscuro          | menos escuro
    +Serene +Dark -awake | calmer and darker | ruhiger und dunkler   | plus calme et plus sombre | más tranquilo y más oscuro | mais calmo e mais escuro
    -                 | something sad        | etwas Trauriges       | quelque chose de triste | algo triste          | algo triste
    -                 | dark techno          | dunkler Techno        | techno sombre          | techno oscuro         | techno escuro
    -                 | more piano           | mehr Klavier          | plus de piano          | más piano             | mais piano
    -                 | a calm winter        | ein ruhiger Winter    | un hiver calme         | un invierno tranquilo | um inverno calmo
    -                 | another one          | ein anderes           | un autre               | otra                  | outra
  `
    .trim()
    .split("\n")
    .map((row) => row.split("|").map((c) => c.trim()))
    .flatMap(([want, ...said]) =>
      said
        .map((s, i) => ({ s, want, got: ways(steerIn(s, cat, { lang: LANGS[i] })) }))
        .filter((r) => r.got !== r.want),
    );
  assert.deepEqual(wrong, []);
});

test("steering: like what plays, and further that way", () => {
  const from = get("techno-serene-1");
  const darker = steerIn("darker", cat) as Steer;
  const [first, ...others] = steered(darker, from, cat);
  assert.match(first?.id ?? "", /^techno-dark/, "still techno");
  assert.ok(others.length > 3 && !others.includes(from));
  for (const t of [first as Track, ...others]) assert.ok(furtherThan(darker, from, t, cat) > 0);
  // of two that are called dark, one is darker
  const [little, much] = [get("piano-dark-0"), get("piano-dark-3")];
  assert.ok(furtherThan(darker, little, much, cat) > 0);
  assert.ok(furtherThan(darker, much, little, cat) < 0);
  // darker than the darkest is another dark one, and not one of another kind
  assert.match(steered(darker, much, cat)[0]?.id ?? "", /^piano-dark/);
  assert.deepEqual(steered(darker, from, cat, { without: cat.tracks.map((t) => t.id) }), []);
});

test("steering: a set goes on from there, and on", () => {
  const from = get("piano-dark-1");
  const set = makeSet(cat, "happier", { minutes: 15, beside: from });
  assert.ok(set.steer);
  assert.match(set.tracks[0]?.id ?? "", /^piano-playful/);
  assert.ok(!set.tracks.includes(from));
  // the opposite of happier, from what plays now
  const now = set.tracks[0] as Track;
  const back = steerOnward(set.steer as Steer, -2);
  assert.match(
    makeSet(cat, "the opposite", { minutes: 15, beside: now, steer: back }).tracks[0]?.id ?? "",
    /^piano-(?:melancholic|dark)/,
  );
  assert.equal(steerOnward(back, 1.8).by, 1.8);
  assert.equal(steerOnward(back, 0.5).by, 0.5);
  assert.equal(
    ways({ ...steerOnward(back, -2), by: 1 }),
    ways(set.steer ?? null),
    "and back again",
  );
  // where nothing plays, and where more than that was said, it is a wish like any other
  assert.equal(makeSet(cat, "happier").steer, undefined);
  assert.equal(makeSet(cat, "happy techno", { beside: from }).steer, undefined);
});

test("steering: beside a record too", () => {
  const { find } = readSay("something calmer", cat, { ...saidIn("en"), loaded: true });
  assert.ok(find?.steer);
  const [best] = answerFind(find, cat, { beside: get("techno-dark-2") });
  assert.match(best?.id ?? "", /^techno-serene/);
});
