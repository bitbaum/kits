/**
 * How a record is built: where it is still coming in, where everything plays,
 * where it takes most of itself away for a while, and where it goes.
 *
 * A DJ reads this off the picture of a record before playing it: the thin
 * beginning to mix into, the place where it breaks loose, the breakdown in the
 * middle, the thin end to mix out of. Here it is read from what was heard:
 * how loud each beat is and how much bass it has, taken eight bars at a time,
 * since records with a beat are built in eights.
 *
 * It says nothing of a record without a steady beat: music that is not built
 * in eights is not cut into them.
 */
import type { Heard } from "./hear.js";

/**
 * intro   it is still coming in
 * full    it plays: all of it, or most
 * break   in the middle, most of it is taken away
 * outro   it is going
 */
export type ChapterKind = "intro" | "full" | "break" | "outro";

export type Chapter = {
  kind: ChapterKind;
  /** Its first beat, as an index into the record's beats. */
  beat: number;
  /** The seconds it begins and ends at. */
  from: number;
  to: number;
  bars: number;
  /** How full it is, 0 to 1 of where the record is fullest. */
  level: number;
  /** It breaks loose here: much fuller than the eight bars before. Only ever a full one. */
  drop: boolean;
};

/** Bars to a phrase. */
const PHRASE = 8;
/** At its beginning and its end a record is coming or going below this. */
const THIN = 0.7;
/** In the middle it has taken itself away below this. */
const AWAY = 0.6;
/** So much fuller than the phrase before is breaking loose. */
const LOOSE = 0.3;
/** It needs so many phrases to be built of anything. */
const FEWEST = 4;

const mean = (l: readonly number[], a: number, z: number) => {
  let s = 0;
  for (let i = a; i < z; i++) s += l[i] ?? 0;
  return z > a ? s / (z - a) : 0;
};
const top = (l: readonly number[]) =>
  [...l].sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * 0.9))] ?? 0;

/** The chapters of a record with a steady beat, in order and without gaps; none where it has no such beat or is too short. */
export function chaptersOf(
  h: Pick<Heard, "beats" | "downs" | "metre" | "loud" | "bass" | "seconds" | "steady">,
  /** From how steady a beat on a record is built on a grid. */
  steady = 0.6,
): Chapter[] {
  if (!h.metre || h.steady < steady) return [];
  const long = PHRASE * h.metre;
  const first = (h.downs[0] ?? 0) % long;
  // phrases by their first beat; what comes before the first bar belongs to the first, a short rest to the last
  const starts: number[] = [];
  for (let i = first; i + h.metre * 2 <= h.beats.length; i += long) starts.push(i);
  if (starts.length < FEWEST) return [];
  starts[0] = 0;
  const end = (k: number) => starts[k + 1] ?? h.beats.length;
  const loud = starts.map((s, k) => mean(h.loud, s, end(k)));
  const bass = starts.map((s, k) => mean(h.bass, s, end(k)));
  const [topLoud, topBass] = [top(loud), top(bass)];
  if (!(topLoud > 0)) return [];
  const level = starts.map((_, k) =>
    Math.min(
      1,
      topBass > 0
        ? ((loud[k] as number) / topLoud + (bass[k] as number) / topBass) / 2
        : (loud[k] as number) / topLoud,
    ),
  );

  const n = starts.length;
  let into = 0;
  while (into < n - 1 && (level[into] as number) < THIN) into++;
  let out = n;
  while (out > into + 1 && (level[out - 1] as number) < THIN) out--;
  const kinds: ChapterKind[] = level.map((v, k) =>
    k < into ? "intro" : k >= out ? "outro" : v < AWAY ? "break" : "full",
  );

  const at = (beat: number) =>
    beat <= 0 ? 0 : beat >= h.beats.length ? h.seconds : (h.beats[beat] as number);
  const found: Chapter[] = [];
  for (let k = 0; k < n; k++) {
    const last = found[found.length - 1];
    const loose =
      kinds[k] === "full" && k > 0 && (level[k] as number) - (level[k - 1] as number) >= LOOSE;
    // one that breaks loose begins a chapter of its own, also in the middle of a full one
    if (last && last.kind === kinds[k] && !loose) {
      const bars = (end(k) - (starts[k] as number)) / h.metre;
      last.level = (last.level * last.bars + (level[k] as number) * bars) / (last.bars + bars);
      last.bars += bars;
      last.to = at(end(k));
      continue;
    }
    found.push({
      kind: kinds[k] as ChapterKind,
      beat: starts[k] as number,
      from: at(starts[k] as number),
      to: at(end(k)),
      bars: (end(k) - (starts[k] as number)) / h.metre,
      level: level[k] as number,
      drop: loose,
    });
  }
  // of two that break loose one after the other, the first was the way up to the second
  found.forEach((s, k) => {
    if (s.drop && found[k + 1]?.drop) s.drop = false;
  });
  return found.map((s) => ({
    ...s,
    bars: Math.round(s.bars),
    level: Math.round(s.level * 100) / 100,
  }));
}

/** Where a record breaks loose, in seconds: the places a DJ aims at. */
export const dropsOf = (chapters: readonly Chapter[]): number[] =>
  chapters.filter((s) => s.drop).map((s) => s.from);

/** The chapter that plays at a second of the record. */
export const chapterAt = (chapters: readonly Chapter[], second: number): Chapter | null =>
  chapters.find((s) => second >= s.from && second < s.to) ?? chapters[chapters.length - 1] ?? null;
