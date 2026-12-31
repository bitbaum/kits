/**
 * Playlists: made from words, by hand, or both; kept on the listener's device;
 * small enough to travel in a link.
 */
import type { Catalogue, Track } from "./catalogue.js";
import {
  answerWish,
  closeness,
  isForSleep,
  readWish,
  wishScore,
  type Arc,
  type Lexicon,
  type Wish,
} from "./ask.js";
import { RESTFUL, restOf } from "./rest.js";
import { smoothOrder } from "./match.js";
import { mixCost } from "./mix.js";
import { drawSeed, seeded } from "./order.js";
import { energyOf } from "./sound.js";
import { furtherThan, steered, steerIn, type Steer } from "./steer.js";
import type { StorageLike } from "./player.js";

export type Playlist = {
  id: string;
  name: string;
  /** Track ids, in order. */
  ids: string[];
  /** The words it was made from, when it was. */
  ask?: string;
  /** ISO time. */
  made: string;
};

/** How awake a set should be `at` 0–1 of the way through: 0 is its stillest piece, 1 its most stirring. */
function arcAt(arc: Exclude<Arc, "steady">, at: number): number {
  if (arc === "rise") return at;
  if (arc === "fall") return 1 - at;
  return 0.5 - 0.5 * Math.cos(at * 4 * Math.PI);
}

/**
 * Put pieces in an order worth listening to: each follows the last well (key,
 * vibe, sound), and the whole set follows its arc. `length` seconds, when
 * given, is when to stop. Deterministic.
 */
export function orderSet(
  tracks: readonly Track[],
  o: {
    arc?: Arc;
    seconds?: number;
    from?: string;
    seed?: number;
    /** How badly one follows another: `matcher(tracks).cost`. Default `mixCost`. */
    cost?: (a: Track, b: Track) => number;
    /** How awake a piece is, 0–1, for the arc. Default `energyOf`. */
    awake?: (t: Track) => number;
  } = {},
): Track[] {
  const left = tracks.slice();
  const awake = o.awake ?? energyOf;
  if (!left.length) return [];
  const seam = o.cost ?? mixCost;
  const arc = o.arc ?? "steady";
  const e = left.map(awake);
  const low = Math.min(...e);
  const high = Math.max(...e);
  const level = e.reduce((s, x) => s + x, 0) / e.length;
  const total = o.seconds ?? left.reduce((s, t) => s + t.seconds, 0);
  const seed = o.seed ?? 1;
  const out: Track[] = [];
  let at = 0;
  while (left.length && (at < total || !out.length)) {
    const last = out[out.length - 1];
    const way = Math.min(1, at / total);
    const want = arc === "steady" ? level : low + (high - low) * arcAt(arc, way);
    let best = 0;
    let cost = Infinity;
    left.forEach((t, i) => {
      if (!last && o.from && t.id !== o.from) return;
      const c =
        (last ? seam(last, t) : 0) +
        (arc === "steady" ? 0.3 : 2) * Math.abs(awake(t) - want) +
        (last && last.composer === t.composer ? 0.35 : 0) +
        0.45 * (i / Math.max(8, left.length)) + // the better answers first, all else equal
        0.08 * seeded(seed + out.length * 131 + i * 7);
      if (c < cost) [best, cost] = [i, c];
    });
    const [t] = left.splice(best, 1);
    out.push(t as Track);
    at += (t as Track).seconds;
  }
  // choosing one after another leaves the hard seams to the end: change places until none is better
  return smoothOrder(
    out,
    seam,
    arc === "steady" ? undefined : (way) => low + (high - low) * arcAt(arc, way),
    awake,
  );
}

export type MadeSet = {
  tracks: Track[];
  wish: Wish;
  relaxed: string[];
  /** How many of them, at the beginning, are what was asked for. What follows is what comes nearest, up to the length. */
  own: number;
  /** "Calmer": where the set goes from what played. */
  steer?: Steer;
};
const lengthOf = (list: readonly Track[]) => list.reduce((n, t) => n + t.seconds, 0);
/** The first of them, until that is `seconds` long. */
const upTo = (list: readonly Track[], seconds: number) => {
  let sum = 0;
  return list.filter((t) => {
    const room = sum < seconds;
    sum += t.seconds;
    return room;
  });
};

