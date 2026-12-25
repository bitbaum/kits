/**
 * The formula of a recording, as far as it can be counted: which chord follows which
 * from bar to bar, how far its tune steps, how much goes on in a bar. It is reckoned
 * once and small enough to keep for a whole library. From many of them comes what
 * stands out in somebody's music (`standsOut`), and new music that moves as theirs
 * does (`compose`, `after`).
 */
import { closeness, hasBeat } from "./ask.js";
import type { Track } from "./catalogue.js";
import { harmonyOf, scaleOf, type Harmony } from "./harmony.js";
import type { Heard } from "./hear.js";
import { plain } from "./names.js";
import { seeded } from "./order.js";
import { byHand, STYLES } from "./styles.js";

const mod = (n: number) => ((n % 12) + 12) % 12;
type Key = { root: number; minor: boolean };

/** How often each chord goes to each, from bar to bar. A chord is its place above the tonic and its kind: "0", "9m", "11o". */
export type Moves = Record<string, Record<string, number>>;

/** What one recording has of its own, in numbers. */
export type Habits = {
  bpm: number;
  /** 0 = its beat breathes, 1 = a machine. */
  steady: number;
  metre: 3 | 4;
  minor: boolean;
  /** As shares of its bars. */
  moves: Moves;
  /** The share of bars that bring another chord, and of chords that have a fourth note. */
  changes: number;
  rich: number;
  /** The share of what sounds that does not belong to the key. */
  outside: number;
  /** Notes of the tune to a bar; 0 where it has none. The share of them that is not on a beat. */
  busy: number;
  off: number;
  /** Semitones from the tune's low notes to its high ones. */
  span: number;
  /** How often the tune goes on by 0, 1, 2 … 12 semitones, as shares of its notes. */
  steps: number[];
};

const nameOf = (c: Harmony, key: Key): string => {
  const [r, third, fifth] = c.tones as [number, number, number];
  const kind = mod(fifth - r) === 6 ? "o" : mod(third - r) === 3 ? "m" : "";
  return `${mod(r - key.root)}${kind}`;
};
const short = (x: number) => Math.round(x * 1000) / 1000;
const mean = (l: readonly number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);

/** Its bars, from the first one that begins: how many, on which beat, and the chord of each. */
function barsIn(h: Heard) {
  const start = h.downs[0] ?? 0;
  const bars = Math.max(0, Math.floor((h.beats.length - 1 - start) / h.metre));
  return { start, bars, chords: harmonyOf(h, start, bars * h.metre, 0, h.metre) };
}

/** The chords of a recording as it goes along: from which second, and which, named as in `waysOf`. */
export function chordsHeard(h: Heard): { at: number; chord: string }[] {
  const { start, chords } = barsIn(h);
  return chords
    .map((c, i) => ({
      at: h.beats[start + i * h.metre] as number,
      chord: asInC(nameOf(c, h.key), h.key.minor),
    }))
    .filter((x, i, all) => x.chord !== all[i - 1]?.chord);
}

/** The habits of a recording; null for one that is too short to have any. */
export function habitsOf(h: Heard): Habits | null {
  const { bars, chords } = barsIn(h);
  if (bars < 4) return null;
  const names = chords.map((c) => nameOf(c, h.key));
  const moves: Moves = {};
  let changes = 0;
  names.slice(1).forEach((b, i) => {
    const a = names[i] as string;
    const from = (moves[a] ??= {});
    from[b] = (from[b] ?? 0) + 1;
    if (a !== b) changes++;
  });
  for (const next of Object.values(moves))
    for (const b of Object.keys(next)) next[b] = short((next[b] as number) / names.length);

  // the raised seventh of a minor key belongs to it
  const scale = [...scaleOf(h.key), ...(h.key.minor ? [mod(h.key.root - 1)] : [])];
  let beside = 0;
  let all = 1e-9;
  h.chroma.forEach((c, i) =>
    c.forEach((x, k) => {
      const much = x * x * (0.2 + (h.loud[i] ?? 0));
      all += much;
      if (!scale.includes(k)) beside += much;
    }),
  );

  const tune = h.tune ?? [];
  const steps = new Array<number>(13).fill(0);
  tune.slice(1).forEach((n, i) => {
    const by = Math.abs(n.note - (tune[i] as { note: number }).note);
    if (by <= 12) steps[by] = (steps[by] as number) + 1 / tune.length;
  });
  const high = tune.map((n) => n.note).sort((a, b) => a - b);
  // a note or two that were misheard make no range
  const at = (share: number) => high[Math.floor((high.length - 1) * share)] ?? 0;
  return {
    bpm: short(h.bpm),
    steady: short(h.steady),
    metre: h.metre,
    minor: h.key.minor,
    moves,
    changes: short(changes / names.length),
    rich: short(chords.filter((c) => c.tones.length > 3).length / chords.length),
    outside: short(beside / all),
    busy: short(tune.length / bars),
    off: short(mean(tune.map((n) => (Math.abs(n.at - Math.round(n.at)) > 0.07 ? 1 : 0)))),

    span: at(0.95) - at(0.05),
    steps: steps.map(short),
  };
}

