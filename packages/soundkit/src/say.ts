/**
 * One box under a deck, for two things a person may mean: what should come onto
 * it ("something slow with a beat", "Satie"), or what should happen to what is
 * on it ("under water", "slower, with a little echo").
 *
 * Which of the two is meant is told from the words, and where they leave it open
 * from the deck: on an empty one there is nothing to change. The words are read
 * by `readWish` and `readTouch`; a language model may fill the same answer.
 */
import { isEmptyWish, LEXICON, readWish, wishScore, type Lexicon, type Wish } from "./ask.js";
import type { Catalogue, Track } from "./catalogue.js";
import { findTracks, selectTracks } from "./filters.js";
import { LOCKS } from "./fit.js";
import { isEmptyTouch, readTouch, TOUCHES, type Touch, type TouchWords } from "./touch.js";

export type Say =
  | { find: Find; change: null; unknown: string[] }
  | { find: null; change: Touch; unknown: string[] }
  | { find: null; change: null; unknown: string[] };

export type Find = {
  wish: Wish;
  /** With a beat, or without; undefined when nothing was said about it. */
  beat?: boolean;
  /** Beats a minute that were asked for. */
  bpm?: number;
  /** Compared with what is there, "slower" or "darker": -1 less of it, 1 more. */
  than?: Partial<Record<Than, -1 | 1>>;
  /** The words themselves, for titles and names. */
  words: string;
};

export type Than = "pace" | "bright" | "bass";

export type SayOptions = {
  /** Is anything on this deck? */
  loaded: boolean;
  lexicon?: Lexicon;
  touches?: TouchWords;
  /**
   * Words that ask for a piece ("play", "something", "another"), or two of them
   * where one alone may mean something else: German "etwas mit" asks, "etwas
   * langsamer" is a little slower. English by default.
   */
  asks?: readonly string[];
  /** Words that point at what is there ("this", "it"). English by default. */
  points?: readonly string[];
};

/** English. An app adds its own, or another language's. */
export const ASKS: readonly string[] =
  "play find search load something anything another other next piece song track tune music".split(
    " ",
  );
/** English: next to one of these a word of `ASKS` asks for nothing. "This song", "play it slower" are about what plays. */
export const POINTS: readonly string[] = "this that these those the it its my".split(" ");

