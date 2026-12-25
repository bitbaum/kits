/**
 * New music from a feeling: a score made by rules and a seed, and the sound of it.
 *
 * No model and no samples, so it runs on the listener's machine and what comes
 * out belongs to whoever asked. The score is plain data with narrow bounds
 * (`checkScore`), so a language model may write one instead, or change one,
 * and the same renderer plays it. The same feeling and seed give the same
 * piece, so a piece can be sent as two words and a number.
 *
 * What makes it hold together is old: a few chords that lead into each other
 * with the least movement, one short melodic idea that comes back, moved and
 * varied, and parts that enter and leave.
 */
import { barsOf, laidOut, planned, sungOver } from "./after.js";
import { VIBES } from "./catalogue.js";
import { drumKit, GROOVES, grooveBass, grooveHit, stepAt, DRUMS, type Groove } from "./beat.js";
import { inCommon, type Habits } from "./habits.js";
import { voiced, type Harmony } from "./harmony.js";
import { MAJOR, MINOR } from "./keys.js";
import { seeded } from "./order.js";
import { byHand, STYLES, type Style } from "./styles.js";

export type Note = {
  /** Beats from the start. */
  at: number;
  beats: number;
  /** MIDI number; 60 is middle C. */
  note: number;
  /** 0–1. */
  loud: number;
};

export const VOICES = ["felt", "bell", "glass", "reed", "pluck"] as const;
export type Voice = (typeof VOICES)[number];

export type Score = {
  feeling: string;
  seed: number;
  /** "D minor", as `parseKey` reads it. */
  key: string;
  bpm: number;
  /** Beats to a bar; four where nothing is said. */
  metre?: 3 | 4;
  bars: number;
  /** The root of the chord in every bar, 0 = C, where the lowest note of the pad is not it. */
  roots?: number[];
  /** How a machine is to lay it out, from the beginning to the end. */
  lines?: { name: string; beats: number; drums: 0 | 1 | 2 | 3; bass: boolean }[];
  pad: Note[];
  lead: Note[];
  bass: Note[];
  voice: Voice;
  /** A groove's name, and the bars it plays from and to. */
  drums: { groove: string; from: number; to: number } | null;
  /** 0 dark to 1 bright. */
  bright: number;
  /** 0 dry to 1 a cathedral. */
  space: number;
  echo: number;
};

const SCALES = {
  major: MAJOR,
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  minor: MINOR,
  harmonic: [0, 2, 3, 5, 7, 8, 11],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
} as const;
type Scale = keyof typeof SCALES;

type Chance = () => number;
type Character = {
  scales: readonly Scale[];
  bpm: readonly [number, number];
  /** Degrees of the scale, one chord a bar (or two bars, when slow). */
  chords: readonly (readonly number[])[];
  /** Notes of the melody in a bar, about. */
  busy: number;
  /** The widest step the melody takes, in degrees. */
  leap: number;
  /** Middle of the melody. */
  high: number;
  voices: readonly Voice[];
  grooves: readonly (string | null)[];
  bright: number;
  space: number;
  echo: number;
  /** Bars a chord lasts. */
  slow: 1 | 2;
};

