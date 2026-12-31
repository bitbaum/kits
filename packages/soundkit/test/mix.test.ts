import test from "node:test";
import assert from "node:assert/strict";
import {
  parseKey,
  camelot,
  keyDistance,
  noteName,
  writtenKey,
  keyCalled,
  inKey,
  intoKey,
  likeness,
  similarTracks,
  planMix,
  blendSeconds,
  equalPower,
  handBlendSeconds,
  transition,
  createMixer,
  steadyFrame,
  checkCatalogue,
  selectTracks,
  cleanSelection,
  usedValues,
  type AudioLike,
  type Catalogue,
  type Key,
  type Selection,
  type Track,
} from "@bitbaum/soundkit";

const track = (id: string, more: Partial<Track> = {}): Track => ({
  id,
  title: id,
  composer: id,
  licence: { id: "CC BY 4.0" },
  source: "https://example.org/" + id,
  seconds: 200,
  mood: "Night",
  genres: ["Piano"],
  region: "Europe",
  era: "Romantic",
  vocals: false,
  ...more,
});
const key = (s: string) => parseKey(s) as Key;

test("keys: spellings, Camelot names and distances", () => {
  assert.deepEqual(key("C# minor"), { tonic: 1, minor: true });
  assert.deepEqual(key("D♭ major"), { tonic: 1, minor: false });
  assert.deepEqual(key("E-flat major"), { tonic: 3, minor: false });
  assert.deepEqual(key("Bb"), { tonic: 10, minor: false });
  assert.deepEqual(key("Am"), { tonic: 9, minor: true });
  for (const no of ["0A", "13B", "8C", "8"]) assert.equal(parseKey(no), null, no);
  for (let tonic = 0; tonic < 12; tonic++)
    for (const minor of [false, true]) {
      const on = camelot({ tonic, minor });
      assert.deepEqual(parseKey(on), { tonic, minor }, on);
      // the other way of counting the same wheel begins at C, five steps on
      const open = `${((parseInt(on) + 4) % 12) + 1}${minor ? "m" : "d"}`;
      assert.deepEqual(parseKey(open), { tonic, minor }, open);
    }
  for (const no of ["", "H minor", "C lydian", "loud"]) assert.equal(parseKey(no), null, no);
  const names = {
    "C major": "8B",
    "A minor": "8A",
    "G major": "9B",
    "F# minor": "11A",
    "Db major": "3B",
    "E major": "12B",
  };
  for (const [k, c] of Object.entries(names)) assert.equal(camelot(key(k)), c, k);
  assert.equal(keyDistance(key("C major"), key("C major")), 0);
  assert.equal(keyDistance(key("C major"), key("A minor")), 1);
  assert.equal(keyDistance(key("C major"), key("G major")), 1);
  assert.equal(keyDistance(key("C major"), key("F# major")), 6);
  assert.equal(keyDistance(key("B major"), key("E major")), 1, "the wheel closes");
});

const cat: Catalogue = {
  moods: ["Night", "Deep"],
  vibes: ["Passionate", "Psychedelic", "Serene"],
  genres: ["Piano", "Early music"],
  regions: ["Europe"],
  eras: ["Romantic", "Renaissance"],
  tracks: [
    track("moro", {
      vibes: ["Passionate", "Psychedelic"],
      genres: ["Early music"],
      era: "Renaissance",
      vocals: true,
      instruments: ["choir"],
      key: "A minor",
      seconds: 150,
    }),
    track("calm", { vibes: ["Serene"], instruments: ["piano"], key: "F# major", seconds: 400 }),
    track("storm", { vibes: ["Passionate"], instruments: ["piano"], key: "C major" }),
  ],
};

