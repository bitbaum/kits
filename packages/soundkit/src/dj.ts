/**
 * The head of a DJ: what comes after the record that plays, where to leave it,
 * how to go over, and what to do on the way. Every decision has a reason and
 * says what it does to whoever listens, so that an app can carry it out, only
 * propose it, or explain it to somebody who is learning.
 *
 * Nothing here makes a sound. The rules are few, and they stand in one place:
 *
 *   what   A set breathes. After two that lifted comes one to rest on, after a
 *          rest it goes up again, and after a while of the same somewhere else
 *          (`aimAfter`). Of what goes that way, what follows well is taken.
 *   where  At the beginning of a phrase, best where the music thins out and has
 *          room. What was composed with an ending is left to end.
 *   how    Two beats that walk in step may be heard together, and only then is
 *          there a choice. Two clocks never are: one leaves before the other
 *          comes. The same way twice in a row is a habit, not an idea.
 */
import type { Track } from "./catalogue.js";
import type { WayOver } from "./desk.js";
import type { BeatFit, Comes } from "./fit.js";
import type { Heard } from "./hear.js";
import type { Matcher, Reason } from "./match.js";
import type { Pad } from "./pads.js";
import { partnersFor, type Partner, type PartnerOptions } from "./partners.js";
import { beatIn, energyOf } from "./sound.js";

/** What a change does to whoever listens. */
export type DjFeel = "lifts" | "rests" | "flows" | "turns";
/** Why this one: what makes it follow well (`Reason`), or that both run in one step. */
export type DjBecause = Reason | "together";
export type DjChoice = { track: Track; partner: Partner; feel: DjFeel; because: DjBecause[] };

/**
 * Why this way. `swap`: two basses would be mud, so they change hands. `climb`:
 * it builds up and breaks loose. `sink`: the old one goes under slowly. `hit`:
 * the new one stands there at once. `throw`: thrown back, nobody expects it.
 * `trail`: two clocks, so the old one leaves in its own echo. `veil`: nothing
 * is struck that could fall out of time. `breath`: it was composed to end.
 */
export type DjWayWhy = "swap" | "climb" | "sink" | "hit" | "throw" | "trail" | "veil" | "breath";
export type DjWay = { style: WayOver; bars: number; apart: boolean; why: DjWayWhy };

/** Where the old one is left, in seconds of it: at its end, where it thins out, or where a phrase begins. */
export type DjLeave = { at: number; why: "ending" | "thins" | "phrase" };

/** An effect on the old record for so many beats before it goes: `hangs` in a hall, `trips` over a piece of itself. */
export type DjTouch = { pad: Pad; much: number; beats: number; why: "hangs" | "trips" };

export type DjPlan = {
  next: DjChoice;
  /** Others that would do, each going another way. */
  others: DjChoice[];
  way: DjWay;
  leave: DjLeave;
  touch: DjTouch | null;
};

export type DjOptions = Omit<PartnerOptions, "cost" | "each" | "take"> & {
  matcher: Pick<Matcher, "cost" | "terms">;
  /** What was heard before the one that plays, the last one first. */
  before?: readonly Track[];
  /** The ways that were gone, the last one first. */
  ways?: readonly WayOver[];
  /** Where the next one is to go; without it the set breathes (`aimAfter`). */
  aim?: DjFeel;
};

/** So much more or less awake a piece has to be for that to be felt. */
const FELT = 0.08;
/** How much more awake the next one should be, for each of them. */
const WANT: Record<DjFeel, number> = { lifts: 0.16, rests: -0.2, flows: 0, turns: 0 };

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** What it does to a room when `b` comes after `a`. */
export function feelOf(a: Track, b: Track, turn = false): DjFeel {
  const by = energyOf(b) - energyOf(a);
  return by > FELT ? "lifts" : by < -FELT ? "rests" : turn ? "turns" : "flows";
}

/** Where a set wants to go after these, the last one first: up, up, a rest; and somewhere else before it gets dull. */
export function aimAfter(heard: readonly Track[]): DjFeel {
  const [a, b, c] = heard;
  if (!a || !b) return "flows";
  const last = feelOf(b, a);
  if (last === "rests") return "lifts";
  const before = c && feelOf(c, b);
  if (last === "lifts") return before === "lifts" || energyOf(a) > 0.8 ? "rests" : "lifts";
  return before === "flows" ? "turns" : "lifts";
}

