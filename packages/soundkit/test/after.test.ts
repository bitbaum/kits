import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chordName,
  chordsHeard,
  FEELINGS,
  STYLES,
  STYLE_NAMES,
  byHand,
  checkProject,
  checkScore,
  compose,
  habitsOf,
  learnFrom,
  projectFrom,
  seeded,
  standsOut,
  waysOf,
  type Habits,
  type Heard,
  type Score,
  type Track,
} from "../dist/index.js";

const mod = (n: number) => ((n % 12) + 12) % 12;
type Triad = [root: number, minor: boolean];

/** A recording of so many rounds of these chords, one to a bar, with a tune that goes up and down their notes. */
function recording(
  round: Triad[],
  o: { metre?: 3 | 4; bpm?: number; minor?: boolean } = {},
): Heard {
  const metre = o.metre ?? 4;
  const bars = round.length * 6;
  const chords = Array.from({ length: bars }, (_, i) => round[i % round.length] as Triad);
  const beats = bars * metre;
  const chroma = Array.from({ length: beats }, (_, i) => {
    const [root, minor] = chords[Math.floor(i / metre)] as Triad;
    const v = new Array<number>(12).fill(0.05);
    for (const x of [0, minor ? 3 : 4, 7]) v[mod(root + x)] = 1;
    return v;
  });
  return {
    seconds: (beats * 60) / (o.bpm ?? 80),
    bpm: o.bpm ?? 80,
    steady: 0.3,
    beats: Array.from({ length: beats + 1 }, (_, i) => (i * 60) / (o.bpm ?? 80)),
    metre,
    downs: Array.from({ length: bars }, (_, i) => i * metre),
    chroma,
    low: Array.from({ length: beats }, (_, i) => mod((chords[Math.floor(i / metre)] as Triad)[0])),
    loud: new Array<number>(beats).fill(0.5),
    bass: new Array<number>(beats).fill(0.3),
    tonal: 1,
    punch: 0.2,
    key: { root: 0, minor: o.minor ?? false },
    phrases: [{ from: 0, beats: metre * 4, score: 1 }],
    tune: Array.from({ length: bars * 3 }, (_, i) => {
      const [root, minor] = chords[Math.floor(i / 3)] as Triad;
      return {
        at: Math.floor(i / 3) * metre + (i % 3),
        beats: 1,
        note: 60 + mod(root) + ([0, minor ? 3 : 4, 2][i % 3] as number),
      };
    }),
  };
}
const counted = (...of: Parameters<typeof recording>) => habitsOf(recording(...of)) as Habits;
/** Home and the fourth, as in the first Gymnopédie, and never a fifth. */
const rocking = [0, 1, 2].map((i) =>
  counted(
    [
      [5, false],
      [0, false],
    ],
    { metre: 3, bpm: 72 + i * 6 },
  ),
);
/** The way of most songs: home, fourth, fifth, home. */
const songs = [0, 1, 2].map((i) =>
  counted(
    [
      [0, false],
      [5, false],
      [7, false],
      [0, false],
    ],
    { bpm: 88 + i * 8 },
  ),
);
/** A piece in minor. */
const dark = [0, 1].map((i) =>
  counted(
    [
      [0, true],
      [8, false],
      [5, true],
      [7, false],
    ],
    { minor: true, bpm: 60 + i * 10 },
  ),
);

const tonic = (s: Score) =>
  ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"].indexOf(
    s.key.split(" ")[0] as string,
  );
/** How often a chord stands in a piece, by its place above the tonic. */
const share = (s: Score, place: number) =>
  (s.roots as number[]).filter((r) => mod(r - tonic(s)) === place).length / s.bars;
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const averageOf = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;

