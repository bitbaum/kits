import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerFind,
  AS_IT_IS,
  applyTouchToDeck,
  createDeck,
  createDesk,
  EVEN,
  beatsOf,
  fitOver,
  hear,
  LOCKS,
  packHeard,
  partnerOf,
  partnersFor,
  kinOf,
  KIN_LEAST,
  pulseOf,
  readSay,
  saidIn,
  langOf,
  TOUCHES,
  rubOf,
  seeded,
  unpackHeard,
  type Beat,
  type Catalogue,
  type Heard,
  type Strip,
  type Touch,
  type Track,
  evenGrid,
} from "@bitbaum/soundkit";

const near = (a: number, b: number, by = 1e-6) =>
  assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const RATE = 11025;

/** Drums, a bass and a chord on every beat, at the moments given. */
function played(at: readonly number[], seconds: number, root = 0): Float32Array {
  const x = new Float32Array(Math.floor(seconds * RATE));
  const add = (from: number, length: number, f: (t: number, i: number) => number) => {
    const a = Math.floor(from * RATE);
    for (let i = 0; i < length * RATE && a + i < x.length; i++)
      x[a + i] = (x[a + i] as number) + f(i / RATE, i);
  };
  at.forEach((t, i) => {
    add(t, 0.12, (s) => 0.6 * Math.sin(2 * Math.PI * 55 * s) * Math.exp(-30 * s));
    if (i % 2) add(t, 0.05, (s, k) => 0.3 * (seeded(k + i) * 2 - 1) * Math.exp(-60 * s));
    const next = at[i + 1] ?? t + 0.5;
    add((t + next) / 2, 0.03, (s, k) => 0.15 * (seeded(k * 3 + i) * 2 - 1) * Math.exp(-90 * s));
    // the harmony changes with the bar
    const chord = [0, 5, 7, 0][Math.floor(i / 4) % 4] as number;
    for (const n of [0, 4, 7])
      add(
        t,
        next - t,
        (s) => 0.06 * Math.sin(2 * Math.PI * 220 * 2 ** ((root + chord + n) / 12) * s),
      );
  });
  return x;
}
const machine = (bpm: number, seconds: number, first = 0.3) =>
  Array.from(
    { length: Math.floor(((seconds - first) * bpm) / 60) },
    (_, i) => first + (i * 60) / bpm,
  );
/** Somebody with a good sense of time: every beat a little early or late, and the tempo wanders by two in a hundred. */
function person(bpm: number, seconds: number): number[] {
  const out: number[] = [];
  let t = 0.3;
  let pace = 1;
  for (let i = 0; t < seconds; i++) {
    out.push(t + 0.012 * (seeded(i * 5 + 1) - 0.5));
    pace += 0.03 * (seeded(i * 7 + 3) - 0.5) - 0.05 * (pace - 1);
    t += (60 / bpm) * pace;
  }
  return out;
}

test("pulse: a machine's tempo is found exactly, and its first beat", () => {
  for (const bpm of [94, 128, 174]) {
    const p = pulseOf(played(machine(bpm, 60), 60), RATE);
    assert.ok(p.even > EVEN, `${bpm}: ${p.even}`);
    // a tempo twice or half as fast is the same grid
    const times = p.bpm / bpm;
    assert.ok([0.5, 1, 2].includes(times), `${p.bpm} for ${bpm}`);
    const beat = 60 / p.bpm;
    const off = (((p.first - 0.3) % beat) + beat) % beat;
    assert.ok(Math.min(off, beat - off) < 0.012, `first beat at ${p.first}`);
  }
});

test("pulse: whoever plays by hand is never taken for a machine", () => {
  for (const bpm of [70, 104]) {
    const p = pulseOf(played(person(bpm, 90), 90), RATE);
    assert.ok(p.even < EVEN, `${bpm}: ${p.even}`);
  }
});

test("hear: the grid of a machine is even to the end, its bars begin where the harmony changes", () => {
  const x = played(machine(120, 64), 64);
  const h = hear([x], RATE);
  assert.ok(h.steady >= LOCKS);
  near(h.bpm, 120);
  near((h.beats.at(-1) as number) - (h.beats[0] as number), (h.beats.length - 1) * 0.5, 1e-6);
  assert.equal(h.metre, 4);
  assert.deepEqual(h.downs.slice(0, 3), [0, 4, 8]);
  assert.ok(h.bass.some((v) => v > 0.2));
  // it travels small, and nothing of the grid is lost on the way
  const back = unpackHeard(JSON.parse(JSON.stringify(packHeard(h))));
  assert.equal(back.beats.length, h.beats.length);
  near(back.beats.at(-1) as number, h.beats.at(-1) as number, 1e-3);
  near(back.tonal, h.tonal, 0.01);
  // a file from before all this was measured claims nothing
  const { g, u, o, n, ...old } = packHeard(h);
  void [g, u, o, n];
  assert.equal(unpackHeard({ ...old, at: [30, 50, 50] }).beats.length, 3);
});

