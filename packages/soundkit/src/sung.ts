/**
 * The tune of a recording, as a voice or an instrument would have it that is not
 * the one it was written for: in its own octave, without what it could not sing,
 * and as loud and soft as it was played.
 */
import type { Heard, TuneNote } from "./hear.js";
import type { StudioNote } from "./project.js";

/** The note in the middle of a tune, long ones counting more. */
export const middleOf = (l: readonly TuneNote[]): number => {
  const all = [...l].sort((a, b) => a.note - b.note);
  let half = all.reduce((a, n) => a + n.beats, 0) / 2;
  for (const n of all) if ((half -= n.beats) <= 0) return n.note;
  return 67;
};

/**
 * The beat on which the tune begins: the first bar in which something is sung for
 * half of it, about as high as the tune is at all. What comes before is an introduction.
 */
export function tuneBegins(h: Heard): number {
  const bars = h.downs.length ? h.downs : [0];
  const first = (h.tune ?? []).filter((n) => n.at < 96);
  const usual = middleOf(first);
  for (const d of bars.filter((x) => x < 72)) {
    const here = first.filter((n) => n.at > d - 0.3 && n.at < d + h.metre - 0.1);
    if (here.reduce((a, n) => a + n.beats, 0) >= h.metre * 0.5 && middleOf(here) >= usual - 5)
      return d;
  }
  return bars[0] ?? 0;
}

export type Singer = {
  /** The middle of its voice. */
  sings: number;
  /** Seconds from one note to the next, at least. */
  least?: number;
};
export type Passage = {
  /** Beats of the recording. */
  from: number;
  beats: number;
  /** How many beats of the new piece one of them lasts, and how many seconds one of those. */
  per: number;
  second: number;
  /** Semitones the piece is moved by. */
  shift: number;
  /** The octave it is sung in: `liftFor`, one for a whole piece. */
  lift: number;
};

/** By how many semitones, whole octaves, a tune has to be moved to lie in this voice. */
export const liftFor = (tune: readonly TuneNote[], shift: number, by: Singer): number =>
  12 * Math.round((by.sings - middleOf(tune) - shift) / 12);

/** The notes that are kept when there are too many: the ones on the beat, and the long ones. */
function kept(l: readonly StudioNote[], least: number, metre: number): StudioNote[] {
  const weight = (n: StudioNote) => {
    const on = (x: number) => Math.abs(n.at / x - Math.round(n.at / x)) * x < 0.02;
    return (on(metre) ? 3 : on(1) ? 2 : on(0.5) ? 1 : 0) + Math.min(1, n.beats);
  };
  const out: StudioNote[] = [];
  for (const n of [...l].sort((a, b) => weight(b) - weight(a) || a.at - b.at))
    if (!out.some((x) => Math.abs(x.at - n.at) < least - 1e-6)) out.push(n);
  return out.sort((a, b) => a.at - b.at);
}

/** What is sung in a passage, in beats of the new piece from its beginning. */
export function sung(h: Heard, p: Passage, by: Singer): StudioNote[] {
  const usual = h.loud.reduce((a, x) => a + x, 0) / (h.loud.length || 1);
  const all = (h.tune ?? [])
    .filter((n) => n.at >= p.from - 1e-6 && n.at < p.from + p.beats - 0.05)
    .map((n): StudioNote => {
      let note = n.note + p.lift + p.shift;
      while (note > by.sings + 15) note -= 12;
      while (note < by.sings - 15) note += 12;
      const at = (n.at - p.from) * p.per;
      const swell = 0.4 * ((h.loud[Math.floor(n.at)] ?? usual) - usual);
      const first = at % h.metre < 0.05 ? 0.05 : 0;
      return {
        at,
        beats: n.beats * p.per,
        note,
        loud: 0.7 + swell + first + 0.003 * (note - by.sings),
      };
    });
  // one note leads into the next
  return kept(all, (by.least ?? 0.16) / p.second, h.metre).map((n, i, l) => {
    const next = l[i + 1]?.at ?? p.beats * p.per;
    return { ...n, beats: next - n.at < n.beats + 1.2 ? next - n.at : n.beats + 0.4 };
  });
}