test("a note is written as its key writes it", () => {
  const scale = (name: string, steps: number[]) => {
    const k = key(name);
    return steps.map((x) => noteName(k.tonic + x, k)).join(" ");
  };
  assert.equal(scale("E major", [0, 2, 4, 5, 7, 9, 11]), "E F# G# A B C# D#");
  assert.equal(scale("F minor", [0, 2, 3, 5, 7, 8, 10]), "F G Ab Bb C Db Eb");
  assert.equal(scale("G minor", [0, 3, 5, 7, 10]), "G Bb C D F");
  assert.equal(noteName(68, key("E major")), "G#", "and MIDI's numbers");
  const e = key("E major");
  assert.deepEqual(
    [60, 61, 62, 63, 64].map((n) => inKey(n, e)),
    [false, true, false, true, true],
  );
  for (let n = 40; n < 80; n++) {
    const near = intoKey(n, e);
    assert.ok(inKey(near, e) && Math.abs(near - n) <= 1, `${n} → ${near}`);
  }
  for (const [is, written] of [
    ["C# major", "Db major"],
    ["Ab minor", "G# minor"],
    ["D# minor", "Eb minor"],
    ["C# minor", "C# minor"],
    ["F# major", "F# major"],
    ["A minor", "A minor"],
    ["no key", "no key"],
  ] as const)
    assert.equal(writtenKey(is), written);
});

test("keys: called as people say them", () => {
  const say = (key: string) => ["en", "de", "fr", "es", "pt-BR"].map((l) => keyCalled(key, l));
  assert.deepEqual(say("B minor"), ["B minor", "h-Moll", "si mineur", "si menor", "si menor"]);
  assert.deepEqual(say("A# major"), [
    "Bb major",
    "B-Dur",
    "si bémol majeur",
    "si bemol mayor",
    "si bemol maior",
  ]);
  assert.deepEqual(say("F# minor"), [
    "F# minor",
    "fis-Moll",
    "fa dièse mineur",
    "fa sostenido menor",
    "fá sustenido menor",
  ]);
  const german = ["Eb major", "Ab major", "Db major", "Eb minor", "C# minor", "G major"];
  assert.deepEqual(
    german.map((k) => keyCalled(k, "de")),
    ["Es-Dur", "As-Dur", "Des-Dur", "es-Moll", "cis-Moll", "G-Dur"],
  );
  // Russian, Japanese and Chinese: the sign after the note with a hyphen, and before it
  const far = (key: string) => ["ru", "ja", "zh", "zh-Hans"].map((l) => keyCalled(key, l));
  assert.deepEqual(far("A minor"), ["ля минор", "イ短調", "A小调", "A小调"]);
  assert.deepEqual(far("Eb major"), ["ми-бемоль мажор", "変ホ長調", "降E大调", "降E大调"]);
  assert.deepEqual(far("C# minor"), ["до-диез минор", "嬰ハ短調", "升C小调", "升C小调"]);
  assert.deepEqual(far("B major"), ["си мажор", "ロ長調", "B大调", "B大调"]);
  assert.equal(keyCalled("A minor", "ko"), "A minor", "no names of its own: the English ones");
  assert.equal(keyCalled("D major", "de", 1), "Es-Dur", "a semitone up");
  assert.equal(keyCalled("C minor", "en", -1), "B minor");
  assert.equal(keyCalled("", "de"), "");
  assert.equal(keyCalled("no key", "fr"), "");
});

test("vibes: checked, filtered, and optional", () => {
  assert.deepEqual(checkCatalogue(cat), []);
  assert.deepEqual(checkCatalogue({ ...cat, vibes: undefined, tracks: [track("x")] }), []);
  const bad = checkCatalogue({ ...cat, tracks: [track("x", { vibes: ["Loud"], key: "H" })] });
  assert.deepEqual(bad.map((p) => p.field).sort(), ["key", "vibes"]);
  const ids = (sel: Selection, text = "") => selectTracks(cat, sel, text).map((t) => t.id);
  assert.deepEqual(ids({ vibe: ["Passionate"] }), ["moro", "storm"]);
  assert.deepEqual(ids({ instrument: ["piano"], length: ["long"] }), ["calm"]);
  assert.deepEqual(ids({}, "psychedelic"), ["moro"], "a vibe can be typed");
  assert.deepEqual(cleanSelection(cat, { vibe: ["Serene", "Gone"], instrument: ["kazoo"] }), {
    vibe: ["Serene"],
  });
  assert.deepEqual(usedValues(cat).instruments, ["piano", "choir"]);
  assert.deepEqual(usedValues(cat).lengths, ["short", "medium", "long"]);
});

