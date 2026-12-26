/**
 * One box under a deck, for two things a person may mean: what should come onto
 * it ("something slow with a beat", "Satie"), or what should happen to what is
 * on it ("under water", "slower, with a little echo").
 *
 * Which of the two is meant is told from the words, and where they leave it open
 * from the deck: on an empty one there is nothing to change. The words are read
 * by `readWish` and `readTouch`; a language model may fill the same answer.
 * `saidIn` has the words of the languages for all of it.
 */
import {
  closeness,
  hasBeat,
  isEmptyWish,
  LEXICON,
  readWish,
  wishScore,
  type Lexicon,
  type Wish,
} from "./ask.js";
import type { Catalogue, Track } from "./catalogue.js";
import { findTracks, selectTracks } from "./filters.js";
import { LOCKS } from "./fit.js";
import { folded } from "./letters.js";
import { readIdea } from "./idea.js";
import { ofMine, WANTS } from "./mine.js";
import { bare, feltAs, onlyMusic, type Lang } from "./said.js";
import { steered, steerIn, type Steer } from "./steer.js";
import {
  hearTouch,
  isEmptyTouch,
  laid,
  listOf,
  TOUCHES,
  touchOf,
  type Touch,
  type TouchWords,
} from "./touch.js";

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
  /** "Something calmer", "a darker one": like what is there, and further that way. */
  steer?: Steer;
  /** The words themselves, for titles and names. */
  words: string;
  /** They are the title of a piece, so that one is meant, whatever else they may say. */
  title?: true;
  /** Nothing in particular was asked for: whatever goes best with what plays. */
  any?: true;
  /**
   * "Mix it with Satie", "what goes with this?" want a second piece beside this
   * one; "something else" wants another in its place. Undefined where neither
   * was said.
   */
  where?: "beside" | "instead";
  /** "From my music": one of somebody's own pieces (`answerFind` with `own`). */
  mine?: true;
};

export type Than = "pace" | "bright" | "bass";

export type SayOptions = {
  /** Is anything on this deck? */
  loaded: boolean;
  /** What the sentence is in: "etwas Dunkleres" is read as "dunkler". */
  lang?: Lang;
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
  /** Words that want what is there to become something ("make it dreamy", "more dreamy"). English by default. */
  turns?: readonly string[];
  /** Words that are more of a feeling by themselves: "sadder". None by default. */
  mores?: readonly string[];
  /** Words that put something with what is there ("add techno"). English by default. */
  adds?: readonly string[];
  /** Words that want a suggestion ("what fits?", "surprise me"). English by default. */
  offers?: readonly string[];
  /** Words that want a second piece beside this one ("mix it with"). English by default. */
  besides?: readonly string[];
  /** Words that want another one in its place ("something else"). English by default. */
  insteads?: readonly string[];
};

/** English. An app adds its own, or another language's. */
export const ASKS: readonly string[] =
  "play find search load something anything another other next piece song track tune music".split(
    " ",
  );
/** English: next to one of these a word of `ASKS` asks for nothing. "This song", "play it slower" are about what plays. */
export const POINTS: readonly string[] = "this that these those the it its my".split(" ");
/** English: with one of these a feeling is about what plays. "Make it dreamy", "more dreamy"; "dreamy" alone asks for a piece. */
export const TURNS: readonly string[] = "make turn more get let let's".split(" ");
export const ADDS: readonly string[] = ["add"];
export const OFFERS: readonly string[] =
  "fit fits goes suggest suggestion suggestions recommend surprise whatever choose pick idea ideas help".split(
    " ",
  );
export const BESIDES: readonly string[] = [
  "second",
  "mix it",
  "mix this",
  "mix with",
  "combine",
  "blend",
];
export const INSTEADS: readonly string[] = "another other next else instead replace".split(" ");

/** German: "etwas Dunkleres" is something darker, "etwas dunkler" a little darker. */
const SOMETHING =
  /(?:^|\s)(?:et)?was\s+(?:\p{L}+\s+){0,2}(?!dieses|alles|eines)\p{L}{3,}es(?!\p{L})/iu;

/** "Put on some techno", "leg Techno auf": another record, not something laid over this one. */
export const PUTS_ON =
  /^\W*(?:(?:please|now|can you|could you) )*put on (?!top)|^\W*lege? .+ auf\W*$/;

