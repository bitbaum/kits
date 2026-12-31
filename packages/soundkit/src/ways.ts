/**
 * The ways from one record to the next, as a list that can be read. Each says
 * what it needs, what speaks for it, and what it does to whoever listens; the
 * one with the most in its favour is taken, and the others stay on offer.
 *
 * By the book (`play` 0) only the quiet ways are gone: the basses change hands,
 * the old one sinks away, and two clocks part in an echo. Everything that draws
 * attention to itself has to be asked for. A transition nobody notices is a
 * good one; one that is noticed has to be wanted.
 *
 * Nothing here makes a sound: `desk.go` carries a way out.
 *
 *   swap    bass, 16 bars  The two basses change hands half way; two at once are mud.
 *   stems   stems, 16 bars The drums change hands on the bar, the music half way:
 *                          never two drummers, never two harmonies. The way for
 *                          two that each have a harmony, most of all where their
 *                          notes would rub.
 *   climb   rise, 4 bars   The old one builds up and breaks loose into the new one.
 *   sink    filter, 8 bars The old one sinks away under the new one.
 *   hit     cut            On the one of a bar the new one stands there.
 *   throw   spin           Thrown back; nobody expects what comes.
 *   chase   chase, 2 bars  Beat for beat the one, then the other, until only the new one is left.
 *   trail   echo, 2 bars   Two clocks: the old one leaves in its own echo.
 *   brake   brake, a bar   Two clocks: the old one runs down like a record whose
 *                          power is cut, and the new one begins in the silence.
 *   veil    fade, 8 bars   Nothing is struck that could fall out of time.
 *   breath  cut            It was composed to end, and is left to.
 */
import type { WayOver } from "./desk.js";
import type { DjFeel } from "./dj.js";
import type { BeatFit, Comes } from "./fit.js";

export type DjWayWhy =
  | "swap"
  | "stems"
  | "climb"
  | "sink"
  | "hit"
  | "throw"
  | "chase"
  | "trail"
  | "brake"
  | "veil"
  | "breath";
export type DjWay = { style: WayOver; bars: number; apart: boolean; why: DjWayWhy };

/** What is known of two records when a way from one to the other is chosen. */
export type WayCase = {
  /** Both keep a beat and walk in step: they may be heard together. */
  step: boolean;
  /** The old one keeps a beat. */
  beat: boolean;
  /** The new one comes only when the old one has gone: two clocks, or nothing of them goes together. */
  after: boolean;
  /** Both are music with a harmony of its own: two of those are not heard at once. */
  two: boolean;
  /** And their notes would rub, even moved. */
  rub: boolean;
  /** What the change does to whoever listens. */
  feel: DjFeel;
  /** It leaves one kind of music for another. */
  crosses: boolean;
  /** The old one was composed to end. */
  ends: boolean;
  /** 0 = by the book, 1 = anything for the fun of it. */
  play: number;
};

/** Whether two can be heard at once, both with a beat, in one step. */
export const inStep = (p: { beat: BeatFit; comes: Comes }) =>
  p.beat === "step" && p.comes !== "after";

type Kind = {
  way: DjWay;
  needs: (c: WayCase) => boolean;
  /** How playful a set has to be for this way to be gone at all. By the book only the quiet ways are. */
  least?: number;
  /** What speaks for it anywhere; for a change that does this; and in this case. */
  base: number;
  feel?: Partial<Record<DjFeel, number>>;
  more?: (c: WayCase) => number;
};

const way = (style: WayOver, bars: number, why: DjWayWhy, apart = false): DjWay => ({
  style,
  bars,
  apart,
  why,
});
/** Two clocks, the old one with a beat: one leaves before the other comes. */
const clocks = (c: WayCase) => c.beat && c.after && !c.step;
/** Nothing to keep in time. */
const loose = (c: WayCase) => !c.step && !clocks(c);