/**
 * "Something melancholic for a rainy night, no singing, an hour" → a set, in
 * order. `day` and `take` vary it: pieces that answer equally well change
 * places from day to day, so the same words are not always the same first piece.
 *
 * "Calmer", "a bit darker", said while something plays (`beside`), go on from
 * there: music like it, further that way.
 */
export function makeSet(
  cat: Catalogue,
  words: string,
  o: {
    minutes?: number;
    day?: number;
    take?: number;
    lexicon?: Lexicon;
    wish?: Wish;
    hidden?: readonly string[];
    cost?: (a: Track, b: Track) => number;
    /** How much more, or less, than 1 this listener likes a piece (`recommender().odds`). */
    odds?: (t: Track) => number;
    /** What plays. */
    beside?: Track | null;
    /** How it should be other than that, where the words do not say it. */
    steer?: Steer;
    /** The language of the page. */
    lang?: string;
  } = {},
): MadeSet {
  const wish = o.wish ?? readWish(words, cat, o.lexicon);
  const seconds = (wish.minutes ?? o.minutes ?? 45) * 60;
  const shown = (t: Track) => !o.hidden?.includes(t.id);
  const steer = o.beside
    ? (o.steer ?? steerIn(words, cat, { ...(o.lang ? { lang: o.lang } : {}), lexicon: o.lexicon }))
    : null;
  if (steer && o.beside) {
    const led = steered(steer, o.beside, cat, { without: o.hidden, odds: o.odds });
    if (led.length) {
      const dice = drawSeed(o.day ?? 0, o.take ?? 0);
      // "another one" is one of the next best
      const at = new Map(led.map((t, i) => [t, i + (o.take ? 9 * seeded(dice + i * 7919) : 0)]));
      const near = led.sort((a, b) => (at.get(a) as number) - (at.get(b) as number));
      const pool = upTo(near, seconds * 1.2);
      const own = orderSet(pool, {
        seconds,
        seed: dice,
        ...(pool[0] ? { from: pool[0].id } : {}),
        ...(o.cost ? { cost: o.cost } : {}),
      });
      // few are that slow: then what is most like them, and does not lead back
      const missing = seconds - lengthOf(own);
      const others = missing < 60 ? [] : cat.tracks.filter((t) => shown(t) && !led.includes(t));
      const like = others
        .filter((t) => t !== o.beside && furtherThan(steer, o.beside as Track, t, cat) > -0.05)
        .map((t) => ({ t, near: closeness(t, own) }))
        .sort((a, b) => b.near - a.near)
        .map((x) => x.t);
      return {
        tracks: [...own, ...upTo(like, missing)],
        wish,
        relaxed: [],
        own: own.length,
        steer,
      };
    }
  }
  const { tracks, relaxed, more } = answerWish(cat, wish);
  const answers = tracks.filter(shown);
  const take = o.take ?? 0;
  const dice = drawSeed(o.day ?? 0, take);
  // what was called by its title leads; then the best answers. What this listener likes moves up,
  // and "another one" really is another
  const titled = new Map((wish.titles ?? []).map((id, i) => [id, i]));
  const scores = answers.map((t) => wishScore(wish, t));
  const place = new Map<Track, number>();
  for (let i = 0; i < answers.length;) {
    // they stand in the order of their scores; those that are as good as each other are drawn
    let n = 1;
    while (
      i + n < answers.length &&
      Math.abs((scores[i + n] as number) - (scores[i] as number)) < 1e-6
    )
      n++;
    for (let j = i; j < i + n; j++) {
      const t = answers[j] as Track;
      const at = titled.get(t.id);
      place.set(
        t,
        at !== undefined
          ? at - 100 + (take ? 20 * seeded(dice + j * 7919) : 0)
          : (i + n * seeded(dice + j * 104729)) / Math.max(12, answers.length) -
              0.35 * Math.log(Math.max(0.05, o.odds?.(t) ?? 1)) +
              (take ? 0.9 * seeded(dice + j * 7919) : 0),
      );
    }
    i += n;
  }
  const usable = answers.sort((x, y) => (place.get(x) as number) - (place.get(y) as number));
  // half as much again as is needed, so that the order has a choice, but not so much that the feeling thins out
  const pool = upTo(usable, seconds * 1.5);
  const missing = seconds - lengthOf(pool);
  // a set to fall asleep to is rather short than ended by something that wakes
  const sleep = isForSleep(wish);
  const fills = (t: Track) => shown(t) && !(sleep && (restOf(t) ?? 1) < RESTFUL);
  const rest = missing > 60 ? upTo(more.filter(fills), missing) : [];
  // the first thing one hears is the best answer; where a set rises or falls, its beginning is what it rises from
  // to fall asleep it begins with the liveliest of them and ends with the stillest
  const arc = wish.arc ?? (sleep ? "fall" : undefined);
  const first = wish.titles?.length || !arc || arc === "steady" ? pool[0]?.id : undefined;
  const order = (list: readonly Track[], length: number, from?: string) =>
    orderSet(list, {
      arc,
      ...(sleep ? { awake: (t: Track) => 1 - (restOf(t) ?? 0.5) } : {}),
      seconds: length,
      seed: dice,
      ...(from ? { from } : {}),
      ...(o.cost ? { cost: o.cost } : {}),
    });
  // a set that rises or falls does so as a whole; any other plays first what was asked for
  const whole = !!arc && arc !== "steady" && rest.length > 0;
  const own = whole ? order([...pool, ...rest], seconds, first) : order(pool, seconds, first);
  return {
    tracks: whole || !rest.length ? own : [...own, ...order(rest, missing)],
    wish,
    relaxed,
    own: own.length,
  };
}