/** What a pile of recordings has in common; each counts the same, a long one no more than a short one. */
export type Common = {
  /** The share of them that is in minor. */
  minor: number;
  /** The pace of each: one of them is taken, not their middle. */
  each: { bpm: number; metre: 3 | 4; busy: number; off: number }[];
  /** In major and in minor. */
  moves: [Moves, Moves];
  steps: number[];
  rich: number;
};

export function inCommon(list: readonly Habits[]): Common {
  const moves: [Moves, Moves] = [{}, {}];
  const steps = new Array<number>(13).fill(0);
  for (const h of list) {
    const into = moves[h.minor ? 1 : 0];
    for (const [a, next] of Object.entries(h.moves))
      for (const [b, n] of Object.entries(next)) {
        const from = (into[a] ??= {});
        from[b] = (from[b] ?? 0) + n;
      }
    h.steps.forEach((n, i) => (steps[i] = (steps[i] as number) + n));
  }
  const usual = { bpm: 80, metre: 4 as const, busy: 3, off: 0.3 };
  return {
    minor: list.length ? mean(list.map((h) => (h.minor ? 1 : 0))) : 0.5,
    each: list.length
      ? list.map((h) => ({
          bpm: h.bpm,
          metre: h.metre,
          busy: h.busy || usual.busy,
          off: h.busy ? h.off : usual.off,
        }))
      : [usual],
    moves,
    steps,
    rich: list.length ? mean(list.map((h) => h.rich)) : 0.3,
  };
}

/** How much of a recording each of its chords has, the most first. */
function sharesOf(moves: Moves): [string, number][] {
  const each = Object.entries(moves).map(([chord, next]): [string, number] => [
    chord,
    Object.values(next).reduce((a, b) => a + b, 0),
  ]);
  const all = each.reduce((a, x) => a + x[1], 0) || 1;
  return each.map(([chord, n]): [string, number] => [chord, n / all]).sort((a, b) => b[1] - a[1]);
}

/** Every recording on one map, whatever its key: a major one as if in C, a minor one as if in A minor. */
const asInC = (chord: string, minor: boolean): string =>
  chord.replace(/^\d+/, (at) => String(mod(Number(at) + (minor ? 9 : 0))));

/**
 * Where a chord lies on the circle of fifths. At its top are C and A minor, the two
 * homes; one step round is a chord that shares nearly all its notes, six steps is as far
 * as one can go. Major chords lie on the outer ring, minor ones inside, diminished ones
 * inside those, each beside the chords it is mostly heard with.
 */
export type Spot = { /** 0\u201311, clockwise. */ turn: number; ring: 0 | 1 | 2 };
export function onCircle(chord: string): Spot {
  const at = parseInt(chord, 10);
  // A minor lies under C; the seventh step without its root is part of the fifth
  const [ring, up] = chord.endsWith("m")
    ? ([1, 3] as const)
    : /o$/.test(chord)
      ? ([2, 8] as const)
      : ([0, 0] as const);
  return { turn: (mod(at + up) * 7) % 12, ring };
}

/**
 * What is written on a chord sheet: "C", "F\u266fm", "B\u00b0". `chord` is named as in `waysOf`;
 * with a key it is the chord that sounds in it.
 */