const sets = new WeakMap<readonly string[], ReadonlySet<string>>();
/** The words of a list as they are compared; made once for each list. */
const small = (words: readonly string[]): ReadonlySet<string> => {
  let set = sets.get(words);
  if (!set) sets.set(words, (set = new Set(words.map(folded))));
  return set;
};
const NONE: ReadonlySet<string> = new Set();
const wordsOf = (s: string) => folded(s).match(/[\p{L}\p{N}'-]+/gu) ?? [];

/** "Clair de lune" and "La mer" are pieces before they are pictures; so is the beginning of a long title, from two words. */
const isTitle = (said: readonly string[], cat: Catalogue): boolean => {
  const line = said.join(" ");
  let all = titles.get(cat.tracks);
  if (all?.length !== cat.tracks.length)
    titles.set(cat.tracks, (all = cat.tracks.map((t) => wordsOf(t.title).join(" "))));
  return all.some((title) => title === line || (said.length > 1 && title.startsWith(`${line} `)));
};
const titles = new WeakMap<readonly Track[], string[]>();

const without = new WeakMap<Lexicon, Lexicon>();
/** A lexicon without the words that mean several things at once: "jazz", "cinematic", "like Aphex Twin". */
function plainOnes(lexicon: Lexicon): Lexicon {
  let plain = without.get(lexicon);
  if (!plain) without.set(lexicon, (plain = { ...lexicon, means: {} }));
  return plain;
}

type Called = { of: number; words: Set<string>[]; every: Set<string>; found: Map<string, boolean> };
const called = new WeakMap<readonly Track[], Called>();
/**
 * Is there a piece called so, in its title or by whom it is, with one of these
 * words? Looking for it takes a while, and a sentence is read many times over:
 * what no piece has is not looked for, and nothing is looked for twice.
 */
function isCalled(line: string, one: readonly string[], cat: Catalogue): boolean {
  const { tracks } = cat;
  let c = called.get(tracks);
  if (c?.of !== tracks.length) {
    const words = tracks.map(
      (t) => new Set(wordsOf(`${t.title} ${t.composer} ${t.performer ?? ""}`)),
    );
    const every = new Set(words.flatMap((w) => [...w]));
    called.set(tracks, (c = { of: tracks.length, words, every, found: new Map() }));
  }
  const real = one.filter((w) => c.every.has(w));
  if (!real.length) return false;
  const key = `${line} | ${real.join(" ")}`;
  let is = c.found.get(key);
  if (is === undefined) {
    const best = new Set(findTracks(cat, line).slice(0, 5));
    is = tracks.some((t, i) => best.has(t) && real.some((w) => c.words[i]?.has(w)));
    if (c.found.size > 300) c.found.clear();
    c.found.set(key, is);
  }
  return is;
}

export function readSay(text: string, cat: Catalogue, o: SayOptions): Say {
  return readMine(text, cat, o) ?? readAny(text, cat, o);
}

/** "Something calm from my music" is "something calm", of what is somebody's own. */
function readMine(text: string, cat: Catalogue, o: SayOptions): Say | null {
  const own = ofMine(text, o.lang);
  if (!own) return null;
  const none = { wish: readWish("", cat), words: own.rest };
  const any: Find = { ...none, words: text.trim(), any: true };
  const found = (f: Find): Say => ({ find: { ...f, mine: true }, change: null, unknown: [] });
  if (!own.rest) return found(any);
  let r = readAny(own.rest, cat, o);
  if (own.sure && r.change) r = readAny(own.rest, cat, { ...o, loaded: false });
  if (r.find) return { ...found(r.find), unknown: r.unknown };
  // "turn up my music" is about what plays; "I want my music" asks for some of it
  if (r.change) return null;
  const list = listOf(o.touches ?? TOUCHES);
  const turns = small(o.turns ?? TURNS);
  const idle = (w: string) =>
    WANTS.has(w) || turns.has(w) || /^(?:skip|little)$/.test(String(list.get(w)));
  if (wordsOf(own.rest).every(idle)) return found(any);
  // a name that nobody here has heard of
  return own.sure ? found(none) : null;
}

function readAny(text: string, cat: Catalogue, o: SayOptions): Say {
  const words = text.trim();
  const all = wordsOf(words);
  if (!all.length) return { find: null, change: null, unknown: [] };
  const find = (f: Partial<Find> = {}, unknown: string[] = []): Say => ({
    find: { wish, words, ...f, ...(where ? { where } : {}) },
    change: null,
    unknown,
  });
  const change = (t: Touch, unknown: string[] = []): Say => ({ find: null, change: t, unknown });

  const lexicon = o.lexicon ?? LEXICON;
  const touches = o.touches ?? TOUCHES;
  // said to a record that plays, a word is first what it does to the sound: "silencia" is no "silencio"
  const line = o.lang ? bare(words, o.lang, o.loaded ? NONE : undefined) : words;
  const heard = hearTouch(line, touches, { apart: true });
  const wish = readWish(line, cat, lexicon);
  const missed = small(wish.unknown);
  const unknown = heard.unknown.filter((w) => missed.has(folded(w)));
  const nothing: Say = { find: null, change: null, unknown: unknown.length ? unknown : all };
  const sounds = !isEmptyTouch(heard.touch);
  const pair = (list: readonly string[], i: number) => `${list[i]} ${list[i + 1] ?? ""}`;
  const [asks, points, turns, mores, adds, offers, besides, insteads] = [
    small(o.asks ?? ASKS),
    small(o.points ?? POINTS),
    small(o.turns ?? TURNS),
    small(o.mores ?? []),
    PUTS_ON.test(folded(words)) ? NONE : small(o.adds ?? ADDS),
    small(o.offers ?? OFFERS),
    small(o.besides ?? BESIDES),
    small(o.insteads ?? INSTEADS),
  ] as const;
  const hasOne = (list: ReadonlySet<string>) =>
    all.some((w, i) => list.has(w) || list.has(pair(all, i)));
  const isOffer = hasOne(offers);
  // "mix it with rain" wants a rainy piece, "with rain" wants it to rain; "the room beside this one" is a sound
  const sounding = folded(heard.heard.join(" , "));
  const isBeside =
    o.loaded &&
    all.some((w, i) =>
      [w, pair(all, i)].some((x) => besides.has(x) && !` ${sounding} `.includes(` ${x} `)),
    );
  const where: Find["where"] = !o.loaded
    ? undefined
    : isBeside || isOffer || hasOne(adds)
      ? "beside"
      : hasOne(insteads)
        ? "instead"
        : undefined;

  if ((all.length > 1 || !o.loaded || !sounds) && isTitle(all, cat)) return find({ title: true });

  // a word inside a sound asks for nothing: "as if it came from the next room"
  const said = heard.left.map((w) => w ?? "");
  const list = listOf(touches);
  const isAsk =
    isBeside ||
    // "etwas zum Tanzen", where "zum Tanzen" is a sound
    all.slice(0, 3).some((_, i) => asks.has(pair(all, i))) ||
    (o.lang === "de" && SOMETHING.test(words)) ||
    said.slice(0, 4).some(
      (w, i) =>
        asks.has(pair(said, i)) ||
        (asks.has(w) &&
          // "algo más lento" asks, "hazlo algo más lento" is a little slower
          (i === 0 || list.get(w) !== "little") &&
          !points.has(said[i - 1] ?? "") &&
          // "algo a 120 bpm": Portuguese "a" points, and is "at" as well
          (w === "algo" || !points.has(said[i + 1] ?? ""))),
    );
  // "make this song ...": whatever else was not understood, it is not about another one
  const isThis = said.some((w, i) => asks.has(w) && points.has(said[i - 1] ?? ""));
  // "techno" is a kind of music and a kind of beat: "a techno beat" and "add techno" are about the drums
  const drums = all
    .flatMap((w) => [w, ...w.split("-")])
    .some((w) => adds.has(w) || (list.get(w) as Touch | undefined)?.beat === true);
  // an orchestra may be called after a radio: "an old radio" is the sound all the same
  const named =
    wish.like.some((w) => said.includes(w)) ||
    (!drums && Object.values(wish.must).some((v) => v?.length));

  if (o.loaded && !isAsk && !named) {
    // "darker and dreamy", "make it dreamy": how it should feel, said of what plays
    const turned =
      sounds ||
      isThis ||
      said.some((w, i) => turns.has(w) || (mores.has(w) && (said[i + 1] ?? ",") === ","));
    // "like Boards of Canada", "make it cinematic": a manner, laid on what plays
    const manner =
      !sounds && isEmptyWish(readWish(line, cat, plainOnes(lexicon)))
        ? touchOf(readIdea(o.lang ? onlyMusic(words, o.lang) : words, []).style ?? "")
        : null;
    if (manner) return change(manner);
    const rest = heard.left.map((w) => w ?? "but").join(" ");
    // what comes nearest to jazz is a piece, not something this one can be turned into
    const felt = turned && !wish.absent ? feltAs(readWish(rest, cat, lexicon).feel) : {};
    const touch = laid(felt, heard.touch);
    if (!isEmptyTouch(touch)) return change(touch, unknown);
    if ((isThis || (turned && wish.absent)) && !isOffer)
      return { ...nothing, unknown: unknown.length ? unknown : (wish.absent ?? all) };
  }
  if (!isEmptyWish(wish) || (sounds && (isAsk || !o.loaded))) {
    const f: Partial<Find> = {};
    const { beat, bpm, rate, tone, low } = heard.touch;
    if (beat !== undefined) f.beat = beat !== false;
    if (bpm !== undefined) f.bpm = bpm;
    const than: Find["than"] = {};
    if (rate !== undefined && rate !== 1) than.pace = rate < 1 ? -1 : 1;
    if (tone) than.bright = tone < 0 ? -1 : 1;
    if (low) than.bass = low < 0 ? -1 : 1;
    if (Object.keys(than).length) f.than = than;
    const steer = o.loaded ? steerIn(words, cat, { lang: o.lang, lexicon }) : null;
    if (steer) f.steer = steer;
    return find(f, unknown);
  }
  if (sounds) return change(heard.touch, unknown);
  // nothing it knows: perhaps a title. A slip of the finger is forgiven while somebody types and sees the
  // list; a whole sentence has to name at least one word that is really there.
  const real = small(heard.unknown);
  // "mix it" says where, though a title may have a "mix" in it
  const places = new Set([...besides].flatMap((w) => w.split(" ")));
  if (
    isCalled(
      words,
      all.filter((w) => w.length > 2 && real.has(w) && !places.has(w)),
      cat,
    )
  )
    return find();
  // "another one", "what goes with this?"
  return isOffer || (isAsk && !unknown.length) ? find({ any: true }) : nothing;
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
 * "Something calm from my music". Nobody has described somebody's own pieces: a
 * name is looked for in their names, and what answers a feeling is what sounds
 * like the pieces that do.
 */
function answerMine(
  f: Find,
  cat: Catalogue,
  o: NonNullable<Parameters<typeof answerFind>[2]>,
  suits: (t: Track) => number,
): Track[] {
  const without = new Set(o.without ?? []);
  const own = (o.own ?? []).filter((t) => !without.has(t.id));
  const asks: Find = { ...f };
  delete asks.mine;
  const titled = f.title || (!f.any && isEmptyWish(f.wish) && f.beat === undefined && !f.than);
  const names = titled ? f.words : f.wish.like.join(" ");
  const called = new Set(names ? findTracks({ ...cat, tracks: own }, names) : []);
  if (titled && !called.size) return [];
  const said = new Set(wordsOf(f.words));
  const few = Math.min(8, Math.ceil(cat.tracks.length / 12));
  const like = f.any || titled ? [] : answerFind(asks, cat, { beside: o.beside, limit: few });
  const value = (t: Track) => {
    const title = wordsOf(t.title).filter((w) => w.length > 2);
    const named = called.has(t) || (!f.any && title.length > 0 && title.every((w) => said.has(w)));
    const sounds = like.length ? closeness(t, like) : 0.5;
    return (named ? 1 : 0) + (t.sound ? 0.6 * sounds + 0.4 * suits(t) : 0);
  };
  return own
    .filter((t) => called.has(t) || f.beat === undefined || f.beat === hasBeat(t))
    .map((t) => ({ t, v: value(t) }))
    .sort((a, b) => b.v - a.v)
    .slice(0, o.limit ?? 12)
    .map((x) => x.t);
}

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
    /** Somebody's own pieces, which `f.mine` asks for. */
    own?: readonly Track[];
  } = {},
): Track[] {
  const without = new Set(o.without ?? []);
  const suits = o.suits ?? (() => 0.5);
  if (f.mine) return answerMine(f, cat, o, suits);
  const by =
    f.wish.like.length && !f.title ? new Set(findTracks(cat, f.wish.like.join(" "))) : null;
  // "like Satie", "clair de lune": what sounds like it follows; "nocturne by Chopin" is only by Chopin
  const titles = new Set(f.title ? [] : f.wish.titles);
  const heart = titles.size
    ? cat.tracks.filter((t) => titles.has(t.id))
    : f.wish.akin && by
      ? [...by]
      : [];
  const known = f.wish.akin ? null : by;
  const led = f.steer && o.beside ? steered(f.steer, o.beside, cat, { without }) : [];
  if (f.steer && led.length) {
    const place = new Map(led.map((t, i) => [t, 1 - i / led.length]));
    return led
      .filter((t) => f.beat === undefined || f.beat === hasBeat(t))
      .sort((a, b) => value(b) - value(a))
      .slice(0, o.limit ?? 12);
    function value(t: Track): number {
      return (place.get(t) as number) + 0.4 * suits(t);
    }
  }
  const than = Object.entries(f.than ?? {}) as [Than, -1 | 1][];
  // "something slower" is slower than what is there; "a slow beat" is slow by itself
  const beside = f.beat === undefined ? o.beside : null;
  const more = (t: Track) =>
    than.map(([k, way]) => way * (HAS[k](t) - (beside ? HAS[k](beside) : 0.5)));
  const open = f.beat === undefined && f.bpm === undefined && !than.length;
  const titled = f.title || (!f.any && isEmptyWish(f.wish) && open);
  const pool = titled ? findTracks(cat, f.words) : selectTracks(cat, f.wish.must);
  const asked = !f.title && !f.any && !isEmptyWish({ ...f.wish, must: {} });
  // "Clair de lune by Debussy": of all that is by them, the one that was named
  const said = new Set(wordsOf(f.words));
  const line = wordsOf(f.words).join(" ");
  const isNamed = (t: Track) => {
    if (f.title) return ` ${wordsOf(t.title).join(" ")} `.startsWith(` ${line} `) ? 1 : 0;
    if (heart.length) return titles.has(t.id) || (!titles.size && by?.has(t)) ? 1 : 0;
    const title = wordsOf(t.title).filter((w) => w.length > 2);
    return known && title.length ? title.filter((w) => said.has(w)).length / title.length : 0;
  };
  return pool
    .filter((t) => {
      if (without.has(t.id) || (known && !known.has(t))) return false;
      if (beside && more(t).some((m) => m < 0.04)) return false;
      return f.beat === undefined || f.beat === hasBeat(t);
    })
    .map((t, i) => {
      const bpm = t.sound?.bpm ?? 0;
      const off =
        f.bpm && bpm
          ? Math.min(...[0.5, 1, 2].map((k) => Math.abs(Math.log2((bpm * k) / (f.bpm as number)))))
          : 0;
      const wished = heart.length
        ? (closeness(t, heart) + wishScore(f.wish, t)) / 2
        : asked
          ? wishScore(f.wish, t)
          : 0.5;
      // "for a party" is with a beat; asked for by itself (`f.beat`) nothing else is shown
      const moves = f.wish.beat === undefined || f.wish.beat === hasBeat(t);
      const further = more(t).reduce((n, m) => n + Math.max(-1, Math.min(1, 2 * m)), 0);
      return {
        t,
        v:
          (titled ? 1 - i * 0.02 : 0.6 * wished) +
          0.4 * suits(t) +
          0.35 * further +
          0.6 * isNamed(t) -
          (moves ? 0 : 0.3) -
          (f.bpm ? (bpm ? 2 * off : 1) : 0),
      };
    })
    .filter((x) => !asked || titled || wishScore(f.wish, x.t) > 0)
    .sort((x, y) => y.v - x.v)
    .slice(0, o.limit ?? 12)
    .map((x) => x.t);
}