test("hear: what was made here is told its tempo, and nothing is guessed", () => {
  // a slow opening in which nothing gives the beat away
  const x = played([0, 4.1, 7.7, 13.2], 20);
  assert.ok(hear([x], RATE).steady < LOCKS);
  const h = hear([x], RATE, { bpm: 113.5, metre: 3 });
  assert.equal(h.steady, 1);
  assert.equal(h.bpm, 113.5);
  near(h.beats[10] as number, (10 * 60) / 113.5, 1e-9);
  assert.deepEqual(h.downs.slice(0, 3), [0, 3, 6]);
  assert.equal(h.chroma.length, h.beats.length);
});

/** Something heard: one chord for the whole length. */
const heard = (notes: number[], o: Partial<Heard> & { bpm?: number } = {}): Heard => {
  const bpm = o.bpm ?? 90;
  const n = Math.floor((120 * bpm) / 60);
  return {
    seconds: 120,
    bpm,
    steady: 0.2,
    beats: Array.from({ length: n }, (_, i) => (i * 60) / bpm),
    metre: 4,
    downs: Array.from({ length: Math.ceil(n / 4) }, (_, i) => i * 4),
    chroma: Array.from({ length: n }, () =>
      Array.from({ length: 12 }, (_, k) => (notes.includes(k) ? 1 : 0)),
    ),
    low: Array.from({ length: n }, () => notes[0] as number),
    loud: Array.from({ length: n }, () => 0.7),
    bass: Array.from({ length: n }, () => 0.05),
    tonal: 0.9,
    punch: 0.4,
    key: { root: notes[0] as number, minor: false },
    phrases: [{ from: 0, beats: 16, score: 1 }],
    ...o,
  };
};
const C = [0, 4, 7];
const DRUMS = { steady: 0.95, bpm: 84, bass: Array(168).fill(0.6), punch: 0.9, hard: 24 };
/** Somebody plays, and every one of their beats is known; or nobody knows them; or nothing in it is struck. */
const PIANO = { steady: 0.1, sure: 0.97, hard: 10 };
const KORA = { steady: 0.1, sure: 0.4, hard: 24 };
const CHOIR = { steady: 0.05, sure: 0.2, hard: 5.5 };

test("fit: a semitone apart rubs, and moving one of them by that much makes them agree", () => {
  assert.equal(
    rubOf(
      C.map(() => 1),
      C.map(() => 0),
    ),
    0,
  );
  const [piano, choir] = [heard(C, PIANO), heard([1, 5, 8], CHOIR)];
  const f = fitOver({ heard: piano, at: 10 }, { heard: choir });
  assert.equal(f.comes, "under");
  assert.equal(f.notes.is, "moved");
  assert.equal(f.notes.semitones, -1);
  assert.ok(f.notes.before > 0.2 && f.notes.after < 0.05);
  assert.ok(f.after > f.before + 0.1);
  // played a tone higher already, the other has to follow it there
  const same = heard(C, CHOIR);
  assert.equal(fitOver({ heard: piano, at: 10, shift: 2 }, { heard: same }).notes.semitones, 2);
  assert.equal(fitOver({ heard: piano, at: 0 }, { heard: same }).notes.is, "agree");
  // it comes in early enough to be heard out
  assert.ok(fitOver({ heard: piano, at: 0 }, { heard: same }).from < 52);
  // one that plays already is judged where it is
  assert.equal(fitOver({ heard: piano, at: 0 }, { heard: same }, { from: 33.3 }).from, 33.3);
});

test("fit: in whose time two recordings are heard, and what can only come after", () => {
  const is = (a: object, b: object) => {
    const { is, leads, rate } = beatsOf({ ...heard(C, a) }, { ...heard(C, b) });
    return [is, leads, Math.round(rate * 100) / 100];
  };
  assert.deepEqual(is(DRUMS, { ...DRUMS, bpm: 88 }), ["step", 0, 0.95]);
  // a machine leads, whoever was there first; of two people the one who was
  assert.deepEqual(is({ ...PIANO, bpm: 80 }, DRUMS), ["drawn", 1, 0.95]);
  assert.deepEqual(is(DRUMS, { ...PIANO, bpm: 80 }), ["drawn", 0, 1.05]);
  assert.deepEqual(is(PIANO, PIANO), ["drawn", 0, 1]);
  // twice as fast is the same time
  assert.deepEqual(is({ ...PIANO, bpm: 42 }, DRUMS), ["drawn", 1, 1]);
  assert.deepEqual(is(CHOIR, DRUMS), ["floats", null, 1]);
  assert.deepEqual(is(DRUMS, KORA), ["apart", null, 1]);
  assert.deepEqual(is(DRUMS, { ...DRUMS, bpm: 120 }), ["apart", null, 1]);
  // nobody has measured how hard it strikes: nothing is claimed
  assert.equal(is(DRUMS, { steady: 0.2 })[0], "apart");
});