test("mix: alike pieces, a set without repeats, longer overlaps for nearer keys", () => {
  const [moro, calm, storm] = cat.tracks as [Track, Track, Track];
  assert.ok(likeness(moro, moro) > 0.99);
  assert.ok(likeness(moro, storm) > likeness(moro, calm));
  assert.equal(similarTracks(cat.tracks, moro)[0]?.id, "storm");
  assert.deepEqual(
    planMix(cat.tracks, { from: "moro" }).map((t) => t.id),
    ["moro", "storm", "calm"],
  );
  assert.equal(planMix(cat.tracks, { count: 2 }).length, 2);
  assert.deepEqual(planMix([]), []);
  const same = [
    track("a", { composer: "S" }),
    track("b", { composer: "S" }),
    track("c", { composer: "T", key: "F#" }),
  ];
  assert.deepEqual(
    planMix(same).map((t) => t.id),
    ["a", "c", "b"],
    "composers alternate",
  );
  // composed music ends, and is left to end
  assert.equal(transition(moro, storm).because, "ending");
  assert.equal(blendSeconds(moro, storm), 0);
  const now = (id: string, more: Partial<Track> = {}) =>
    track(id, { era: "Contemporary", ...more });
  const [a1, a2] = [now("a", { key: "A minor" }), now("b", { key: "C major" })];
  assert.deepEqual(transition(a1, a2), { kind: "blend", seconds: 14, because: "near-keys" });
  assert.equal(blendSeconds(a1, storm), 6, "a composed opening is only brushed");
  assert.equal(transition(a1, now("c", { key: "F# major" })).because, "far-keys");
  assert.equal(
    transition(now("v", { vocals: true }), now("w", { vocals: true })).because,
    "two-voices",
  );
  assert.equal(blendSeconds(now("s", { seconds: 16 }), now("t")), 4, "a quarter at most");
  assert.equal(handBlendSeconds(moro, storm), 8);
  assert.equal(handBlendSeconds(moro, calm), 4);
  const [a, b] = equalPower(0.5);
  assert.ok(Math.abs(a * a + b * b - 1) < 1e-9);
});

// ---- the mixer, on fake decks and a clock moved by hand
function rig(refuse: string[] = []) {
  let now = 0;
  let frames: ((n: number) => void)[] = [];
  const deck = () => {
    const on: Record<string, (() => void)[]> = {};
    const a = {
      src: "",
      currentTime: 0,
      duration: NaN,
      paused: true,
      readyState: 4,
      volume: 1,
      play() {
        if (refuse.includes(a.src)) return Promise.reject(new Error("no"));
        a.paused = false;
        return Promise.resolve();
      },
      pause() {
        a.paused = true;
      },
      addEventListener(t: string, f: () => void) {
        (on[t] ??= []).push(f);
      },
      fire(t: string) {
        on[t]?.forEach((f) => f());
      },
    };
    return a;
  };
  const audio = [deck(), deck()] as const;
  const gain = [0, 0];
  const m = createMixer({
    audio: audio as unknown as [AudioLike, AudioLike],
    out: [{ gain: (v) => (gain[0] = v) }, { gain: (v) => (gain[1] = v) }],
    src: (t) => t.id,
    level: 1,
    clock: () => now,
    frame: (cb) => frames.push(cb),
  });
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const step = async (ms: number) => {
    await settle();
    now += ms;
    const f = frames;
    frames = [];
    f.forEach((cb) => cb(now));
    await settle();
  };
  return { m, audio, gain, step, settle };
}

