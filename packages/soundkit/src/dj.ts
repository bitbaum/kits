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
 *          comes. By the book the plain way is gone again and again, and after
 *          three times another one: sameness is what makes that one an event.
 *          A set that plays around goes no way twice. The ways themselves are
 *          a list in `ways.ts`.
 *   play   By the book a record is played as it was made, and a way over is one
 *          nobody notices. Whoever wants more says so: then one thing is done
 *          in a record, where the music asks for it, and only wild is it more
 *          (`tricksFor`, `ways.ts`). An effect has a reason or it is not there.
 */
import type { Track } from "./catalogue.js";
import type { WayOver } from "./desk.js";
import type { BeatFit, Comes, NotesFit } from "./fit.js";
import type { Heard } from "./hear.js";
import type { Matcher, Reason } from "./match.js";
import type { Pad } from "./pads.js";
import {
  crossing,
  followersOf,
  partnersFor,
  type Partner,
  type PartnerOptions,
} from "./partners.js";
import { STRIDE, type Heading } from "./heading.js";
import { barsAlike } from "./barbeat.js";
import { beatIn, energyOf } from "./sound.js";
import { inStep, RUN, waysOver, type DjWay, type WayCase, type WayOffer } from "./ways.js";

export {
  inStep,
  waysOver,
  type DjWay,
  type DjWayWhy,
  type WayCase,
  type WayOffer,
} from "./ways.js";

/** What a change does to whoever listens. */
export type DjFeel = "lifts" | "rests" | "flows" | "turns";
/** Why this one: what makes it follow well (`Reason`), or that both run in one step. */
export type DjBecause = Reason | "together" | "bar";
export type DjChoice = {
  track: Track;
  partner: Partner;
  feel: DjFeel;
  because: DjBecause[];
  /** It leaves one kind of music for another: worth a word before it happens. */
  crosses?: { from: string; to: string };
  /** Where the set has a heading: how near this one is to it (0–1), and how much nearer than the record before. */
  nears?: { at: number; by: number };
};

/** Where the old one is left, in seconds of it: at its end, where it thins out, or where a phrase begins. */
export type DjLeave = { at: number; why: "ending" | "thins" | "phrase" };

/** An effect on the old record for so many beats before it goes: `hangs` in a hall, `trips` over a piece of itself. */
export type DjTouch = { pad: Pad; much: number; beats: number; why: "hangs" | "trips" };

/**
 * Something done to the record that plays, at a place the music gives. `into`:
 * it stumbles into the part that breaks loose. `rings`: its last stroke rings
 * into the quiet that follows. `air`: nothing happened for long, so it gets air.
 */
export type DjTrick = {
  /** The second of the record at which it begins, and how many beats it lasts. */
  at: number;
  beats: number;
  pad: Pad;
  much: number;
  why: "into" | "rings" | "air";
};

export type DjPlan = {
  next: DjChoice;
  /** Others that would do, each going another way. */
  others: DjChoice[];
  way: DjWay;
  /** Other ways to go over to the same one, the next best first. */
  ways: DjWay[];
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
  /** How awake the room is to stay, 0–1 (`energyOf`): the set holds that level and does not breathe. */
  level?: number;
  /**
   * Stay with the kind of music that plays, as long as there is any of it. That is the rule: a set that changes its
   * kind every third record is not one. `false` lets it go wherever it fits; a surprise (`aim: "turns"`) may always.
   */
  keep?: boolean;
  /** 0 = by the book, 1 = anything for the fun of it. Without it 0: nothing is done to a record that nobody asked for. */
  play?: number;
  /**
   * Where the set is going (`headingFor`): the next record is to be a step nearer, and once it is there, to stay.
   * It may leave its kind of music for that, one step at a time.
   */
  heading?: Pick<Heading, "near" | "goal">;
};

/** How playful a set is where nobody said. */
export const PLAY = 0;