test("fit: of a beat under a tune only the drums are heard, and the tune is left as it is", () => {
  const f = fitOver(
    { heard: heard(C, PIANO), at: 0 },
    { heard: heard([1, 5, 8], DRUMS), drums: 0.4 },
  );
  assert.equal(f.comes, "drums");
  assert.equal(f.beat.leads, 1);
  assert.deepEqual(f.make[0], AS_IT_IS);
  assert.deepEqual({ ...f.make[1], level: 1 }, { ...AS_IT_IS, music: -1 });
  // drums alone are fainter than the recording they come from, and are lifted to carry the tune
  assert.ok(f.make[1].level > 1.2 && f.make[1].level < 1.7, `${f.make[1].level}`);
  // where the tune is soft the beat is soft as well
  const soft = heard(C, {
    ...PIANO,
    loud: Array.from({ length: 180 }, (_, i) => (i < 60 ? 0.2 : 0.7)),
  });
  const g0 = fitOver({ heard: soft, at: 0 }, { heard: heard([1, 5, 8], DRUMS), drums: 0.4 });
  assert.ok(g0.make[1].level < 0.7, `${g0.make[1].level}`);
  // drums have no key to be moved to
  assert.equal(f.notes.semitones, 0);
  assert.equal(f.notes.is, "agree");
  assert.ok(f.after > 0.85, `${f.after}`);
  // the other way round the beat that is there already keeps its drums, and gives up most of the rest
  const g = fitOver({ heard: heard(C, DRUMS), at: 0, drums: 0.4 }, { heard: heard(C, PIANO) });
  assert.equal(g.comes, "over");
  assert.ok(g.make[0].music < -0.5 && g.make[0].drums === 0);
  assert.deepEqual(g.make[1], AS_IT_IS);
  // its drums cannot be taken out of it, and it strikes: it waits
  const h = fitOver({ heard: heard(C, PIANO), at: 0 }, { heard: heard(C, DRUMS) });
  assert.equal(h.comes, "after");
  assert.deepEqual([h.after, h.from, h.make[1]], [0, 0, AS_IT_IS]);
});

test("fit: two beats go in step, one bass at a time; two that cannot follow one another", () => {
  const f = fitOver(
    { heard: heard(C, { ...DRUMS, bpm: 128, bass: Array(256).fill(0.6) }), at: 0, drums: 0.4 },
    { heard: heard(C, { ...DRUMS, bpm: 122, bass: Array(244).fill(0.6) }), drums: 0.4 },
  );
  assert.equal(f.beat.is, "step");
  near(f.beat.rate, 128 / 122);
  assert.equal(f.room.is, "basses");
  assert.deepEqual(f.make[1], { ...AS_IT_IS, low: -1, music: -1 });
  assert.ok(f.before < f.after);
  const far = fitOver(
    { heard: heard(C, { ...DRUMS, bpm: 128 }), at: 0, drums: 0.4 },
    { heard: heard(C, { ...DRUMS, bpm: 92 }), drums: 0.4 },
  );
  assert.equal(far.beat.is, "apart");
  assert.equal(far.comes, "after");
  assert.equal(far.beat.rate, 1, "it is not bent out of shape");
  // two voices are never music, however well they are in time
  const voices = fitOver(
    { heard: heard(C, CHOIR), at: 0, sings: true },
    { heard: heard(C, CHOIR), sings: true },
  );
  assert.deepEqual([voices.room.is, voices.comes], ["voices", "after"]);
});

/** A beat record of two minutes at 120, built of stretches of bars that are as full as they say. */
const built = (parts: [bars: number, full: number][]) => {
  const full = parts.flatMap(([bars, l]) => Array.from({ length: bars * 4 }, () => l));
  assert.equal(full.length, 240);
  return heard(C, {
    ...DRUMS,
    bpm: 120,
    loud: full.map((l) => 0.8 * l),
    bass: full.map((l) => 0.6 * l),
  });
};

