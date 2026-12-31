/**
 * Two recordings at once: in whose time, what of each is heard, and what has to
 * change so that they go together.
 *
 * Being alike is not the question here (`matcher` answers that one, for what
 * comes AFTER a piece). A nocturne and a slow electronic beat have nothing in
 * common, and that is why they go together: one has the tune, the other the
 * beat. Three things decide:
 *
 *   time     whatever is struck is heard falling in time or out of it. Two
 *            machines run in step once their speeds are equal. Somebody who
 *            plays is drawn along the other's beat, where their own beats are
 *            surely known (`Heard.sure`). A choir or a bowed string strikes
 *            nothing that could fall out of time (`Heard.hard`), and floats.
 *            Everything else comes after a piece and never over it.
 *   harmony  two whole harmonies at once are rough, whatever their keys are. On
 *            894 pairs of recordings how rough they are had nothing to do with
 *            how far their notes agree (rank correlation 0.04), and moving one
 *            by up to three semitones changed it by a tenth. So one of them
 *            stands in front, and of the other there are only the drums, or it
 *            lies quietly below. Notes that agree are worth something on top.
 *   voices   two at once are noise.
 *
 * `fitOver` says how they stand to each other as they are, and what to do about
 * it. All of it can be done to a recording while it plays.
 */
import { chaptersOf } from "./chapters.js";
import { gridOf, KNOWN, LOCKS, secondsAt, syncRate } from "./grid.js";
import type { Heard } from "./hear.js";

export { LOCKS };
/** As much as two parts of one piece rub: up to here notes agree. */
export const AGREE = 0.115;
/** As much as a piece rubs against itself a semitone up. */
export const RUBS = 0.24;
/**
 * Semitones a recording's notes are moved by themselves, up or down, at most. In
 * 1,557 recorded DJ mixes 2.5 plays in 100 were moved to another key at all (Kim
 * et al., ISMIR 2020): where one semitone is not enough, another record is the
 * answer. A hand may still move one further.
 */
export const NOTES_MOST = 1;
/** A recording is bent by a fifth of its speed at most: further, and it is no longer itself. */
const BEND_MOST = 0.2;
/** Where strokes rise by less than so many dB, nothing can be heard falling out of time. */
export const SOFT = 7;
/** With more notes in it than this a recording has a harmony of its own, and not only drums. */
const FULL = 0.3;

export type NotesFit = "agree" | "moved" | "rub";
/**
 * `step` two machines at one speed. `drawn` one of them, or both, is somebody
 * playing, and is drawn along the other's beat. `floats` one of them strikes
 * nothing that could fall out of time. `apart` they cannot be brought into one
 * time.
 */
export type BeatFit = "step" | "drawn" | "floats" | "apart";
/**
 * What of the new one is heard beside the one that plays: `whole` all of it.
 * `drums` only its drums, until it is alone. `over` it stands in front, and the
 * one that plays gives way: only its drums stay, or it goes on quietly. `under`
 * it lies quietly below. `after` nothing: it comes when the other one goes.
 */
export type Comes = "whole" | "drums" | "over" | "under" | "after";
export type RoomFit = "clear" | "basses" | "voices";

/** What is turned on a deck so that both have room: -1 to 1 for the bands, 0 to 1 for the loudness; `drums` -1 takes its drums out, `music` -1 everything else. */
export type Made = {
  low: number;
  mid: number;
  high: number;
  level: number;
  drums: number;
  music: number;
};
export const AS_IT_IS: Made = Object.freeze({
  low: 0,
  mid: 0,
  high: 0,
  level: 1,
  drums: 0,
  music: 0,
});

export type Fit = {
  /** 0–1: how well the two stand together as they were recorded, and with the changes. */
  before: number;
  after: number;
  /** What of the new one is heard, and so what of the other. */
  comes: Comes;
  notes: { is: NotesFit; semitones: number; before: number; after: number };
  /** `rate` is the speed the new one is played at; `leads` whose time it is, 1 the new one's. */
  beat: { is: BeatFit; rate: number; bpm: number; leads: 0 | 1 | null };
  room: { is: RoomFit };
  /** The second of the new recording to start from. */
  from: number;
  /**
   * What of the new one begins on the very beat the way over ends on
   * (`FitOptions.beats`): where it breaks loose, a full part, or nothing in
   * particular.
   */
  lands: "drop" | "full" | null;
  /** For the one that plays, and for the new one. */
  make: readonly [Made, Made];
};