const CHARACTERS: Record<string, Character> = {
  Passionate: {
    scales: ["harmonic", "minor"],
    bpm: [84, 104],
    busy: 5,
    leap: 5,
    high: 72,
    slow: 1,
    chords: [
      [0, 3, 4, 0],
      [0, 5, 3, 4],
      [0, 6, 5, 4],
    ],
    voices: ["reed", "felt"],
    grooves: [null, "breakbeat"],
    bright: 0.6,
    space: 0.5,
    echo: 0.1,
  },
  Psychedelic: {
    scales: ["phrygian", "lydian", "mixolydian"],
    bpm: [92, 124],
    busy: 4,
    leap: 6,
    high: 70,
    slow: 2,
    chords: [
      [0, 1, 0, 6],
      [0, 6, 1, 0],
      [0, 1, 4, 1],
    ],
    voices: ["glass", "reed"],
    grooves: ["breakbeat", "house", "trip hop"],
    bright: 0.65,
    space: 0.6,
    echo: 0.7,
  },
  Dreamlike: {
    scales: ["lydian", "major"],
    bpm: [58, 76],
    busy: 2.5,
    leap: 4,
    high: 76,
    slow: 2,
    chords: [
      [0, 1, 0, 4],
      [3, 0, 1, 0],
      [0, 5, 3, 1],
    ],
    voices: ["bell", "glass"],
    grooves: [null, null, "heartbeat"],
    bright: 0.45,
    space: 0.85,
    echo: 0.55,
  },
  Melancholic: {
    scales: ["minor", "dorian"],
    bpm: [60, 78],
    busy: 3,
    leap: 3,
    high: 70,
    slow: 1,
    chords: [
      [0, 5, 2, 6],
      [0, 3, 5, 4],
      [0, 2, 3, 5],
    ],
    voices: ["felt", "reed"],
    grooves: [null, "trip hop"],
    bright: 0.35,
    space: 0.6,
    echo: 0.25,
  },
  Tender: {
    scales: ["major"],
    bpm: [66, 84],
    busy: 3,
    leap: 3,
    high: 72,
    slow: 1,
    chords: [
      [0, 4, 5, 3],
      [0, 2, 3, 4],
      [0, 5, 1, 4],
    ],
    voices: ["felt", "pluck"],
    grooves: [null],
    bright: 0.4,
    space: 0.5,
    echo: 0.15,
  },
  Serene: {
    scales: ["major", "lydian"],
    bpm: [54, 68],
    busy: 2,
    leap: 3,
    high: 72,
    slow: 2,
    chords: [
      [0, 3, 0, 4],
      [0, 5, 3, 0],
      [0, 1, 3, 0],
    ],
    voices: ["felt", "bell"],
    grooves: [null],
    bright: 0.3,
    space: 0.75,
    echo: 0.3,
  },
  Sacred: {
    scales: ["dorian", "major"],
    bpm: [50, 62],
    busy: 2,
    leap: 2,
    high: 67,
    slow: 1,
    chords: [
      [0, 3, 0, 4],
      [0, 6, 3, 0],
      [0, 4, 5, 3],
    ],
    voices: ["reed"],
    grooves: [null],
    bright: 0.35,
    space: 1,
    echo: 0,
  },
  Vast: {
    scales: ["lydian", "minor"],
    bpm: [56, 72],
    busy: 1.5,
    leap: 5,
    high: 74,
    slow: 2,
    chords: [
      [0, 4, 1, 0],
      [0, 5, 2, 6],
      [0, 2, 4, 1],
    ],
    voices: ["glass", "bell"],
    grooves: [null, "heartbeat"],
    bright: 0.5,
    space: 1,
    echo: 0.5,
  },
  Dark: {
    scales: ["phrygian", "harmonic", "minor"],
    bpm: [62, 88],
    busy: 2,
    leap: 4,
    high: 62,
    slow: 2,
    chords: [
      [0, 1, 0, 0],
      [0, 5, 1, 0],
      [0, 3, 1, 4],
    ],
    voices: ["reed", "glass"],
    grooves: [null, "dub", "trip hop"],
    bright: 0.2,
    space: 0.7,
    echo: 0.4,
  },
  Playful: {
    scales: ["mixolydian", "major"],
    bpm: [104, 126],
    busy: 6,
    leap: 4,
    high: 76,
    slow: 1,
    chords: [
      [0, 3, 0, 4],
      [0, 5, 1, 4],
      [0, 6, 3, 0],
    ],
    voices: ["pluck", "bell"],
    grooves: ["house", null],
    bright: 0.6,
    space: 0.3,
    echo: 0.25,
  },
};

/** The feelings it can compose for: the ten of `VIBES`. */
export const FEELINGS: readonly string[] = VIBES.filter((v) => v in CHARACTERS);

const TONICS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

export type ComposeOptions = {
  /** Any number; another one is another piece. */
  seed?: number;
  /** About how long. Default two and a half minutes. */
  seconds?: number;
  /** One of `STYLES`, whose groove and metre it is written for. */
  style?: string;
  /** A groove by name, false for no drums; left out, the manner decides, and else the feeling. */
  groove?: string | false;
  /** What recordings do (`habitsOf`): it moves from chord to chord as they do, at the pace of one of them, with a tune that steps as theirs. */
  after?: readonly Habits[];
  /** Beats to a bar, where it comes after recordings and has no drums. Left out, the manner decides, and else they do. */
  metre?: 3 | 4;
  /** Another tune over the same chords, where it comes after recordings: any number. */
  tune?: number;
  /** In a minor key, or in a major one; where nothing is said it is as they do, or as the feeling has it. */
  minor?: boolean;
};

