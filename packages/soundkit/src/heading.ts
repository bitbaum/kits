/**
 * "A little more techno", said while a set plays: a place the set walks to, not
 * a record it jumps to. A heading says of every piece how near it is to that
 * place; the DJ (`chooseNext` in dj.ts) then likes a record that is a step
 * nearer, and likes a leap no better than a step. So calm piano does not turn
 * into techno at the next record: it passes through what lies between, and
 * every seam on the way is one it would have chosen anyway.
 *
 * Where the place is, is asked as any wish is (`readWish`): a kind of music, a
 * feeling, somebody's name, how fast, or several of them.
 */
import { answerWish, isEmptyWish, wishScore, type Wish } from "./ask.js";
import type { Catalogue, Track } from "./catalogue.js";
import type { DjChoice, DjOptions } from "./dj.js";
import { chooseNext } from "./dj.js";
import { kinOf } from "./partners.js";
import { soundDistance } from "./sound.js";
import { furtherThan, type Steer } from "./steer.js";

export type Heading = {
  /** How near a piece is to where the set is going: 0 far away, 1 there. */
  near: (t: Track) => number;
  /** At this nearness the set has arrived. Less than all the way where only "a little" was asked for. */
  goal: number;
  /** A few pieces that are there, the best first: what "there" sounds like. */
  there: Track[];
  /** What was asked for and is not in the catalogue, as `answerWish` names it. */
  relaxed: string[];
};

/** A record that is so much nearer than the one before gains by it; nearer still gains no more. Four strides are the whole way. */
export const STRIDE = 0.25;
/** From here on a piece is there. */
export const ARRIVED = 0.85;
/** So many pieces say what "there" is like. */
const THERE = 12;
/** As near as a piece can be that is not there. */
const NEARLY = 0.8;
/** As different as two pieces can sound and still be told which of them is nearer. */
const FAR = 0.8;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/**
 * Where a set is to go. `from` is the record that plays, and `by` how far:
 * 1 all the way, 0.5 "a little" (half of what is left from there). `null`
 * where the wish says nothing, or nothing in the catalogue answers it.
 */
export function headingFor(
  cat: Catalogue,
  wish: Wish,
  o: { from?: Track; by?: number } = {},
): Heading | null {
  if (isEmptyWish(wish)) return null;
  const { tracks, relaxed } = answerWish(cat, wish);
  if (!tracks.length) return null;
  const is = new Set(tracks.map((t) => t.id));
  const there = tracks.slice(0, THERE);
  const top = Math.max(0.05, wishScore(wish, there[0] as Track));
  // "techno" and "piano" are demands (`must`), which no score looks at: there only kind and sound say how near
  const felt = !isEmptyWish({ ...wish, must: {}, like: [], titles: [] });
  const known = new Map<string, number>();
  const near = (t: Track) => {
    if (is.has(t.id)) return 1;
    let n = known.get(t.id);
    if (n === undefined) {
      // how well it answers what was asked (calm is not a kind of music, and a techno record is not half-way to it),
      // then what it is (a duduk is no step towards drum and bass), then how it sounds
      const asked = clamp(wishScore(wish, t) / top);
      const kin = Math.max(...there.map((x) => kinOf(t, x)));
      // by ear from far away too (two pieces drawn at random are about 0.45 apart), or a set that starts
      // at the other end of the catalogue would not know which way to go
      const far = Math.min(...there.map((x) => soundDistance(t, x) ?? FAR));
      const sounds = 1 - far / FAR;
      // what does not answer the wish is never there, however near: house is not the techno that was asked for
      n = clamp(
        felt ? 0.4 * asked + 0.35 * kin + 0.25 * sounds : 0.6 * kin + 0.4 * sounds,
        0,
        NEARLY,
      );
      known.set(t.id, n);
    }
    return n;
  };
  const at = o.from ? near(o.from) : 0;
  const by = clamp(o.by ?? 1, 0.2, 1);
  const goal = by >= 1 ? ARRIVED : Math.min(ARRIVED, Math.max(at + STRIDE, at + (1 - at) * by));
  return { near, goal, there, relaxed };
}

/**
 * "Darker", "a bit faster", "much calmer" (`steerIn`) as a place to go to and not one step: as much further that
 * way from the record that plays as two such steps are, reached over as many records as it takes.
 */
export function headingBy(cat: Catalogue, steer: Steer, from: Track): Heading {
  const whole = 0.6 * steer.by;
  const near = (t: Track) => clamp(furtherThan(steer, from, t, cat) / whole);
  const there = cat.tracks
    .filter((t) => t.id !== from.id && near(t) >= ARRIVED)
    .sort((a, b) => (soundDistance(a, from) ?? 1) - (soundDistance(b, from) ?? 1))
    .slice(0, THERE);
  return { near, goal: ARRIVED, there, relaxed: [] };
}

/** Whether the set is there with this record. */
export const hasArrived = (h: Pick<Heading, "near" | "goal">, t: Track): boolean =>
  h.near(t) >= h.goal - 0.02;

/**
 * The way there from `a` as the DJ would go it by itself: one record after the
 * other, each chosen as `chooseNext` chooses, until it has arrived or `most`
 * records are named. The last one is there, unless the catalogue has no way.
 */
export function wayThere(
  a: Track,
  pool: readonly Track[],
  o: DjOptions & { heading: Pick<Heading, "near" | "goal"> },
  most = 8,
): DjChoice[] {
  const out: DjChoice[] = [];
  const gone = new Set(o.without ?? []);
  const before = [...(o.before ?? [])];
  let last = a;
  while (out.length < most && !hasArrived(o.heading, last)) {
    gone.add(last.id);
    const [next] = chooseNext(last, pool, { ...o, before, without: [...gone] });
    if (!next) break;
    out.push(next);
    before.unshift(last);
    last = next.track;
  }
  return out;
}