test("which chord follows which is counted, as steps of the key, and how the tune goes on", () => {
  const h = rocking[0] as Habits;
  assert.deepEqual(Object.keys(h.moves).sort(), ["0", "5"]);
  assert.equal(Object.keys(h.moves["5"] ?? {}).join(), "0");
  assert.deepEqual([h.minor, h.metre, h.busy, h.off], [false, 3, 3, 0]);
  assert.ok(h.changes > 0.9 && h.rich === 0 && h.outside < 0.02, JSON.stringify(h));
  assert.ok(Math.abs(h.steps.reduce((a, b) => a + b, 0) - 1) < 0.05);
  assert.ok((dark[0] as Habits).minor);
  const tooShort = recording([[0, false]]);
  assert.equal(habitsOf({ ...tooShort, beats: tooShort.beats.slice(0, 9) }), null);
  assert.deepEqual(JSON.parse(JSON.stringify(h)), h, "it can be kept in a file");
  assert.ok(JSON.stringify(h).length < 700);
});

test("the chords of a recording can be followed while it plays", () => {
  const h = recording(
    [
      [0, false],
      [5, false],
      [5, false],
      [7, false],
    ],
    { bpm: 120 },
  );
  const c = chordsHeard(h);
  assert.deepEqual(
    c.slice(0, 5).map((x) => x.chord),
    ["0", "5", "7", "0", "5"],
  );
  assert.deepEqual(
    c.slice(0, 4).map((x) => x.at),
    [0, 2, 6, 8],
    "a chord that stays is told once",
  );
  assert.deepEqual(chordsHeard({ ...h, beats: [0], downs: [] }), []);
});

test("the ways between chords can be drawn on the circle of fifths, every key on one map", () => {
  const w = waysOf(songs);
  assert.deepEqual(w.chords.map((x) => chordName(x.chord)).sort(), ["C", "F", "G"]);
  assert.deepEqual(w.chords.map((x) => [chordName(x.chord), x.turn, x.ring]).sort(), [
    ["C", 0, 0],
    ["F", 11, 0],
    ["G", 1, 0],
  ]);
  assert.ok(Math.abs(w.chords.reduce((x, y) => x + y.share, 0) - 1) < 0.001);
  assert.ok(Math.abs(w.ways.reduce((x, y) => x + y.share, 0) - 1) < 0.001);
  assert.ok(w.ways.some((x) => x.from === "7" && x.to === "0"));
  assert.equal(w.minor, 0);
  // what is at home in minor lies under it, not somewhere else
  const m = waysOf(dark);
  assert.equal(m.minor, 1);
  const home = m.chords.find((x) => chordName(x.chord) === "Am");
  assert.deepEqual([home?.turn, home?.ring], [0, 1]);
  assert.ok(home && home.share > 0.1);
  assert.deepEqual(waysOf([]), { chords: [], ways: [], minor: 0 });
});

test("a chord is spelled as on a sheet", () => {
  const all = (kind: string, key?: { tonic: number; minor: boolean }) =>
    Array.from({ length: 12 }, (_, i) => chordName(`${i}${kind}`, key)).join(" ");
  assert.equal(all(""), "C D\u266d D E\u266d E F F\u266f G A\u266d A B\u266d B");
  assert.equal(all("m"), "Cm C\u266fm Dm E\u266dm Em Fm F\u266fm Gm G\u266fm Am B\u266dm Bm");
  assert.equal(chordName("11o"), "B\u00b0");
  // in D major its fourth is G, its sixth B minor; in F minor the fifth is C, home F minor
  const inD = ["0", "5", "7", "9m", "11o"].map((c) => chordName(c, { tonic: 2, minor: false }));
  assert.deepEqual(inD, ["D", "G", "A", "Bm", "C\u266f\u00b0"]);
  const inF = ["9m", "0", "4", "2m"].map((c) => chordName(c, { tonic: 5, minor: true }));
  assert.deepEqual(inF, ["Fm", "A\u266d", "C", "B\u266dm"]);
});