export function compose(feeling: string, o: ComposeOptions = {}): Score {
  const c = CHARACTERS[feeling];
  if (!c) throw new Error(`no feeling called ${feeling}`);
  const seed = Math.abs(Math.floor(o.seed ?? 1));
  const manner = o.style ? STYLES[o.style] : undefined;
  if (o.style && !manner) throw new Error(`no manner called ${o.style}`);
  const grooves = manner?.grooves ?? [];
  if (o.groove === undefined && grooves.length)
    o = { ...o, groove: grooves[seed % grooves.length] as string };
  if (o.after?.length) {
    const hands = manner && !grooves.length;
    // a machine counts to four, whatever it has learned from
    const metre = o.metre ?? (o.style && !byHand(o.style) ? 4 : manner?.metre);
    return composeAfter(
      feeling,
      c,
      { ...o, ...(hands ? { groove: o.groove ?? false } : {}), ...(metre ? { metre } : {}) },
      o.after,
    );
  }
  let n = seed * 7919 + feeling.length * 104729;
  const chance = () => seeded(++n);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(chance() * a.length)] as T;

  const inMode = c.scales.filter((x) => (SCALES[x][2] === 3) === o.minor);
  const scaleName =
    o.minor === undefined
      ? pick(c.scales)
      : pick(inMode.length ? inMode : [o.minor ? ("minor" as const) : ("major" as const)]);
  const scale = SCALES[scaleName];
  const tonic = Math.floor(chance() * 12);
  const groove = o.groove === false ? null : (o.groove ?? pick(c.grooves));
  if (groove && !GROOVES[groove]) throw new Error(`no groove called ${groove}`);
  const g = groove ? (GROOVES[groove] as Groove) : null;
  let bpm = Math.round(c.bpm[0] + chance() * (c.bpm[1] - c.bpm[0]));
  if (g) bpm = Math.min(g.range[1], Math.max(g.range[0], bpm));

  // whole phrases of eight bars: a beginning, the idea, something else, the idea again, an end
  const phrase = 8;
  const phrases = Math.min(
    16,
    Math.max(4, Math.round((o.seconds ?? 150) / ((phrase * 240) / bpm))),
  );
  const bars = phrases * phrase;
  const plan = Array.from({ length: phrases }, (_, i) =>
    i === 0 ? "in" : i === phrases - 1 ? "out" : i % 3 === 2 ? "other" : "idea",
  );

  /** The scale's step `d` above the tonic nearest to a height. */
  const pitch = (d: number, around: number) => {
    const oct = Math.floor(d / 7);
    const p = tonic + (scale[((d % 7) + 7) % 7] as number) + 12 * oct;
    return p + 12 * Math.round((around - p) / 12);
  };
  const progA = pick(c.chords);
  const progB = pick(c.chords.filter((x) => x !== progA));

  const pad: Note[] = [];
  const bass: Note[] = [];
  const degreeAt: number[] = []; // the chord's root, for every bar
  let hands: number[] = [];
  const colour = chance() < 0.6 ? 6 : 8; // a seventh or a ninth on top
  for (let bar = 0; bar < bars; bar += c.slow) {
    const part = plan[Math.floor(bar / phrase)] as string;
    const prog = part === "other" ? progB : progA;
    const last = bar >= bars - c.slow;
    const d = last ? 0 : (prog[(bar / c.slow) % prog.length] as number);
    for (let b = bar; b < bar + c.slow; b++) degreeAt[b] = d;
    const wanted = last ? [d, d + 2, d + 4] : [d, d + 2, d + 4, d + colour];
    // each voice goes to the nearest note of the next chord: that is what makes chords flow
    const middle = hands.length ? hands : [55, 60, 64, 69];
    hands = wanted
      .map((x, i) => pitch(x, middle[Math.min(i, middle.length - 1)] as number))
      .map((p) => (p < 50 ? p + 12 : p > 74 ? p - 12 : p));
    hands = [...new Set(hands)].sort((a, b) => a - b);
    for (const p of hands)
      pad.push({
        at: bar * 4,
        beats: c.slow * 4 + 0.6,
        note: p,
        loud: part === "in" || part === "out" ? 0.5 : 0.62,
      });
    if (part !== "in" && !g)
      bass.push({ at: bar * 4, beats: c.slow * 4 - 0.2, note: pitch(d, 39), loud: 0.7 });
  }

  // the idea: two bars, a rhythm and a line, in steps of the scale from the chord's root
  type Motif = { at: number; beats: number; step: number }[];
  const makeMotif = (): Motif => {
    const count = Math.max(2, Math.round(c.busy * 2 * (0.8 + chance() * 0.4)));
    const grid = c.busy > 4 ? 0.5 : 1;
    const slots = Array.from({ length: 8 / grid }, (_, i) => i * grid);
    // strong beats are likelier; the first note is always there
    const chosen = new Set<number>([0]);
    for (let guard = 0; chosen.size < Math.min(count, slots.length - 1) && guard < 200; guard++) {
      const s = pick(slots);
      if (chance() < (s % 2 === 0 ? 0.9 : s % 1 === 0 ? 0.5 : 0.3)) chosen.add(s);
    }
    const at = [...chosen].sort((a, b) => a - b);
    let step = pick([0, 2, 4]);
    return at.map((a, i) => {
      if (i) {
        const by = chance() < 0.72 ? 1 : 2 + Math.floor(chance() * (c.leap - 1));
        step += chance() < 0.5 + step * 0.07 ? -by : by; // the further out, the likelier back
        step = Math.max(-4, Math.min(8, step));
        if (a % 4 === 0 && ((step % 7) + 7) % 2 === 1) step -= 1; // a note of the chord on the strong beats
      }
      return { at: a, beats: Math.min(((at[i + 1] ?? 8) - a) * 0.95, 4), step };
    });
  };
  const idea = makeMotif();
  const answer = makeMotif();
  const lead: Note[] = [];
  for (let p = 0; p < phrases; p++) {
    const part = plan[p] as string;
    if (part === "in") continue;
    for (let two = 0; two < phrase; two += 2) {
      const bar = p * phrase + two;
      // statement, statement, answer, and the last two bars breathe
      const rest = two === 6 || (part === "out" && two > 0);
      if (rest && (part === "out" || chance() < 0.7)) continue;
      const m = part === "other" ? answer : two === 4 ? answer : idea;
      const lift = part === "idea" && p > 3 && two === 2 ? 2 : 0;
      for (const x of m) {
        const root = degreeAt[Math.min(bars - 1, bar + Math.floor(x.at / 4))] as number;
        const base = pitch(root, c.high - 4);
        // steps are counted in the scale from the chord's root, so the shape stays and the notes fit
        const from = scale.findIndex((s) => (tonic + s) % 12 === ((base % 12) + 12) % 12);
        const deg = from + x.step + lift;
        const note =
          base -
          (scale[from] as number) +
          (scale[((deg % 7) + 7) % 7] as number) +
          12 * Math.floor(deg / 7);
        if (lift && chance() < 0.15) continue;
        lead.push({
          at: bar * 4 + x.at,
          beats: x.beats,
          note: Math.min(96, Math.max(36, note)),
          loud: (x.at % 4 === 0 ? 0.8 : 0.62) + chance() * 0.12,
        });
      }
    }
  }

  const minor = (scale[2] as number) === 3;
  return {
    feeling,
    seed,
    key: `${TONICS[tonic]} ${minor ? "minor" : "major"}`,
    bpm,
    bars,
    pad,
    lead,
    bass,
    voice: pick(c.voices),
    drums: groove ? { groove, from: phrase, to: bars - phrase / 2 } : null,
    bright: c.bright,
    space: c.space,
    echo: c.echo,
  };
}