/**
 * The playlists on this device. Every change is written at once and can be
 * taken back (`undo`); storage that is off just forgets.
 */
export function playlistStore(storage: StorageLike | null | undefined, key = "soundkit:playlists") {
  let lists: Playlist[] = [];
  const before: Playlist[][] = [];
  const read = () => {
    try {
      const raw: unknown = JSON.parse(storage?.getItem(key) ?? "[]");
      if (Array.isArray(raw))
        lists = raw.filter(
          (p): p is Playlist =>
            !!p &&
            typeof p === "object" &&
            typeof (p as Playlist).id === "string" &&
            typeof (p as Playlist).name === "string" &&
            Array.isArray((p as Playlist).ids) &&
            (p as Playlist).ids.every((i) => typeof i === "string"),
        );
    } catch {
      /* unreadable: what this page knows */
    }
  };
  read();
  const write = () => {
    try {
      storage?.setItem(key, JSON.stringify(lists));
    } catch {
      /* full or off */
    }
  };
  const change = (next: Playlist[]) => {
    before.push(lists);
    if (before.length > 50) before.shift();
    lists = next;
    write();
  };
  const patch = (id: string, by: Partial<Playlist>): Playlist | undefined => {
    const old = lists.find((x) => x.id === id);
    if (!old) return undefined;
    const next = { ...old, ...by };
    change(lists.map((x) => (x.id === id ? next : x)));
    return next;
  };
  const named = (name: string) => name.trim().slice(0, 80) || "Untitled";
  const api = {
    all: () => lists.slice(),
    get: (id: string) => lists.find((p) => p.id === id),
    save(
      p: { id?: string; name: string; ids: readonly string[]; ask?: string },
      now = new Date(),
    ): Playlist {
      let id = p.id ?? `${now.getTime().toString(36)}${lists.length}`;
      if (!p.id) while (lists.some((x) => x.id === id)) id += "x";
      const old = lists.find((x) => x.id === id);
      const next: Playlist = {
        id,
        name: named(p.name),
        ids: [...new Set(p.ids)],
        ...(p.ask ? { ask: p.ask } : {}),
        made: old?.made ?? now.toISOString(),
      };
      change(old ? lists.map((x) => (x.id === id ? next : x)) : [next, ...lists]);
      return next;
    },
    rename: (id: string, name: string) => patch(id, { name: named(name) }),
    /** Put pieces into a list, at a place or at its end. Those it has already stay where they are. */
    add(id: string, ids: readonly string[], at?: number): Playlist | undefined {
      const old = lists.find((x) => x.id === id);
      const fresh = [...new Set(ids)].filter((i) => !old?.ids.includes(i));
      if (!old || !fresh.length) return old;
      const next = old.ids.slice();
      next.splice(Math.max(0, Math.min(next.length, at ?? next.length)), 0, ...fresh);
      return patch(id, { ids: next });
    },
    /** A second list with the same pieces. */
    copy(id: string, name: string, now = new Date()): Playlist | undefined {
      const old = lists.find((x) => x.id === id);
      return old && api.save({ name, ids: old.ids, ...(old.ask ? { ask: old.ask } : {}) }, now);
    },
    /** The lists themselves in another order. */
    move: (from: number, to: number) => change(moveItem(lists, from, to)),
    remove(id: string) {
      if (lists.some((p) => p.id === id)) change(lists.filter((p) => p.id !== id));
    },
    /** Take the last change back. False when there is none. */
    undo(): boolean {
      const old = before.pop();
      if (!old) return false;
      lists = old;
      write();
      return true;
    },
    /** Another window wrote: read again (what was changed here before cannot be taken back any more). */
    reload() {
      before.length = 0;
      read();
    },
  };
  return api;
}