/** So much more or less awake a piece has to be for that to be felt. */
const FELT = 0.08;
/** How much more awake the next one should be, for each of them. */
const WANT: Record<DjFeel, number> = { lifts: 0.1, rests: -0.12, flows: 0, turns: 0 };
/** A step in how awake it is beyond this is a jolt. */
const STEP_MOST = 0.15;
/** What a bar that moves otherwise costs: as much as an energy step of a fifth too many. */
const BAR = -0.4;
/**
 * A record made faster or slower by more than this pays for it. DJs leave records
 * nearly as they were made: in 1,557 recorded mixes 86 plays in 100 were within 5% of
 * the record's own speed and 94.5 within 10% (Kim et al., ISMIR 2020), and a change
 * of tempo is noticed from about 3% (Drake and Botte, 1993). With this cost the sets
 * played here come out the same: 86 changes in 100 within 5%, where it was 74.
 */
const RATE_MOST = 0.03;
const RATE_COSTS = 3;
/**
 * What a full stride towards where the set is heading is worth: more than a direction it would like to take
 * (0.12), less than a jolt costs. A record that turns back pays, and one that has arrived and leaves pays more.
 */
const NEARER = 0.45;
const BACK = 0.8;
const STAYS_THERE = 0.9;
/** A record that is nearer by more than a stride and a half is a leap, and pays for what is beyond. */
const LEAP = 1.5;
const LEAPS = 1.4;
/** On the way every record is a step: at least this much of a stride, or of the longest step there is. */
const STEP_LEAST = 0.4;
/** A step is taken over a seam that holds: below this two records only follow each other where there is no other way on. */
const SEAM_LEAST = 0.45;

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

/** What may follow `a`, the best first, and then others that go elsewhere. */
export function chooseNext(a: Track, pool: readonly Track[], o: DjOptions): DjChoice[] {
  const aim = o.aim ?? aimAfter([a, ...(o.before ?? [])]);
  // on the way somewhere every record is looked at: the way may lead past the dozen that fit best
  const kinds = o.heading
    ? [{ kind: "next" as const, list: followersOf(a, pool, { ...o, cost: o.matcher.cost }) }]
    : partnersFor(a, pool, { ...o, cost: o.matcher.cost, each: 12 });
  const found = new Map<string, { choice: DjChoice; value: number }>();
  // a set is at home in the kinds of its last few records: going back to one of them leaves nothing
  const lately = (o.before ?? []).slice(0, 3);
  const leaves = (t: Track) => (lately.some((x) => !crossing(x, t)) ? null : crossing(a, t));
  const running = beatIn(a.sound) > 0;
  const heading = o.heading;
  const here = heading ? heading.near(a) : 0;
  const there = !!heading && here >= heading.goal - 0.02;
  /** What a record gains or pays for where it stands on the way. */
  const drawn = (t: Track) => {
    if (!heading) return 0;
    const by = heading.near(t) - here;
    // there: whatever is as near stays, whatever leaves pays for it
    if (there) return -STAYS_THERE * Math.max(0, heading.goal - heading.near(t));
    return by < 0
      ? BACK * by
      : (NEARER * Math.min(by, STRIDE)) / STRIDE - LEAPS * Math.max(0, by - LEAP * STRIDE);
  };
  for (const { kind, list } of kinds) {
    // a beat or a ground lies under this one, it does not follow it
    if (kind !== "next" && kind !== "step") continue;
    for (const partner of list) {
      const t = partner.track;
      const feel = feelOf(a, t, partner.kind === "turn");
      const together = inStep(partner);
      const bars = barsAlike(a, t);
      // a level that is held counts for more than a direction the set would like to take
      const off =
        o.level === undefined
          ? 0.9 * Math.abs(energyOf(t) - energyOf(a) - WANT[aim])
          : 1.6 * Math.abs(energyOf(t) - o.level);
      const by = Math.abs(energyOf(t) - energyOf(a));
      const value =
        partner.suits -
        off -
        // a jolt, and a record bent far out of its own speed, are paid for whatever else speaks for it
        2 * Math.max(0, by - STEP_MOST) -
        (together ? RATE_COSTS * Math.max(0, Math.abs(partner.rate - 1) - RATE_MOST) : 0) +
        // and so is a bar that moves otherwise: four on the floor into a bar that has no floor, or the other way
        BAR * (bars ? 1 - bars.fit : 0) +
        (feel === aim ? 0.12 : 0) +
        drawn(t) +
        // who dances goes on dancing
        (running ? (together ? 0.15 : beatIn(t.sound) ? 0 : -0.15) : 0);
      const known = found.get(t.id);
      if (known && known.value >= value) continue;
      found.set(t.id, {
        choice: {
          track: t,
          partner,
          feel,
          because: whyNext(
            a,
            t,
            together,
            o.matcher,
            !!bars && bars.fit >= 0.8 && Math.min(...bars.floor) >= 0.3,
          ),
          ...(leaves(t) ? { crosses: leaves(t)! } : {}),
          ...(heading ? { nears: { at: heading.near(t), by: heading.near(t) - here } } : {}),
        },
        value,
      });
    }
  }
  let all = [...found.values()].sort((x, y) => y.value - x.value);
  if (heading && !there) {
    // a set that is going somewhere does not stand still as long as there is a way on
    const longest = Math.max(0, ...all.map((x) => x.choice.nears?.by ?? 0));
    const least = STEP_LEAST * Math.min(STRIDE, longest);
    const steps = longest > 0.05 ? all.filter((x) => (x.choice.nears?.by ?? 0) >= least) : [];
    const hold = steps.filter((x) => x.choice.partner.suits >= SEAM_LEAST);
    if (steps.length) all = hold.length ? hold : steps;
  }
  const roams = o.keep === false || aim === "turns";
  // on the way somewhere a set may leave its kind, where that is a step nearer; there, it is at home again
  const onward = (x: DjChoice) => !!heading && !there && (x.nears?.by ?? 0) > 0.04;
  const home = roams ? [] : all.filter((x) => !x.choice.crosses || onward(x.choice));
  const [first, ...rest] = home.length ? home : all;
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
  /** Both stand on the floor: said before anything else that makes them alike. */
  bar = false,
): DjBecause[] {
  const terms = Object.entries(matcher.terms(a, b)) as [Reason, number][];
  const good = terms.filter(([, v]) => v < 0.35).sort((x, y) => x[1] - y[1]);
  const plain = good.length ? good : terms.sort((x, y) => x[1] - y[1]).slice(0, 1);
  return [
    ...(together ? (["together"] as const) : []),
    ...(bar ? (["bar"] as const) : []),
    ...plain.map(([k]) => k),
  ].slice(0, 2);
}

