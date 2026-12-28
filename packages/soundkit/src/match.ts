/**
 * What goes well with what, and why.
 *
 * Two different questions. What goes AFTER a piece is a matter of colour,
 * character and how one leaves and the other enters; notes count only while
 * both are heard. What fits ON TOP of a piece is a matter of notes first: two
 * recordings a semitone apart rub, whatever their keys are called. So notes are
 * compared as twelve strengths, never as key names.
 *
 * Raw differences are not comparable with each other, so each is replaced by
 * its rank among all pairs of the catalogue: 0.1 means "closer than nine pairs
 * in ten". The weights are judgements, in one place, to be tuned by ear.
 */
import type { Track } from "./catalogue.js";
import type { Heard } from "./hear.js";
import { tagged } from "./mix.js";
import { energyOf, soundDistance } from "./sound.js";

export const WEIGHTS = { step: 0.3, tags: 0.25, notes: 0.2, enters: 0.15, pace: 0.1 } as const;
export type Reason = keyof typeof WEIGHTS;

/** 0 the same, 1 nothing in common. */
export function notesApart(a: readonly number[], b: readonly number[]): number {
  let ab = 0;
  let aa = 1e-9;
  let bb = 1e-9;
  for (let i = 0; i < 12; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return 1 - ab / Math.sqrt(aa * bb);
}

export type Following = {
  track: Track;
  /** 0 a jolt, 1 as if they belonged together. */
  fit: number;
  /** The one or two strongest reasons, for an app to put into words. */
  because: Reason[];
  /** Share of the measurements that were there. */
  sure: number;
  /** Offered on purpose from further away. */
  different?: boolean;
};

export type Matcher = {
  /** How badly `b` follows `a`: 0 is seamless, 1 a jolt. `gap` seconds of quiet between them make their notes matter less. */
  cost(a: Track, b: Track, gap?: number): number;
  terms(a: Track, b: Track, gap?: number): Partial<Record<Reason, number>>;
  /** What goes well after `a`, best first; the last one is something different. */
  after(a: Track, limit?: number): Following[];
};

/** Knows the catalogue, so that "close" can mean "closer than most". */
export function matcher(tracks: readonly Track[]): Matcher {
  const ranks = (of: (a: Track, b: Track) => number | null) => {
    const all: number[] = [];
    // every pair of a small catalogue, a fair sample of a large one
    const skip = Math.max(1, Math.floor((tracks.length * tracks.length) / 40000));
    let n = 0;
    for (const a of tracks)
      for (const b of tracks) {
        if (a === b || n++ % skip) continue;
        const v = of(a, b);
        if (v !== null) all.push(v);
      }
    all.sort((x, y) => x - y);
    return (v: number) => {
      let lo = 0;
      let hi = all.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if ((all[mid] as number) < v) lo = mid + 1;
        else hi = mid;
      }
      return all.length ? lo / all.length : 0.5;
    };
  };
  const notes = (a: Track, b: Track) =>
    a.sound?.notesOut && b.sound?.notesIn ? notesApart(a.sound.notesOut, b.sound.notesIn) : null;
  const pace = (a: Track, b: Track) =>
    a.sound && b.sound ? Math.abs(a.sound.motion - b.sound.motion) : null;
  const rankSound = ranks(soundDistance);
  const rankNotes = ranks(notes);
  const rankPace = ranks(pace);
  // some pieces are "like" everything: each is also asked how near it finds the other
  const near = new Map<Track, (v: number) => number>();
  const seenFrom = (t: Track, v: number) => {
    let r = near.get(t);
    if (!r) {
      const l = tracks
        .filter((x) => x !== t)
        .map((x) => soundDistance(t, x))
        .filter((x): x is number => x !== null)
        .sort((x, y) => x - y);
      near.set(t, (r = (q) => (l.length ? l.filter((x) => x < q).length / l.length : 0.5)));
    }
    return r(v);
  };

  function terms(a: Track, b: Track, gap = 0): Partial<Record<Reason, number>> {
    const out: Partial<Record<Reason, number>> = {};
    // what nobody has described (somebody's own file) is not unlike it: nothing is known
    if (a.vibes?.length && b.vibes?.length) out.tags = 1 - tagged(a, b);
    const d = soundDistance(a, b);
    if (d !== null) {
      const r = 0.5 * rankSound(d) + 0.25 * seenFrom(a, d) + 0.25 * seenFrom(b, d);
      // near, but not its twin
      out.step = Math.abs(r - 0.15) / 0.85;
    }
    const n = notes(a, b);
    if (n !== null && gap < 15) out.notes = rankNotes(n);
    const p = pace(a, b);
    if (p !== null) out.pace = rankPace(p);
    if (a.sound?.leaves !== undefined && b.sound?.enters !== undefined)
      out.enters = Math.min(1, Math.abs(a.sound.leaves - b.sound.enters) / 12);
    return out;
  }
  const weight = (k: Reason, gap: number) =>
    WEIGHTS[k] * (k === "notes" ? Math.max(0, 1 - gap / 15) : 1);
  function cost(a: Track, b: Track, gap = 0): number {
    let sum = 0;
    let used = 0;
    for (const [k, v] of Object.entries(terms(a, b, gap)) as [Reason, number][]) {
      sum += weight(k, gap) * v;
      used += weight(k, gap);
    }
    return used ? sum / used : 0.5;
  }
  return {
    cost,
    terms,
    after(a, limit = 5) {
      const list = tracks
        .filter((b) => b.id !== a.id)
        .map((b, i) => {
          const t = terms(a, b, 1.5);
          const by = (Object.entries(t) as [Reason, number][])
            .map(([k, v]) => ({ k, gain: weight(k, 1.5) * (0.5 - v) }))
            .filter((x) => x.gain > 0.02)
            .sort((x, y) => y.gain - x.gain);
          const top = by[0]?.gain ?? 0;
          const sure = (Object.keys(t) as Reason[]).reduce((s, k) => s + WEIGHTS[k], 0);
          return {
            track: b,
            i,
            order: cost(a, b, 1.5) + (b.composer === a.composer ? 0.12 : 0) + (1 - sure) * 0.2,
            fit: 1 - cost(a, b, 1.5),
            because: by
              .filter((x) => x.gain >= top * 0.6)
              .slice(0, 2)
              .map((x) => x.k),
            sure,
          };
        })
        .sort((x, y) => x.order - y.order || x.i - y.i);
      const plain = ({ track, fit, because, sure }: (typeof list)[number]): Following => ({
        track,
        fit,
        because,
        sure,
      });
      if (list.length <= limit || limit < 3) return list.slice(0, limit).map(plain);
      const main = list.slice(0, limit - 1).map(plain);
      // another colour, but it still begins where this one ends
      const other = list
        .slice(limit - 1)
        .filter((x) => !tagged(a, x.track) || (soundDistance(a, x.track) ?? 0) > 0.3)
        .map((x) => ({ x, v: terms(a, x.track).notes ?? 0.5 }))
        .sort((p, q) => p.v - q.v || p.x.order - q.x.order)[0]?.x;
      return other
        ? [...main, { ...plain(other), because: ["notes"], different: true }]
        : list.slice(0, limit).map(plain);
    },
  };
}

