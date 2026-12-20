/**
 * What plays next: a small state machine with no DOM, no timers and no audio.
 *
 * Two modes, because listeners mean two different things by "next":
 *   - drawn   (the default) — the next piece is drawn by weighted chance with
 *     today's seed, and nothing repeats until everything in the pool has played;
 *   - manual  — the listener picked a piece by hand, so "next" goes on in the
 *     list's own order until they ask to be surprised again.
 *
 * The app owns the odds (`weight`: the hour, the weather, the page on screen)
 * and the words (`reason`); this owns the bookkeeping that every player got
 * subtly wrong on its own: the pool after a filter, the fallback when a filter
 * empties it, the cycle of "unheard" pieces, and pieces a listener has hidden.
 *
 * Every function returns a NEW state; nothing is mutated.
 */
import { drawSeed, seeded, weightedIndex } from "./order.js";
import type { Track } from "./catalogue.js";

export type QueueState = {
  /** The id of the piece loaded now. */
  current: string;
  /** Ids already played in this cycle, oldest first. */
  played: string[];
  /** How many draws have been made: the second half of the seed. */
  step: number;
  /** Was the current piece chosen by hand? */
  manual: boolean;
  /** The app's words for why the current piece was drawn ("for a rainy evening"), or "". */
  why: string;
  /** No piece has been drawn yet this visit: the first play draws one for the moment. */
  fresh: boolean;
  /** Ids this listener never wants to hear again. Excluded from every draw. */
  hidden: string[];
  /** Ids this listener loves. Drawn twice as often. */
  liked: string[];
};

export type DrawOptions = {
  /** Today's day number (`dayNumber(new Date())`). */
  day: number;
  /** The listener's narrowing: only tracks for which this is true are drawn while any are left. */
  allow?: (t: Track) => boolean;
  /** Relative odds for a track now. Default 1. */
  weight?: (t: Track) => number;
  /** Words for why a track was drawn. Default "". */
  reason?: (t: Track) => string;
};

/** How many played ids are kept (enough to cover any catalogue a page would hold). */
export const PLAYED_LIMIT = 200;
/** How much more often a liked piece is drawn. */
export const LIKED_WEIGHT = 2;

export function initialQueue(
  tracks: readonly Track[],
  saved?: Partial<QueueState> | null,
): QueueState {
  const ids = new Set(tracks.map((t) => t.id));
  const base: QueueState = {
    current: tracks[0]?.id ?? "",
    played: [],
    step: 0,
    manual: false,
    why: "",
    fresh: true,
    hidden: [],
    liked: [],
  };
  if (!saved || !saved.current || !ids.has(saved.current)) {
    // a saved state whose piece is gone (the catalogue changed) keeps only the listener's verdicts
    return {
      ...base,
      hidden: (saved?.hidden ?? []).filter((id) => ids.has(id)),
      liked: (saved?.liked ?? []).filter((id) => ids.has(id)),
    };
  }
  return {
    current: saved.current,
    played: (saved.played ?? []).filter((id) => ids.has(id)),
    step: Number.isInteger(saved.step) && (saved.step as number) >= 0 ? (saved.step as number) : 0,
    manual: !!saved.manual,
    why: saved.why ?? "",
    fresh: false,
    hidden: (saved.hidden ?? []).filter((id) => ids.has(id)),
    liked: (saved.liked ?? []).filter((id) => ids.has(id)),
  };
}

function mark(played: string[], id: string): string[] {
  const out = played.includes(id) ? played : [...played, id];
  return out.slice(-PLAYED_LIMIT);
}

/**
 * Draw the next piece by weighted chance.
 *
 * The pool is every track the listener allows, other than the current one and
 * any hidden; if that is empty, every track but the current one (a filter that
 * matches nothing must not silence the player). From the pool, only pieces not
 * yet played this cycle; when all have played, the cycle starts again.
 */
