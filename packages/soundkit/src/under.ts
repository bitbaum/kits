/**
 * Drums under a recording that fit it: which, how fast, where they come in,
 * which of them play where, how loud, and on what note their bass is.
 *
 * All of it is decided before the first stroke, from what was heard in the
 * recording (hear.ts), and every decision carries its reason, so that a page can
 * say why. The drum machine asks the plan at every step (`Beat.setGuide`).
 *
 *   const plan = planUnder(track, heard);
 *   beat.setGroove(plan.groove, plan.bpm);
 *   beat.setGuide((when) => plan.at(beatOf(when), begun));
 *
 * Over the 185 recordings of Klangy a bass that stayed on the home note was not
 * among the four strongest notes of the moment in one beat of four, and drums of
 * one loudness were 11 dB louder beside one passage than beside another. A bass
 * that goes with the chord is right in 96 of 100, and drums that go with the
 * passage stay within 2 dB of where they were meant to be.
 */
import { GIVES, GROOVES, grooveFor, tempoFor, TICKS, type Groove } from "./beat.js";
import type { Track } from "./catalogue.js";
import { isEven, keepsTime } from "./grid.js";
import type { Heard } from "./hear.js";
import { hasDrums, type Sound } from "./sound.js";
import { isSoft } from "./fit.js";

/** What the drums do at one moment. */
export type Cue = {
  /** 0 to 1: how many of the drums play. 0: none, a third: only what ticks, 1: all. */
  full: number;
  /** How loud, against the level that was set: 1 is as it was set. */
  loud: number;
  /** The note the bass stands on, 0 = C. Null: no bass here. */
  root: number | null;
  /** The last beats before more of them come in. */
  fill: boolean;
};

export type Part = {
  /** The beats of the recording it goes over. */
  from: number;
  to: number;
  full: number;
  /** How loud the recording is here against all of it, in dB. */
  dB: number;
};

/** Why something was decided. The words for it belong to the page. */
export type UnderWhy =
  /** They walk with its beat; half or twice as fast counts too (`times`). */
  | "same time"
  /** Whoever plays is drawn along them a little. */
  | "drawn"
  /** Nothing in it strikes: the drums give the time, and nothing falls out of it. */
  | "floats"
  /** It strikes, but nobody knows when: these drums cannot fit. */
  | "lost";

export type UnderPlan = {
  groove: string;
  bpm: number;
  /** How many beats of the drums fall on one of the recording: 0.5, 1 or 2. Null where they do not walk together. */
  times: number | null;
  why: UnderWhy;
  metre: 3 | 4;
  /** It counts each beat in threes, so nothing may tick between them. */
  thirds: boolean;
  /** It has a bass of its own, and the drums bring none. */
  ownBass: boolean;
  parts: Part[];
  /** The first beat at which all of them are in when they are started at `begun`. */
  allIn(begun: number): number;
  at(beat: number, begun?: number): Cue;
};

/** Bars to a part: as long as a thought in most music. */
const BARS = 4;
/** Under somebody who plays, the drums stand so far behind, in dB. */
const BEHIND = -6;
/** They follow a passage so far down and up. Beyond it a pause would be as loud as its echo. */
const DOWN = -11;
const UP = 4;