const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .match(/[\p{L}\p{M}\p{N}'-]+/gu) ?? [];

export function readSay(text: string, cat: Catalogue, o: SayOptions): Say {
  const words = text.trim();
  const said = wordsOf(words);
  if (!said.length) return { find: null, change: null, unknown: [] };
  const lexicon = o.lexicon ?? LEXICON;
  const touches = o.touches ?? TOUCHES;
  const { touch, unknown } = readTouch(words, touches);
  const wish = readWish(words, cat, lexicon);
  const asks = new Set(o.asks ?? ASKS);
  const points = new Set(o.points ?? POINTS);
  const isAsk = said
    .slice(0, 4)
    .some(
      (w, i) =>
        asks.has(`${w} ${said[i + 1] ?? ""}`) ||
        (asks.has(w) && !points.has(said[i - 1] ?? "") && !points.has(said[i + 1] ?? "")),
    );
  const changes = !isEmptyTouch(touch);
  // "make this song ...": whatever else was not understood, it is not about another one
  const isThis = said.some((w, i) => asks.has(w) && points.has(said[i - 1] ?? ""));
  // "techno" is a kind of music and a kind of beat: "a techno beat" and "add techno" are about the drums
  const drums = said.some((w) => w === "add" || (touches[w] as Touch | undefined)?.beat === true);
  const named = wish.like.length > 0 || (!drums && Object.values(wish.must).some((v) => v?.length));

  // "darker, with echo" on a playing deck is about what plays, also if "dark" is a feeling here
  if (o.loaded && changes && !named && !isAsk)
    return {
      find: null,
      change: touch,
      unknown: unknown.filter((w) => wish.unknown.includes(w)),
    };
  if (o.loaded && isThis && !isAsk && !changes && !named)
    return { find: null, change: null, unknown: wish.unknown.length ? wish.unknown : said };
  if (!isEmptyWish(wish) || (changes && (isAsk || !o.loaded))) {
    const find: Find = { wish, words };
    if (touch.beat !== undefined) find.beat = touch.beat !== false;
    if (touch.bpm !== undefined) find.bpm = touch.bpm;
    const than: Find["than"] = {};
    if (touch.rate !== undefined && touch.rate !== 1) than.pace = touch.rate < 1 ? -1 : 1;
    if (touch.tone) than.bright = touch.tone < 0 ? -1 : 1;
    if (touch.low) than.bass = touch.low < 0 ? -1 : 1;
    if (Object.keys(than).length) find.than = than;
    return { find, change: null, unknown: wish.unknown.filter((w) => unknown.includes(w)) };
  }
  if (changes) return { find: null, change: touch, unknown };
  // nothing it knows: perhaps a title. A slip of the finger is forgiven while somebody types and sees the
  // list; a whole sentence has to name at least one word that is really there.
  const there = findTracks(cat, words)
    .slice(0, 5)
    .some((t) => {
      const has = new Set(wordsOf(`${t.title} ${t.composer} ${t.performer ?? ""}`));
      return said.some((w) => w.length > 2 && has.has(w));
    });
  if (there) return { find: { wish, words }, change: null, unknown: [] };
  return { find: null, change: null, unknown: wish.unknown.length ? wish.unknown : said };
}

/** 0–1 of what "slower", "darker" and "less bass" compare. A calm piece is slower than any with a beat. */
const HAS: Record<Than, (t: Track) => number> = {
  pace: ({ sound: s }) =>
    s?.bpm && (s.steady ?? 0) >= LOCKS
      ? Math.min(1, Math.max(0, (s.bpm - 60) / 120))
      : 0.5 * (s?.motion ?? 0.5),
  bright: ({ sound: s }) => s?.bright ?? 0.5,
  bass: ({ sound: s }) => s?.low ?? 0.5,
};

/**
 * The pieces that answer it, best first. `suits` says how well each would go
 * beside what plays (0–1), `beside` is what "slower" compares with.
 */
export function answerFind(
  f: Find,
  cat: Catalogue,
  o: {
    suits?: (t: Track) => number;
    beside?: Track | null;
    without?: Iterable<string>;
    limit?: number;
  } = {},
): Track[] {
  const without = new Set(o.without ?? []);
  const suits = o.suits ?? (() => 0.5);
  const known = f.wish.like.length ? new Set(findTracks(cat, f.wish.like.join(" "))) : null;
  const than = Object.entries(f.than ?? {}) as [Than, -1 | 1][];
  // "something slower" is slower than what is there; "a slow beat" is slow by itself
  const beside = f.beat === undefined ? o.beside : null;
  const more = (t: Track) =>
    than.map(([k, way]) => way * (HAS[k](t) - (beside ? HAS[k](beside) : 0.5)));
  const titled = isEmptyWish(f.wish) && f.beat === undefined && f.bpm === undefined && !than.length;
  const pool = titled ? findTracks(cat, f.words) : selectTracks(cat, f.wish.must);
  const asked = !isEmptyWish({ ...f.wish, must: {} });
  // "Clair de lune by Debussy": of all that is by them, the one that was named
  const said = new Set(wordsOf(f.words));
  const isNamed = (t: Track) => {
    const title = wordsOf(t.title).filter((w) => w.length > 2);
    return known && title.length ? title.filter((w) => said.has(w)).length / title.length : 0;
  };
  return pool
    .filter((t) => {
      if (without.has(t.id) || (known && !known.has(t))) return false;
      const has = (t.sound?.steady ?? 0) >= LOCKS;
      if (beside && more(t).some((m) => m < 0.04)) return false;
      return f.beat === undefined || f.beat === has;
    })
    .map((t, i) => {
      const bpm = t.sound?.bpm ?? 0;
      const off =
        f.bpm && bpm
          ? Math.min(...[0.5, 1, 2].map((k) => Math.abs(Math.log2((bpm * k) / (f.bpm as number)))))
          : 0;
      const wished = asked ? wishScore(f.wish, t) : 0.5;
      const further = more(t).reduce((n, m) => n + Math.max(-1, Math.min(1, 2 * m)), 0);
      return {
        t,
        v:
          (titled ? 1 - i * 0.02 : 0.6 * wished) +
          0.4 * suits(t) +
          0.35 * further +
          0.6 * isNamed(t) -
          (f.bpm ? (bpm ? 2 * off : 1) : 0),
      };
    })
    .filter((x) => !asked || titled || wishScore(f.wish, x.t) > 0)
    .sort((x, y) => y.v - x.v)
    .slice(0, o.limit ?? 12)
    .map((x) => x.t);
}