export function draw(state: QueueState, tracks: readonly Track[], o: DrawOptions): QueueState {
  const hidden = new Set(state.hidden);
  const liked = new Set(state.liked);
  const visible = tracks.filter((t) => !hidden.has(t.id));
  const usable = visible.length > 1 ? visible : tracks.slice();
  let pool = usable.filter((t) => (o.allow ? o.allow(t) : true) && t.id !== state.current);
  if (!pool.length) pool = usable.filter((t) => t.id !== state.current);
  if (!pool.length) pool = tracks.slice(0, 1);
  let played = state.played;
  let unheard = pool.filter((t) => !played.includes(t.id));
  if (!unheard.length) {
    played = played.filter((id) => !pool.some((t) => t.id === id));
    unheard = pool;
  }
  const weights = unheard.map(
    (t) => (o.weight ? o.weight(t) : 1) * (liked.has(t.id) ? LIKED_WEIGHT : 1),
  );
  const k = weightedIndex(weights, seeded(drawSeed(o.day, state.step)));
  const chosen = unheard[k] as Track;
  return {
    ...state,
    current: chosen.id,
    played: mark(played, chosen.id),
    step: state.step + 1,
    manual: false,
    why: o.reason ? o.reason(chosen) : "",
    fresh: false,
  };
}

/**
 * After a hand-picked piece: the next one in the list's own `order` (ids, as
 * the listener sees them), among those allowed and not hidden; wraps around.
 */
export function following(state: QueueState, order: readonly string[]): QueueState {
  const hidden = new Set(state.hidden);
  const list = order.filter((id) => !hidden.has(id));
  if (!list.length) return state;
  const at = list.indexOf(state.current);
  const id = list[(at + 1) % list.length] as string;
  return { ...state, current: id, played: mark(state.played, id), fresh: false };
}

/** "Next": in order after a hand-picked piece, drawn otherwise. */
export function next(
  state: QueueState,
  tracks: readonly Track[],
  o: DrawOptions & { order?: readonly string[] },
): QueueState {
  if (state.manual) {
    const allowed = (o.order ?? tracks.map((t) => t.id)).filter((id) => {
      const t = tracks.find((x) => x.id === id);
      return t && (o.allow ? o.allow(t) : true);
    });
    return following(state, allowed.length ? allowed : (o.order ?? tracks.map((t) => t.id)));
  }
  return draw(state, tracks, o);
}

/** The listener chose a piece. It sticks, and "next" follows the list, until `surprise`. */
export function pick(state: QueueState, id: string): QueueState {
  return {
    ...state,
    current: id,
    played: mark(state.played, id),
    manual: true,
    why: "",
    fresh: false,
  };
}

/** Back to drawing by chance. */
export function surprise(state: QueueState): QueueState {
  return { ...state, manual: false };
}

/** The first press of a visit: draw a piece for this moment, unless one was chosen by hand or resumed. */
export function begin(state: QueueState, tracks: readonly Track[], o: DrawOptions): QueueState {
  if (!state.fresh || state.manual) return { ...state, fresh: false };
  return draw(state, tracks, o);
}

/** Never play this piece again for this listener (it is also taken off `liked`). */
export function hide(state: QueueState, id: string): QueueState {
  return {
    ...state,
    hidden: state.hidden.includes(id) ? state.hidden : [...state.hidden, id],
    liked: state.liked.filter((x) => x !== id),
  };
}

/** Play it again after all. */
export function unhide(state: QueueState, id: string): QueueState {
  return { ...state, hidden: state.hidden.filter((x) => x !== id) };
}

/** Toggle a piece among the listener's favourites (drawn `LIKED_WEIGHT` times as often). */
export function like(state: QueueState, id: string): QueueState {
  const on = state.liked.includes(id);
  return {
    ...state,
    liked: on ? state.liked.filter((x) => x !== id) : [...state.liked, id],
    hidden: on ? state.hidden : state.hidden.filter((x) => x !== id),
  };
}