export type PlayingNow = {
  heard: Heard;
  /** The second of the recording at which the other is to come in. */
  at: number;
  /** Speed and semitones it is being played with. */
  rate?: number;
  shift?: number;
  sings?: boolean;
  /** How much of it its drums are, where they can be taken out of it (`Sound.drums`, `hasDrums`). */
  drums?: number;
};

export type FitOptions = {
  /** Semitones it may be moved, up or down. Default `NOTES_MOST`. */
  most?: number;
  /** Seconds that are compared. Default 16. */
  seconds?: number;
  /** Where the new one starts: anywhere it fits best (0), or at its beginning (1). Default 0.5: somewhere in its first two fifths. */
  early?: number;
  /** It plays already, and is at this second when the other is at `at`: only its notes and its room are still open. */
  from?: number;
  /**
   * How many beats the way over to it lasts, in the beats of the one that
   * plays. With it, a place counts for more where a full part of the new one
   * begins right after them: it opens up on the beat the old one is gone. Only
   * two that go in step can be aimed at each other like that.
   */
  beats?: number;
};

/** Bars to a phrase: a record's chapters lie on them (`chaptersOf`). */
const PHRASE = 8;
/** One of its own chapters begins where it comes in. */
const BEGINS = 0.12;
/** It breaks loose, or a full part of it begins, on the beat the way over ends on: worth so much where what leads up to it is all there. */
const LANDS_DROP = 0.9;
const LANDS_FULL = 0.45;
/** On the beat the old one is gone the new one is thin: the room would be empty. */
const ALONE = 0.3;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One second of a recording: which notes sound (the weak ones are overtones and pedal), how loud, how much bass. */
type Second = { notes: number[]; loud: number; bass: number };
const kept = new WeakMap<Heard, Second[]>();

function secondsOf(h: Heard): Second[] {
  const known = kept.get(h);
  if (known) return known;
  const n = Math.max(1, Math.ceil(h.seconds));
  const out = Array.from({ length: n }, () => ({
    notes: new Array<number>(12).fill(0),
    loud: 0,
    bass: 0,
    w: 0,
  }));
  h.beats.forEach((from, i) => {
    const to = h.beats[i + 1] ?? Math.min(h.seconds, from + 1);
    const loud = h.loud[i] ?? 0;
    for (let s = Math.max(0, Math.floor(from)); s < Math.min(n, Math.ceil(to)); s++) {
      const part = Math.min(to, s + 1) - Math.max(from, s);
      const o = out[s];
      if (part <= 0 || !o) continue;
      o.w += part;
      o.loud += part * loud;
      o.bass += part * (h.bass[i] ?? 0);
      h.chroma[i]?.forEach(
        (v, k) => (o.notes[k] = (o.notes[k] as number) + v * part * (0.15 + loud)),
      );
    }
  });
  const done = out.map(({ notes, loud, bass, w }) => {
    const top = Math.max(...notes) || 1;
    return {
      notes: notes.map((v) => (v / top > 0.4 ? v / top : (0.25 * v) / top)),
      loud: w ? loud / w : 0,
      bass: w ? bass / w : 0,
    };
  });
  kept.set(h, done);
  return done;
}

/** How much two sets of notes lie a semitone apart, the second moved up by `up`: 0 none of them, about 0.24 for a piece against itself a semitone up. */
export function rubOf(a: readonly number[], b: readonly number[], up = 0): number {
  let sa = 0;
  let sb = 0;
  let s = 0;
  for (let k = 0; k < 12; k++) {
    const x = a[k] ?? 0;
    sa += x;
    sb += b[k] ?? 0;
    s += x * ((b[(k - up + 37) % 12] ?? 0) + (b[(k - up + 35) % 12] ?? 0));
  }
  return sa && sb ? s / (sa * sb) : 0;
}

/** All the notes of a recording as twelve strengths, the loud places counting most. */
export function notesOf(h: Heard): number[] {
  const sum = new Array<number>(12).fill(0);
  for (const s of secondsOf(h))
    s.notes.forEach((v, k) => (sum[k] = (sum[k] as number) + v * (0.15 + s.loud)));
  const top = Math.max(...sum) || 1;
  return sum.map((v) => v / top);
}

/** What notes do matters only as far as there are notes: drums rub with nothing. */
const pitched = (a: number, b: number) => clamp((a * b) / 0.5, 0.35, 1);

