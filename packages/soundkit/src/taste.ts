/**
 * What one listener likes, learned on their own device, and what to offer them.
 *
 * No other listeners are needed and nothing is sent: what somebody plays to the
 * end, leaves early, picks by hand, keeps or loves says something about that
 * piece, and through how pieces sound and what they are, about its neighbours.
 *
 * What a play says depends on when it was left and on whether anybody listened.
 * About a quarter of all plays on a large service are skipped within five
 * seconds and half before the end (Lamere 2014; Montecchio et al., PLOS ONE
 * 2020): leaving at once says "not this, not now", leaving after a good listen
 * says more. And what plays while somebody falls asleep says nothing at all.
 *
 * Three rules keep it useful:
 *   - every offer has a reason a person can check ("close to X, which you love");
 *   - what it is unsure about it tries now and then, as far as the listener
 *     wants (`adventure`), so it does not shrink to one corner;
 *   - a list of offers is varied: ten twins of a favourite are one offer.
 */
import type { Track } from "./catalogue.js";
import type { StorageLike } from "./player.js";
import { matcher, smoothOrder, type Matcher } from "./match.js";
import { likeness } from "./mix.js";
import { drawSeed, seeded } from "./order.js";

/** What happened with one piece. */
export type HeardBefore = {
  /** Times it was played for more than a moment. */
  n: number;
  /** Of those, heard (nearly) to the end. */
  through: number;
  /** How much it was left: each leaving counts by when it happened (`leftBy`). */
  left: number;
  /** Times it was asked for by name. */
  chosen: number;
  /** Is it in a playlist? */
  kept?: boolean;
  /** Day number of the last time. */
  day: number;
};
export type Taste = Record<string, HeardBefore>;

/** Before this many seconds a leaving says little about the piece. */
export const SOON = 30;
/**
 * How much one leaving says against a piece, 0 to 1: nothing for skipping past
 * it or hearing it (nearly) out, little in the first half minute, everything
 * after a real listen, and half where more than half of it was heard.
 */
export const leftBy = (heard: number, of: number): number => {
  const share = of > 0 ? heard / of : 0;
  if (!(heard >= 5) || share >= 0.7) return 0;
  if (heard < SOON) return 0.3;
  return share < 0.5 ? 1 : 0.5;
};

/** On one streaming service, listening on rose with every hearing of a new track up to about this many, and fell after (Sguerra et al., RecSys 2022). */
export const WORN = 12;
/**
 * Days a piece rests after it was heard, before it is offered as if new: a
 * piece that is still growing on somebody comes back soon, one that was heard a
 * dozen times rests for three weeks.
 */
export const restDays = (n: number): number => (n < 5 ? 2 : n < WORN ? 6 : 21);

const clean = (raw: unknown): Taste => {
  const out: Taste = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const part = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : 0;
  const num = (v: unknown) => Math.floor(part(v));
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const h = v as Record<string, unknown>;
    out[id] = {
      n: num(h.n),
      through: num(h.through),
      left: part(h.left),
      chosen: num(h.chosen),
      ...(h.kept === true ? { kept: true } : {}),
      day: num(h.day),
    };
  }
  return out;
};

export type TasteStore = {
  all(): Taste;
  /**
   * A piece was left, or ended: `heard` seconds of `of`. `chosen`: it had been asked for by name.
   * `aside`: it ran while nobody listened for it (music to fall asleep to), and is not remembered.
   */
  played(
    id: string,
    o: { heard: number; of: number; chosen?: boolean; day: number; aside?: boolean },
  ): void;
  /** Every piece that is in a playlist now. */
  keep(ids: Iterable<string>): void;
  /** Forget everything. */
  forget(): void;
};

/** A listener's memory in `storage`. Storage that is off forgets when the page closes. */
export function tasteStore(
  storage: StorageLike | null | undefined,
  key = "soundkit:taste",
): TasteStore {
  // read again each time: another window of the same app may have written
  let own: Taste = {};
  const read = (): Taste => {
    try {
      const raw = storage?.getItem(key);
      if (raw) own = clean(JSON.parse(raw));
    } catch {
      /* unreadable or off: what this page knows */
    }
    return own;
  };
  const write = (t: Taste) => {
    own = t;
    try {
      storage?.setItem(key, JSON.stringify(t));
    } catch {
      /* full or off */
    }
  };
  const blank = (): HeardBefore => ({ n: 0, through: 0, left: 0, chosen: 0, day: 0 });
  return {
    all: read,
    played(id, { heard, of, chosen, day, aside }) {
      // skipping past something says nothing about it, and neither does what ran beside sleep
      if (aside || (!(heard >= 5) && !chosen)) return;
      const t = { ...read() };
      const h = { ...(t[id] ?? blank()) };
      const share = of > 0 ? heard / of : 0;
      h.n++;
      if (share >= 0.7) h.through++;
      else h.left = Math.round((h.left + leftBy(heard, of)) * 100) / 100;
      if (chosen) h.chosen++;
      h.day = day;
      t[id] = h;
      write(t);
    },
    keep(ids) {
      const now = new Set(ids);
      const t: Taste = {};
      for (const [id, h] of Object.entries(read())) {
        const { n, through, left, chosen, day } = h;
        const rest: HeardBefore = { n, through, left, chosen, day };
        if (now.has(id)) t[id] = { ...rest, kept: true };
        else if (n) t[id] = rest;
      }
      for (const id of now) t[id] ??= { ...blank(), kept: true };
      write(t);
    },
    forget: () => write({}),
  };
}