test("what stands out is what others do not do", () => {
  const usual = Array.from({ length: 30 }, (_, i) => ({
    ...(songs[i % 3] as Habits),
    rich: (i % 10) / 20,
  }));
  const rich = [0.8, 0.85, 0.9].map((x) => ({ ...(songs[0] as Habits), rich: x }));
  const said = standsOut(rich, [...usual, ...rich]);
  assert.equal(said[0]?.trait, "rich");
  assert.ok(said[0]?.more && said[0].own > 0.8 && said[0].usual < 0.4 && said[0].sure > 2);
  assert.ok(said[0].place > 0.9);
  assert.deepEqual(standsOut(usual.slice(0, 10), usual), [], "the usual does not stand out");
  // of a tune that jumps it is not said as well that it does not walk
  const leaping = [0, 1, 2].map(() => ({
    ...(songs[0] as Habits),
    steps: [0, 0, 0, 0, 0, 0.5, 0, 0.5, 0, 0, 0, 0, 0],
  }));
  const going = standsOut(leaping, [...usual, ...leaping], { most: 9 }).filter((x) =>
    /steps|leaps/.test(x.trait),
  );
  assert.equal(going.length, 1);
  // how many chords it takes for most of it
  const two = [0, 1, 2].map(() => ({
    ...(songs[0] as Habits),
    moves: { "0": { "0": 0.5, "5": 0.1 }, "5": { "0": 0.3 }, "7": { "0": 0.1 } },
  }));
  const wide = usual.map((h, i) => ({
    ...h,
    moves: Object.fromEntries(
      Array.from({ length: 4 + (i % 3) }, (_, k) => [`${k * 2}`, { "0": 0.1 }]),
    ),
  }));
  const few = standsOut(two, [...wide, ...two]).find((x) => x.trait === "chords");
  assert.ok(few && !few.more && few.own === 2 && few.usual > 3, JSON.stringify(few));
});

const track = (id: string, composer: string, vibes: string[], beat = false): Track => ({
  id,
  title: id,
  composer,
  licence: "CC0-1.0",
  source: "https://example.org/a",
  seconds: 100,
  mood: "Calm",
  vibes,
  genres: beat ? ["Electronic"] : ["Classical"],
  era: beat ? "Contemporary" : "Modern",
  ...(beat ? { sound: { bpm: 128, steady: 0.95, punch: 0.9 } as Track["sound"] } : {}),
});
test("a manner that is somebody's learns from theirs, a feeling from those that feel so", () => {
  const tracks = [
    ...[1, 2, 3, 4, 5].map((i) => track(`satie-${i}`, "Erik Satie", i > 3 ? ["Dark"] : ["Serene"])),
    ...Array.from({ length: 20 }, (_, i) => track(`dark-${i}`, "Somebody", ["Dark"], i % 2 === 0)),
    track("glad", "Somebody", ["Playful"]),
  ];
  const own = learnFrom(tracks, { feeling: "Dark", style: "slow waltz", seed: 1 });
  assert.equal(own.length, 5);
  assert.ok(own.every((t) => t.composer === "Erik Satie"));
  assert.deepEqual(
    own.slice(0, 2).map((t) => t.id),
    ["satie-4", "satie-5"],
    "those that feel so first",
  );
  const one = learnFrom(tracks, { feeling: "Dark", style: "house", seed: 1 });
  assert.equal(one.length, 8);
  assert.ok(one.every((t) => t.vibes?.includes("Dark")));
  assert.deepEqual(one, learnFrom(tracks, { feeling: "Dark", style: "house", seed: 1 }));
  assert.notDeepEqual(one, learnFrom(tracks, { feeling: "Dark", style: "house", seed: 2 }));
  const byHands = learnFrom(tracks, { feeling: "Dark", style: "music box", seed: 1 });
  assert.ok(
    byHands.every((t) => !t.sound),
    "no drum machine for a music box",
  );
  assert.ok(learnFrom(tracks, { feeling: "Sacred", seed: 1 }).length, "there is always something");
});

test("every feeling can be written after recordings, in both metres, and can be played", () => {
  for (const feeling of FEELINGS)
    for (const seed of [1, 2, 3]) {
      const s = compose(feeling, { seed, after: seed % 2 ? songs : dark, groove: false });
      assert.deepEqual(checkScore(s), [], `${feeling} ${seed}`);
      assert.equal(s.roots?.length, s.bars);
      const three = compose(feeling, { seed, after: rocking, groove: false });
      assert.equal(three.metre, 3, "it counts as they do");
      assert.deepEqual(checkScore(three), []);
    }
  assert.equal(compose("Dark", { after: rocking, metre: 4 }).metre, undefined);
});

