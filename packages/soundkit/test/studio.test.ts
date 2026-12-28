import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STYLES,
  STYLE_NAMES,
  changeByWords,
  checkProject,
  clipOf,
  compose,
  cutBeats,
  did,
  drumSounds,
  hear,
  KITS,
  moveClip,
  projectFrom,
  projectSeconds,
  quantise,
  readIdea,
  redone,
  remix,
  repeatBeats,
  seeded,
  soundKey,
  splitClip,
  startHistory,
  transpose,
  undone,
  valueAt,
  addRecording,
  clashOf,
  emptyTake,
  layDown,
  layerOver,
  matcher,
  notesApart,
  packHeard,
  smoothOrder,
  thinned,
  toWav,
  unpackHeard,
  warp,
  type Heard,
  type Project,
  type Track,
} from "@bitbaum/soundkit";

const RATE = 11025;
/** Chords on a breathing beat: bass on the first of each bar, a chord on the others. */
function played(metre: 3 | 4, bars: number, breathe = 0.04) {
  const roots = [2, 7, 2, 9]; // D G D A
  const starts: number[] = [];
  let t = 0.5;
  for (let i = 0; i < bars * metre; i++) {
    starts.push(t);
    t += 0.62 * (1 + breathe * Math.sin(i / 5));
  }
  const d = new Float32Array(Math.ceil((t + 1) * RATE));
  const tone = (at: number, midi: number, loud: number, len: number) => {
    const hz = 440 * Math.pow(2, (midi - 69) / 12);
    for (let i = 0; i < len * RATE; i++) {
      const x = Math.floor(at * RATE) + i;
      if (x < d.length)
        d[x]! += Math.sin((2 * Math.PI * hz * i) / RATE) * loud * Math.exp((-4 * i) / (len * RATE));
    }
  };
  starts.forEach((s, i) => {
    const root = roots[Math.floor(i / metre) % 4]!;
    if (i % metre === 0) tone(s, 36 + root, 0.5, 1.2);
    else for (const k of [0, 4, 7]) tone(s, 60 + root + k, 0.16, 0.6);
  });
  return { d, starts };
}

test("the beat of a breathing player is followed, with its bars and its key", () => {
  for (const metre of [3, 4] as const) {
    const { d, starts } = played(metre, 24);
    const h = hear([d], RATE);
    const near = starts.filter((s) => h.beats.some((b) => Math.abs(b - s) < 0.07)).length;
    assert.ok(near > starts.length * 0.85, `${metre}: ${near} of ${starts.length} beats found`);
    assert.equal(h.metre, metre);
    assert.deepEqual(h.key, { root: 2, minor: false });
    assert.ok(h.phrases.length > 0 && h.phrases.every((p) => p.beats % metre === 0));
  }
});

test("stretching puts uneven beats on an even grid and keeps the pitch", () => {
  const rate = 22050;
  const marks = [0.3, 0.95, 1.42, 2.2, 2.75, 3.5];
  const d = new Float32Array(rate * 4.5);
  for (const m of marks)
    for (let i = 0; i < 0.3 * rate; i++)
      d[Math.floor(m * rate) + i]! +=
        Math.sin((2 * Math.PI * 440 * i) / rate) * Math.exp(-i / (0.05 * rate));
  const [o] = warp(
    [d],
    rate,
    marks.map((src, i) => ({ out: i * 0.5, src })),
  );
  // the loudest start near each half second
  for (let k = 1; k < 5; k++) {
    let at = 0;
    let top = 0;
    const jump = Math.round(0.006 * rate);
    for (let i = Math.floor((k * 0.5 - 0.12) * rate); i < (k * 0.5 + 0.12) * rate; i++) {
      let after = 0;
      let before = 0;
      for (let j = 0; j < jump; j++) {
        after += Math.abs(o![i + j]!);
        before += Math.abs(o![i - j - 1]!);
      }
      if (after - before > top) {
        top = after - before;
        at = i;
      }
    }
    assert.ok(Math.abs(at / rate - k * 0.5) < 0.035, `beat ${k} is at ${at / rate}`);
  }
  assert.ok(o!.every((x) => Number.isFinite(x) && Math.abs(x) < 1.6));
});