/** Does a piece end on purpose, or drift away, as most of what is made for listening today? */
const ends = (t: Track) => t.era !== "Contemporary";

/** How two fit, as far as a way over asks: a `Partner`, or what `fitOver` says. */
type WayFit = { beat: BeatFit; comes: Comes; notes?: NotesFit };

type WayAsk = {
  feel?: DjFeel;
  ways?: readonly WayOver[];
  play?: number;
  cannot?: readonly WayOver[];
};

/** What is known of `a` and `b`, which fit as `fit` says, when a way over is chosen. */
export function wayCase(a: Track, b: Track, fit: WayFit, o: WayAsk = {}): WayCase {
  return {
    step: inStep(fit) && beatIn(a.sound) > 0 && beatIn(b.sound) > 0,
    beat: beatIn(a.sound) > 0,
    after: fit.comes === "after" || fit.beat === "apart",
    two: fit.comes === "drums",
    rub: fit.notes === "rub",
    feel: o.feel ?? feelOf(a, b),
    crosses: !!crossing(a, b),
    ends: ends(a),
    play: o.play ?? PLAY,
  };
}

/** Every way from `a` to `b`, the best first: what `wayOver` takes, and what else could be done. */
export const waysFor = (a: Track, b: Track, fit: WayFit, o: WayAsk = {}): WayOffer[] =>
  waysOver(wayCase(a, b, fit, o), {
    ...(o.ways ? { lately: o.ways.slice(0, RUN) } : {}),
    ...(o.cannot ? { cannot: o.cannot } : {}),
  });