test("the same recordings and number are the same piece, whatever plays it", () => {
  const one = compose("Tender", { seed: 7, after: songs, groove: false });
  assert.deepEqual(one, compose("Tender", { seed: 7, after: songs, groove: false }));
  assert.notDeepEqual(one.lead, compose("Tender", { seed: 8, after: songs, groove: false }).lead);
  const drummed = compose("Tender", { seed: 7, after: songs, groove: "house" });
  assert.equal(drummed.key, one.key);
  assert.equal(drummed.drums?.groove, "house");
});

test("it goes from chord to chord as they do", () => {
  const after = (l: Habits[], place: number) =>
    averageOf(
      SEEDS.map((seed) => share(compose("Serene", { seed, after: l, groove: false }), place)),
    );
  assert.ok(after(rocking, 5) > after(songs, 5) + 0.05, "the fourth is where they rock to");
  assert.ok(after(songs, 7) > after(rocking, 7) + 0.05, "and the fifth is for songs");
  assert.ok(SEEDS.every((seed) => compose("Dark", { seed, after: dark }).key.endsWith("minor")));
});

test("the tune is there, belongs to the chords, comes back and ends at home", () => {
  for (const seed of SEEDS)
    for (const after of [songs, dark, rocking]) {
      const s = compose("Melancholic", { seed, after, groove: false });
      const metre = s.metre ?? 4;
      const bars = Array.from({ length: s.bars - 8 }, (_, i) =>
        s.lead.filter((n) => Math.floor(n.at / metre + 1e-6) === i + 4),
      );
      const silent = bars.filter((b) => !b.length).length / bars.length;
      assert.ok(silent < 0.2, `${seed}: silent in ${silent}`);
      const long = s.lead.filter((n) => n.beats >= 1.4);
      const fits = long.filter((n) =>
        s.pad.some((p) => {
          const bar = Math.floor((n.at + n.beats * 0.45) / metre) * metre;
          return p.at <= bar && p.at + p.beats > bar + 1 && mod(p.note - n.note) === 0;
        }),
      );
      assert.ok(fits.length / long.length > 0.9, `${seed}: ${fits.length} of ${long.length}`);
      s.lead.slice(1).forEach((n, i) => {
        const before = s.lead[i] as { at: number; beats: number };
        assert.ok(before.at + before.beats <= n.at + 0.001, "one voice");
      });
      // the first two bars are heard again two bars later in the same rhythm
      const rhythm = (from: number) =>
        [from, from + 1]
          .map((b) => (bars[b] ?? []).map((n) => (n.at - (b + 4) * metre).toFixed(1)).join())
          .join("|");
      assert.equal(rhythm(0).split(",")[0], rhythm(2).split(",")[0]);
      assert.equal(mod((s.lead[s.lead.length - 1] as { note: number }).note), tonic(s), "home");
    }
});

test("a piece in three is nothing for a machine", () => {
  const s = compose("Dreamlike", { seed: 1, after: rocking, groove: false });
  assert.equal(s.metre, 3);
  assert.throws(() => projectFrom(s, "deep house", "New"), /by hand/);
});

test("hands play it in its own metre, and a machine puts drums under it", () => {
  for (const style of STYLE_NAMES) {
    const own = STYLES[style]?.metre;
    const seed = Math.floor(seeded(style.length) * 100);
    const s = compose("Dreamlike", { seed, style, after: own ? songs : rocking });
    assert.equal(!!s.drums, !!STYLES[style]?.grooves.length, style);
    if (own) assert.equal(s.metre, own, style);
    // without recordings to learn from it is the piece it always was
    const grooves = STYLES[style]?.grooves ?? [];
    assert.deepEqual(
      compose("Dark", { seed, style }),
      compose("Dark", {
        seed,
        ...(grooves.length ? { groove: grooves[seed % grooves.length] as string } : {}),
      }),
    );
    const p = projectFrom(s, style, "New");
    assert.deepEqual(checkProject(p), [], style);
    assert.equal(p.metre, s.metre ?? 4, style);
    if (byHand(style) && !own && !grooves.length) assert.equal(p.metre, 3, style);
    assert.ok(
      p.tracks.some((t) => t.role === "lead" && t.clips.length),
      style,
    );
  }
});

