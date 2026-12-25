import { test } from "node:test";
import assert from "node:assert/strict";
import {
  byHand,
  checkProject,
  compose,
  handsOf,
  makeSound,
  nextTake,
  projectFrom,
  projectSeconds,
  readIdea,
  remix,
  retaken,
  seeded,
  STYLES,
  STYLE_NAMES,
  type Heard,
  type Project,
  type StudioNote,
} from "@bitbaum/soundkit";

const HAND = STYLE_NAMES.filter(byHand);
/** Seconds: a shorter note is an ornament. */
const SMALL = 0.12;
const mod = (n: number) => ((n % 12) + 12) % 12;
/** I, IV, V, I and their like, a bar each; and a tune that keeps to them. */
const CHORDS = [
  [0, 4, 7],
  [5, 9, 0],
  [7, 11, 2],
  [0, 4, 7],
  [9, 0, 4],
  [2, 5, 9],
  [7, 11, 2],
  [0, 4, 7],
];
function heardWith(metre: 3 | 4, bpm = 80, bars = 48): Heard {
  const n = metre * bars;
  const of = (beat: number) => CHORDS[Math.floor(beat / metre) % CHORDS.length] as number[];
  const chroma = Array.from({ length: n }, (_, i) =>
    Array.from({ length: 12 }, (_, k) => (of(i).includes(k) ? 1 : 0.05)),
  );
  return {
    seconds: (n * 60) / bpm,
    bpm,
    steady: 0.9,
    metre,
    downs: Array.from({ length: bars }, (_, i) => i * metre),
    beats: Array.from({ length: n }, (_, i) => (i * 60) / bpm),
    chroma,
    low: chroma.map((_, i) => of(i)[0] as number),
    loud: chroma.map(() => 0.7),
    bass: chroma.map(() => 0.3),
    tonal: 0.9,
    punch: 0.3,
    key: { root: 0, minor: false },
    phrases: [0, 8, 16, 24].map((b) => ({ from: b * metre, beats: metre * 8, score: 1 })),
    tune: Array.from({ length: n }, (_, i) => ({
      at: i,
      beats: 1,
      note: 72 + ((of(i)[Math.floor(seeded(i + 5) * 3)] as number) % 12),
    })),
  };
}
const source = { id: "x", title: "X", credits: ["X, by Y. CC BY 4.0"] };
const made = (style: string, metre: 3 | 4, seed = 3): Project =>
  remix({ heard: heardWith(metre), style, seed, source });
/** The notes of a part, from the first of the piece. */
const notesOf = (p: Project, role: string): StudioNote[] =>
  p.tracks
    .filter((t) => t.role === role)
    .flatMap((t) => t.clips)
    .flatMap((c) =>
      c.kind === "notes"
        ? c.notes.filter((n) => n.at < c.beats).map((n) => ({ ...n, at: n.at + c.at }))
        : [],
    )
    .sort((a, b) => a.at - b.at);

test("played by hand, a piece keeps its tune", () => {
  for (const style of HAND)
    for (const metre of [3, 4] as const) {
      const p = made(style, metre);
      const h = heardWith(metre);
      const what = `${style} in ${metre}`;
      const part = p.sections.find((s) => s.name === "Tune")!;
      // its beats may count double or half of the recording's
      const per = Math.pow(2, Math.round(Math.log2(p.bpm / h.bpm)));
      const lead = notesOf(p, "lead").filter(
        (n) => n.at >= part.at && n.at < part.at + part.beats && (n.beats * 60) / p.bpm > SMALL,
      );
      assert.ok(lead.length >= part.beats / per / 4, `${what}: ${lead.length} notes`);
      // the chords come round every eight bars, and a note may come a little early
      const round = metre * 8;
      const apart = (a: number, b: number) => {
        const d = Math.abs(a - b) % round;
        return Math.min(d, round - d);
      };
      const right = lead.filter((n) =>
        h.tune!.some(
          (t) => mod(t.note - n.note) === 0 && apart((n.at - part.at) / per, t.at) < 0.6 / per,
        ),
      ).length;
      assert.ok(right >= lead.length * 0.9, `${what}: ${right} of ${lead.length} notes are of it`);
    }
});

test("what the hands add never lies a semitone beside the tune", () => {
  // lines that run or walk pass by every note there is
  for (const style of HAND.filter((s) => STYLES[s]!.colour)) {
    const p = made(style, STYLES[style]!.metre ?? 4);
    const lead = notesOf(p, "lead").filter((n) => (n.beats * 60) / p.bpm > SMALL);
    const bad = notesOf(p, "chords").filter((c) =>
      lead.some(
        (l) =>
          l.at <= c.at + 0.01 &&
          l.at + l.beats > c.at + 0.1 &&
          [1, 11].includes(mod(l.note - c.note)),
      ),
    );
    const all = notesOf(p, "chords").length;
    assert.ok(bad.length <= all * 0.03, `${style}: ${bad.length} of ${all}`);
  }
});