/** What is sung after another in a piece of so many lines of eight bars (`planned`); over drums the tune lets them begin. */
const formOf = (lines: number, drums: boolean): string =>
  drums
    ? lines < 4
      ? "-aA".slice(0, Math.max(2, lines))
      : `-${formOf(lines - 1, false)}`
    : (["aA", "aA", "aA", "abA", "aAbA", "aAbAA", "aAbAbA", "aAbA-bA"][lines] ??
      `aAbA-${"bA".repeat(8).slice(0, lines - 6)}A`);

/** A piece that moves as the recordings do that it comes after. */
function composeAfter(
  feeling: string,
  c: Character,
  o: ComposeOptions,
  habits: readonly Habits[],
): Score {
  const h = inCommon(habits);
  const seed = Math.abs(Math.floor(o.seed ?? 1));
  // each has chances of its own: with other drums or in another metre it is still the same piece
  const stream = (k: number) => {
    let i = 0;
    const own = seed + k * 104729 + FEELINGS.indexOf(feeling) * 1299709;
    return () => seeded(Math.imul(own, 2654435761) + i++ * 7919);
  };
  const [outer, way, song, last] = [1, 2, 3 + 100 * (o.tune ?? 0), 4].map(stream) as [
    Chance,
    Chance,
    Chance,
    Chance,
  ];
  const pick = <T>(a: readonly T[], chance: Chance): T => a[Math.floor(chance() * a.length)] as T;
  const like = pick(h.each, outer);
  const theirs = outer() < h.minor;
  const minor = o.minor ?? theirs;
  const key = { root: Math.floor(outer() * 12), minor };
  const name = o.groove === false ? null : (o.groove ?? pick(c.grooves, outer));
  if (name && !GROOVES[name]) throw new Error(`no groove called ${name}`);
  const g = name ? (GROOVES[name] as Groove) : null;
  const metre = g ? 4 : (o.metre ?? like.metre);
  const machine = o.style && !byHand(o.style) ? (STYLES[o.style] as Style) : null;
  // nobody hears a beat of 40 or of 200: it is counted twice as fast, or half
  let pace = like.bpm * (0.95 + outer() * 0.1);
  while (pace > 132) pace /= 2;
  while (pace < 52) pace *= 2;
  const [slowest, fastest] = machine?.bpm ?? g?.range ?? [pace, pace];
  while (pace < slowest && Math.abs(Math.log2(pace / slowest)) > 0.5) pace *= 2;
  const bpm = Math.round(Math.min(fastest, Math.max(slowest, pace)));
  // over quick drums the music goes half as fast: it is written so, and every note lasts twice as long
  const twice = (metre * 60) / bpm < 1.745 ? 2 : 1;
  const bar = (metre * 60 * twice) / bpm;
  const wanted = (o.seconds ?? 150) / bar;
  const laid = machine ? laidOut(machine.form as Exclude<Style["form"], "played">, wanted) : null;
  const form = laid
    ? laid.map((x) => x.idea).join("")
    : formOf(Math.min(12, Math.max(2, Math.round((wanted - 8) / 8))), !!g);
  // over a beat that drives a chord has two bars
  const plan = planned(h, key, form, way, machine && g && bar < 2.2 ? 2 : 1);
  // three notes in a second are many, and one in four seconds is hardly a tune; a machine leaves more room
  const room = machine
    ? { song: 0.9, club: 0.75, beat: 0.8, drift: 0.7, played: 1 }[machine.form]
    : 1;
  const busy = Math.min(3 * bar, Math.max(bar / 2.5, 1.2, ((like.busy + c.busy) / 2) * room));
  const tune = sungOver(
    plan,
    { ...h, off: like.off },
    metre,
    { centre: c.high - 1, leap: c.leap, busy },
    song,
  );

  // four bars lead in, and four lead out; a machine has lines for that
  const chords = laid
    ? plan.chords
    : [...plan.chords.slice(0, 4), ...plan.chords, ...plan.chords.slice(-4)];
  const bars = chords.length;
  const hands = voiced(chords, 60);
  const pad: Note[] = [];
  const bass: Note[] = [];
  /** For how many bars the chord of this one stays, four at the most. */
  const held = (i: number): number => {
    let long = 1;
    while (
      (i + long) % 4 &&
      (chords[i + long] ?? { tones: [] }).tones.join() === (chords[i] as Harmony).tones.join()
    )
      long++;
    return long;
  };
  for (let i = 0; i < bars; i += held(i)) {
    const long = held(i);
    const edge = i < 4 || i >= bars - 4;
    for (const note of hands[i] as number[])
      pad.push({ at: i * metre, beats: long * metre + 0.6, note, loud: edge ? 0.5 : 0.62 });
    const root = (chords[i] as { root: number }).root;
    const low = 33 + ((root - 33 + 120) % 12);
    if (!g && i > 1) bass.push({ at: i * metre, beats: long * metre - 0.2, note: low, loud: 0.7 });
  }
  const lead = laid ? tune : tune.map((n) => ({ ...n, at: n.at + 4 * metre }));
  const spread = (l: Note[]) =>
    twice === 1 ? l : l.map((n) => ({ ...n, at: n.at * twice, beats: n.beats * twice }));
  return {
    feeling,
    seed,
    key: `${TONICS[key.root]} ${minor ? "minor" : "major"}`,
    bpm,
    ...(metre === 3 ? { metre } : {}),
    bars: bars * twice,
    roots: chords.flatMap((x) => (twice === 1 ? [x.root] : [x.root, x.root])),
    ...(laid
      ? {
          lines: laid.map(({ name: called, idea, drums, bass: low }) => ({
            name: called,
            beats: barsOf(idea) * metre * twice,
            drums,
            bass: low,
          })),
        }
      : {}),
    pad: spread(pad),
    lead: spread(lead),
    bass: spread(bass),
    voice: pick(c.voices, last),
    drums: name ? { groove: name, from: 4, to: bars * twice - 4 } : null,
    bright: c.bright,
    space: c.space,
    echo: c.echo,
  };
}