test("mixer: auto-mix blends before the end, at constant power, and goes on", async () => {
  const { m, audio, gain, step, settle } = rig();
  // made today, for listening: these may drift into one another
  m.setPool(cat.tracks.map((t) => ({ ...t, era: "Contemporary", vocals: false })));
  m.setAuto(true);
  await settle();
  assert.equal(m.deck(0).track?.id, "moro");
  assert.equal(m.deck(0).playing, true);
  audio[0].currentTime = 130;
  audio[0].fire("timeupdate");
  assert.equal(m.blending(), false, "20 s left, 14 s needed");
  audio[0].currentTime = 137;
  audio[0].fire("timeupdate");
  assert.equal(m.blending(), true);
  await step(7000);
  assert.equal(m.deck(1).track?.id, "storm");
  assert.ok(Math.abs(m.fader() - 0.5) < 1e-9);
  assert.ok(Math.abs((gain[0] as number) ** 2 + (gain[1] as number) ** 2 - 1) < 1e-9);
  await step(7000);
  assert.equal(m.fader(), 1);
  assert.equal(m.onAir(), 1);
  assert.equal(m.deck(0).playing, false);
  assert.deepEqual(
    m.upcoming().map((t) => t.id),
    ["calm"],
  );
  // C major to F# major: nothing overlaps; the piece ends, a breath, then the next
  audio[1].currentTime = 199;
  audio[1].fire("timeupdate");
  assert.equal(m.blending(), false);
  audio[1].paused = true;
  audio[1].fire("ended");
  await step(600);
  assert.equal(m.deck(0).playing, false, "still quiet");
  await step(600);
  await step(600);
  assert.equal(m.deck(0).track?.id, "calm");
  assert.equal(m.deck(0).playing, true);
});

test("mixer: a playlist is played in its own order and then ends", async () => {
  const { m, step, settle } = rig();
  m.setList([2, 1, 0].map((i) => cat.tracks[i] as Track));
  m.setAuto(true);
  await settle();
  assert.equal(m.deck(0).track?.id, "storm");
  assert.deepEqual(
    m.upcoming().map((t) => t.id),
    ["calm", "moro"],
  );
  for (let i = 0; i < 2; i++) {
    m.blend();
    await step(0);
    await step(15000);
  }
  assert.equal(m.deck(m.onAir()).track?.id, "moro");
  assert.deepEqual(m.upcoming(), []);
  m.blend();
  assert.equal(m.blending(), false, "nothing left to blend into");
});

test("mixer: a hand on the fader stops the blend; a piece cued by hand goes first", async () => {
  const { m, step, settle } = rig();
  m.setPool(cat.tracks);
  m.setAuto(true);
  await settle();
  m.load(1, cat.tracks[1] as Track);
  m.blend();
  await step(1000);
  assert.equal(m.deck(1).track?.id, "calm");
  m.setFader(0.2);
  assert.equal(m.blending(), false);
  await step(5000);
  assert.equal(m.fader(), 0.2);
});

test("mixer: a file that will not play is passed over, not faded into", async () => {
  const { m, step, settle } = rig(["storm"]);
  m.setPool(cat.tracks);
  m.setAuto(true);
  await settle();
  m.blend();
  await step(0);
  await step(4000);
  assert.equal(m.deck(1).track?.id, "calm");
  assert.equal(m.fader(), 1);
});

test("mixer: speed and tone are kept in range", () => {
  const { m, audio } = rig();
  m.load(0, cat.tracks[0] as Track);
  m.setRate(0, 3);
  m.setTone(0, -9);
  assert.equal(m.deck(0).rate, 1.3);
  assert.equal((audio[0] as { playbackRate?: number }).playbackRate, 1.3);
  assert.equal(m.deck(0).tone, -1);
});

test("fades go on in a hidden tab, where no animation frame ever comes", async () => {
  const g = globalThis as { requestAnimationFrame?: unknown };
  g.requestAnimationFrame = () => 0;
  try {
    let calls = 0;
    steadyFrame(undefined, 5)(() => calls++);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(calls, 1);
  } finally {
    delete g.requestAnimationFrame;
  }
});