/** 0–1 out of how much two recordings rub. */
export const notesScore = (rub: number): number => clamp((0.25 - rub) / 0.17, 0, 1);

/** What has to be known of a recording's time (`Heard`, or a `Sound` turned into it). */
export type Time = { steady: number; bpm: number; sure?: number; hard?: number };
const isKnown = (t: Time) => t.steady >= LOCKS || (t.sure ?? 0) >= KNOWN;
/** Nothing in it is struck so that it could be heard falling out of time. */
export const isSoft = (t: Time): boolean => t.hard !== undefined && t.hard < SOFT;

/** In whose time two recordings can be heard together, and the speed the second one is played at for it. */
export function beatsOf(a: Time, b: Time, rate = 1): Fit["beat"] {
  const theirs = a.bpm * rate;
  const even = [a.steady >= LOCKS, b.steady >= LOCKS] as const;
  if (isKnown(a) && isKnown(b)) {
    const r = syncRate(b.bpm, theirs, BEND_MOST);
    if (r !== null)
      return {
        is: even[0] && even[1] ? "step" : "drawn",
        rate: r,
        bpm: theirs,
        // a machine leads, and of two people the one who is playing already
        leads: even[1] && !even[0] ? 1 : 0,
      };
  }
  const bpm = even[0] ? theirs : even[1] ? b.bpm : 0;
  return { is: isSoft(a) || isSoft(b) ? "floats" : "apart", rate: 1, bpm, leads: null };
}

/** One of two recordings, as far as it decides what of them is heard together. */
export type Side = Time & { tonal: number; drums?: number | boolean; sings?: boolean };

/** What of `b` is heard beside `a`, once it is known in whose time (`beatsOf`). */
export function comesAs(a: Side, b: Side, beat: BeatFit): Comes {
  if (beat === "apart" || (a.sings && b.sings)) return "after";
  if (a.tonal <= FULL || b.tonal <= FULL) return "whole";
  if (b.drums) return "drums";
  if (a.drums) return "over";
  // neither has drums to give: what is soft lies below what is struck
  if (isSoft(b)) return "under";
  return isSoft(a) ? "over" : "after";
}

/** So far a record steps back for another's tune: its drums stay as they are. */
const BACK = -0.7;
/** A beat is heard so much below the tune it carries, and a ground below what lies on it, in dB. */
const CARRIES = -4;
const BELOW = -9;
/** Drums are short: they sound so much fainter than their share of a recording says, in dB. */
const SHORT = -3;
/** From here on a recording has a bass that another one's would be mud with. */
const BASS = 0.22;

/**
 * How `b` fits over `a` from the second `a.at` on: as recorded, and made to fit.
 */