/** Whether two can be heard at once, both with a beat, in one step. */
export const inStep = (p: { beat: BeatFit; comes: Comes }) =>
  p.beat === "step" && p.comes !== "after";

/** What may follow `a`, the best first, and then others that go elsewhere. */
export function chooseNext(a: Track, pool: readonly Track[], o: DjOptions): DjChoice[] {
  const aim = o.aim ?? aimAfter([a, ...(o.before ?? [])]);
  const kinds = partnersFor(a, pool, { ...o, cost: o.matcher.cost, each: 12 });
  const found = new Map<string, { choice: DjChoice; value: number }>();
  const running = beatIn(a.sound) > 0;
  for (const { kind, list } of kinds) {
    // a beat or a ground lies under this one, it does not follow it
    if (kind !== "next" && kind !== "step") continue;
    for (const partner of list) {
      const t = partner.track;
      const feel = feelOf(a, t, partner.kind === "turn");
      const together = inStep(partner);
      const off = Math.abs(energyOf(t) - energyOf(a) - WANT[aim]);
      const value =
        partner.suits -
        0.9 * off +
        (feel === aim ? 0.12 : 0) +
        // who dances goes on dancing
        (running ? (together ? 0.15 : beatIn(t.sound) ? 0 : -0.15) : 0);
      const known = found.get(t.id);
      if (known && known.value >= value) continue;
      found.set(t.id, {
        choice: { track: t, partner, feel, because: whyNext(a, t, together, o.matcher) },
        value,
      });
    }
  }
  const [first, ...rest] = [...found.values()].sort((x, y) => y.value - x.value);
  if (!first) return [];
  const out = [first.choice];
  for (const { choice } of rest)
    if (!out.some((x) => x.feel === choice.feel || x.track.composer === choice.track.composer))
      out.push(choice);
  return out;
}

/** The one or two strongest reasons why `b` follows `a`. */
export function whyNext(
  a: Track,
  b: Track,
  together: boolean,
  matcher: Pick<Matcher, "terms">,
): DjBecause[] {
  const terms = Object.entries(matcher.terms(a, b)) as [Reason, number][];
  const good = terms.filter(([, v]) => v < 0.35).sort((x, y) => x[1] - y[1]);
  const plain = good.length ? good : terms.sort((x, y) => x[1] - y[1]).slice(0, 1);
  return [...(together ? (["together"] as const) : []), ...plain.map(([k]) => k)].slice(0, 2);
}

const way = (style: WayOver, bars: number, why: DjWayWhy, apart = false): DjWay => ({
  style,
  bars,
  apart,
  why,
});
const SWAP = way("bass", 16, "swap");
const CLIMB = way("rise", 4, "climb");
const SINK = way("filter", 8, "sink");
const HIT = way("cut", 1, "hit");
const THROW = way("spin", 1, "throw");
/** The ways two that walk in step can go, for what the change is to do; the first that was not gone lately is taken. */
const IN_STEP: Record<DjFeel, readonly DjWay[]> = {
  lifts: [CLIMB, SWAP, HIT],
  rests: [SINK, SWAP],
  flows: [SWAP, SINK],
  turns: [THROW, HIT, CLIMB],
};

/** Does a piece end on purpose, or drift away, as most of what is made for listening today? */
const ends = (t: Track) => t.era !== "Contemporary";

/** How to go from `a` to `b`, which fit as `fit` says (`fitOver`, or a `Partner`). */
export function wayOver(
  a: Track,
  b: Track,
  fit: { beat: BeatFit; comes: Comes },
  o: { feel?: DjFeel; ways?: readonly WayOver[] } = {},
): DjWay {
  const lately = (o.ways ?? []).slice(0, 2);
  if (inStep(fit) && beatIn(a.sound) && beatIn(b.sound)) {
    const all = IN_STEP[o.feel ?? feelOf(a, b)];
    return all.find((w) => !lately.includes(w.style)) ?? (all[0] as DjWay);
  }
  if (beatIn(a.sound) && (fit.comes === "after" || fit.beat === "apart"))
    return way("echo", 2, "trail", true);
  if (ends(a)) return way("cut", 1, "breath", true);
  return way("fade", 8, "veil", fit.comes === "after");
}