test("fit: a record built in chapters comes in on the first bar of one of its phrases, and breaks loose as the other is gone", () => {
  const a = {
    heard: heard(C, { ...DRUMS, bpm: 120, bass: Array(240).fill(0.6) }),
    at: 32,
    drums: 0.4,
  };
  // in for eight bars, sixteen that play, then it breaks loose; a break, and all of it again
  const b = {
    heard: built([
      [8, 0.2],
      [8, 0.75],
      [8, 0.62],
      [16, 1],
      [8, 0.3],
      [12, 1],
    ]),
    drums: 0.4,
  };
  const BAR = 2;
  // told nothing about the way over, it begins where all of it plays
  const plain = fitOver(a, b);
  assert.equal(plain.comes, "drums");
  assert.deepEqual([plain.from, plain.lands], [24 * BAR, null]);
  // sixteen bars of a way over: it comes in sixteen bars before it breaks loose
  const lands = fitOver(a, b, { beats: 64 });
  assert.deepEqual([lands.from, lands.lands], [8 * BAR, "drop"]);
  // never where the way over would end in its break, with the other one gone
  for (const beats of [16, 32, 64, 128]) {
    const f = fitOver(a, b, { beats });
    assert.equal((f.from / BAR) % 8, 0, `${beats} beats: bar ${f.from / BAR}`);
    const alone = f.from / BAR + beats / 4;
    assert.ok(alone < 40 || alone >= 48, `${beats} beats: alone in its break`);
  }
  // wherever the other one is, the first bar of a phrase
  for (const at of [0, 7, 21.5, 44, 63])
    assert.equal((fitOver({ ...a, at }, b, { beats: 32 }).from / BAR) % 8, 0);
  // one that plays already stays where it is
  assert.equal(fitOver(a, b, { from: 13.3, beats: 64 }).from, 13.3);
  // the other runs at half the tempo: its 32 beats take as long as 64 of this one
  const slow = { ...a, heard: heard(C, { ...DRUMS, bpm: 60, bass: Array(120).fill(0.6) }) };
  assert.deepEqual(
    [fitOver(slow, b, { beats: 32 }).from, fitOver(slow, b, { beats: 32 }).lands],
    [8 * BAR, "drop"],
  );
  // and a piece that somebody plays has no chapters: nothing is aimed at
  assert.equal(fitOver(a, { heard: heard(C, PIANO) }, { beats: 64 }).lands, null);
});

test("fit: with no drums to give, what is soft lies below what is struck", () => {
  const [piano, choir] = [heard(C, PIANO), heard(C, CHOIR)];
  const under = fitOver({ heard: piano, at: 0 }, { heard: choir });
  assert.equal(under.comes, "under");
  assert.ok(under.make[1].level < 0.5 && under.make[0].level === 1);
  const over = fitOver({ heard: choir, at: 0 }, { heard: piano });
  assert.equal(over.comes, "over");
  assert.ok(over.make[0].level < 0.5 && over.make[1].level === 1);
  // two tunes at once are nobody's idea of music
  assert.equal(fitOver({ heard: piano, at: 0 }, { heard: heard(C, PIANO) }).comes, "after");
});

