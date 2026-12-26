/**
 * Two recordings at once: do they fit, by what, and what has to change so that
 * they do.
 *
 * Being alike is not the question here (`matcher` answers that one, for what
 * comes AFTER a piece). A nocturne and a slow electronic beat have nothing in
 * common, and that is why they go together: one has the tune, the other the
 * beat. Three things decide whether two recordings can sound at the same time:
 *
 *   notes   do they rub? Measured on what really sounds, second by second, never
 *           on the names of keys. On 1200 random pairs of 161 recordings half
 *           rubbed (0.165); with one of them moved by three semitones at most
 *           the middle pair rubbed 0.085, less than a piece rubs against another
 *           part of itself (0.093). Nearly everything can be made to agree.
 *   beat    two machines run in step once their speeds are made equal. One with
 *           a beat and one without is no conflict: the free one floats over it.
 *           Two that cannot be made equal: one of them leaves its drums behind.
 *   room    two basses are mud, two voices are noise, everything else is a
 *           matter of who stands in front.
 *
 * `fitOver` says how they stand to each other as they are, and what to do about
 * it: move the notes, change the speed, start in another place, turn a bass
 * down. All of it can be done to a recording while it plays.
 */
import { gridOf, LOCKS, secondsAt, syncRate } from "./grid.js";
import type { Heard } from "./hear.js";

export { LOCKS };
/** As much as two parts of one piece rub: up to here notes agree. */
export const AGREE = 0.115;
/** As much as a piece rubs against itself a semitone up. */
export const RUBS = 0.24;
/** A recording is bent by a fifth of its speed at most: further, and it is no longer itself. */
const BEND_MOST = 0.2;

export type NotesFit = "agree" | "moved" | "rub";
/**
 * `step` both have a beat and run together. `brings` only the new one has a
 * beat, and carries the other. `floats` only the one that plays has a beat, and
 * the new one lies on top. `free` neither has one. `apart` both have one, too
 * far from each other to be made equal.
 */
export type BeatFit = "step" | "brings" | "floats" | "free" | "apart";
export type RoomFit = "clear" | "basses" | "middles" | "voices";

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
  notes: { is: NotesFit; semitones: number; before: number; after: number };
  beat: { is: BeatFit; rate: number; bpm: number };
  room: { is: RoomFit };
  /** The second of the new recording to start from. */
  from: number;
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
};

export type FitOptions = {
  /** Semitones it may be moved, up or down. Default 3. */
  most?: number;
  /** Seconds that are compared. Default 16. */
  seconds?: number;
  /** Where the new one starts: anywhere it fits best (0), or at its beginning (1). Default 0.5: somewhere in its first two fifths. */
  early?: number;
  /** It plays already, and is at this second when the other is at `at`: only its notes and its room are still open. */
  from?: number;
  /** The new one's drums can be taken out (split.ts). Then two that walk in different steps can still be heard together: it leaves its drums behind until it is alone. */
  apart?: boolean;
};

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

const BEAT_SCORE: Record<BeatFit, number> = {
  step: 1,
  brings: 0.8,
  floats: 0.8,
  free: 0.6,
  apart: 0.1,
};

/** Two steps at once, and one of them has left its drums behind. */
const WITHOUT_DRUMS = 0.5;

/** How the beats of two recordings stand to each other, and the speed that makes them equal. */
export function beatsOf(
  a: { steady: number; bpm: number },
  b: { steady: number; bpm: number },
  rate = 1,
): { is: BeatFit; rate: number; bpm: number } {
  const theirs = a.bpm * rate;
  if (a.steady >= LOCKS && b.steady >= LOCKS) {
    const r = syncRate(b.bpm, theirs, BEND_MOST);
    return r === null ? { is: "apart", rate: 1, bpm: b.bpm } : { is: "step", rate: r, bpm: theirs };
  }
  if (b.steady >= LOCKS) return { is: "brings", rate: 1, bpm: b.bpm };
  if (a.steady >= LOCKS) return { is: "floats", rate: 1, bpm: theirs };
  return { is: "free", rate: 1, bpm: 0 };
}

/**
 * How `b` fits over `a` from the second `a.at` on: as recorded, and made to fit.
 */