function heardOf(metre: 3 | 4, seed: number, bpm: number): Heard {
  const n = metre * 40;
  const chroma = Array.from({ length: n }, (_, i) => {
    const root = Math.floor(seeded(seed + Math.floor(i / metre)) * 12);
    return Array.from({ length: 12 }, (_, k) =>
      [0, 4, 7].includes((k - root + 12) % 12) ? 1 : seeded(i * 12 + k) * 0.3,
    );
  });
  return {
    seconds: (n * 60) / bpm,
    bpm,
    steady: 0.8,
    metre,
    downs: Array.from({ length: 40 }, (_, i) => i * metre),
    beats: Array.from({ length: n }, (_, i) => (i * 60) / bpm),
    chroma,
    low: chroma.map((c) => c.indexOf(1)),
    loud: chroma.map(() => 0.7),
    bass: chroma.map(() => 0.2),
    tonal: 0.9,
    punch: 0.4,
    key: { root: 0, minor: false },
    phrases: [0, 5, 11, 20].map((b) => ({ from: b * metre, beats: metre * 4, score: 1 })),
  };
}
const source = { id: "x", title: "X", credits: ["X, by Y. CC BY 4.0"] };
const made = (style: string, seed: number, metre: 3 | 4 = 4, bpm = 80): Project =>
  remix({ heard: heardOf(metre, seed, bpm), style, seed, source });

test("every style makes a whole, valid track of any piece, and the same one again", () => {
  for (const style of STYLE_NAMES)
    for (const metre of [3, 4] as const)
      for (const bpm of [44, 88, 140]) {
        const seed = bpm + metre;
        const p = made(style, seed, metre, bpm);
        const what = `${style} ${metre} ${bpm}`;
        assert.deepEqual(checkProject(p), [], what);
        assert.ok(
          projectSeconds(p) > 80 && projectSeconds(p) < 290,
          `${what}: ${projectSeconds(p)} s`,
        );
        assert.ok(p.bpm >= STYLES[style]!.bpm[0] && p.bpm <= STYLES[style]!.bpm[1], what);
        assert.ok(
          p.tracks.some((t) => t.role === "original"),
          what,
        );
        const bare = (x: Project) =>
          JSON.stringify(x, (k, v) => (k === "id" && /^c/.test(v) ? "" : v));
        assert.equal(bare(p), bare(made(style, seed, metre, bpm)));
        for (const t of p.tracks)
          for (const c of t.clips) assert.ok(c.at + c.beats <= p.beats + 1e-6, `${what} ${t.name}`);
      }
});

test("what it writes agrees with the recording", () => {
  const p = made("faded tape", 7);
  const h = heardOf(4, 7, 80);
  const shift = (p.sounds.A as { semitones: number }).semitones;
  const clip = p.tracks.find((t) => t.role === "bass")!.clips[0]!;
  assert.equal(clip.kind, "notes");
  if (clip.kind !== "notes") return;
  const first = clip.notes.find((n) => n.at === 0)!;
  assert.equal((first.note - shift + 120) % 12, h.low[0]);
});

test("new music becomes a project in any style", () => {
  for (const style of STYLE_NAMES) {
    const p = projectFrom(compose("Melancholic", { seed: 4 }), style, "New");
    assert.deepEqual(checkProject(p), [], style);
    assert.ok(p.tracks.length >= 2);
  }
});

const t = (id: string, title: string, composer: string, work = title): Track =>
  ({
    id,
    title,
    composer,
    work,
    performer: "Somebody",
    licence: { id: "CC0" },
    source: "https://example.org",
    seconds: 200,
    instruments: ["piano"],
  }) as unknown as Track;
const CAT = [
  t("beethoven-symphony-5", "Symphony No. 5: Allegro con brio", "Ludwig van Beethoven"),
  t(
    "beethoven-sonata-5",
    "Piano Sonata No. 5: Adagio",
    "Ludwig van Beethoven",
    "Piano Sonata No. 5 in C minor, Op. 10",
  ),
  t(
    "beethoven-moonlight",
    "Moonlight Sonata: Adagio sostenuto",
    "Ludwig van Beethoven",
    "Piano Sonata No. 14",
  ),
  t("satie-gymnopedie-1", "Gymnopédie No. 1", "Erik Satie"),
  t("satie-gymnopedie-3", "Gymnopédie No. 3", "Erik Satie"),
  t("kora", "Kora solo", "Traditional"),
];
test("a kind of music and somebody who makes it: like them, with the drums of the kind", () => {
  for (const text of [
    "dubstep version of the Moonlight sonata à la Burial",
    "Moonlight sonata like Burial, dubstep",
    "Moonlight sonata als Dubstep wie Burial",
    "Burial dubstep Moonlight sonata",
    "Moonlight sonata dubstep estilo Burial",
  ]) {
    const i = readIdea(text, CAT);
    assert.equal(i.style, "night garage", text);
    assert.equal(i.tracks[0]?.id, "beethoven-moonlight", text);
    assert.match(i.left, /drums like dubstep$/, text);
  }
  assert.doesNotMatch(readIdea("Moonlight sonata like Burial", CAT).left, /drums/);
  assert.equal(readIdea("Moonlight sonata like Burial, no dubstep", CAT).style, "night garage");
});

