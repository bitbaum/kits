/**
 * A whole set for a place and an hour: "an hour-long DJ set for a techno club",
 * "opening set for a rooftop bar, ninety minutes", "eine Stunde, letzte Runde".
 *
 * A playlist answers a wish piece by piece. A set is one thing: it has a shape
 * over its whole length, two beats that meet walk in one step, and every record
 * stays only as long as it has something to say. So the order is not made one
 * after the other, with the hard seams left to the end: many orders grow side by
 * side, and the best one that fills the time is taken (a beam search).
 *
 * Every stop says what it does to the room and why it follows (dj.ts), so an app
 * can show the plan, let somebody play it by hand, or carry it out.
 */
import { answerWish, hasBeat, readWish, wishScore, type Lexicon, type Wish } from "./ask.js";
import type { Catalogue, Track } from "./catalogue.js";
import type { WayOver } from "./desk.js";
import { feelOf, inStep, wayOver, whyNext, type DjBecause, type DjFeel, type DjWay } from "./dj.js";
import { folded } from "./letters.js";
import type { Matcher } from "./match.js";
import { drawSeed, seeded } from "./order.js";
import { partnerOf } from "./partners.js";
import { langFrom, type Lang } from "./said.js";
import { energyOf } from "./sound.js";

/** `opens`: people arrive. `peaks`: the floor is full. `closes`: the last ones go home. `night`: all of it. */
export type NightShape = "opens" | "peaks" | "closes" | "night";

/** How awake it is `at` 0–1 of the way through, from the calmest it may be (0) to the wildest (1). */
export const NIGHT: Record<NightShape, (at: number) => number> = {
  opens: (at) => 0.1 + 0.6 * at,
  // up, a breath, and up once more
  peaks: (at) => 0.7 + 0.3 * Math.sin(at * 3 * Math.PI - Math.PI / 2),
  closes: (at) => 0.85 - 0.75 * at ** 1.3,
  night: (at) =>
    at < 0.7
      ? 0.2 + 0.8 * (at / 0.7) - 0.16 * Math.sin((at / 0.7) * 2 * Math.PI) ** 2
      : 1 - 0.75 * ((at - 0.7) / 0.3) ** 1.5,
};