/**
 * Better the order of a set by trying every reversal of a stretch and every
 * move of one piece, until nothing helps. The first piece stays.
 */
export function smoothOrder(
  list: readonly Track[],
  cost: (a: Track, b: Track) => number,
  want?: (at: number) => number,
  awake: (t: Track) => number = energyOf,
): Track[] {
  let now = list.slice();
  if (now.length < 4 || now.length > 200) return now;
  const total = (l: readonly Track[]) =>
    l.reduce(
      (s, t, i) =>
        s +
        (i ? cost(l[i - 1] as Track, t) : 0) +
        (i && (l[i - 1] as Track).composer === t.composer ? 0.35 : 0) +
        (want ? 1.5 * Math.abs(awake(t) - want(i / (l.length - 1))) : 0),
      0,
    );
  let best = total(now);
  for (let round = 0; round < 6; round++) {
    let better = false;
    for (let i = 1; i < now.length - 1; i++)
      for (let j = i + 1; j < now.length; j++)
        for (const next of [
          [...now.slice(0, i), ...now.slice(i, j + 1).reverse(), ...now.slice(j + 1)],
          [...now.slice(0, i), ...now.slice(i + 1, j + 1), now[i] as Track, ...now.slice(j + 1)],
        ]) {
          const c = total(next);
          if (c < best - 1e-6) {
            now = next;
            best = c;
            better = true;
          }
        }
    if (!better) break;
  }
  return now;
}