/** How to go from `a` to `b`, which fit as `fit` says (`fitOver`, or a `Partner`). */
export function wayOver(a: Track, b: Track, fit: WayFit, o: WayAsk = {}): DjWay {
  const [best] = waysFor(a, b, fit, o);
  return best?.way ?? { style: "fade", bars: 8, apart: fit.comes === "after", why: "veil" };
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

/** So many decibels louder or quieter a phrase has to be than the one before it, to be a place for something. */
const TURNS = 3;
/** From here on a set is playful, and from here on wild. */
const PLAYFUL = 0.4;
const WILD = 0.75;

/**
 * What to do to a record while it plays, between the seconds `from` and `to` of
 * it. Little, and only what the music itself asks for:
 *
 *   by the book   nothing. A record is played as it was made.
 *   playful       one thing in a whole record, at the place where it gets
 *                 quieter by the most: its last stroke rings into the quiet.
 *                 That cannot get in the way, since what follows has room.
 *   wild          also a stumble into the part that breaks loose, and air where
 *                 nothing has changed for sixteen bars; never in two phrases
 *                 that follow each other.
 *
 * Nothing is done at random, and a record whose loudness never turns by 3 dB is
 * left alone.
 */
export function tricksFor(
  h: Pick<Heard, "beats" | "downs" | "metre" | "loud" | "seconds">,
  o: { from?: number; to?: number; play?: number } = {},
): DjTrick[] {
  const play = o.play ?? PLAY;
  if (play < PLAYFUL) return [];
  const wild = play >= WILD;
  const [from, to] = [(o.from ?? 0) + 8, (o.to ?? h.seconds) - 8];
  const long = PHRASE * h.metre;
  const found: (DjTrick & { by: number; phrase: number })[] = [];
  let same = 0;
  for (let i = (h.downs[0] ?? 0) + long, n = 1; i + long <= h.beats.length; i += long, n++) {
    const at = h.beats[i] as number;
    const was = mean(h.loud.slice(i - long, i));
    const is = mean(h.loud.slice(i, i + long));
    const by = 20 * Math.log10(Math.max(is, 0.02) / Math.max(was, 0.02));
    same = Math.abs(by) < TURNS ? same + 1 : 0;
    if (at < from || at > to) continue;
    const back = (k: number) => h.beats[i - k] as number;
    if (by <= -TURNS)
      found.push({ at: back(1), beats: 3, pad: "echo", much: 0.5, why: "rings", by, phrase: n });
    else if (wild && by >= TURNS)
      found.push({ at: back(2), beats: 2, pad: "stutter", much: 0.4, why: "into", by, phrase: n });
    else if (wild && same >= 2) {
      found.push({
        at: back(h.metre),
        beats: h.metre,
        pad: "water",
        much: 0.4,
        why: "air",
        by: 0,
        phrase: n,
      });
      same = 0;
    }
  }
  const plain = (x: (typeof found)[number]): DjTrick => ({
    at: x.at,
    beats: x.beats,
    pad: x.pad,
    much: x.much,
    why: x.why,
  });
  if (!wild) {
    // the one place that asks for it most
    const [best] = found.sort((x, y) => x.by - y.by);
    return best ? [plain(best)] : [];
  }
  const out: typeof found = [];
  for (const x of found)
    if (!out.length || x.phrase - out[out.length - 1]!.phrase >= 2) out.push(x);
  return out.map(plain);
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
  o: WayAsk & { from?: number; now?: number; stay?: number } = {},
): Pick<DjPlan, "way" | "ways" | "leave" | "touch"> {
  const all = waysFor(a, to.track, to.partner, { ...o, feel: to.feel ?? feelOf(a, to.track) });
  const w = all[0]?.way ?? wayOver(a, to.track, to.partner);
  const sudden = w.style === "cut" || w.style === "spin";
  const takes = sudden ? 0 : (w.bars * heard.metre * 60) / (a.sound?.bpm || 60);
  return {
    way: w,
    ways: all.slice(1, 4).map((x) => x.way),
    leave: leaveAt(a, heard, { ...o, takes, way: w }),
    touch: touchFor(a, w),
  };
}