/** What is said in a sentence that asks for a set, without accents: the word for it, and the hour of the night. */
const SAID: Record<Lang, { set: string } & Record<Exclude<NightShape, "night">, string>> = {
  en: {
    // "set the tempo" is something else
    set: "(?:dj |live |club |dj-)?set(?:[ -]?list)?(?! (?:the|it|this|that|a|an|to|up|my|your|off|them|all|both|its|his|her)\\b)|(?:dj|live|club)[ -]?mix|mixtape|(?:a|an|my|whole|full|long) mix(?= (?:for|to)\\b)|(?:hour|minute|min)s?(?:[ -]long)? mix",
    opens:
      "warm[ -]?up(?: set)?|opening set|open(?:ing)? the (?:night|evening|floor)|people (?:arrive|are arriving)|early in the (?:night|evening)",
    peaks:
      "peak[ -]?(?:time|hour)s?|prime[ -]?time|main (?:slot|set|floor|room)|headlin(?:er|ing)(?: set)?",
    closes:
      "clos(?:ing|e) (?:set|down|the (?:night|evening|floor))|last hour|end of the night|wind(?:ing)? down|last (?:dance|round)",
  },
  de: {
    set: "(?:dj|live|club)?[ -]?set|(?:dj|live|club)[ -]?mix|mixtape|(?:ein|einen|mein|meinen|langen) mix(?= (?:fur|zu))",
    opens:
      "warm[ -]?up(?: set)?|zum aufwarmen|eroffnungsset|zu beginn des abends|am anfang der nacht|wenn die leute kommen",
    peaks: "peak[ -]?time|hauptzeit|hohepunkt(?: der nacht| des abends)?|main ?floor|prime ?time",
    closes:
      "letzte (?:stunde|runde)|abschluss ?set|closing(?: set)?|zum ausklang|ende der nacht|rausschmeisser",
  },
  fr: {
    set: "(?:dj |live )?set(?: dj)?|(?:dj|live|club)[ -]?mix|mixtape|(?:un|mon) mix(?= (?:pour|d'))",
    opens:
      "warm[ -]?up|echauffement|debut de (?:soiree|nuit)|ouverture de (?:soiree|la soiree|la piste)|quand les gens arrivent",
    peaks: "peak[ -]?time|heure de pointe|plein milieu de la nuit|moment fort|prime ?time",
    closes: "derniere heure|fin de (?:soiree|nuit)|closing|fermeture|pour finir la (?:nuit|soiree)",
  },
  es: {
    set: "(?:dj |live )?set(?: de dj)?|(?:dj|live|club)[ -]?mix|mixtape|un mix(?= (?:para|de))|sesion(?= (?:de|dj|para))",
    opens:
      "warm[ -]?up|calentamiento|calentar la pista|principio de la noche|apertura|abrir la (?:noche|pista)|cuando llega la gente",
    peaks: "peak[ -]?time|hora punta|punto algido|mejor momento de la noche|prime ?time",
    closes: "ultima hora|cierre|cerrar la noche|final de la noche|fin de fiesta",
  },
  pt: {
    set: "(?:dj |live )?set(?: de dj)?|(?:dj|live|club)[ -]?mix|mixtape|um mix(?= (?:para|de))",
    opens:
      "warm[ -]?up|aquecimento|aquecer a pista|comeco da (?:noite|festa)|inicio da (?:noite|festa)|abertura|abrir a (?:noite|pista)|quando as pessoas chegam",
    peaks: "peak[ -]?time|horario nobre|auge(?: da noite| da festa)?|pico da noite|prime ?time",
    closes: "ultima hora|fechar a (?:noite|pista)|fim da (?:noite|festa)|fechamento|encerramento",
  },
};
/** "Ein zweistündiges Set", "90-minütig", "Technoclub": two words in one, of which the rest of the package knows each. */
const APART = (s: string) =>
  s
    .replace(/(\d+|ein|zwei|drei|vier|funf|sechs)?[ -]?stundig(?:es|en|er|e)?(?![a-z])/g, (_, n) =>
      n && n !== "ein" ? ` ${n} stunden` : " eine stunde",
    )
    .replace(/(\d+)[ -]?minutig(?:es|en|er|e)?(?![a-z])/g, "$1 minuten")
    .replace(
      /(techno|house|dubstep|ambient|elektro|jazz)(?=(?:klub|club|party|set|nacht)(?![a-z]))/g,
      "$1 ",
    );
/** Around the wish in such a sentence, and nothing that says how it should sound. */
const LONG = /(?<=[a-z])[ -](?:long|lang|langes|lange)(?![a-z])/g;

export type NightBrief = {
  /** What is left: what it should be like ("for a techno club", "dark"). */
  words: string;
  shape?: NightShape;
};

/** Whether a sentence asks for a set, or names an hour of the night; `null` where it does neither. */
export function nightIn(text: string, page: string): NightBrief | null {
  const lang = langFrom(page);
  // English words of the trade are said everywhere
  const all = lang === "en" ? [SAID.en] : [SAID[lang], SAID.en];
  let words = ` ${folded(text)} `.replace(/[’]/g, "'");
  if (lang === "de") words = APART(words);
  const cut = (said: string) => {
    const it = new RegExp(`(?<![a-z])(?:${said})(?![a-z])`, "g");
    if (!it.test(words)) return false;
    words = words.replace(it, " ");
    return true;
  };
  let shape: NightShape | undefined;
  for (const kind of ["opens", "peaks", "closes"] as const)
    for (const said of all) if (cut(said[kind])) shape ??= kind;
  // "an hour-long set": the hour stays, it is the length
  const set = all.map((said) => {
    const it = new RegExp(`(?<![a-z])(?:${said.set})(?![a-z])`);
    const found = it.exec(words);
    if (!found) return false;
    const [time] = /^(?:\S*(?:hour|minute|min|stunde|minut)\S*)/.exec(found[0]) ?? [""];
    words = words.replace(it, ` ${time} `);
    return true;
  });
  if (!shape && !set.some(Boolean)) return null;
  return {
    words: words
      .replace(LONG, " ")
      .replace(/[\s,]*,[\s,]*/g, ", ")
      .replace(/\s+/g, " ")
      .replace(/^[\s,]+|[\s,]+$/g, ""),
    ...(shape ? { shape } : {}),
  };
}