test("the bass is under the hands, the hands under the tune, and all of it on the instrument", () => {
  const middle = (l: StudioNote[]) => l.reduce((a, n) => a + n.note, 0) / l.length;
  for (const style of HAND) {
    const p = made(style, 4);
    const [bass, chords, lead] = ["bass", "chords", "lead"].map((r) => notesOf(p, r));
    assert.ok(middle(bass!) < middle(chords!) - 5, `${style}: bass and hands`);
    assert.ok(middle(chords!) < middle(lead!), `${style}: hands and tune`);
    for (const n of [...bass!, ...chords!, ...lead!])
      assert.ok(n.note >= 21 && n.note <= 108 && n.beats > 0 && n.loud > 0, `${style} ${n.note}`);
  }
});

test("one part is played anew, and the others stay", () => {
  const o = { heard: heardWith(4), style: "night piano", seed: 5, source };
  const p = remix(o);
  const q = retaken(p, ["chords"], nextTake(p, "chords"), (again) => remix({ ...o, ...again }));
  assert.deepEqual(notesOf(q, "lead"), notesOf(p, "lead"));
  assert.deepEqual(notesOf(q, "bass"), notesOf(p, "bass"));
  assert.notDeepEqual(notesOf(q, "chords"), notesOf(p, "chords"));
  assert.deepEqual(checkProject(q), []);
});

test("a second piece has its turn, whatever it counts in", () => {
  for (const metre of [3, 4] as const) {
    const over = { heard: heardWith(metre, 70), source: { ...source, id: "y", title: "Y" } };
    const p = remix({ heard: heardWith(4), style: "jazz trio", seed: 2, source, over });
    assert.deepEqual(checkProject(p), []);
    assert.equal(p.sounds.second?.make === "note" ? "" : p.sounds.second?.source, "y");
    assert.ok(projectSeconds(p) > 80);
  }
});

test("new music may be written for hands, and a waltz counts three", () => {
  for (const style of HAND) {
    const p = projectFrom(compose("Tender", { seed: 9 }), style, "New");
    assert.deepEqual(checkProject(p), [], style);
    if (STYLES[style]!.metre) assert.equal(p.metre, STYLES[style]!.metre, style);
    assert.ok(notesOf(p, "lead").length > 8, style);
  }
});

test("every instrument that is worked out sounds, clean and in tune", () => {
  const used = new Set(
    HAND.flatMap((s) => [STYLES[s]!.bass, STYLES[s]!.chords, STYLES[s]!.lead]).flatMap((x) =>
      x ? [x.play] : [],
    ),
  );
  /** How much of a frequency is in a second of it. */
  const much = (x: Float32Array, rate: number, hz: number) => {
    let [re, im] = [0, 0];
    const n = Math.min(x.length, rate);
    for (let i = 0; i < n; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      re += w * (x[i] as number) * Math.cos((2 * Math.PI * hz * i) / rate);
      im += w * (x[i] as number) * Math.sin((2 * Math.PI * hz * i) / rate);
    }
    return Math.hypot(re, im) / n;
  };
  for (const play of used)
    for (const note of [48, 60, 72]) {
      const { channels, rate } = makeSound({ make: "note", play, note } as never, 80, null);
      const x = channels[0]!;
      const top = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
      assert.ok(top > 0.02 && top <= 1, `${play} ${note}: level ${top}`);
      const hz = 440 * Math.pow(2, (note - 69) / 12);
      const loudest = (f: number) => Math.max(...[1, 2, 3].map((k) => much(x, rate, f * k)));
      const beside = Math.max(loudest(hz * 2 ** (1 / 12)), loudest(hz / 2 ** (1 / 12)));
      assert.ok(loudest(hz) > 3 * beside, `${play} ${note} is in tune`);
    }
});

test("what the hands do can be drawn, and a name on a button means the same in a sentence", () => {
  for (const style of STYLE_NAMES) {
    const hands = handsOf(style);
    assert.equal(!!hands, byHand(style), style);
    const { after } = STYLES[style]!;
    if (after) assert.equal(readIdea(`like ${after}`, []).style, style, after);
    if (!hands) continue;
    assert.equal(hands.beats % (STYLES[style]!.metre ?? 4), 0);
    assert.ok(hands.bass.length + hands.chords.length >= 6, style);
    for (const n of [...hands.bass, ...hands.chords]) assert.ok(n.at >= 0 && n.at < hands.beats);
  }
  assert.equal(handsOf("no such manner"), null);
});