export type Verdicts = { liked?: readonly string[]; hidden?: readonly string[] };

/**
 * How a listener feels about pieces they know, -1 to 1. One hearing says
 * little, so it counts little; a verdict said out loud counts fully.
 */
export function opinions(taste: Taste, v: Verdicts = {}): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, h] of Object.entries(taste)) {
    const x = (0.8 * h.through + 1.2 * h.chosen - 1.1 * h.left) / (h.n + 2) + (h.kept ? 0.45 : 0);
    if (x) out.set(id, Math.max(-0.8, Math.min(0.85, x)));
  }
  for (const id of v.liked ?? []) out.set(id, 1);
  for (const id of v.hidden ?? []) out.set(id, -1);
  return out;
}

/** Why something is offered. `of` is the piece the reason speaks of. */
export type OfferReason = "like" | "again" | "fits" | "moment" | "new";
export type Offer = {
  track: Track;
  score: number;
  because: OfferReason;
  of?: Track;
};

export type OfferOptions = Verdicts & {
  taste: Taste;
  /** What it should also go with: the piece that is on, or a whole playlist. */
  with?: readonly Track[];
  /** The app's odds for this moment (hour, weather), any positive scale. */
  moment?: (t: Track) => number;
  /** 0 what I know I like, 1 surprise me. Default 0.35. */
  adventure?: number;
  limit?: number;
  /** The same day and `take` give the same offers. */
  day?: number;
  take?: number;
  /** Never offer these (already on the screen, already in the list). */
  without?: Iterable<string>;
};

export type Recommender = {
  /** How much this listener would like each piece, -1 to 1, and how sure that is, 0 to 1. */
  guess(taste: Taste, v?: Verdicts): (t: Track) => { like: number; sure: number; of?: Track };
  offers(o: OfferOptions): Offer[];
  /** Odds for a player's draw: 1 where nothing is known, up to about 3, down to about 0.3. */
  odds(taste: Taste, v?: Verdicts): (t: Track) => number;
  matcher: Matcher;
};