export function chordName(
  chord: string,
  key: { tonic: number; minor: boolean } = { tonic: 0, minor: false },
): string {
  const { turn, ring } = onCircle(chord);
  // counted in fifths from C, as notes are spelled: sharps lie above, flats below. What lies
  // farthest from home is F sharp where it is major and E flat where it is minor.
  const near = (n: number, most = 6) => (n > most ? n - 12 : n);
  const home = near((mod(key.tonic + (key.minor ? 3 : 0)) * 7) % 12);
  let root = home + near(turn, ring ? 5 : 6) + [0, 3, 4][ring]!;
  if (root > 10) root -= 12;
  if (root < -6) root += 12;
  const signs = Math.floor((root + 1) / 7);
  const letter = "FCGDAEB"[root + 1 - 7 * signs] as string;
  return (
    letter + (signs < 0 ? "\u266d" : "\u266f").repeat(Math.abs(signs)) + ["", "m", "\u00b0"][ring]!
  );
}

/** The ways between the chords of some recordings, for a picture of them on the circle of fifths. */
export type Ways = {
  /** The chords that carry it, the most heard first, with their share of the bars. */
  chords: ({ chord: string; share: number } & Spot)[];
  /** From one to another, the most walked first, with their share of all steps between these. */
  ways: { from: string; to: string; share: number }[];
  /** The share of the recordings that are at home in A minor, and not in C. */
  minor: number;
};

/** Of so many chords at most, and none that is hardly there. Each recording counts the same. */
export function waysOf(list: readonly Habits[], most = 12): Ways {
  const moves: Moves = {};
  for (const h of list)
    for (const [a, next] of Object.entries(h.moves))
      for (const [b, n] of Object.entries(next)) {
        const from = (moves[asInC(a, h.minor)] ??= {});
        const to = asInC(b, h.minor);
        from[to] = (from[to] ?? 0) + n;
      }
  const chords = sharesOf(moves)
    .filter((x) => x[1] > 0.015)
    .slice(0, most)
    .map(([chord, share]) => ({ chord, share, ...onCircle(chord) }));
  const there = new Set(chords.map((x) => x.chord));
  const ways = Object.entries(moves).flatMap(([from, next]) =>
    Object.entries(next)
      .filter(([to]) => from !== to && there.has(from) && there.has(to))
      .map(([to, share]) => ({ from, to, share })),
  );
  const sum = ways.reduce((x, y) => x + y.share, 0) || 1;
  return {
    chords,
    ways: ways.map((x) => ({ ...x, share: x.share / sum })).sort((a, b) => b.share - a.share),
    minor: list.length ? mean(list.map((h) => (h.minor ? 1 : 0))) : 0,
  };
}

/** How many chords it takes for four fifths of a recording. */
function carriedBy(h: Habits): number {
  let left = 0.8;
  const l = sharesOf(h.moves);
  for (const [i, x] of l.entries()) if ((left -= x[1]) <= 0) return i + 1;
  return l.length;
}

/**
 * What can be said of a recording by its habits, and the number it is said by; null
 * where it has none. That one counts in three is not among them: where nothing keeps
 * the beat, as in an old choir, the bar is a guess.
 */
const TRAITS = {
  /** Quick, or slow; only where there is a beat to count. */
  quick: (h) => (h.steady >= 0.5 ? h.bpm : null),
  /** The beat stands like a clock, or breathes. */
  steady: (h) => h.steady,
  minor: (h) => (h.minor ? 1 : 0),
  /** A few chords that carry nearly all of it, or many. */
  chords: (h) => carriedBy(h),
  /** Another chord with every bar, or one that stays. */
  changes: (h) => h.changes,
  /** Chords of four notes, or plain ones. */
  rich: (h) => h.rich,
  /** Notes from outside the key. */
  outside: (h) => h.outside,
  /** Notes of the tune in a second: many, or space between them. */
  busy: (h) => (h.busy ? (h.busy * h.bpm) / (60 * h.metre) : null),
  /** The tune goes from very low to very high, or keeps to a few notes. */
  span: (h) => (h.busy ? h.span : null),
  /** It walks to the next note of the scale. */
  steps: (h) => (h.busy ? (h.steps[1] ?? 0) + (h.steps[2] ?? 0) : null),
  /** It jumps a fourth or more. */
  leaps: (h) => (h.busy ? h.steps.slice(5).reduce((a, b) => a + b, 0) : null),
  /** It says a note again. */
  same: (h) => (h.busy ? (h.steps[0] ?? 0) : null),
} satisfies Record<string, (h: Habits) => number | null>;
export type Trait = keyof typeof TRAITS;
export const TRAIT_NAMES = Object.keys(TRAITS) as Trait[];
/** Of two that say nearly the same only the one that says it louder is told. */
const KIN: Partial<Record<Trait, string>> = {
  steps: "going on",
  leaps: "going on",
  chords: "colour",
  outside: "colour",
};