test("a sentence names a piece and a manner", () => {
  for (const [text, id, style] of [
    ["make a remix of fifth sonata a la boards of canada", "beethoven-sonata-5", "faded tape"],
    ["remix the 5th symphony as drum and bass", "beethoven-symphony-5", "liquid drum and bass"],
    ["Moonlight sonata like Burial", "beethoven-moonlight", "night garage"],
    ["gymnopedie no 3 in the style of Brian Eno", "satie-gymnopedie-3", "ambient drift"],
    ["gymnopedy 1 lofi", "satie-gymnopedie-1", "lo-fi beats"],
    ["a kora house track", "kora", "deep house"],
  ] as const) {
    const i = readIdea(text, CAT);
    assert.equal(i.tracks[0]?.id, id, text);
    assert.equal(i.style, style, text);
    assert.equal(i.unsure, false, text);
  }
  assert.equal(readIdea("something like Aphex Twin", CAT).style, "broken machines");
  assert.deepEqual(readIdea("something like Aphex Twin", CAT).tracks, []);
  assert.equal(readIdea("remix of Blue Monday, techno", CAT).unsure, true);
  // no fifth sonata here, but a fifth symphony: it is taken, and said to be a guess
  const fifth = {
    ...CAT[0]!,
    id: "fifth",
    title: "Symphony No. 5",
    work: "Symphony No. 5, Op. 67",
  };
  const twin = { ...CAT[0]!, id: "schubert", title: "Piano Sonata in A", work: "Sonata, D. 664" };
  const guess = readIdea("make a remix of fifth sonata a la boards of canada", [twin, fifth]);
  assert.equal(guess.tracks[0]?.id, "fifth");
  assert.equal(guess.unsure, true);
  assert.equal(readIdea("die fünfte Sinfonie als techno", [twin, fifth]).unsure, false);
});

test("saying it changes it", () => {
  const p = made("faded tape", 3);
  const of = (x: Project, role: string) => x.tracks.filter((q) => q.role === role);
  const a = changeByWords(p, "no drums, slower and more echo on the piano");
  assert.ok(of(a.project, "drums").every((q) => q.mute));
  assert.ok(a.project.bpm < p.bpm);
  assert.ok(of(a.project, "original")[0]!.fx.echo > of(p, "original")[0]!.fx.echo);
  assert.equal(of(a.project, "chords")[0]!.fx.echo, of(p, "chords")[0]!.fx.echo);
  assert.deepEqual(
    a.did.map((d) => d.what),
    ["without", "slower", "echo"],
  );
  assert.equal(changeByWords(p, "make it drum and bass").style, "liquid drum and bass");
  assert.equal(changeByWords(p, "120 bpm").project.bpm, 120);
  assert.ok(changeByWords(p, "longer").project.beats > p.beats);
  assert.ok(changeByWords(p, "shorter").project.beats < p.beats);
  assert.ok(of(changeByWords(p, "mehr bass").project, "bass")[0]!.gain > of(p, "bass")[0]!.gain);
  assert.ok(of(changeByWords(p, "sin bateria").project, "drums").every((q) => q.mute));
  assert.deepEqual(changeByWords(p, "purple umbrellas").did, []);
  for (const w of ["darker", "dirtier", "higher", "only the bass", "much more space"]) {
    const c = changeByWords(p, w);
    assert.equal(c.did.length, 1, w);
    assert.deepEqual(checkProject(c.project), [], w);
  }
});