/** Knows the catalogue. Make it once and ask it often. */
export function recommender(tracks: readonly Track[], m: Matcher = matcher(tracks)): Recommender {
  const at = new Map(tracks.map((t, i) => [t.id, i]));
  const n = tracks.length;
  // How near two pieces are, 0 to 1, as ranks seen from both sides: "near" means nearer than
  // most others are, and a piece that is a little like everything is near to nothing.
  let near: Float32Array | null = null;
  const nearness = (): Float32Array => {
    if (near) return near;
    const raw = new Float32Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        raw[i * n + j] = raw[j * n + i] = likeness(tracks[i] as Track, tracks[j] as Track);
    const rank = new Float32Array(n * n);
    for (let i = 0; i < n; i++) {
      const order = [...Array(n).keys()]
        .filter((j) => j !== i)
        .sort((x, y) => (raw[i * n + x] as number) - (raw[i * n + y] as number));
      order.forEach((j, r) => (rank[i * n + j] = order.length > 1 ? r / (order.length - 1) : 1));
    }
    near = new Float32Array(n * n);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        near[i * n + j] =
          i === j ? 1 : ((rank[i * n + j] as number) + (rank[j * n + i] as number)) / 2;
    return near;
  };
  const close = (a: Track, b: Track) => {
    const i = at.get(a.id);
    const j = at.get(b.id);
    return i === undefined || j === undefined ? 0 : (nearness()[i * n + j] as number);
  };
  // only real neighbours speak for a piece: the nearest third, the nearest of them most
  const speaks = (c: number) => Math.max(0, (c - 0.66) / 0.34) ** 2;

  function guess(taste: Taste, v: Verdicts = {}) {
    const known = [...opinions(taste, v)]
      .map(([id, x]) => ({ t: tracks[at.get(id) ?? -1], x }))
      .filter((k): k is { t: Track; x: number } => !!k.t);
    const own = new Map(known.map((k) => [k.t.id, k.x]));
    return (t: Track) => {
      let sum = 0;
      let all = 0;
      let best = 0;
      let of: Track | undefined;
      for (const k of known) {
        if (k.t.id === t.id) continue;
        const w = speaks(close(t, k.t));
        sum += w * k.x;
        all += w * Math.abs(k.x);
        if (w * k.x > best) [best, of] = [w * k.x, k.t];
      }
      const mine = own.get(t.id);
      const like = sum / (all + 0.6);
      return {
        like: mine === undefined ? like : 0.75 * mine + 0.25 * like,
        sure: mine === undefined ? all / (all + 0.6) : 1,
        ...(of ? { of } : {}),
      };
    };
  }

  /** How well a piece belongs to a list: near to several of it, not only to one. */
  function belongs(t: Track, list: readonly Track[]): { fit: number; of: Track } {
    const by = list.map((x) => ({ x, c: close(t, x) })).sort((p, q) => q.c - p.c);
    const some = by.slice(0, Math.max(1, Math.min(4, Math.ceil(list.length / 2))));
    return { fit: some.reduce((s, y) => s + y.c, 0) / some.length, of: (by[0] as { x: Track }).x };
  }

  function offers(o: OfferOptions): Offer[] {
    const limit = o.limit ?? 6;
    const adventure = Math.max(0, Math.min(1, o.adventure ?? 0.35));
    const day = o.day ?? 0;
    const g = guess(o.taste, o);
    const not = new Set([...(o.hidden ?? []), ...(o.without ?? [])]);
    const liked = new Set(o.liked ?? []);
    const list = (o.with ?? []).filter((t) => at.has(t.id));
    list.forEach((t) => not.add(t.id));
    const pool = tracks.filter((t) => !not.has(t.id));
    const top = o.moment ? Math.max(1e-9, ...pool.map(o.moment)) : 1;
    const dice = drawSeed(day, o.take ?? 0);
    const all = pool.map((t, i) => {
      const { like, sure, of } = g(t);
      const h = o.taste[t.id];
      const known = !!h?.n || liked.has(t.id);
      const fits = list.length ? belongs(t, list) : null;
      const now = o.moment ? o.moment(t) / top : 0;
      // heard yesterday is not news, and what was heard a dozen times rests longer
      const fresh = h?.n ? Math.min(1, Math.max(0, day - h.day) / restDays(h.n)) : 1;
      const parts = {
        like: (1 - 0.5 * adventure) * like,
        fits: fits ? 1.6 * (fits.fit - 0.5) : 0,
        moment: 0.22 * now,
        new: known ? 0 : adventure * (0.25 + 0.35 * (1 - sure)),
      };
      const score =
        parts.like +
        parts.fits +
        parts.moment +
        parts.new -
        0.5 * (1 - fresh) +
        (0.04 + 0.16 * adventure) * seeded(dice + i * 7919);
      let because: OfferReason = "new";
      let about: Track | undefined;
      if (fits && parts.fits >= Math.max(parts.like, 0.15)) [because, about] = ["fits", fits.of];
      else if (known && (liked.has(t.id) || like > 0.25)) because = "again";
      else if (of && parts.like > 0.08) [because, about] = ["like", of];
      else if (now > 0.5) because = "moment";
      return { track: t, score, because, ...(about ? { of: about } : {}) };
    });
    // One at a time, each held against those already taken: a twin of the first is not a second offer.
    const out: Offer[] = [];
    while (out.length < limit && all.length) {
      let best = 0;
      let high = -Infinity;
      all.forEach((x, i) => {
        const twin = out.reduce((s, y) => Math.max(s, speaks(close(x.track, y.track))), 0);
        const same = out.filter((y) => y.track.composer === x.track.composer).length;
        const v = x.score - (0.08 + 0.3 * adventure) * twin - (0.1 + 0.25 * adventure) * same;
        if (v > high) [high, best] = [v, i];
      });
      out.push(all.splice(best, 1)[0] as Offer);
    }
    return out;
  }

  return {
    guess,
    offers,
    odds(taste, v) {
      const g = guess(taste, v);
      const made = new Map<string, number>();
      return (t) => {
        let x = made.get(t.id);
        if (x === undefined) made.set(t.id, (x = Math.exp(1.2 * g(t).like)));
        return x;
      };
    },
    matcher: m,
  };
}

/** The place in a list where a piece disturbs least: the index to put it at (after the first). */
export function placeFor(
  list: readonly Track[],
  t: Track,
  cost: (a: Track, b: Track) => number,
): number {
  let best = list.length;
  let low = Infinity;
  for (let i = 1; i <= list.length; i++) {
    const a = list[i - 1] as Track;
    const b = list[i];
    const c = b ? cost(a, t) + cost(t, b) - cost(a, b) : cost(a, t);
    if (c < low - 1e-9) [low, best] = [c, i];
  }
  return best;
}

/** The same pieces in the order in which they follow each other best. The first stays first. */
export function bestOrder(list: readonly Track[], cost: (a: Track, b: Track) => number): Track[] {
  const left = list.slice(1);
  const out = list.slice(0, 1);
  while (left.length) {
    const last = out[out.length - 1] as Track;
    let best = 0;
    left.forEach((t, i) => {
      if (cost(last, t) < cost(last, left[best] as Track)) best = i;
    });
    out.push(left.splice(best, 1)[0] as Track);
  }
  const total = (l: readonly Track[]) =>
    l.reduce((s, t, i) => s + (i ? cost(l[i - 1] as Track, t) : 0), 0);
  // never worse than what the listener had
  return [smoothOrder(out, cost), smoothOrder(list, cost), list.slice()].sort(
    (a, b) => total(a) - total(b),
  )[0] as Track[];
}