test("a machine lays it out: the tune in its lines, the drums where they belong, and a breath before they come", () => {
  for (const style of STYLE_NAMES.filter((x) => !byHand(x)))
    for (const seed of [1, 2, 3]) {
      const s = compose("Psychedelic", { seed, style, after: songs });
      assert.deepEqual(checkScore(s), [], style);
      const lines = s.lines as NonNullable<Score["lines"]>;
      const p = projectFrom(s, style, "New");
      assert.deepEqual(checkProject(p), [], style);
      assert.deepEqual(
        p.sections.map((x) => x.name),
        lines.map((x) => x.name),
        style,
      );
      const seconds = (p.beats * 60) / p.bpm;
      assert.ok(seconds > 110 && seconds < 185, `${style}: ${seconds} s`);
      const [lowest, highest] = STYLES[style]?.bpm as [number, number];
      assert.ok(p.bpm >= Math.floor(lowest) && p.bpm <= Math.ceil(highest), `${style}: ${p.bpm}`);
      const plays = (id: string, at: number) =>
        !!p.tracks.find((t) => t.id === id)?.clips.some((c) => Math.abs(c.at - at) < 0.01);
      p.sections.forEach((x, i) => {
        const line = lines[i] as (typeof lines)[number];
        const sung =
          !/^(Intro|Outro|Beat|Dawn|Dusk)$/.test(x.name) ||
          (x.name === "Beat" && x.beats > lines[0]!.beats);
        // before it begins there may be an upbeat
        const notes = s.lead.filter((n) => n.at >= x.at && n.at < x.at + x.beats - 2.01).length;
        assert.equal(notes > 0, sung, `${style}, ${x.name}: the tune`);
        if (sung) assert.ok(plays("lead", x.at), `${style}, ${x.name}: it is played`);
        assert.equal(
          plays("drums", x.at),
          !!s.drums && line.drums > 0,
          `${style}, ${x.name}: drums`,
        );
        assert.ok(plays("chords", x.at) || plays("held", x.at), `${style}, ${x.name}: chords`);
      });
      // how it is counted does not change how quick the tune is: nobody hums six notes a second
      const gaps = s.lead
        .slice(1)
        .map((n, i) => ((n.at - (s.lead[i] as { at: number }).at) * 60) / s.bpm);
      assert.ok(averageOf(gaps.filter((g) => g < 4)) > 0.24, style);
    }
});

test("another tune over the same chords", () => {
  const one = compose("Dark", { seed: 5, style: "dub techno", after: dark });
  const two = compose("Dark", { seed: 5, style: "dub techno", after: dark, tune: 1 });
  assert.deepEqual(two.roots, one.roots);
  assert.deepEqual([two.key, two.bpm, two.lines], [one.key, one.bpm, one.lines]);
  assert.notDeepEqual(
    two.lead.map((n) => n.note),
    one.lead.map((n) => n.note),
  );
});

test("in minor or in major, whichever was asked for, and as it was drawn it is the same piece", () => {
  const isMinor = (s: Score) => s.key.endsWith("minor");
  for (const feeling of FEELINGS)
    for (const seed of [1, 2, 3, 4])
      for (const o of [{}, { after: songs }, { after: dark }]) {
        for (const minor of [true, false]) {
          const s = compose(feeling, { seed, minor, ...o });
          assert.equal(isMinor(s), minor, `${feeling} ${seed}`);
          assert.deepEqual(checkScore(s), []);
        }
        if (!o.after) continue;
        const drawn = compose(feeling, { seed, ...o });
        assert.deepEqual(compose(feeling, { seed, minor: isMinor(drawn), ...o }), drawn);
      }
});