/** Everything wrong with a score somebody (or some model) wrote; empty when it can be played. */
export function checkScore(s: Score): string[] {
  const out: string[] = [];
  const num = (v: unknown, lo: number, hi: number, what: string) => {
    if (typeof v !== "number" || !(v >= lo && v <= hi)) out.push(`${what} must be ${lo} to ${hi}`);
  };
  num(s.bpm, 40, 220, "bpm");
  num(s.bars, 1, 256, "bars");
  num(s.bright, 0, 1, "bright");
  num(s.space, 0, 1, "space");
  num(s.echo, 0, 1, "echo");
  if (s.bpm >= 40 && scoreSeconds(s) > 900) out.push("longer than fifteen minutes");
  if (!VOICES.includes(s.voice)) out.push(`voice must be one of ${VOICES.join(", ")}`);
  if (s.lines && s.lines.reduce((x, l) => x + l.beats, 0) !== s.bars * (s.metre ?? 4))
    out.push("its lines are not as long as it is");
  if (s.drums && !Object.hasOwn(GROOVES, s.drums.groove))
    out.push(`no groove called ${s.drums.groove}`);
  for (const part of ["pad", "lead", "bass"] as const) {
    const notes = s[part];
    if (!Array.isArray(notes) || notes.length > 4000)
      out.push(`${part} must be a list of at most 4000 notes`);
    else if (
      !notes.every(
        (n) =>
          n.at >= 0 &&
          n.at < s.bars * (s.metre ?? 4) &&
          n.beats > 0 &&
          n.beats <= 64 &&
          n.note >= 21 &&
          n.note <= 108 &&
          n.loud >= 0 &&
          n.loud <= 1,
      )
    )
      out.push(`${part} has a note out of bounds`);
  }
  return out;
}