// ---- two recordings at once

export type Layer = {
  /** Beats of `b` to take. */
  from: number;
  beats: number;
  /** How far to move `b` so that it agrees with `a`. */
  semitones: number;
  /** 0 to 1. */
  fit: number;
  /** How much they rub, 0 to 1: semitones sounding against each other. */
  clash: number;
};

/** Two sets of strengths against each other: how much of them lies a semitone apart. */
export function clashOf(a: readonly number[], b: readonly number[], up = 0): number {
  let sa = 0;
  let sb = 0;
  let s = 0;
  for (let k = 0; k < 12; k++) {
    const x = a[k] ?? 0;
    sa += x;
    sb += b[k] ?? 0;
    s += x * ((b[(k - up + 25) % 12] ?? 0) + (b[(k - up + 23) % 12] ?? 0));
  }
  return sa && sb ? s / (sa * sb) : 0;
}

/**
 * Where in `b`, and how far up or down, it fits over `a` from beat `from` for
 * `beats` beats. Both are laid on one grid beat by beat, so their own tempos do
 * not matter here. `shift` is how far `a` itself has been moved.
 */
export function layerOver(
  a: Heard,
  span: { from: number; beats: number },
  b: Heard,
  o: { most?: number; shift?: number } = {},
): Layer {
  const most = o.most ?? 3;
  const shift = o.shift ?? 0;
  const len = Math.min(span.beats, Math.max(4, b.beats.length - 1));
  const starts = new Set(b.phrases.map((p) => p.from));
  const downs = b.downs.filter((d) => d + len <= b.beats.length - 1);
  let best: Layer = {
    from: b.phrases[0]?.from ?? 0,
    beats: len,
    semitones: shift,
    fit: 0,
    clash: 1,
  };
  for (const from of downs.length ? downs : [0])
    for (let up = -most; up <= most; up++) {
      let clash = 0;
      let low = 0;
      let same = 0;
      let quiet = 0;
      for (let i = 0; i < len; i++) {
        const x = a.chroma[Math.min(a.chroma.length - 1, span.from + i)] as number[];
        const y = b.chroma[Math.min(b.chroma.length - 1, from + i)] as number[];
        // what is weak in a beat is overtones and pedal: it does not rub
        const strong = (l: number[]) => l.map((v) => (v > 0.35 ? v : v * 0.2));
        clash += clashOf(strong(x), strong(y), up);
        const apart = Math.abs(
          ((((b.low[Math.min(b.low.length - 1, from + i)] as number) +
            up -
            (a.low[Math.min(a.low.length - 1, span.from + i)] as number)) %
            12) +
            12) %
            12,
        );
        if (apart === 1 || apart === 11) low++;
        if (apart === 0 || apart === 7 || apart === 5) same++;
        if ((b.loud[from + i] ?? 0) < 0.15) quiet++;
      }
      clash /= len;
      const fit =
        1 -
        2.4 * clash -
        0.25 * (low / len) +
        0.12 * (same / len) -
        0.03 * Math.abs(up) -
        0.5 * (quiet / len) +
        (starts.has(from) ? 0.08 : 0);
      if (fit > best.fit)
        best = { from, beats: len, semitones: up + shift, fit: Math.min(1, fit), clash };
    }
  return best;
}