export function fitOver(
  a: PlayingNow,
  b: { heard: Heard; sings?: boolean },
  o: FitOptions = {},
): Fit {
  const most = o.most ?? 3;
  const span = Math.max(4, Math.round((o.seconds ?? 16) / 2));
  const early = o.early ?? 0.5;
  const speed = a.rate ?? 1;
  const shift = a.shift ?? 0;
  const beat = beatsOf(a.heard, b.heard, speed);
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
  if (!places.length) places.push(0);
  if (o.from !== undefined) places.splice(0, places.length, -1);

  let best = { from: 0, up: shift, rub: 1, value: -Infinity };
  for (const d of places) {
    const from = d < 0 ? (o.from as number) : Math.max(0, secondsAt(grid, d));
    let loud = 0;
    let bass = 0;
    for (let i = 0; i < span; i++) {
      const s = heardAt(mine, from + (i * 2 + 1) * beat.rate);
      loud += (s?.loud ?? 0) / span;
      bass += (s?.bass ?? 0) / span;
    }
    // what is brought in must be there: a beat with its drums, a tune with its tune
    const there =
      clamp(loud / 0.45, 0, 1) * (beat.is === "brings" ? 0.6 + 0.4 * clamp(bass / 0.3, 0, 1) : 1);
    for (let up = -most; up <= most; up++) {
      const r = rub(from, up + shift, beat.rate);
      const value =
        notesScore(r) * 1.2 +
        0.5 * there +
        (phrases.has(d) ? 0.12 : 0) -
        0.035 * Math.abs(up) -
        early * 0.5 * (from / b.heard.seconds);
      if (value > best.value) best = { from, up: up + shift, rub: r, value };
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
    a.sings && b.sings
      ? "voices"
      : basses[0] > 0.22 && basses[1] > 0.22
        ? "basses"
        : a.heard.tonal > 0.6 && b.heard.tonal > 0.6
          ? "middles"
          : "clear";

  const made: [Made, Made] = [{ ...AS_IT_IS }, { ...AS_IT_IS }];
  const back = beat.is === "floats" ? 0 : 1; // the one that stands behind: the beat, else the new one
  const behind = made[back] as Made;
  if (beat.is === "brings" || beat.is === "floats") {
    // the tune is in front: what lies where it lies steps back, the drums and the bass stay
    behind.mid = best.rub > AGREE ? -0.5 : -0.25;
    behind.level = 0.85;
    if (room === "basses") (made[1 - back] as Made).low = -0.6;
  } else {
    if (room === "basses") behind.low = -1; // until it goes over
    if (best.rub > AGREE) behind.mid = -0.35;
    if (beat.is === "free") behind.level = 0.85;
  }

  const without = beat.is === "apart" && !!o.apart;
  if (without) behind.drums = -1;

  const score = (r: number, b2: number, room2: number) =>
    0.5 * notesScore(r) + 0.3 * b2 + 0.2 * room2;
  const equal = Math.abs(beat.rate - 1) < 0.004;
  const before = score(
    asRecorded,
    beat.is === "step" && !equal ? 0.15 : BEAT_SCORE[beat.is],
    room === "voices" ? 0 : room === "basses" ? 0.35 : room === "middles" ? 0.7 : 1,
  );
  // a middle turned down takes part of what still rubs with it
  const afterRub = best.rub * (behind.mid < -0.3 ? 0.75 : 1);
  const after = score(
    afterRub,
    beat.is === "step"
      ? 1 - 0.8 * Math.abs(beat.rate - 1)
      : without
        ? WITHOUT_DRUMS
        : BEAT_SCORE[beat.is],
    room === "voices" ? 0 : room === "basses" ? 0.9 : room === "middles" ? 0.8 : 1,
  );
  return {
    before,
    after: Math.max(before, after),
    notes: {
      is:
        best.rub > AGREE * 1.25
          ? "rub"
          : semitones === 0 || asRecorded <= AGREE
            ? "agree"
            : "moved",
      semitones,
      before: asRecorded,
      after: afterRub,
    },
    beat,
    room: { is: room },
    from: best.from,
    make: made,
  };
}