const TAIL = 5; // seconds for the room to ring out
export const scoreSeconds = (s: Score): number => (s.bars * (s.metre ?? 4) * 60) / s.bpm + TAIL;

/**
 * Set a score up in any audio context, to begin at `when`. What comes back puts
 * in the notes of a stretch of beats: an audio context works on every note it
 * knows of, also those to come, so a whole piece at once is many times slower
 * than a few bars at a time.
 */
export function playScore(
  ctx: BaseAudioContext,
  to: AudioNode,
  s: Score,
  when = 0,
): (from: number, to: number) => void {
  const problems = checkScore(s);
  if (problems.length) throw new Error(problems.join("; "));
  const beat = 60 / s.bpm;
  const dry = ctx.createGain();
  dry.connect(to);
  const music = ctx.createGain(); // what the kick makes room in
  music.connect(dry);
  if (s.space > 0) {
    const wet = ctx.createGain();
    wet.gain.value = s.space * 0.5;
    room(ctx, music, wet, 1.2 + s.space * 4);
    wet.connect(to);
  }
  const leadOut = ctx.createGain();
  leadOut.connect(music);
  if (s.echo > 0) {
    const delay = ctx.createDelay(2);
    const back = ctx.createGain();
    const wet = ctx.createGain();
    delay.delayTime.value = Math.min(1.9, beat * 0.75);
    back.gain.value = 0.25 + s.echo * 0.3;
    wet.gain.value = s.echo * 0.5;
    leadOut.connect(delay).connect(wet).connect(music);
    delay.connect(back).connect(delay);
  }
  const hz = (note: number) => 440 * Math.pow(2, (note - 69) / 12);
  const at = (n: Note) => when + n.at * beat;

  const within = (list: Note[], from: number, to: number) =>
    list.filter((n) => n.at >= from && n.at < to);
  // the notes of a stretch share a way out, cut once they have rung: an audio context goes on working on silent parts
  let open: { ends: number; ways: GainNode[] }[] = [];
  return (from, to) => {
    for (const x of open) if (x.ends < ctx.currentTime) x.ways.forEach((w) => w.disconnect());
    open = open.filter((x) => x.ends >= ctx.currentTime);
    const chordsOut = ctx.createGain();
    const lineOut = ctx.createGain();
    const kitOut = ctx.createGain();
    chordsOut.connect(music);
    kitOut.gain.value = 0.42;
    kitOut.connect(dry);
    lineOut.connect(leadOut);
    const held = Math.max(
      0,
      ...[s.pad, s.lead, s.bass].flatMap((l) => within(l, from, to).map((n) => n.at + n.beats)),
    );
    open.push({ ends: when + Math.max(held, to) * beat + 4, ways: [chordsOut, lineOut, kitOut] });

    for (const n of within(s.pad, from, to)) {
      const t = at(n);
      const len = n.beats * beat;
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.automationRate = "k-rate"; // a slow opening needs no new filter for every sample
      f.frequency.setValueAtTime(260 + s.bright * 500, t);
      f.frequency.linearRampToValueAtTime(500 + s.bright * 1900, t + len * 0.5);
      f.frequency.linearRampToValueAtTime(260 + s.bright * 500, t + len);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(n.loud * 0.085, t + Math.min(1.4, len * 0.35));
      g.gain.setValueAtTime(n.loud * 0.085, t + len * 0.72);
      g.gain.linearRampToValueAtTime(0, t + len + 0.5);
      for (const cents of [-6, 5]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = hz(n.note);
        osc.detune.value = cents;
        osc.connect(f);
        osc.start(t);
        osc.stop(t + len + 0.55);
      }
      f.connect(g).connect(chordsOut);
    }
    for (const n of within(s.bass, from, to)) {
      const t = at(n);
      const len = n.beats * beat;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(n.loud * 0.22, t + 0.06);
      g.gain.linearRampToValueAtTime(n.loud * 0.12, t + len * 0.7);
      g.gain.linearRampToValueAtTime(0, t + len);
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = hz(n.note);
      osc.connect(g).connect(chordsOut);
      osc.start(t);
      osc.stop(t + len + 0.02);
    }
    for (const n of within(s.lead, from, to))
      sing(ctx, lineOut, s.voice, hz(n.note), at(n), n.beats * beat, n.loud, s.bright);

    if (s.drums) {
      const kit = drumKit(ctx, kitOut);
      const g = GROOVES[s.drums.groove] as Groove;
      const root = TONICS.findIndex((x) => s.key.startsWith(x + " "));
      for (
        let step = Math.max(s.drums.from * 16, from * 4);
        step < Math.min(s.drums.to * 16, to * 4);
        step++
      ) {
        const t = when + stepAt(step, s.bpm, g.swing);
        for (const d of DRUMS) {
          const v = grooveHit(g, d, step % 32);
          if (!v) continue;
          kit.strike(d, t, v);
          if (d === "kick") {
            music.gain.setTargetAtTime(1 - g.duck * v, t, 0.005);
            music.gain.setTargetAtTime(1, t + 0.04, 0.07);
          }
        }
        const b = grooveBass(g, step % 32);
        if (b) kit.bass((root < 0 ? 9 : root) + b.semitones, t, (b.steps * 15) / s.bpm);
      }
    }
  };
}