/** Move the item at `from` to `to`. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = list.slice();
  const [x] = out.splice(from, 1);
  if (x !== undefined) out.splice(Math.max(0, Math.min(out.length, to)), 0, x);
  return out;
}

/** A playlist for a link: `?set=…&name=…`. Ids are plain words, so the link can be read. */
export function setToParams(p: Pick<Playlist, "name" | "ids">): URLSearchParams {
  return new URLSearchParams({ set: p.ids.join("."), name: p.name });
}
/**
 * A few words that go with a playlist given to somebody: for whom it is, from
 * whom, and what is said with it.
 */
export type Dedication = { to: string; from: string; note: string };

/** The mark of such words in a link, and how long each of them may be. */
const GIFT = "gift";
const SAID = { to: 40, from: 40, note: 280 } as const;
/** As somebody would have typed it: no line breaks or control characters, no rows of spaces, not too long. */
function tidy(s: unknown, most: number): string {
  const plain = Array.from(typeof s === "string" ? s : "", (c) => {
    const n = c.codePointAt(0) as number;
    return n < 32 || n === 127 || n === 0x2028 || n === 0x2029 ? " " : c;
  }).join("");
  return plain.replace(/\s+/g, " ").trim().slice(0, most).trim();
}

/**
 * The words for the part of a link after `#`: `#gift&to=…&from=…&note=…`. That
 * part is never sent to a server, so what one person writes to another is read
 * by the two of them and by nobody's logs. Empty when nothing is said.
 */
export function dedicationToHash(d: Partial<Dedication>): string {
  const p = new URLSearchParams();
  for (const k of ["to", "from", "note"] as const) {
    const v = tidy(d[k], SAID[k]);
    if (v) p.set(k, v);
  }
  return p.size ? `#${GIFT}&${p}` : "";
}
/**
 * The words in a link, null where it has none. They are plain text from a
 * stranger's link: whoever shows them escapes them.
 */
export function dedicationFromHash(hash: string): Dedication | null {
  const raw = hash.replace(/^#/, "");
  if (raw !== GIFT && !raw.startsWith(`${GIFT}&`)) return null;
  let p: URLSearchParams;
  try {
    p = new URLSearchParams(raw.slice(GIFT.length + 1));
  } catch {
    return null;
  }
  const d = {
    to: tidy(p.get("to"), SAID.to),
    from: tidy(p.get("from"), SAID.from),
    note: tidy(p.get("note"), SAID.note),
  };
  return d.to || d.from || d.note ? d : null;
}

/** The set in a link, with ids this catalogue does not have left out; null when there is none. */
export function setFromParams(
  params: { get(name: string): string | null },
  cat: Catalogue,
): Pick<Playlist, "name" | "ids"> | null {
  const has = new Set(cat.tracks.map((t) => t.id));
  const ids = [...new Set((params.get("set") ?? "").split("."))].filter((i) => has.has(i));
  return ids.length ? { ids, name: (params.get("name") ?? "").slice(0, 80) } : null;
}

export type Artist = {
  /** URL-safe. */
  id: string;
  name: string;
  /** Pieces they wrote, and pieces they play that someone else wrote. */
  wrote: Track[];
  plays: Track[];
};

export function slug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Everyone in the catalogue who wrote or plays something, by name. Traditions ("Traditional …") are not people. */
export function artistsOf(cat: Catalogue): Artist[] {
  const all = new Map<string, Artist>();
  const at = (name: string) => {
    const id = slug(name);
    let a = all.get(id);
    if (!a) all.set(id, (a = { id, name, wrote: [], plays: [] }));
    return a;
  };
  for (const t of cat.tracks) {
    if (!/^traditional\b/i.test(t.composer)) at(t.composer).wrote.push(t);
    if (t.performer && t.performer !== t.composer) at(t.performer).plays.push(t);
  }
  return [...all.values()].sort((a, b) => a.name.localeCompare(b.name, "en"));
}