export type NightStop = {
  track: Track;
  /** Seconds from the beginning of the set at which it is heard first, and how long it stays. */
  at: number;
  stays: number;
  /** What it does after the one before it, why it follows, and how it comes in. The first has none of them. */
  feel?: DjFeel;
  because: DjBecause[];
  way?: DjWay;
  /** It is what was asked for; else what comes nearest and fits. */
  own: boolean;
};
export type Night = {
  stops: NightStop[];
  shape: NightShape;
  seconds: number;
  wish: Wish;
  /** The demands that had to be dropped, as in `answerWish`. */
  relaxed: string[];
};

export type NightOptions = {
  matcher: Pick<Matcher, "cost" | "terms">;
  minutes?: number;
  shape?: NightShape;
  lexicon?: Lexicon;
  wish?: Wish;
  odds?: (t: Track) => number;
  hidden?: readonly string[];
  /** Everybody gets the same set on a day; `take` counts "another one". */
  day?: number;
  take?: number;
};

/** What a floor wants where nobody said which music: a beat, and a lot of it. */
const FLOOR: Pick<Wish, "kinds" | "energy" | "beat"> = {
  kinds: { House: 1, Techno: 1, "Drum & Bass": 0.8, Dubstep: 0.6 },
  energy: 0.75,
  beat: true,
};
/** Seconds a record with a beat stays: at least, usually, at most. Without a beat it is heard to its end. */
const STAYS = [100, 200, 300] as const;
/** What it costs that a record has to run faster or slower: a tenth is heard, and a night that jumps about has no pull. */
const DRAWN = 2.6;
/** So many orders grow side by side. */
const BEAM = 16;
/** So many records are looked at, for every ten minutes of the set; never fewer than the second number. */
const CHOICE = [9, 26] as const;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
/** How much of a record there is to hear, without what is silent at either end. */
const lengthOf = (t: Track) => (t.sound?.to ?? t.seconds) - (t.sound?.from ?? 0);

/** What it wants: what the words say, or a floor, where they say nothing about the music. */
function wishFor(said: Wish): Wish {
  const says =
    said.beat !== undefined ||
    said.energy !== undefined ||
    said.like.length ||
    said.titles?.length ||
    Object.keys(said.kinds ?? {}).length ||
    said.must.genre?.length ||
    said.must.instrument?.length;
  return says ? said : { ...said, ...FLOOR };
}