const mean = (l: readonly number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
const rms = (l: readonly number[]) => Math.sqrt(mean(l.map((v) => v * v)));
const dB = (v: number) => 20 * Math.log10(Math.max(v, 0.02));

/** The note the chord of each two beats stands on, 0 = C: one that has its fifth and a third above it, before one that is only loud. */
export function rootsOf(h: Pick<Heard, "chroma" | "low">): number[] {
  const out: number[] = [];
  for (let i = 0; i < h.chroma.length; i += 2) {
    const a = h.chroma[i] as number[];
    const b = h.chroma[i + 1] ?? a;
    const both = a.map((v, k) => v + (b[k] as number));
    const at = (k: number) => both[k % 12] as number;
    let best = 0;
    let top = -1;
    for (let r = 0; r < 12; r++) {
      const under = (h.low[i] === r ? 0.4 : 0) + (h.low[i + 1] === r ? 0.2 : 0);
      const v = at(r) + 0.7 * at(r + 7) + 0.4 * Math.max(at(r + 3), at(r + 4)) + under;
      if (v > top) {
        top = v;
        best = r;
      }
    }
    out.push(best);
  }
  return out;
}

/** The drums that suit it, or `groove`, in the time it has. */
function timeOf(t: Track | null, h: Heard, groove?: string) {
  const knows = keepsTime(h);
  // what was heard knows more than the catalogue, and knows somebody's own file too
  const known: Partial<Sound> = { ...t?.sound };
  delete known.bpm;
  delete known.tempo;
  const time = knows ? (isEven(h) ? { bpm: h.bpm } : { tempo: h.bpm }) : {};
  const name = groove ?? grooveFor({ ...t, sound: { ...known, ...time } } as Track);
  const g = GROOVES[name] as Groove;
  const to = tempoFor(g, knows ? h.bpm : undefined, isEven(h) ? 0 : GIVES);
  const why: UnderWhy = to.follows
    ? isEven(h)
      ? "same time"
      : "drawn"
    : isSoft(h)
      ? "floats"
      : "lost";
  // a person's beats are drawn along: how many of theirs go on one of the drums'
  const times = to.follows ? 2 ** Math.round(Math.log2(to.bpm / h.bpm)) : null;
  return { name, bpm: to.bpm, times, why };
}

export function planUnder(t: Track | null, h: Heard, groove?: string): UnderPlan {
  const { name, bpm, times, why } = timeOf(t, h, groove);
  const roots = rootsOf(h);
  const long = BARS * h.metre;
  const first = (h.downs[0] ?? 0) % long;
  const all = dB(rms(h.loud));
  const parts: Part[] = [];
  for (let from = first ? first - long : 0; from < h.beats.length; from += long) {
    const a = Math.max(0, from);
    const to = Math.min(h.beats.length, from + long);
    if (to - a < h.metre && parts.length) {
      (parts.at(-1) as Part).to = to;
      continue;
    }
    const here = dB(rms(h.loud.slice(a, to))) - all;
    // a passage that is played softly gets few of them, and one that nobody can count none
    let full = here < -9 ? 0.2 : here < -4.5 ? 0.45 : here < -1.5 ? 0.75 : 1;
    if (why === "drawn" && !isSoft(h) && trustIn(h, a, to) < 0.34) full = 0;
    if (why === "floats") full = Math.min(full, 0.75);
    parts.push({ from: a, to, full, dB: Math.round(here * 10) / 10 });
  }
  // one part without drums between two that have them is a hole and no breath
  parts.forEach((p, i) => {
    if (!p.full && parts[i - 1]?.full && parts[i + 1]?.full) p.full = TICKS;
  });
  const partAt = (beat: number) =>
    parts.find((p) => beat < p.to) ?? (parts.at(-1) as Part | undefined);
  const ownBass = hasDrums(t?.sound) && isEven(h);
  const back = isEven(h) ? 0 : BEHIND;
  const allIn = (begun: number) => {
    const p = partAt(begun);
    // begun on the first beats of a part, they are all there at once
    return !p || begun - p.from < 1 ? begun : p.to;
  };
  return {
    groove: name,
    bpm,
    times,
    why,
    metre: h.metre,
    thirds: !!h.thirds,
    ownBass,
    parts,
    allIn,
    at(beat, begun = 0) {
      const i = parts.findIndex((p) => beat < p.to);
      const p = parts[i < 0 ? parts.length - 1 : i];
      if (!p) return { full: 1, loud: 1, root: null, fill: false };
      const next = i < 0 ? undefined : parts[i + 1];
      const waits = beat < allIn(begun) - 1e-6;
      const full = waits ? Math.min(TICKS, p.full || TICKS) : p.full;
      const then = waits || !next ? (next?.full ?? 0) : next.full;
      // from one loudness to the next over the last bar
      const into = next ? Math.min(1, Math.max(0, (beat - (p.to - h.metre)) / h.metre)) : 0;
      const by = p.dB + ((next?.dB ?? p.dB) - p.dB) * into + back;
      return {
        full,
        loud: 10 ** (Math.min(UP, Math.max(DOWN, by)) / 20),
        root: ownBass || full < 0.4 ? null : (roots[Math.max(0, Math.floor(beat / 2))] ?? null),
        fill: !!next && beat >= p.to - 1 && then > full + 0.2,
      };
    },
  };
}

/** 0 to 1: how surely the beats from one to another are where it strikes. 1 where it was not measured. */
export function trustIn(h: Pick<Heard, "trust">, from: number, to: number): number {
  if (!h.trust?.length) return 1;
  // each covers sixteen beats, eight after the one before
  const some = h.trust.filter((_, i) => i * 8 < to && i * 8 + 16 > from);
  return some.length ? mean(some) : (h.trust.at(-1) as number);
}