/** One note of the melody. */
function sing(
  ctx: BaseAudioContext,
  to: AudioNode,
  voice: Voice,
  hz: number,
  t: number,
  len: number,
  loud: number,
  bright: number,
) {
  const out = ctx.createGain();
  out.connect(to);
  const part = (
    type: OscillatorType,
    times: number,
    level: number,
    attack: number,
    fade: number,
    detune = 0,
  ) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = hz * times;
    osc.detune.value = detune;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level * loud, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0002, t + attack + fade);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + attack + fade + 0.02);
  };
  if (voice === "felt") {
    // a soft piano: a few partials, the higher ones gone sooner
    [1, 2, 3, 4].forEach((k) =>
      part(
        "sine",
        k * (1 + 0.0004 * k * k),
        (0.2 * (k > 1 ? 0.4 + bright * 0.5 : 1)) / (k * k),
        0.006,
        Math.max(0.7, len + 1.4) / k,
      ),
    );
  } else if (voice === "bell") {
    [
      [1, 0.15],
      [2.76, 0.05],
      [5.4, 0.02],
    ].forEach(([k, v]) =>
      part("sine", k as number, v as number, 0.004, 3.2 / Math.sqrt(k as number)),
    );
  } else if (voice === "glass") {
    part("sine", 1, 0.13, 0.09, len + 1.6);
    part("sine", 2, 0.045 + bright * 0.03, 0.16, len + 1.1, 7);
  } else if (voice === "pluck") {
    part("triangle", 1, 0.24, 0.003, 0.55);
    part("sine", 2, 0.06, 0.003, 0.25);
  } else {
    // a reed or a bowed string: it swells, holds and trembles a little
    const osc = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const shake = ctx.createOscillator();
    const depth = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = hz;
    f.type = "lowpass";
    f.frequency.value = 700 + bright * 1500;
    shake.frequency.value = 5.1;
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(hz * 0.006, t + Math.min(0.6, len * 0.6));
    shake.connect(depth).connect(osc.frequency);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.13 * loud, t + Math.min(0.14, len * 0.3));
    g.gain.setValueAtTime(0.13 * loud, t + len * 0.8);
    g.gain.linearRampToValueAtTime(0, t + len + 0.25);
    osc.connect(f).connect(g).connect(out);
    for (const o of [osc, shake]) {
      o.start(t);
      o.stop(t + len + 0.3);
    }
  }
}

/**
 * A room of echoes that feed themselves (Schroeder, 1962), a little duller each
 * time round. A recorded or drawn room (a convolver) took most of the time a
 * piece needs to be made; this takes almost none.
 */