export type Standing = {
  trait: Trait;
  /** More of it than others have, or less. */
  more: boolean;
  /** Where they lie among all: 0 has less of it than every other, 1 more, 0.5 is the middle. */
  place: number;
  /** The middle of these recordings, and of all: a share, a tempo, notes a second, semitones, how many chords. */
  own: number;
  usual: number;
  /** How far beyond what so many recordings taken at random would do; from 2 on it is hardly chance. */
  sure: number;
};

/**
 * What stands out in some recordings against all of a library, the clearest first:
 * "walks step by step", "stays on a chord". It is said of these recordings. It is no
 * proof of who wrote them: three quarters of what makes somebody is in no such number.
 */
export function standsOut(
  own: readonly Habits[],
  all: readonly Habits[],
  o: { most?: number; least?: number } = {},
): Standing[] {
  const found = TRAIT_NAMES.flatMap((trait): Standing[] => {
    const of = (l: readonly Habits[]) => l.flatMap((h) => TRAITS[trait](h) ?? []);
    const mine = of(own);
    const theirs = of(all).sort((a, b) => a - b);
    if (mine.length < own.length / 2 || !mine.length || theirs.length < 8) return [];
    /** 0 = less than everybody, 1 = more; where many are the same, the middle of them. */
    const place = (x: number) =>
      (theirs.filter((y) => y < x).length + theirs.filter((y) => y <= x).length) /
      (2 * theirs.length);
    const spread = Math.sqrt(mean(theirs.map((x) => (place(x) - 0.5) ** 2)));
    const by = mean(mine.map(place)) - 0.5;
    const sure = spread ? (Math.abs(by) * Math.sqrt(mine.length)) / spread : 0;
    return [{ trait, more: by > 0, place: 0.5 + by, own: mean(mine), usual: mean(theirs), sure }];
  }).sort((a, b) => b.sure - a.sure);
  const told = new Set<string>();
  return found
    .filter((x) => {
      const kin = KIN[x.trait] ?? x.trait;
      if (x.sure < (o.least ?? 1.3) || told.has(kin)) return false;
      told.add(kin);
      return true;
    })
    .slice(0, o.most ?? 3);
}

/**
 * The recordings new music of a feeling is to move like. A manner that is somebody's
 * ("slow waltz" is Satie's) learns from theirs, and where there are few of them from
 * what comes nearest; else it is a handful of those that feel so, another handful for
 * every number. What is played by hand does not learn from drum machines.
 */
export function learnFrom<T extends Track>(
  tracks: readonly T[],
  o: { feeling: string; style?: string; seed?: number; most?: number },
): T[] {
  const most = o.most ?? 8;
  const who = o.style && STYLES[o.style]?.after;
  const pool = o.style && byHand(o.style) ? tracks.filter((t) => !hasBeat(t)) : tracks;
  const feels = (t: T) => Number(t.vibes?.includes(o.feeling) ?? false);
  const theirs = who ? pool.filter((t) => plain(t.composer).split(" ").includes(plain(who))) : [];
  if (theirs.length) {
    const near = pool
      .filter((t) => !theirs.includes(t))
      .map((t) => ({ t, by: closeness(t, theirs) }))
      .sort((a, b) => b.by - a.by)
      .slice(0, Math.max(0, 4 - theirs.length))
      .map((x) => x.t);
    return [...theirs.sort((a, b) => feels(b) - feels(a)), ...near].slice(0, most);
  }
  const so = pool.filter(feels);
  return (so.length ? so : [...pool])
    .map((t, i) => ({ t, by: seeded(Math.imul((o.seed ?? 1) + 1, 2654435761) + i * 7919) }))
    .sort((a, b) => a.by - b.by)
    .slice(0, most)
    .map((x) => x.t);
}