/** Plan a set. `null` where nothing in the catalogue answers. */
export function planNight(cat: Catalogue, words: string, o: NightOptions): Night | null {
  const wish = wishFor(o.wish ?? readWish(words, cat, o.lexicon));
  const seconds = clamp(o.minutes ?? wish.minutes ?? 60, 10, 480) * 60;
  const hidden = new Set(o.hidden);
  const { tracks, more, relaxed } = answerWish(cat, wish);
  const shown = (t: Track) => !hidden.has(t.id) && !!t.sound?.notes;
  const answers = tracks.filter(shown);
  // a set with a beat keeps it: what comes nearest to techno and has none would empty the floor
  const moves = wish.beat ?? answers.filter(hasBeat).length > answers.length / 2;
  const fits = (t: Track) => !moves || hasBeat(t);
  const own = new Set(answers.filter(fits));
  const near = [...more, ...cat.tracks.filter((t) => !tracks.includes(t) && !more.includes(t))]
    .filter((t) => shown(t) && fits(t) && !wish.not.some((v) => t.genres.includes(v)))
    .map((t) => ({ t, score: wishScore({ ...wish, must: {} }, t) + nearTo(t, own) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.t);
  const many = Math.max(CHOICE[1], Math.ceil((seconds / 600) * CHOICE[0]));
  const pool = [...own, ...near].slice(0, many);
  if (!pool.length) return null;

  const awake = pool.map(energyOf).sort((a, b) => a - b);
  const low = awake[Math.floor(awake.length * 0.08)] as number;
  const high = awake[Math.floor((awake.length - 1) * 0.94)] as number;
  const shape = o.shape ?? shapeOf(wish);
  const dice = drawSeed(o.day ?? 0, o.take ?? 0);
  const place = new Map(pool.map((t, i) => [t, i]));
  const enough = pool.reduce((n, t) => n + stays(t), 0);
  // where there is little of it, each stays longer
  const stretch = moves ? clamp((seconds * 1.35) / Math.max(1, enough), 1, STAYS[2] / STAYS[1]) : 1;
  function stays(t: Track, by = 1) {
    if (!moves) return lengthOf(t);
    return Math.min(clamp(STAYS[1] * by, STAYS[0], STAYS[2]), Math.max(60, lengthOf(t) - 12));
  }
  /** What a record costs at a place in the set, whatever is before it. */
  const alone = (t: Track, at: number) =>
    2 * Math.abs(energyOf(t) - (low + (high - low) * NIGHT[shape](clamp(at / seconds)))) +
    (own.has(t) ? 0 : 0.3) +
    (0.3 * (place.get(t) as number)) / pool.length -
    0.15 * Math.log(Math.max(0.05, o.odds?.(t) ?? 1)) +
    (o.take ? 0.4 : 0.1) * seeded(dice + (place.get(t) as number) * 7919);

  const seams = new Map<string, ReturnType<typeof seam>>();
  function seam(a: Track, b: Track) {
    const partner = partnerOf(a, b, { cost: o.matcher.cost });
    const together = !!partner && inStep(partner);
    const turn = partner?.kind === "turn";
    return {
      partner,
      together,
      feel: feelOf(a, b, turn),
      cost:
        o.matcher.cost(a, b) +
        (moves && !together ? 0.4 : 0) +
        (together ? DRAWN * Math.abs(Math.log2(partner.rate)) : 0) +
        (a.composer === b.composer ? 0.3 : 0),
    };
  }
  const between = (a: Track, b: Track) => {
    const key = `${a.id}\n${b.id}`;
    let s = seams.get(key);
    if (!s) seams.set(key, (s = seam(a, b)));
    return s;
  };

  type Order = { list: Track[]; at: number; cost: number };
  /** Orders of different length are compared by what a stop costs. */
  const each = (x: Order) => x.cost / x.list.length;
  let grow: Order[] = [{ list: [], at: 0, cost: 0 }];
  const done: Order[] = [];
  while (grow.length) {
    const next: Order[] = [];
    for (const x of grow) {
      const last = x.list[x.list.length - 1];
      const longer = pool.filter((t) => !x.list.includes(t));
      if (x.at >= seconds - 45 || !longer.length) {
        done.push(x);
        continue;
      }
      for (const t of longer)
        next.push({
          list: [...x.list, t],
          at: x.at + stays(t, stretch),
          cost: x.cost + alone(t, x.at) + (last ? between(last, t).cost : 0),
        });
    }
    grow = next.sort((a, b) => a.cost - b.cost).slice(0, BEAM);
  }
  const best = done.sort((a, b) => each(a) - each(b))[0];
  if (!best) return null;

  // the time is shared out so that it ends when it should, as far as the records are long enough
  const share = moves ? seconds / best.at : 1;
  const ways: WayOver[] = [];
  let at = 0;
  const stops = best.list.map((track, i): NightStop => {
    const before = best.list[i - 1];
    const long = moves ? stays(track, stretch * share) : stays(track);
    const stop: NightStop = { track, at, stays: long, because: [], own: own.has(track) };
    at += long;
    if (!before) return stop;
    const { partner, together, feel } = between(before, track);
    const way = wayOver(before, track, partner ?? { beat: "apart", comes: "after" }, {
      feel,
      ways,
    });
    ways.unshift(way.style);
    return { ...stop, feel, way, because: whyNext(before, track, together, o.matcher) };
  });
  return { stops, shape, seconds: at, wish, relaxed };
}

/** 0–0.5: whether it is of a kind that what was asked for is of as well. */
function nearTo(t: Track, own: ReadonlySet<Track>): number {
  let most = 0;
  for (const x of own) {
    const same = t.genres.filter((g) => x.genres.includes(g)).length;
    most = Math.max(most, same / Math.max(t.genres.length, x.genres.length));
  }
  return most / 2;
}

/** The shape where nobody named the hour: a wish that rises or falls has said it. */
const shapeOf = (w: Wish): NightShape =>
  w.arc === "rise" ? "opens" : w.arc === "fall" ? "closes" : "night";
