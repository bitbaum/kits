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
import { energyOf, soundDistance } from "./sound.js";

function overlap(a: readonly string[] = [], b: readonly string[] = []): number {
  if (!a.length || !b.length) return 0;
  const s = new Set(a);
  const both = b.filter((x) => s.has(x)).length;
  return both / (a.length + b.length - both);
}

/**
 * How alike two pieces are, 0–1: what people wrote about them (vibes most, then
 * genre and instruments, then mood, era, region and voice) and, where both are
 * measured, how they sound.
 */
export function likeness(a: Track, b: Track): number {
  const far = soundDistance(a, b);
  return far === null ? tagged(a, b) : 0.6 * tagged(a, b) + 0.4 * (1 - far);
}

/** How much of what people wrote about them they share, 0–1. */
export function tagged(a: Track, b: Track): number {
  return (
    0.4 * overlap(a.vibes, b.vibes) +
    0.17 * overlap(a.genres, b.genres) +
    0.17 * overlap(a.instruments, b.instruments) +
    0.08 * (a.mood === b.mood ? 1 : 0) +
    0.08 * (a.era === b.era ? 1 : 0) +
    0.05 * (a.region && a.region === b.region ? 1 : 0) +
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

/** From the key `a` ends in to the key `b` begins in; whole-piece keys where the seam was not measured. */
function distance(a: Track, b: Track): number | null {
  const ka = parseKey(a.sound?.keyOut ?? a.key ?? "");
  const kb = parseKey(b.sound?.keyIn ?? b.key ?? "");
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

export type Transition = {
  /** `blend`: they sound together. `breath`: the first ends, a moment of quiet, the second begins. */
  kind: "blend" | "breath";
  /** Length of the overlap, or of the quiet. */
  seconds: number;
  /** Why, for an app to put into words. */
  because: "ending" | "two-voices" | "far-keys" | "jump" | "near-keys" | "same-air" | "unmeasured";
};

/** A composed piece ends on purpose. What is made today for listening (era "Contemporary") mostly drifts away. */
const hasEnding = (t: Track) => t.era !== "Contemporary";

/**
 * How one piece should give way to the next. An ambient piece may drift into
 * its neighbour for as long as their keys can stand each other. A nocturne has
 * a last bar, and nothing may be played over it: it ends, there is a breath,
 * and the next begins, as in a concert. Two voices at once are never music.
 */
export function transition(a: Track, b: Track): Transition {
  const d = distance(a, b);
  const far = soundDistance(a, b);
  const jump = (far !== null && far > 0.55) || Math.abs(energyOf(a) - energyOf(b)) > 0.45;
  if (hasEnding(a)) return { kind: "breath", seconds: jump ? 2.5 : 1.5, because: "ending" };
  if (a.vocals && b.vocals) return { kind: "breath", seconds: 1.5, because: "two-voices" };
  if (d !== null && d >= 4) return { kind: "breath", seconds: 1, because: "far-keys" };
  if (jump) return { kind: "breath", seconds: 1, because: "jump" };
  // over an opening that somebody composed, only the last of the tail
  const most = Math.min(a.seconds / 4, b.seconds / 4, hasEnding(b) ? 6 : Infinity);
  const [seconds, because] =
    d !== null
      ? ([d <= 1 ? 14 : d === 2 ? 10 : 7, "near-keys"] as const)
      : far !== null && far < 0.3
        ? ([10, "same-air"] as const)
        : ([5, "unmeasured"] as const);
  return { kind: "blend", seconds: Math.min(seconds, most), because };
}

/** For a blend asked for by hand, in the middle of a piece: always an overlap, short when the keys clash. */
export function handBlendSeconds(a: Track, b: Track): number {
  const d = distance(a, b);
  return Math.min(d !== null && d >= 4 ? 4 : 8, a.seconds / 4, b.seconds / 4);
}

/** How long two pieces may sound together: 0 when `transition` asks for a breath. */
export function blendSeconds(a: Track, b: Track): number {
  const t = transition(a, b);
  return t.kind === "blend" ? t.seconds : 0;
}

/** Crossfader position 0–1 to the two decks' gains, at constant power, so the middle does not dip. */
export function equalPower(x: number): [number, number] {
  const p = Math.min(1, Math.max(0, x)) * (Math.PI / 2);
  return [Math.cos(p), Math.sin(p)];
}