test("cutting, moving, repeating and taking back", () => {
  const p = made("deep house", 2);
  const drums = p.tracks.find((q) => q.kit)!;
  const c = drums.clips[0]!;
  const s = splitClip(p, c.id, c.at + 5);
  const [l, r] = s.tracks.find((q) => q.id === drums.id)!.clips;
  assert.equal(l!.beats + r!.beats, c.beats);
  assert.equal(r!.at, c.at + 5);
  // what is heard after the cut is what was heard before it
  if (c.kind === "drums" && r!.kind === "drums") {
    const heard = (
      x: { at: number; loop: number; hits: { at: number; drum: string }[] },
      from: number,
    ) =>
      x.hits
        .map(
          (q) =>
            `${q.drum} ${((((x.at + q.at - from + 1e-7) % x.loop) + x.loop) % x.loop).toFixed(4)}`,
        )
        .sort();
    assert.deepEqual(heard(r!, c.at), heard(c, c.at));
  }
  assert.equal(
    moveClip(p, c.id, 3, "bass").tracks.find((q) => q.id === drums.id)!.clips[0]!.at,
    3,
    "drums stay on drums",
  );
  const one = p.sections[1]!;
  const cut = cutBeats(p, one.at, one.at + one.beats);
  assert.equal(cut.beats, p.beats - one.beats);
  assert.deepEqual(checkProject(cut), []);
  assert.equal(repeatBeats(p, one.at, one.at + one.beats).beats, p.beats + one.beats);
  let h = startHistory(p);
  h = did(did(h, cut), s);
  assert.equal(undone(undone(h)).now, p);
  assert.equal(redone(undone(h)).now, s);
  const up = transpose(p, 2);
  assert.equal(
    (up.sounds.A as { semitones: number }).semitones,
    (p.sounds.A as { semitones: number }).semitones + 2,
  );
  assert.notEqual(soundKey(up.sounds.A!, up.bpm), soundKey(p.sounds.A!, p.bpm));
  assert.equal(clipOf(p, "nothing"), null);
  assert.equal(
    valueAt(
      [
        { at: 0, to: 0 },
        { at: 4, to: 1 },
      ],
      1,
    ),
    0.25,
  );
  assert.deepEqual(quantise([{ at: 0.27 }, { at: 3.98 }], 0.25, 4), [{ at: 0.25 }, { at: 0 }]);
});

test("a project from elsewhere is checked", () => {
  const p = made("synthwave", 1);
  assert.ok(checkProject({ ...p, bpm: 900 }).length);
  assert.ok(checkProject({ ...p, sounds: {} }).length);
  assert.ok(checkProject({} as Project).length);
  assert.ok(checkProject(null as unknown as Project).length);
});

test("every kit sounds, within full level", () => {
  for (const kit of KITS)
    for (const [name, d] of Object.entries(drumSounds(kit, 22050))) {
      let top = 0;
      for (const x of d) {
        assert.ok(Number.isFinite(x), `${kit} ${name}`);
        top = Math.max(top, Math.abs(x));
      }
      assert.ok(top > 0.1 && top <= 1, `${kit} ${name}: ${top}`);
    }
});

test("what goes together is judged by notes, not by the names of keys", () => {
  const scale = (root: number) =>
    Array.from({ length: 12 }, (_, k) =>
      [0, 2, 4, 5, 7, 9, 11].includes((k - root + 12) % 12) ? 1 : 0,
    );
  assert.ok(
    clashOf([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0]) === 0,
  );
  assert.ok(
    clashOf([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0], 1) > 0.2,
  );
  assert.ok(notesApart(scale(0), scale(7)) < notesApart(scale(0), scale(6)));
  // the second piece is the first, five semitones up: brought back it fits exactly
  const a = heardOf(4, 11, 80);
  const b = {
    ...a,
    chroma: a.chroma.map((c) => c.map((_, k) => c[(k + 11) % 12]!)),
    low: a.low.map((l) => (l + 1) % 12),
  };
  const l = layerOver(a, a.phrases[0]!, b);
  assert.equal(l.semitones, -1);
  assert.ok(l.fit > 0.6);
});

test("a match knows its catalogue, says why, and offers something different", () => {
  const list = Array.from({ length: 30 }, (_, i) => ({
    ...t(`p${i}`, `P${i}`, `C${i % 9}`),
    vibes: [["tender", "nocturnal"], ["radiant"], ["dark"]][i % 3],
    genres: ["classical"],
    sound: {
      motion: (i % 10) / 10,
      bright: (i % 7) / 7,
      range: (i % 5) / 5,
      timbre: Array.from(
        { length: 12 },
        (_, k) => seeded((i % 3) * 50 + k) * 2 - 1 + seeded(i * 20 + k) * 0.4,
      ),
      notesIn: Array.from({ length: 12 }, (_, k) => Math.round(seeded(i * 31 + k) * 99)),
      notesOut: Array.from({ length: 12 }, (_, k) => Math.round(seeded(i * 37 + k) * 99)),
      enters: -(i % 12),
      leaves: -(i % 9),
      from: 0,
      to: 200,
    },
  })) as unknown as Track[];
  const m = matcher(list);
  let kin = 0;
  for (const a of list.slice(0, 6)) {
    const next = m.after(a, 5);
    assert.equal(next.length, 5);
    assert.ok(next[4]!.different);
    kin += next.slice(0, 4).filter((f) => f.track.vibes![0] === a.vibes![0]).length;
    for (const f of next)
      assert.ok(f.fit >= 0 && f.fit <= 1 && f.because.length > 0 && f.sure > 0.99);
  }
  assert.ok(kin >= 18, `${kin} of 24 share a feeling`);
  const bare = { ...list[0]!, id: "bare", sound: undefined } as unknown as Track;
  assert.ok(Number.isFinite(m.cost(bare, list[1]!)));
  const total = (l: readonly Track[]) =>
    l.reduce((s, x, i) => s + (i ? m.cost(l[i - 1]!, x) : 0), 0);
  const smooth = smoothOrder(list.slice(0, 12), m.cost);
  assert.equal(smooth[0], list[0]);
  assert.equal(new Set(smooth).size, 12);
  assert.ok(total(smooth) < total(list.slice(0, 12)));
});