const sound = (notes: number[], o: object = {}) => ({
  motion: 0.3,
  bright: 0.5,
  range: 0.4,
  timbre: Array(12).fill(0),
  from: 0,
  to: 170,
  steady: 0.2,
  notes: Array.from({ length: 12 }, (_, k) => (notes.includes(k) ? 99 : 0)),
  tonal: 0.9,
  punch: 0.3,
  low: 0.05,
  ...o,
});
const track = (id: string, composer: string, s: object, o: Partial<Track> = {}): Track =>
  ({
    id,
    title: id,
    composer,
    licence: { id: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
    source: "https://example.org/",
    seconds: 180,
    mood: "Night",
    vibes: ["Dreamlike"],
    genres: ["Piano"],
    era: "Romantic",
    vocals: false,
    sound: s,
    ...o,
  }) as Track;
const beaty = { steady: 0.95, bpm: 84, punch: 0.6, tonal: 0.4, drums: 0.5, hard: 20 };
const CAT: Catalogue = {
  moods: ["Night"],
  vibes: ["Dreamlike", "Dark"],
  genres: ["Piano", "IDM", "Techno"],
  regions: ["Europe"],
  eras: ["Romantic", "Contemporary"],
  tracks: [
    track("nocturne", "Chopin", sound(C, { tempo: 88, hard: 10 })),
    track("reverie", "Debussy", sound(C, { timbre: Array(12).fill(0.1), hard: 5 })),
    track("clicks", "Photophob", sound([2, 6, 9], beaty), {
      genres: ["IDM"],
      era: "Contemporary",
      vibes: ["Dark"],
    }),
    track("cellar", "Boktor", sound(C, { ...beaty, bpm: 126, punch: 1 }), {
      genres: ["Techno"],
      era: "Contemporary",
      vibes: ["Dark"],
    }),
    track("cellar-two", "Fanu", sound(C, { ...beaty, bpm: 131, punch: 1 }), {
      genres: ["Techno"],
      era: "Contemporary",
      vibes: ["Dark"],
    }),
  ],
};
const [nocturne, , clicks, cellar] = CAT.tracks as [Track, Track, Track, Track];

test("partners: a nocturne is offered a beat and a ground, a beat is offered a tune, and what cannot be heard with it comes after", () => {
  const said = (a: Track, o = {}) =>
    partnersFor(a, CAT.tracks, o).map((k) => [k.kind, ...k.list.map((p) => p.track.id)]);
  const forTune = said(nocturne);
  // 126 beats a minute cannot be brought to 88, and 131 not either
  assert.deepEqual(forTune.slice(0, 2), [
    ["beat", "clicks"],
    ["ground", "reverie"],
  ]);
  assert.equal(forTune[2]?.[0], "next");
  assert.deepEqual([...(forTune[2] ?? [])].slice(1).sort(), ["cellar", "cellar-two"]);
  const p = partnerOf(nocturne, clicks);
  assert.deepEqual([p?.kind, p?.comes, p?.beat, p?.semitones], ["beat", "drums", "drawn", 0]);
  near(p?.rate ?? 0, 88 / 84);
  const forBeat = said(cellar);
  // a piano reverie is not of a techno record's kind: it is not laid over it
  assert.deepEqual(forBeat[0], ["step", "cellar-two"]);
  assert.ok(!forBeat.some(([kind]) => kind === "tune"));
  assert.ok(
    !forBeat
      .filter(([kind]) => kind !== "next")
      .flat()
      .includes("reverie"),
  );
  // as it was before anybody asked what kind of music a piece is
  assert.deepEqual(said(cellar, { kin: () => 1 }).slice(0, 2), [
    ["tune", "reverie"],
    ["step", "cellar-two"],
  ]);
  near(partnerOf(cellar, CAT.tracks[4] as Track)?.rate ?? 0, 126 / 131);
  assert.deepEqual(partnerOf(cellar, nocturne)?.comes, "after");
  // a kind that has nothing to offer is not offered
  assert.ok(!said(nocturne, { without: ["reverie"] }).some(([kind]) => kind === "ground"));
});

test("partners: what kind of music a piece is counts before whether its notes agree", () => {
  const of = (id: string, genres: string[], instruments: string[], era = "Contemporary") =>
    ({ ...track(id, id, cellar.sound), genres, instruments, era }) as Track;
  const fighter = of("fighter", ["Drum & Bass", "Electronic"], ["synthesizer"]);
  const duduk = of("duduk", ["World"], ["duduk"]);
  const roller = of("roller", ["Drum & Bass"], ["synthesizer"]);
  const pad = of("pad", ["Ambient", "Electronic"], ["synthesizer"]);
  const techno = of("techno", ["Techno", "Electronic"], ["synthesizer"]);
  const satie = of("satie", ["Classical", "Piano"], ["piano"], "Modern");
  near(kinOf(fighter, roller), 1);
  assert.ok(kinOf(fighter, techno) > kinOf(fighter, satie));
  assert.ok(kinOf(fighter, pad) >= KIN_LEAST && kinOf(satie, pad) >= KIN_LEAST);
  assert.ok(kinOf(fighter, duduk) < KIN_LEAST, String(kinOf(fighter, duduk)));
  assert.ok(kinOf(fighter, satie) < KIN_LEAST);
  // the same notes and the same sound: only what it is differs, and the duduk is not laid over drum and bass
  const still = (CAT.tracks[1] as Track).sound;
  const over = partnersFor(fighter, [{ ...duduk, sound: still }, { ...pad, sound: still }, roller]);
  const beside = over
    .filter((k) => k.kind !== "next")
    .flatMap((k) => k.list.map((p) => p.track.id));
  assert.ok(beside.includes("pad") && beside.includes("roller"), beside.join());
  assert.ok(!beside.includes("duduk"), beside.join());
});

test("partners: somebody's own files, of which nobody knows who made them or what they are like", () => {
  const file = (n: number, s: Track["sound"]): Track => {
    const t = { ...track(`own:${n}`, "", s), genres: [] };
    delete t.vibes;
    return t;
  };
  const own = [1, 2, 3].map((n) => file(n, { ...cellar.sound, bpm: 126 + n } as Track["sound"]));
  const kinds = partnersFor({ ...nocturne, sound: { ...nocturne.sound, tempo: 126 } } as Track, [
    nocturne,
    ...own,
  ]);
  // three without a name are three, and not one artist three times
  assert.equal(kinds.find((k) => k.kind === "beat")?.list.length, 3);
  // a piece that sounds the same is not further away for having no words of its own
  const twin = file(9, nocturne.sound);
  const described = { ...twin, id: "twin", vibes: ["Serene"], genres: ["Piano"] };
  const suits = (t: Track) => partnerOf(nocturne, t)?.suits ?? 0;
  assert.ok(suits(twin) > suits(clicks));
  assert.ok(suits(twin) > 0.9 * suits(described), `${suits(twin)} beside ${suits(described)}`);
});

test("say: what should come, or what should happen to what is there", () => {
  const say = (words: string, loaded = true) => readSay(words, CAT, { loaded });
  assert.deepEqual(say("under water, with a little echo").change?.effects, {
    space: 0.4,
    echo: 0.3,
  });
  assert.ok(say("something with a beat").find?.beat);
  assert.equal(say("something without drums").find?.beat, false);
  assert.ok(say("Chopin").find?.wish.like.length);
  assert.ok(say("dark techno").find);
  // on an empty deck there is nothing to change
  assert.ok(say("a slow beat", false).find?.beat);
  assert.equal(say("add a beat", true).change?.beat, true);
  assert.equal(say("give it a techno beat").change?.beat, "techno");
  assert.equal(say("add techno").change?.beat, "techno");
  assert.ok(say("play some techno").find);
  assert.equal(say("less bass").change?.low, -0.6);
  for (const words of [
    "make this song slower",
    "play it slower",
    "slower by a little",
    "turn the music up, louder",
  ])
    assert.ok(say(words).change, words);
  for (const words of ["a song with a beat", "another one with drums", "play music with a beat"])
    assert.ok(say(words).find, words);
  assert.deepEqual(say("qwrtz").unknown, ["qwrtz"]);
  // the same in the words an app brings along
  const de = {
    ...TOUCHES,
    schlagzeug: { beat: true },
    dunkler: TOUCHES.darker as Touch,
    écho: TOUCHES.echo as Touch,
    ohne: "no",
    mit: "yes",
    "ein wenig": "little",
  } as const;
  const sage = (words: string) => readSay(words, CAT, { loaded: true, touches: de }).change;
  assert.equal(sage("ohne Schlagzeug")?.beat, false);
  assert.deepEqual(sage("ohne Schlagzeug, ein wenig dunkler"), { beat: false, tone: -0.175 });
  assert.deepEqual(sage("ein wenig d’écho"), { effects: { echo: 0.3 }, exact: true });
  assert.equal(sage("gib ihm einen house-beat")?.beat, "house");
  // two words may ask where one alone does not
  const mit = (words: string) =>
    readSay(words, CAT, { loaded: true, touches: de, asks: ["etwas mit"] });
  assert.equal(mit("etwas mit Schlagzeug").find?.beat, true);
  assert.ok(mit("etwas dunkler").change);
  // "slower" beside a piece is slower than that one
  assert.deepEqual(say("something slower").find?.than, { pace: -1 });
  assert.equal(say("cellular").find, null, "near a title is not a title");
  const ids = (words: string) =>
    answerFind(say(words, false).find ?? assert.fail(words), CAT).map((t) => t.id);
  assert.deepEqual(ids("chopin"), ["nocturne"]);
  assert.deepEqual(ids("reverie"), ["reverie"]);
  const two = { ...CAT, tracks: [track("sonata", "Chopin", sound(C)), ...CAT.tracks] };
  const named = readSay("nocturne by Chopin", two, { loaded: false }).find ?? assert.fail();
  assert.deepEqual(
    answerFind(named, two).map((t) => t.id),
    ["nocturne", "sonata"],
  );
  assert.equal(ids("dark music with a beat").length, 3);
  assert.equal(ids("something with a beat at 130 bpm")[0], "cellar-two");
  const beside = CAT.tracks.find((t) => t.id === "cellar-two") as Track;
  const slower = answerFind(say("something slower").find ?? assert.fail(), CAT, { beside });
  assert.ok(slower.length && !slower.includes(beside), "slower than what is there");
  const calm = CAT.tracks.find((t) => t.id === "nocturne") as Track;
  const slow = readSay("something with a slow beat", CAT, {
    loaded: true,
    touches: { ...TOUCHES, slow: TOUCHES.slower as Touch },
  });
  assert.ok(
    answerFind(slow.find ?? assert.fail(), CAT, { beside: calm }).length,
    "a slow beat is slow by itself",
  );
  assert.equal(say("make this song dark and dreamlike").find, null, "about this one, not another");
});

test("say: a second piece beside this one, or another in its place", () => {
  const where = (words: string, loaded = true) => {
    const r = readSay(words, CAT, { loaded, ...saidIn(langOf(words)) });
    return r.find ? (r.find.where ?? "open") : r.change ? "change" : "nothing";
  };
  for (const words of [
    "mix it with something dark",
    "mix it with Chopin",
    "blend it with a slow beat",
    "add Chopin",
    "add something dark",
    "what goes with this?",
    "what fits?",
    "suggest something",
    "surprise me",
    "misch es mit Chopin",
    "was passt dazu?",
    "mélange-le avec Chopin",
    "mézclalo con Chopin",
    "mistura com Chopin",
  ])
    assert.equal(where(words), "beside", words);
  for (const words of ["something else", "another one", "etwas anderes", "autre chose", "otra"])
    assert.equal(where(words), "instead", words);
  for (const words of ["Chopin", "something with a slow beat"])
    assert.equal(where(words), "open", words);
  // what changes the sound of this one stays a change
  for (const words of [
    "add a beat",
    "add techno",
    "a little echo with it",
    "ein wenig Echo dazu",
    "ajoute un peu d'écho",
    "slower",
  ])
    assert.equal(where(words), "change", words);
  assert.equal(where("what fits?", false), "open", "an empty deck has nothing beside it");
});

test("say: a new speed is a record's own, and of both where they walk in step", () => {
  const clock = { t: 0 };
  const decks = [120, 124].map((bpm) => {
    const d = createDeck({ stretch: { schedule() {} }, now: () => clock.t });
    d.loaded(200, evenGrid(bpm, 200));
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const silent = new Proxy({}, { get: () => () => {} }) as Strip;
  const desk = createDesk({ decks, strips: [silent, silent], now: () => clock.t });
  const beat = {
    groove: () => null,
    setKey() {},
    setBpm() {},
    setLevel() {},
    pump: () => 0,
    setPump() {},
    stop() {},
  } as unknown as Beat;
  const change = (words: string, deck: 0 | 1) => {
    const t = readSay(words, CAT, { ...saidIn("en"), lang: "en", loaded: true }).change;
    assert.ok(t, words);
    return applyTouchToDeck(t, { desk, decks, deck, beat, piece: null });
  };
  const bpm = () => decks.map((d) => Math.round(d.state().bpm));
  // said of a record with a beat, a tempo is its speed; the nearest that is meant, half or double
  change("make it 128 bpm", 0);
  assert.equal(bpm()[0], 128);
  change("make it 65 bpm", 0);
  assert.equal(bpm()[0], 130);
  change("normal speed", 0);
  decks[0].play();
  decks[1].sync(decks[0]);
  decks[1].play();
  assert.deepEqual(bpm(), [120, 120]);
  // the one that follows is asked: the one that leads does it, and the other comes along
  assert.equal(change("10% faster", 1), true);
  for (let i = 0; i < 40; i++) {
    clock.t += 0.2;
    decks[1].follow();
  }
  assert.deepEqual(bpm(), [132, 132]);
  assert.equal(change("darker", 1), false);
});

test("say: the drums in a recording go, come back, and make way for others", () => {
  const decks = [0, 1].map(() => {
    const d = createDeck({ stretch: { schedule() {} }, now: () => 0 });
    d.loaded(200, evenGrid(120, 200));
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const silent = new Proxy({}, { get: () => () => {} }) as Strip;
  const heardNow = [1, 1];
  const desk = createDesk({
    decks,
    strips: [silent, silent],
    now: () => 0,
    onApart: (deck, { drums, music }) => {
      if (!deck) heardNow.splice(0, 2, drums, music);
    },
  });
  let machine: string | null = null;
  let level = 0.5;
  const beat = {
    playing: () => machine !== null,
    level: () => level,
    setLevel: (v: number) => (level = v),
    setBass() {},
    setKey() {},
    setBpm() {},
    pump: () => 0,
    setPump() {},
    groove: () => machine,
    setGroove: (n: string) => (machine = n),
    start() {},
    stop: () => (machine = null),
  } as unknown as Beat;
  const say = (words: string, drums = true, lang: "en" | "de" | "fr" | "es" | "pt" = "en") => {
    const t = readSay(words, CAT, { ...saidIn(lang), lang, loaded: true }).change;
    assert.ok(t, words);
    applyTouchToDeck(t, { desk, decks, deck: 0, beat, piece: null, drums });
    return heardNow.map((v) => Math.round(v * 100) / 100);
  };
  assert.deepEqual(say("no drums"), [0, 1]);
  assert.deepEqual(say("louder drums"), [1, 1], "out as they are, they come back");
  assert.deepEqual(say("no drums"), [0, 1]);
  assert.deepEqual(say("bring the drums back"), [1, 1]);
  assert.equal(machine, null, "its own drums, and none beside them");
  // less of them, more of them: one stays as loud as it was, the other steps back
  const [less] = say("less drums") as [number];
  assert.ok(less > 0.2 && less < 0.7, String(less));
  assert.deepEqual(say("more drums"), [1, 1], "as much again is where it was");
  const [stays, back] = say("louder drums") as [number, number];
  assert.ok(stays === 1 && back < 0.7);
  assert.deepEqual(say("back to normal"), [1, 1]);
  // another beat takes the place of the one that was played
  assert.deepEqual(say("add a techno beat"), [0, 1]);
  assert.equal(machine, "techno");
  assert.deepEqual(say("no drums"), [0, 1]);
  assert.equal(machine, null);
  assert.deepEqual(say("undo"), [1, 1]);
  // all but the drums is no wish for drums
  for (const [lang, words] of [
    ["en", "everything but the drums"],
    ["en", "just the melody"],
    ["de", "alles außer dem Schlagzeug"],
    ["fr", "tout sauf la batterie"],
    ["es", "solo la melodía"],
    ["pt", "tudo menos a bateria"],
  ] as const) {
    assert.deepEqual(say(words, true, lang), [0, 1], words);
    say("undo");
  }
  // one that has none of its own gets them from the machine, as before
  say("louder drums", false);
  assert.ok(machine);
  assert.deepEqual(heardNow, [1, 1]);
});

test("say: a change is carried out with the pads of the desk, and taken back whole", () => {
  const laid: Record<string, number> = {};
  const strip = (i: number): Strip => ({
    gain() {},
    eq: (b, v) => void (laid[`${i}.${b}`] = v),
    tone: (v) => void (laid[`${i}.tone`] = v),
    effect: (n, v) => void (laid[`${i}.${n}`] = v),
    tempo() {},
    listen() {},
    chop: (c) => void (laid[`${i}.chop`] = c ? 1 : 0),
    motion: (n, v) => void (laid[`${i}.${n}`] = v),
  });
  const clock = { t: 0 };
  const decks = [0, 1].map(() => {
    const d = createDeck({ stretch: { schedule() {} }, now: () => clock.t });
    d.loaded(200, null);
    return d;
  }) as [ReturnType<typeof createDeck>, ReturnType<typeof createDeck>];
  const desk = createDesk({ decks, strips: [strip(0), strip(1)], now: () => clock.t });
  const done: string[] = [];
  const beat = {
    setBass() {},
    setKey() {},
    setBpm() {},
    setLevel() {},
    pump: () => 0,
    setPump() {},
    groove: () => null,
    setGroove: (n: string) => done.push(n),
    start: () => done.push("start"),
    stop: () => done.push("stop"),
  } as unknown as Beat;
  const change = (words: string) => {
    const t = readSay(words, CAT, { ...saidIn("en"), lang: "en", loaded: true }).change;
    assert.ok(t, words);
    applyTouchToDeck(t, { desk, decks, deck: 0, beat, piece: nocturne });
  };
  change("under water");
  assert.ok(desk.pads.on(0).water > 0 && (laid["0.tone"] as number) < -0.4);
  change("distort it a lot");
  assert.ok((laid["0.drive"] as number) > 0.8);
  change("higher");
  assert.equal(decks[0].state().transpose, 1);
  change("add a trip hop beat");
  assert.deepEqual(done, ["trip hop", "start"]);
  change("cut the highs and swirl");
  change("from side to side");
  assert.deepEqual([laid["0.high"], laid["0.swirl"], laid["0.sway"]], [-1, 0.6, 0.7]);
  change("half speed");
  assert.equal(decks[0].state().rate, 0.5);
  change("normal speed");
  assert.equal(decks[0].state().rate, 1);
  change("10% faster");
  assert.equal(decks[0].state().rate, 1.1);
  change("half speed");
  assert.equal(decks[0].state().rate, 0.5, "of its own, however it was bent before");
  const before = done.length;
  change("cut the bass");
  assert.equal(laid["0.low"], -1);
  change("bass back");
  assert.deepEqual(
    [laid["0.low"], done.length],
    [0, before],
    "the recording's own, and no line under it",
  );
  change("reset");
  assert.deepEqual([laid["0.tone"], laid["0.drive"], laid["0.space"]], [0, 0, 0]);
  assert.deepEqual([laid["0.high"], laid["0.swirl"], laid["0.sway"]], [0, 0, 0]);
  assert.equal(decks[0].state().rate, 1);
  assert.equal(done.at(-1), "stop");
});
