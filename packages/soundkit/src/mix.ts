/**
 * Which piece follows which, and how long they overlap. Pure functions.
 *
 * Dance music is mixed on the beat. Most of a listening catalogue has none: a
 * nocturne breathes, a madrigal has no bar to count. What makes those follow
 * each other well is what a good radio host listens for: the key, the vibe, the
 * instruments, the age of the music. So that is what is scored here; matching
 * tempo belongs in a later version, for tracks that have one.
 */
import type { Track } from "./catalogue.js";
import { keyDistance, parseKey } from "./keys.js";

function overlap(a: readonly string[] = [], b: readonly string[] = []): number {
  if (!a.length || !b.length) return 0;
  const s = new Set(a);
  const both = b.filter((x) => s.has(x)).length;
  return both / (a.length + b.length - both);
}

/** How alike two pieces are, 0–1: vibes most, then genre and instruments, then mood, era, region and voice. */
export function likeness(a: Track, b: Track): number {
  return (
    0.4 * overlap(a.vibes, b.vibes) +
    0.17 * overlap(a.genres, b.genres) +
    0.17 * overlap(a.instruments, b.instruments) +
    0.08 * (a.mood === b.mood ? 1 : 0) +
    0.08 * (a.era === b.era ? 1 : 0) +
    0.05 * (a.region === b.region ? 1 : 0) +
    0.05 * (a.vocals === b.vocals ? 1 : 0)
  );
}

/** The pieces most like this one, best first ("more like this"). */
export function similarTracks(tracks: readonly Track[], of: Track, limit = 5): Track[] {
  return tracks
    .filter((t) => t.id !== of.id)
    .map((t, i) => ({ t, i, s: likeness(of, t) }))
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .slice(0, limit)
    .map((x) => x.t);
}

function distance(a: Track, b: Track): number | null {
  const ka = a.key ? parseKey(a.key) : null;
  const kb = b.key ? parseKey(b.key) : null;
  return ka && kb ? keyDistance(ka, kb) : null;
}

/** How badly `b` follows `a`: 0 is seamless, 1 is a jolt. An unknown key counts as a middling one. */
export function mixCost(a: Track, b: Track): number {
  const d = distance(a, b) ?? 3;
  return 0.5 * (d / 7) + 0.5 * (1 - likeness(a, b));
}

export type MixPlanOptions = {
  /** The piece to start from. Default the first. */
  from?: string;
  /** Stop after this many pieces. Default all of them. */
  count?: number;
  /** Never two pieces by the same composer in a row, while another is left. Default true. */
  varyComposer?: boolean;
};

/** A set: from the first piece, always on to the one that follows it best, nothing twice. */
export function planMix(tracks: readonly Track[], o: MixPlanOptions = {}): Track[] {
  const left = tracks.slice();
  const first = Math.max(
    0,
    left.findIndex((t) => t.id === o.from),
  );
  const out = left.splice(first, 1);
  const count = Math.min(o.count ?? tracks.length, tracks.length);
  while (out.length < count) {
    const last = out[out.length - 1] as Track;
    const others = (o.varyComposer ?? true) ? left.filter((t) => t.composer !== last.composer) : [];
    const pool = others.length ? others : left;
    let best = pool[0] as Track;
    let cost = mixCost(last, best);
    for (const t of pool) {
      const c = mixCost(last, t);
      if (c < cost) [best, cost] = [t, c];
    }
    out.push(best);
    left.splice(left.indexOf(best), 1);
  }
  return out;
}

/**
 * How long two pieces may sound together. Near keys can overlap for a long
 * time; far ones clash, so they only brush past each other. Never more than a
 * quarter of the shorter piece.
 */
export function blendSeconds(a: Track, b: Track): number {
  const d = distance(a, b);
  const want = d === null ? 6 : d <= 1 ? 14 : d === 2 ? 10 : d === 3 ? 7 : 4;
  return Math.min(want, a.seconds / 4, b.seconds / 4);
}

/** Crossfader position 0–1 to the two decks' gains, at constant power, so the middle does not dip. */
export function equalPower(x: number): [number, number] {
  const p = Math.min(1, Math.max(0, x)) * (Math.PI / 2);
  return [Math.cos(p), Math.sin(p)];
}