export function fitOver(
  a: PlayingNow,
  b: Pick<PlayingNow, "heard" | "sings" | "drums">,
  o: FitOptions = {},
): Fit {
  const span = Math.max(4, Math.round((o.seconds ?? 16) / 2));
  const early = o.early ?? 0.5;
  const speed = a.rate ?? 1;
  const shift = a.shift ?? 0;
  const beat = beatsOf(a.heard, b.heard, speed);
  const comes = comesAs({ ...a.heard, ...a }, { ...b.heard, ...b }, beat.is);
  // of drums alone the notes say nothing, and who comes after comes as they are
  const alone = comes === "drums" || comes === "after";
  const most = alone ? 0 : (o.most ?? NOTES_MOST);
  /** How much of the two harmonies is heard at once, 0 to 1. */
  const both = alone ? 0 : comes === "over" && a.drums ? 1 + BACK : 1;
  const mine = secondsOf(b.heard);
  const theirs = secondsOf(a.heard);
  const soft = pitched(a.heard.tonal, b.heard.tonal);
  const whole = [notesOf(a.heard), notesOf(b.heard)] as const;

  const heardAt = (list: Second[], t: number) => list[clamp(Math.floor(t), 0, list.length - 1)];
  /** What rubs over the next seconds, and what would if the whole pieces lay over each other. */
  const rub = (from: number, up: number, rate: number) => {
    let s = 0;
    let w = 1e-6;
    for (let i = 0; i < span; i++) {
      const x = heardAt(theirs, a.at + (i * 2 + 1) * speed);
      const y = heardAt(mine, from + (i * 2 + 1) * rate);
      if (!x || !y) continue;
      const loud = Math.sqrt(x.loud * y.loud) + 0.02;
      s += loud * rubOf(x.notes, y.notes, up - shift);
      w += loud;
    }
    return soft * (0.7 * (s / w) + 0.3 * rubOf(whole[0], whole[1], up - shift));
  };

  // where it can come in: on the first beat of a bar that has enough after it
  const grid = gridOf(b.heard);
  const need = span * 2 * beat.rate;
  const phrases = new Set(b.heard.phrases.map((p) => p.from));
  // and enough of the piece: who comes in shortly before the end is gone before anybody knows them
  const latest = Math.min(b.heard.seconds * Math.max(0, 1 - 1.15 * early), b.heard.seconds - need);
  const downs = b.heard.downs.filter((d) => secondsAt(grid, d) <= latest || d === b.heard.downs[0]);
  const every = Math.max(1, Math.ceil(downs.length / 40));
  const places = downs.filter((d, i) => i % every === 0 || phrases.has(d));
  // A record that is laid over another turns its pages with it. Where it is
  // built in chapters it comes in on the first bar of one of its own phrases,
  // and not in what is its way out: one that begins in the middle of a phrase
  // changes in the middle of the other's, and that is heard as chance.
  const built = comes === "after" ? [] : chaptersOf(b.heard);
  const long = PHRASE * (b.heard.metre || 4);
  const origin = (b.heard.downs[0] ?? 0) % long;
  const last = built[built.length - 1];
  const out = last?.kind === "outro" ? last.beat : Infinity;
  const turns = built.length ? downs.filter((d) => (d - origin) % long === 0 && d < out) : [];
  if (turns.length) places.splice(0, places.length, ...turns);
  const chapterAt = new Map(built.map((c, k) => [k ? c.beat : origin, c] as const));
  // in its own beats: one that runs at twice the other's tempo has twice as many in the same time
  const apace = (b.heard.bpm * beat.rate) / (a.heard.bpm * speed || 1);
  const times = [0.5, 1, 2].find((x) => Math.abs(apace / x - 1) < 0.03);
  const over = beat.is === "step" && times ? Math.max(0, Math.round((o.beats ?? 0) * times)) : 0;
  if (!places.length) places.push(0);
  if (o.from !== undefined) places.splice(0, places.length, -1);

  /** How loud it is, and how much bass it has, where everything plays. */
  const fullest = (l: number[]) => l.sort((x, y) => x - y)[Math.floor(l.length * 0.9)] || 1;
  const full = { loud: fullest(mine.map((x) => x.loud)), bass: fullest(mine.map((x) => x.bass)) };
  let best: { from: number; up: number; rub: number; value: number; lands: Fit["lands"] } = {
    from: 0,
    up: shift,
    rub: 1,
    value: -Infinity,
    lands: null,
  };
  for (const d of places) {
    const from = d < 0 ? (o.from as number) : Math.max(0, secondsAt(grid, d));
    let loud = 0;
    let bass = 0;
    for (let i = 0; i < span; i++) {
      const s = heardAt(mine, from + (i * 2 + 1) * beat.rate);
      loud += (s?.loud ?? 0) / span;
      bass += (s?.bass ?? 0) / span;
    }
    // what is brought in must be there: a tune with its tune, a beat where all of it plays
    const there =
      comes === "drums"
        ? clamp((loud / full.loud + bass / full.bass) / 2, 0, 1)
        : clamp(loud / 0.45, 0, 1);
    // What of it begins on the beat the way over ends on, what it is when it is
    // left alone there, and whether it takes itself away while the old one goes.
    const end = d + over;
    const opens = turns.length && over && d >= 0 ? chapterAt.get(end) : undefined;
    const then =
      turns.length && over ? built.filter((c, k) => (k ? c.beat : 0) <= end).pop() : null;
    const dips = built.some((c) => c.kind === "break" && c.beat > d && c.beat < end);
    const lands = opens?.kind === "full" && !dips ? (opens.drop ? "drop" : "full") : null;
    const place = turns.length
      ? (chapterAt.has(d) ? BEGINS : 0) +
        // what leads up to it has to be there, or the old one goes and nothing is left for bars
        (lands === "drop" ? LANDS_DROP : lands === "full" ? LANDS_FULL : 0) * there -
        (then && then.kind !== "full" ? ALONE : 0)
      : phrases.has(d)
        ? BEGINS
        : 0;
    for (let up = -most; up <= most; up++) {
      const r = rub(from, up + shift, beat.rate);
      const value =
        notesScore(r) * 1.2 * both +
        // drums are all there is of it: an opening without them brings nothing
        (comes === "drums" ? 1.3 : 0.5) * there +
        place -
        0.035 * Math.abs(up) -
        early * 0.5 * (from / b.heard.seconds);
      if (value > best.value) best = { from, up: alone ? 0 : up + shift, rub: r, value, lands };
    }
  }
  const asRecorded = rub(best.from, 0, 1);
  const semitones = best.up;

  // who has a bass while both sound
  const bassOf = (list: Second[], from: number, rate: number) => {
    let s = 0;
    for (let i = 0; i < span; i++)
      s += (heardAt(list, from + (i * 2 + 1) * rate)?.bass ?? 0) / span;
    return s;
  };
  const basses = [bassOf(theirs, a.at, speed), bassOf(mine, best.from, beat.rate)] as const;
  const room: RoomFit =
    a.sings && b.sings ? "voices" : basses[0] > BASS && basses[1] > BASS ? "basses" : "clear";

  const made: [Made, Made] = [{ ...AS_IT_IS }, { ...AS_IT_IS }];
  // how loud each is over the next seconds, in dB against its usual loudness: a beat is as soft as the tune it carries
  const loudOf = (list: Second[], from: number, rate: number) => {
    const square = (l: (Second | undefined)[]) =>
      l.reduce((s, x) => s + (x?.loud ?? 0) ** 2, 1e-6) / l.length;
    const near = Array.from({ length: span }, (_, i) => heardAt(list, from + (i * 2 + 1) * rate));
    return 10 * Math.log10(square(near) / square(list));
  };
  const loud = [loudOf(theirs, a.at, speed), loudOf(mine, best.from, beat.rate)] as const;
  /** What is left of a record's loudness when of its music only so much is heard beside its drums. */
  const left = (drums: number, music: number) =>
    10 * Math.log10(drums + music * music * (1 - drums)) + SHORT;
  const level = (dB: number, least: number, most: number) =>
    Math.round(100 * clamp(10 ** (dB / 20), least, most)) / 100;
  if (comes === "drums") {
    made[1].music = -1;
    // two beats in step: the new one's comes in as it is
    if (!a.drums)
      made[1].level = level(loud[0] + CARRIES - loud[1] - left(b.drums ?? 1, 0), 0.5, 2);
  } else if (comes === "over" && a.drums) {
    made[0].music = BACK;
    // who plays already is never made louder by somebody else's coming
    made[0].level = level(loud[1] + CARRIES - loud[0] - left(a.drums, 1 + BACK), 0.5, 1);
  } else if (comes === "over") made[0].level = level(loud[1] + BELOW - loud[0], 0.15, 1);
  else if (comes === "under") made[1].level = level(loud[0] + BELOW - loud[1], 0.15, 1);
  // one bass at a time, and one bass drum: the new one's comes when it goes over
  if (room === "basses" && comes !== "after" && comes !== "over")
    made[1].low = comes === "under" ? -0.6 : comes === "drums" && !a.drums ? 0 : -1;

  const equal = Math.abs(beat.rate - 1) < 0.004;
  const bend = Math.abs(beat.rate - 1);
  const time = { step: 1 - 0.8 * bend, drawn: 0.95 - 0.8 * bend, floats: 0.85, apart: 0 }[beat.is];
  const sound = 1 - both * (1 - notesScore(best.rub)) * (comes === "whole" ? 1 : 0.7);
  const before =
    comes === "after"
      ? 0
      : (0.5 * notesScore(asRecorded) + 0.5 * (beat.is === "floats" ? 0.85 : 0.15)) *
        (beat.is === "step" && equal ? 1 : 0.8);
  const after = comes === "after" ? 0 : Math.max(before, 0.5 * sound + 0.5 * time);
  return {
    before,
    after,
    comes,
    notes: {
      is:
        both && best.rub > AGREE * 1.25
          ? "rub"
          : !both || semitones === 0 || asRecorded <= AGREE
            ? "agree"
            : "moved",
      semitones,
      before: asRecorded,
      after: both * best.rub,
    },
    beat,
    room: { is: room },
    from: comes === "after" && o.from === undefined ? 0 : best.from,
    lands: best.lands,
    make: made,
  };
}