/** Bars to a phrase of music with a beat. */
const PHRASE = 8;
/** Seconds after which a record with a beat has said what it has to say. */
const STAY = 125;
/** It may go so much sooner or later, where the music gives a better place. */
const SOONER = 0.64;
const LATER = 1.4;

const mean = (l: readonly number[]) => l.reduce((x, y) => x + y, 0) / Math.max(1, l.length);

/**
 * Where to leave `t`, which came in at the second `from`. `takes`: how long the
 * way over takes, in seconds; `stay`: how long it is to be heard. One with a beat is left where a phrase begins,
 * best where it thins out; anything else at its end.
 */
export function leaveAt(
  t: Track,
  h: Pick<Heard, "beats" | "downs" | "metre" | "loud" | "seconds">,
  o: { from?: number; now?: number; takes?: number; stay?: number; way?: DjWay } = {},
): DjLeave {
  const takes = o.takes ?? 0;
  const end = Math.min(h.seconds, t.sound?.to ?? h.seconds);
  const last = Math.max(0, (o.way?.why === "breath" ? h.seconds : end) - takes);
  if (!beatIn(t.sound) || o.way?.why === "breath" || o.way?.why === "veil")
    return { at: last, why: "ending" };
  const from = o.from ?? 0;
  const stay = o.stay ?? STAY;
  const long = PHRASE * h.metre;
  let best: (DjLeave & { value: number }) | null = null;
  for (let i = h.downs[0] ?? 0; i < h.beats.length; i += long) {
    const at = h.beats[i] as number;
    if (at < Math.max(from + stay * SOONER, (o.now ?? 0) + 4)) continue;
    if (at > Math.min(last, from + stay * LATER)) break;
    const was = mean(h.loud.slice(Math.max(0, i - long), i));
    const is = mean(h.loud.slice(i, i + long));
    const thins = 20 * Math.log10(Math.max(was, 0.02) / Math.max(is, 0.02));
    const value = clamp(thins / 6) - Math.abs(at - from - stay) / (0.72 * stay);
    if (!best || value > best.value) best = { at, why: thins >= 2 ? "thins" : "phrase", value };
  }
  return best ? { at: best.at, why: best.why } : { at: last, why: "ending" };
}

/** What to do to the old one just before it goes: little, and only where it cannot hurt. */
export function touchFor(a: Track, w: DjWay): DjTouch | null {
  if (w.why === "veil") return { pad: "room", much: 0.4, beats: 16, why: "hangs" };
  if (w.why === "hit" && beatIn(a.sound))
    return { pad: "stutter", much: 0.5, beats: 1, why: "trips" };
  return null;
}

/** All of it for the record that plays. `null` where nothing can follow it. */
export function djPlan(
  a: Track,
  heard: Heard,
  pool: readonly Track[],
  o: DjOptions & { from?: number; now?: number; stay?: number },
): DjPlan | null {
  const [next, ...others] = chooseNext(a, pool, o);
  return next ? { next, others: others.slice(0, 2), ...howOver(a, heard, next, o) } : null;
}

/** How to go over to one that is chosen, by whomever. */
export function howOver(
  a: Track,
  heard: Heard,
  to: { track: Track; partner: { beat: BeatFit; comes: Comes }; feel?: DjFeel },
  o: { ways?: readonly WayOver[]; from?: number; now?: number; stay?: number } = {},
): Pick<DjPlan, "way" | "leave" | "touch"> {
  const w = wayOver(a, to.track, to.partner, { ...o, feel: to.feel ?? feelOf(a, to.track) });
  const sudden = w.style === "cut" || w.style === "spin";
  const takes = sudden ? 0 : (w.bars * heard.metre * 60) / (a.sound?.bpm || 60);
  return { way: w, leave: leaveAt(a, heard, { ...o, takes, way: w }), touch: touchFor(a, w) };
}