function room(ctx: BaseAudioContext, from: AudioNode, to: AudioNode, seconds: number) {
  const sides = ctx.createChannelMerger(2);
  sides.connect(to);
  [
    [0.0297, 0.0371, 0.0411, 0.0437],
    [0.0313, 0.0353, 0.0397, 0.0451],
  ].forEach((times, side) => {
    const sum = ctx.createGain();
    sum.gain.value = 0.25;
    for (const time of times) {
      const delay = ctx.createDelay(0.1);
      const back = ctx.createGain();
      const soft = ctx.createBiquadFilter();
      soft.type = "lowpass";
      soft.frequency.value = 3200;
      soft.Q.value = -3; // no bump at the corner: in a loop it would grow
      delay.delayTime.value = time;
      back.gain.value = Math.pow(0.001, time / seconds); // down by 60 dB after `seconds`
      from.connect(delay).connect(soft).connect(back).connect(delay);
      soft.connect(sum);
    }
    // two all-passes blur the single echoes into a tail
    let last: AudioNode = sum;
    for (const time of side ? [0.0053, 0.0019] : [0.0049, 0.0017]) {
      const into = ctx.createGain();
      const delay = ctx.createDelay(0.05);
      const back = ctx.createGain();
      const past = ctx.createGain();
      const out = ctx.createGain();
      delay.delayTime.value = Math.max(time, 256 / ctx.sampleRate);
      back.gain.value = 0.6;
      past.gain.value = -0.6;
      last.connect(into);
      into.connect(delay).connect(out);
      delay.connect(back).connect(into);
      into.connect(past).connect(out);
      last = out;
    }
    last.connect(sides, 0, side);
  });
}

/** The whole piece as sound, evened to a loudness that sits beside other music. Needs a browser's `OfflineAudioContext`. */
export async function renderScore(
  s: Score,
  o: { sampleRate?: number; progress?: (part: number) => void } = {},
): Promise<AudioBuffer> {
  const sampleRate = o.sampleRate ?? 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(scoreSeconds(s) * sampleRate), sampleRate);
  const put = playScore(ctx, ctx.destination, s);
  const stretch = 8; // beats
  put(0, stretch * 2);
  const beats = s.bars * (s.metre ?? 4);
  for (let b = stretch * 2; b < beats; b += stretch)
    void ctx.suspend(((b - stretch) * 60) / s.bpm).then(() => {
      o.progress?.(b / beats);
      put(b, b + stretch);
      void ctx.resume();
    });
  const b = await ctx.startRendering();
  let sum = 0;
  let peak = 0;
  for (let c = 0; c < 2; c++)
    for (const x of b.getChannelData(c)) {
      sum += x * x;
      peak = Math.max(peak, Math.abs(x));
    }
  const rms = Math.sqrt(sum / (2 * b.length));
  const by = rms > 0 ? Math.min(0.1 / rms, 0.89 / peak) : 1; // -20 dB on average, never above -1 dB
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = (d[i] as number) * by;
  }
  return b;
}

/** 16-bit WAV, for a file or an audio element. */
export function toWav(
  b: Pick<AudioBuffer, "length" | "sampleRate" | "numberOfChannels" | "getChannelData">,
  about: {
    title?: string;
    /** Who has to be named: it travels in the file. */ comment?: string;
  } = {},
): Uint8Array<ArrayBuffer> {
  const ch = b.numberOfChannels;
  const bytes = b.length * ch * 2;
  // RIFF INFO: name and comment, zero-ended, each to an even length
  const info = (
    [
      ["INAM", about.title],
      ["ICMT", about.comment],
    ] as const
  ).flatMap(([id, x]) => {
    if (!x) return [];
    const t = [...new TextEncoder().encode(x), 0];
    const size = [0, 8, 16, 24].map((s) => (t.length >> s) & 255);
    return [...[...id].map((c) => c.charCodeAt(0)), ...size, ...t, ...(t.length % 2 ? [0] : [])];
  });
  const more = info.length ? 12 + info.length : 0;
  const v = new DataView(new ArrayBuffer(44 + bytes + more));
  const text = (at: number, s: string) =>
    [...s].forEach((x, i) => v.setUint8(at + i, x.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + bytes + more, true);
  if (more) {
    text(44 + bytes, "LIST");
    v.setUint32(48 + bytes, 4 + info.length, true);
    text(52 + bytes, "INFO");
    info.forEach((x, i) => v.setUint8(56 + bytes + i, x));
  }
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, b.sampleRate, true);
  v.setUint32(28, b.sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, bytes, true);
  const data = Array.from({ length: ch }, (_, c) => b.getChannelData(c));
  let at = 44;
  for (let i = 0; i < b.length; i++)
    for (const d of data) {
      v.setInt16(at, Math.round(Math.max(-1, Math.min(1, d[i] as number)) * 32767), true);
      at += 2;
    }
  return new Uint8Array(v.buffer);
}