const KINDS: readonly Kind[] = [
  {
    way: way("bass", 16, "swap"),
    needs: (c) => c.step,
    base: 0.6,
    feel: { flows: 0.25, rests: 0.1 },
  },
  {
    way: way("stems", 16, "stems"),
    needs: (c) => c.step,
    least: 0.4,
    base: 0.5,
    feel: { flows: 0.1, turns: -0.1 },
    more: (c) => (c.two ? 0.15 : 0) + (c.rub ? 0.2 : 0) + (c.crosses ? 0.1 : 0),
  },
  {
    way: way("rise", 4, "climb"),
    needs: (c) => c.step,
    least: 0.3,
    base: 0.4,
    feel: { lifts: 0.35 },
  },
  {
    way: way("filter", 8, "sink"),
    needs: (c) => c.step,
    base: 0.35,
    feel: { rests: 0.4, flows: 0.05 },
  },
  {
    way: way("cut", 1, "hit"),
    needs: (c) => c.step,
    least: 0.4,
    base: 0.3,
    feel: { turns: 0.3, lifts: 0.1 },
    more: (c) => 0.15 * c.play,
  },
  {
    way: way("spin", 1, "throw"),
    needs: (c) => c.step,
    least: 0.6,
    base: 0.2,
    feel: { turns: 0.45 },
    more: (c) => 0.2 * c.play + (c.crosses ? 0.15 : 0),
  },
  {
    way: way("chase", 2, "chase"),
    needs: (c) => c.step && c.play >= 0.4,
    base: 0.1,
    feel: { lifts: 0.15, turns: 0.15 },
    more: (c) => 0.6 * c.play,
  },
  { way: way("echo", 2, "trail", true), needs: clocks, base: 0.6 },
  {
    way: way("brake", 1, "brake", true),
    needs: clocks,
    least: 0.5,
    base: 0.35,
    feel: { turns: 0.2, rests: 0.1 },
    more: (c) => (c.crosses ? 0.2 : 0) + 0.2 * c.play,
  },
  { way: way("cut", 1, "breath", true), needs: (c) => loose(c) && c.ends, base: 0.7 },
  { way: way("fade", 8, "veil"), needs: loose, base: 0.5 },
];

/** A way that was gone a moment ago is a habit, not an idea: so much less speaks for it. */
const LATELY = [0.5, 0.25] as const;
/**
 * By the book the same way may be gone again, and after so many times running
 * another one is due. A surprise pleases where the listener felt sure of what was
 * coming (Cheung et al., Current Biology 2019, on some 80,000 chords; nobody has
 * tested it on the order of records): sameness is what sets it up. A set that
 * plays around is not after that, and goes no way twice.
 */
export const RUN = 3;
/** From here on a set plays around. */
const PLAYS = 0.4;

export type WayOffer = { way: DjWay; value: number };

/**
 * Every way that can be gone in this case, the best first. `lately`: the ways
 * that were gone, the last one first. `cannot`: what the desk at hand cannot do.
 */
export function waysOver(
  c: WayCase,
  o: { lately?: readonly WayOver[]; cannot?: readonly WayOver[] } = {},
): WayOffer[] {
  const lately = o.lately ?? [];
  const other = lately.findIndex((style) => style !== lately[0]);
  const run = other < 0 ? lately.length : other;
  const habitOf = (style: WayOver) =>
    c.play >= PLAYS
      ? (LATELY[lately.indexOf(style)] ?? 0)
      : run >= RUN && style === lately[0]
        ? LATELY[0]
        : 0;
  return KINDS.filter(
    (k) => k.needs(c) && c.play >= (k.least ?? 0) && !o.cannot?.includes(k.way.style),
  )
    .map((k) => {
      const value = k.base + (k.feel?.[c.feel] ?? 0) + (k.more?.(c) ?? 0) - habitOf(k.way.style);
      // where nothing is struck, the old one has gone before a new one that cannot be heard with it
      return { way: k.way.why === "veil" ? { ...k.way, apart: c.after } : k.way, value };
    })
    .sort((x, y) => y.value - x.value);
}