test("two pieces in one sentence, and in one track", () => {
  const i = readIdea("mix gymnopedie 1 with the kora as dub techno", CAT);
  assert.equal(i.tracks[0]?.id, "satie-gymnopedie-1");
  assert.equal(i.second?.id, "kora");
  assert.equal(i.style, "dub techno");
  assert.equal(readIdea("moonlight sonata with rain", CAT).second, null);
  for (const style of STYLE_NAMES) {
    const p = remix({
      heard: heardOf(4, 1, 80),
      style,
      seed: 3,
      source,
      over: {
        heard: heardOf(3, 9, 110),
        source: { id: "y", title: "Y", credits: ["Y. CC BY 4.0"] },
      },
    });
    assert.deepEqual(checkProject(p), [], style);
    assert.ok(p.tracks.find((q) => q.id === "second")?.clips.length, style);
    assert.equal(p.credits.length, 2);
  }
});

test("what was heard travels small and comes back the same", () => {
  const h = heardOf(3, 5, 77);
  const p = JSON.parse(JSON.stringify(packHeard(h)));
  const back = unpackHeard(p);
  assert.deepEqual(back.downs, h.downs);
  assert.deepEqual(back.key, h.key);
  assert.deepEqual(
    back.phrases.map((x) => x.from),
    h.phrases.map((x) => x.from),
  );
  back.beats.forEach((b, i) => assert.ok(Math.abs(b - h.beats[i]!) < 0.006));
  assert.ok(JSON.stringify(p).length < h.beats.length * 24);
});

test("what was played by hand goes into the piece", () => {
  const p = made("trip hop", 4);
  const drums = p.tracks.find((q) => q.kit)!;
  const take = emptyTake(8);
  take.hits[drums.id] = [
    { drum: "kick", at: 8.06, loud: 0.9 },
    { drum: "snare", at: 9.02, loud: 0.8 },
    { drum: "kick", at: 13.97, loud: 0.9 },
  ];
  take.moves[drums.id] = {
    echo: Array.from({ length: 200 }, (_, i) => ({ at: 8 + i / 40, to: i / 200 })),
  };
  const n = layDown(p, take, { much: 1 });
  assert.deepEqual(checkProject(n), []);
  const clip = n.tracks.find((q) => q.id === drums.id)!.clips.at(-1)!;
  assert.equal(clip.at, 8);
  assert.equal(clip.beats, 8);
  assert.deepEqual(clip.kind === "drums" && clip.hits.map((h) => h.at), [0, 1, 6]);
  const moves = n.tracks.find((q) => q.id === drums.id)!.moves!.echo!;
  assert.ok(moves.length < 8);
  assert.ok(Math.abs(valueAt(moves, 10.5)! - 0.5) < 0.02);
  assert.equal(
    thinned([
      { at: 0, to: 0 },
      { at: 1, to: 1 },
      { at: 2, to: 0 },
    ]).length,
    3,
  );
  const r = addRecording(p, { source: "own:1", name: "Voice", seconds: 6, at: 4 });
  assert.deepEqual(checkProject(r), []);
  assert.equal(r.tracks.at(-1)!.role, "mine");
});

test("a saved file carries its name and its credits", () => {
  const b = {
    length: 5,
    sampleRate: 8000,
    numberOfChannels: 1,
    getChannelData: () => new Float32Array(5),
  };
  const w = toWav(b, { title: "Gymnopédie", comment: "Satie. CC BY 4.0" });
  const v = new DataView(w.buffer);
  assert.equal(v.getUint32(4, true), w.length - 8);
  const s = new TextDecoder().decode(w);
  assert.ok(
    s.includes("LIST") &&
      s.includes("INFO") &&
      s.includes("Gymnopédie") &&
      s.includes("Satie. CC BY 4.0"),
  );
  assert.equal(toWav(b).length, 54);
});
