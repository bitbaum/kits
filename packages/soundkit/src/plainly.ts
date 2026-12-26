/**
 * A sentence, said once more in words the rest of this package is sure of: "crank
 * up the tension" is "build it up", "hol mich zum Refrain" is "the best part",
 * "fais tourner ce passage" is "loop this".
 *
 * What the word lists understand by themselves stays as it was said. Where they
 * are at a loss a slip of the finger is put right, and then the ear is asked
 * (`earFrom`), and believed where it is sure. How long, how much, which record
 * and which kind of beat are taken from the words.
 */
import { isEmptyWish, minutesOf, type Lexicon } from "./ask.js";
import { aimOf } from "./brief.js";
import type { Catalogue } from "./catalogue.js";
import { commandIn } from "./command.js";
import { degreeIn, howMuch, type Degree } from "./degree.js";
import type { Ear } from "./ear.js";
import { clockIn, endingIn } from "./ending.js";
import { folded } from "./letters.js";
import { EFFECTS } from "./mixer.js";
import {
  endOf,
  measured,
  moveIn,
  sideIn,
  stepsIn,
  THEN,
  unwanted,
  type DeckMove,
  type Length,
} from "./moves.js";
import { plain } from "./names.js";
import { PADS } from "./pads.js";
import { bare, langFrom, langOf, saidIn, type Lang } from "./said.js";
import { readSay, type Say } from "./say.js";
import { mended } from "./slips.js";
import { hearTouch, type Touch } from "./touch.js";

/** One thing that was said. */
export type Plain = {
  words: string;
  /** What these words are in: English, where they are other ones than were said. */
  lang: Lang;
  /** Which of its meanings the ear heard, and how sure it is; missing where the words are as they were said. */
  means?: string;
  sure?: number;
};

export type PlainOptions = {
  /** Without it only the word lists say what is meant. */
  ear?: Ear | null;
  /** The language of the page. */
  lang?: string;
  /** Does something play, or lie on this side? On an empty one hardly anything is an order. */
  loaded?: boolean;
  /** Is it an open piece in the studio? Its melody, its length and its parts can be changed as well. */
  studio?: boolean;
  /** Does somebody only listen? "Too sad" then asks for happier music, and not for a change to this piece. */
  listening?: boolean;
  lexicon?: Lexicon;
};

/** How sure the ear has to be, by what the word lists made of a sentence. */
const ENOUGH = {
  /** Nothing, or no more than some of the words. */
  nothing: 0.48,
  some: 0.48,
  /** Everything, as a change to the sound. */
  change: 0.85,
  /** Music that is asked for, in part or in every word. */
  music: 0.55,
  wish: 0.85,
  /** Nothing lies here that anything could be done to. */
  empty: 0.8,
  /** What is not so easily taken back. */
  careful: 0.8,
  /** "Stop doing that": of what is not wanted. */
  unwanted: 0.55,
};
/** The plain words for the end of a move. */
const ENDED: Partial<Record<DeckMove["do"], string>> = {
  unloop: "stop the loop",
  forwards: "forwards",
  unmute: "unmute it",
  hands: "I mix myself",
  unrecord: "stop recording",
  enough: "stop scratching",
};
/** How sure it has to be of each half of a sentence, so that they are two things and not one said twice; and how sure of the whole, so that nobody looks at the halves. */
const HALVES = { and: 0.5, comma: 0.55, whole: 0.985, seen: 0.01 };

/** These want music, or nothing at all: what is meant is in the words. */
const AS_SAID = new Set(["a wish", "talk", "write a new song", "in another style"]);
/** These can only be done to music that is written in notes. */
const STUDIO = new Set(
  "another melody, make it longer, make it shorter, fuller, emptier, write another one".split(", "),
);
/** These are said of what plays, and of what somebody would like to hear just as well: "no vocals", "something calmer", "some house". */
const OR_A_WISH = new Set(
  (
    "only the voice, only the drums, sadder, happier, calmer, wilder, slower, faster, quieter, louder, add a beat, no beat, " +
    "what goes with this?, more like this, surprise me, I love this"
  ).split(", "),
);
/** "Viel zu hektisch", "trop triste": somebody minds what plays, and wishes for nothing that is so. */
const MINDS =
  /(?<!\p{L})(?:too|(?:viel|mir|ist|bisschen|etwas|echt|ganz schon) zu|trop|demasiad[oa]|demais|(?:muy|muito) (?:para|pra) mi)(?!\p{L})/u;
const CAREFUL = new Set(["never play this again", "record the mix", "stop recording"]);
/** These are about the piece, or about what was done last: not what is meant by "I don't like the bass". */
const NOT_THE_SOUND = new Set(["never play this again", "next", "stop", "redo"]);
/** These mean something also where nothing plays. */
const FROM_NOTHING = new Set(
  (
    "play, stop, next, the one before, surprise me, louder, quieter, mix by itself, I mix myself, record the mix, " +
    "stop recording, what goes with this?, stop in a while, until I fall asleep, don't stop"
  ).split(", "),
);
/** These are about both records, or about none. */
const OF_NO_SIDE = new Set(
  (
    "play both, make them fit, swap the bass, another beat, mix by itself, I mix myself, record the mix, stop recording, " +
    "stop in a while, stop after this one, until I fall asleep, don't stop, surprise me"
  ).split(", "),
);
const ENDINGS = new Set([
  "stop in a while",
  "stop after this one",
  "until I fall asleep",
  "don't stop",
]);
const long = ({ n, of }: Length) => (n === 0.5 ? `half a ${of.slice(0, -1)}` : `${n} ${of}`);

/** The plain words for a meaning, with what the sentence says about how long, how much and when. */
function filled(means: string, text: string, lang: Lang): string {
  if (means === "loop this" || means === "loop the last bar") {
    const { long: size } = measured(text, lang);
    if (!size) return means;
    return means === "loop this" ? `loop ${long(size)}` : `loop the last ${long(size)}`;
  }
  if (means === "jump ahead" || means === "jump back" || means === "fade out") {
    const { long: size } = measured(text, lang);
    return size ? `${means}${means === "fade out" ? " in" : ""} ${long(size)}` : means;
  }
  if (means === "stop in a while") {
    const { grammar } = saidIn(lang).lexicon;
    const time = /\d{1,2} ?[:h] ?\d\d/.exec(folded(text))?.[0].replace(/ ?[:h] ?/, ":");
    const clock =
      clockIn(text, lang, new Date()) ?? (time ? clockIn(`at ${time}`, "en", new Date()) : null);
    const minutes = clock?.minutes ?? (grammar && minutesOf(plain(text), grammar).minutes);
    return minutes ? `stop in ${Math.max(1, Math.round(minutes))} minutes` : "sleep timer";
  }
  if (means === "add a beat") {
    const { beat } = hearTouch(bare(text, lang), saidIn(lang).touches).touch;
    return typeof beat === "string" ? `add a ${beat} beat` : means;
  }
  return howMuch(means, text, lang);
}

/** Around a figure these say nothing, or only that it is about the speed. */
const SPEED =
  "speed|tempo|pace|rate|playback|geschwindigkeit|abspielen|wiedergabe|vitesse|lecture|velocidade?|reproduccion|reproducao";
const AROUND_SPEED = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${SPEED}|make|play|put|set|go|run|it|this|that|at|on|to|the|in|of|with|please|now|` +
    "mach|mal|spiel|stell|es|das|die|den|auf|mit|bei|bitte|jetzt|" +
    "mets?|passe|joue|lis|le|la|les|ca|a|en|de|sur|" +
    "pon|ponlo|ponla|reproduce|toca|lo|el|por|favor|bota|coloca|deixa|poe|isso|o|no|na|em|pra|para)(?![\\p{L}\\p{N}])",
  "gu",
);
/** What is said in figures: "+15 s", "-3 dB", "2x", "0,5-fach", "150 % speed". */
function figures(text: string, lang: Lang): Plain | null {
  const s = folded(text)
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/[−–]/g, "-")
    .trim();
  const as = (means: string, words = means): Plain => ({ words, lang: "en", means, sure: 1 });
  const signed = /^([+-]) ?(\d.*)$/.exec(s);
  if (signed) {
    const [, sign, rest = ""] = signed;
    const loud = /^(\d+(?:\.\d+)?) ?(?:db|dezibel|decibels?|decibelios?|decibe(?:l|is))$/.exec(
      rest,
    );
    if (loud) {
      const means = sign === "+" ? "louder" : "quieter";
      const by = Number(loud[1]) < 4 ? "a little " : Number(loud[1]) > 8 ? "much " : "";
      return as(means, `make it ${by}${means}`);
    }
    const { long: size } = measured(rest, lang);
    const only = /^\d+(?:\.\d+)? ?\p{L}+\.?$/u.test(rest);
    const means = sign === "+" ? "jump ahead" : "jump back";
    return size && only ? as(means, `${means} ${long(size)}`) : null;
  }
  const times =
    /(?<![\p{L}\p{N}.])(?:x ?(\d(?:\.\d+)?)|(\d(?:\.\d+)?) ?(?:x|-? ?fach))(?![\p{L}\p{N}])/u;
  const share = new RegExp(
    `(?<![\\p{N}.])(\\d{2,3}) ?(?:%|percent|prozent|pour ?cent|por ?cento|por ciento)`,
    "u",
  );
  const x = times.exec(s) ?? (new RegExp(`(?:${SPEED})`).test(s) ? share.exec(s) : null);
  if (!x) return null;
  const left = s
    .replace(x[0], " ")
    .replace(AROUND_SPEED, " ")
    .replace(/[^\p{L}\p{N}]+/gu, "");
  const rate =
    x[1] && x[0].includes(x[1]) && share.test(x[0]) ? Number(x[1]) / 100 : Number(x[1] ?? x[2]);
  if (left || rate < 0.25 || rate > 3) return null;
  if (rate === 1) return as("normal speed");
  if (rate === 2) return as("double speed");
  if (rate === 0.5) return as("half speed");
  const means = rate > 1 ? "faster" : "slower";
  return as(means, `make it ${Math.min(99, Math.round(100 * Math.abs(rate - 1)))}% ${means}`);
}

/** Two words of a name, and not two things: "drum and bass", "rock and roll". */
const ONE_NAME = /(?:drum|rock|rhythm|call)$/i;
/** What stands before a part of a sentence: nothing, a comma, or a word like "and". */
type Part = { words: string; by: "" | "comma" | "and"; between: string };
/** A sentence cut wherever one thing may end and the next begin. "Over and over" is one thing. */
function partsOf(text: string): Part[] {
  const parts: Part[] = [];
  let between = "";
  text.split(THEN).forEach((words, i) => {
    if (i % 2) between = words;
    else if (words.trim()) {
      const before = parts.at(-1)?.words;
      const next = folded(words.trim()).split(/\s+/).slice(0, 2).join(" ");
      const one =
        (before && folded(before).endsWith(next)) ||
        (before && ONE_NAME.test(before) && /^(?:bass|roll|blues|response)/i.test(words));
      if (one) (parts.at(-1) as Part).words += between + words;
      else {
        const by = !before ? "" : /\p{L}/u.test(between) ? "and" : "comma";
        parts.push({ words, by, between });
      }
    }
  });
  return parts;
}
/** Every way to put the parts together again into two things or more, those with more things first. */
function groupings(parts: readonly Part[]): Part[][] {
  const cuts = parts.length - 1;
  const all: Part[][] = [];
  for (let way = 1; way < 2 ** cuts; way++) {
    const groups: Part[] = [];
    parts.forEach((p, i) => {
      if (i === 0 || way & (1 << (i - 1))) groups.push({ ...p });
      else {
        const last = groups.at(-1) as Part;
        last.words += p.between + p.words;
      }
    });
    all.push(groups);
  }
  return all.sort((a, b) => b.length - a.length);
}

/** Everything a touch does, by name: "echo" 0.6, "beat" true. */
const deeds = (t: Touch): Map<string, unknown> =>
  new Map(
    Object.entries({ ...t, ...t.effects, ...t.pads }).filter(
      ([k, v]) => typeof v !== "object" && k !== "vinyl" && k !== "exact",
    ),
  );
/** Do both go the same way? A rate goes up or down from 1. */
const alike = (k: string, a: unknown, b: unknown) =>
  typeof a === "number" && typeof b === "number"
    ? Math.sign(a - (k === "rate" ? 1 : 0)) === Math.sign(b - (k === "rate" ? 1 : 0))
    : !!a === !!b;
/** Of these there is some or none: less of it is below 0. */
const SHARES = new Set<string>([...EFFECTS, ...PADS, "wow", "swirl", "sway", "pump"]);
/** How what the lists have heard compares with what the ear has: the same (or another amount of it), more than that, or something else. */
function compared(lists: Touch, ear: Touch): "same" | "amount" | "more" | "other" {
  const [a, b] = [deeds(lists), deeds(ear)];
  // "less phaser", "turn the echo down": the ear has heard a phaser, or no echo at all
  if ([...b].some(([k, v]) => SHARES.has(k) && Number(a.get(k)) < 0 && Number(v) >= 0))
    return "same";
  if (![...b].every(([k, v]) => a.has(k) && alike(k, a.get(k), v))) return "other";
  if (a.size > b.size) return "more";
  const near = (x: unknown, y: unknown) =>
    typeof x !== "number" || typeof y !== "number" || Math.abs(x - y) < 0.05;
  return [...b].every(([k, v]) => near(a.get(k), v)) ? "same" : "amount";
}

/** Is there more of it, or some? The bass of the drums and that of a record are one here. */
const goesUp = (k: string, v: unknown) =>
  typeof v === "number" ? v > (k === "rate" ? 1 : 0) : !!v;
/** What the lists say there should be some of and the ear none, or the other way round: "against" and "refused". A shade or a speed is nobody's to refuse. */
function opposed(lists: Touch, ear: Touch): "against" | "refused" | null {
  const one = (t: Touch) =>
    new Map([...deeds(t)].map(([k, v]) => [k === "low" ? "bass" : k, goesUp(k, v)]));
  const [a, b] = [one(lists), one(ear)];
  const not = [...b].filter(([k, up]) => a.has(k) && a.get(k) !== up);
  const thing = (k: string) => SHARES.has(k) || k === "beat" || k === "bass";
  return !not.length ? null : not.some(([k, up]) => up && thing(k)) ? "refused" : "against";
}

/** What a move does to the sound, of those that would bring what somebody does not want: another beat is a beat. */
const BRINGS = (m: DeckMove): Touch | null =>
  m.do === "groove" || m.do === "drums"
    ? { beat: true }
    : m.do === "unmute"
      ? { beat: true, bass: true, effects: { echo: 1, space: 1, drive: 1 } }
      : m.do === "go" && m.way === "echo"
        ? { effects: { echo: 1 } }
        : null;

/** Is one of the things that were said that there is too much of something, or too little? */
const minded = (parts: readonly Part[], page: Lang) =>
  parts.some((p) => degreeIn(p.words, page)?.minds);
/** What music is like that somebody would rather hear. */
const FELT: Record<string, string> = {
  sadder: "sadder",
  happier: "happier",
  calmer: "calmer",
  wilder: "livelier",
};

/**
 * "Plus d'écho", "plus de batterie": only the voice tells in French whether that
 * is more of it or no more. Written down it is more, unless something else in the
 * sentence says no.
 */
const MORE_OF = /(?<!\p{L})plus d(?:e |')/u;
const NO_MORE =
  /(?<!\p{L})(?:n(?:e |')|(?:non|pas|rien|jamais|aucune?|du tout|fini|assez|marre|peux plus|stop|arretez?|enlevez?|sans)(?!\p{L}))/u;
const MORE: Record<string, string> = {
  "no echo": "with an echo",
  "no reverb": "with reverb",
  "no distortion": "distorted",
  "no beat": "more drums",
  "no bass": "more bass",
  "no mids": "more mids",
  "no treble": "brighter",
};
/** "No, slower": not what was done, but this. */
const NO_BUT = /^\s*(?:no|nope|nah|nein|nee|nö|non|não|nao)\s*[,.!:;–—-]+\s*(?=\p{L}|\d)/iu;
/** What somebody says instead: "no, loop it" is "loop it" in place of what was done last; null where nothing is put right. */
export const insteadIn = (text: string): string | null =>
  NO_BUT.test(text) ? text.replace(NO_BUT, "") : null;

/** "The whole record again" is the whole record. */
const AGAIN =
  /\s+(?:again|wieder|nochmal|noch (?:ein)?mal|(?:de|à) nouveau|otra vez|de nuevo|outra vez|de novo)[\s.!]*$/iu;

/** Works a thing out once: a part of a sentence is looked at in every way it could belong to the others. */
function once<T>(work: (words: string) => T): (words: string) => T {
  const had = new Map<string, T>();
  return (words) => {
    if (!had.has(words)) had.set(words, work(words));
    return had.get(words) as T;
  };
}

/** What was said, one thing after the other; as it was said, unless the ear knows better. */
export function plainly(said: string, cat: Catalogue, o: PlainOptions = {}): Plain[] {
  const text = ((o.loaded ?? true) && insteadIn(said)) || said;
  const page = langFrom(o.lang ?? "en");
  const loaded = o.loaded ?? true;
  const ear: Ear = (words) => {
    const [best, ...others] = o.ear?.(words) ?? [];
    const more = best && MORE[best.means];
    if (!more || langOf(words, page) !== "fr") return best ? [best, ...others] : [];
    const s = folded(words);
    return [{ ...best, means: MORE_OF.test(s) && !NO_MORE.test(s) ? more : best.means }, ...others];
  };
  const as = (words: string): Plain => ({ words, lang: page });
  const read = (words: string, lang: Lang): Say => {
    const said = saidIn(langOf(words, lang));
    return readSay(words, cat, { ...said, lexicon: o.lexicon ?? said.lexicon, loaded });
  };
  /** The phrases of the lists in it; "the left one louder" is "louder". */
  const phrasesIn = (words: string): { phrases: string[]; rest: string } => {
    const lang = langOf(words, page);
    const { rest } = sideIn(words, lang);
    return { phrases: hearTouch(bare(rest, lang), saidIn(lang).touches).heard, rest };
  };
  /** Is it one of the phrases in the lists, with one word more at the most? */
  const isInTheLists = (words: string): boolean => {
    const { phrases, rest } = phrasesIn(words);
    const count = (s: string) => s.trim().split(/\s+/).length;
    return phrases.length === 1 && count(rest.replace(AGAIN, "")) <= count(phrases[0] as string);
  };
  /** " on the left one", where the words say of which record they are and the meaning is about one. */
  const sideOf = (words: string, means: string, lang: Lang): string => {
    const { on } = OF_NO_SIDE.has(means) ? {} : sideIn(words, lang);
    return on === undefined ? "" : ` on the ${on === "other" ? on : on ? "right" : "left"} one`;
  };
  type Known = { as: "order" | keyof typeof ENOUGH; change?: Touch };
  /** What the word lists make of it. */
  const known = once((words: string): Known => {
    if (commandIn(words, page) || endingIn(words, page) !== null) return { as: "order" };
    const steps = stepsIn(words, page);
    const said = steps.flatMap((s) =>
      s.move || commandIn(s.words, page) ? [] : [read(s.words, page)],
    );
    if (!said.length) return { as: "order" };
    const change = said.find((r) => r.change)?.change;
    if (said.every((r) => r.change && !r.unknown.length)) {
      if (!change || said.length !== steps.length) return { as: "order" };
      return { as: isInTheLists(words) ? "order" : "change", change };
    }
    if (change) return { as: "some", change };
    // one of several things may be music, and may be an order nobody here knows
    if (steps.length > 1) return { as: "some" };
    const aim = aimOf(words, cat, { lang: page, loaded });
    if (aim === "make" || aim === "remake") return { as: "wish" };
    const { find, unknown } = said[0] as Say;
    if (!find) return { as: "nothing" };
    const named =
      find.title || find.wish.like.length || Object.values(find.wish.must).some((v) => v?.length);
    if (!named && !find.any && !find.where && isEmptyWish(find.wish)) return { as: "nothing" };
    return { as: named || !unknown.length ? "wish" : "music" };
  });
  /** What the ear makes of it, where that is more. */
  const heard = (words: string, k: Known): Plain | null => {
    const [best] = ear(words);
    if (k.as === "order" || !best || AS_SAID.has(best.means)) return null;
    if (!o.studio && STUDIO.has(best.means)) return null;
    const minds = k.as === "music" || k.as === "wish" ? MINDS.test(folded(words)) : false;
    const enough = Math.max(
      ENOUGH[minds ? "nothing" : k.as],
      loaded ? 0 : ENOUGH.empty,
      CAREFUL.has(best.means) ? ENOUGH.careful : 0,
    );
    if (best.sure < enough) return null;
    // two things that were both understood are not one other thing, and "the echo is too loud" is about the echo
    if (k.as === "change" && k.change) {
      const about = Object.keys(k.change).filter((x) => x !== "level" && x !== "exact");
      if (phrasesIn(words).phrases.length > 1) return null;
      if (about.length && (best.means === "louder" || best.means === "quieter")) return null;
      if (about.length && NOT_THE_SOUND.has(best.means)) return null;
    }
    if (!loaded && !FROM_NOTHING.has(best.means)) return null;
    const wish = k.as === "wish" || (k.as === "music" && best.sure < 0.85);
    if (wish && !minds && OR_A_WISH.has(best.means)) return null;
    const lang = langOf(words, page);
    const said = filled(best.means, words, lang) + sideOf(words, best.means, lang);
    // what the lists have heard besides is not to be lost, nor how much of it
    const move = k.change && stepsIn(said, "en")[0]?.move;
    // "I don't like this beat, try another" wants one all the same
    const brings = move && (move.do !== "groove" || k.as === "change") && BRINGS(move);
    if (k.change && brings && opposed(k.change, brings) === "refused") return null;
    const does = k.change && !move && read(said, "en").change;
    const is = k.change && does ? compared(k.change, does) : "other";
    // where every word is understood, or one of them says no, the ear does not turn it round
    const not = k.change && does ? opposed(k.change, does) : null;
    if (not === "refused" || (not && k.as === "change")) return null;
    if (is === "more" || (k.as === "change" && is !== "other")) return null;
    return { words: said, lang: "en", ...best };
  };

  /** One thing that was said: the words for it, what the ear took it for, and how sure that is. */
  type One = { plain: Plain; means: string; sure: number; known: boolean };
  const one = once((words: string): One => {
    const lang = langOf(words, page);
    const [best] = ear(words);
    const means = best?.means ?? words;
    const figure = loaded && figures(words, lang);
    if (figure) return { plain: figure, means: figure.means ?? "", sure: 1, known: true };
    const said = isInTheLists(words) ? null : degreeIn(words, page, { studio: !!o.studio });
    const degree = loaded || said?.asks ? said : null;
    const wanted = ({ means, asks }: Degree) => {
      const other = (o.listening || asks) && FELT[means];
      const plainer = other
        ? `something ${other}`
        : howMuch(means, words, lang) + sideOf(words, means, lang);
      return {
        plain: { words: plainer, lang: "en" as Lang, means, sure: 1 },
        means,
        sure: 1,
        known: true,
      };
    };
    if (degree?.minds && (!degree.asks || FELT[degree.means])) return wanted(degree);
    const k = known(words);
    if (k.as === "order") return { plain: as(words), means, sure: 1, known: true };
    // "don't let it go round and round": the end of what the ear hears in the rest
    const not = loaded && !o.studio ? unwanted(words, lang) : null;
    if (not && k.as === "change") return { plain: as(words), means, sure: 1, known: true };
    const [refused] = not ? ear(not) : [];
    if (refused && refused.sure >= ENOUGH.unwanted) {
      const move = moveIn(refused.means, "en");
      const end = move && endOf(move);
      const plainer = end && ENDED[end.do];
      if (plainer) {
        const all = plainer + sideOf(words, refused.means, lang);
        const { sure } = refused;
        return {
          plain: { words: all, lang: "en", means: plainer, sure },
          means: plainer,
          sure,
          known: true,
        };
      }
    }
    if (degree && k.as !== "change") return wanted(degree);
    const right = k.as === "change" || k.as === "wish" ? words : mended(words, lang, cat);
    const slip = right !== words ? known(right) : null;
    if (slip?.as === "order")
      return { plain: as(right), means: ear(right)[0]?.means ?? means, sure: 1, known: true };
    const plain = heard(words, k);
    if (k.as === "change") return { plain: plain ?? as(words), means, sure: 1, known: true };
    if (plain) return { plain, means, sure: plain.sure ?? 0, known: false };
    // a wish with a word put right may have been about a name nobody here has
    if (slip?.as === "change") return { plain: as(right), means, sure: 1, known: true };
    const again = slip && heard(right, slip);
    if (again)
      return { plain: again, means: again.means ?? "", sure: again.sure ?? 0, known: false };
    return { plain: as(words), means, sure: 0, known: false };
  });

  const whole = one(text);
  const all = ear(text);
  const parts = partsOf(text);
  // "too sad, and make it louder": whoever minds something says so by itself
  if (loaded && parts.length > 1 && parts.length < 6 && minded(parts, page)) {
    const each = parts.map((p) => one(p.words));
    if (each.every((x) => x.known || x.sure >= HALVES.comma)) return each.map((x) => x.plain);
  }
  if (whole.known || whole.sure >= HALVES.whole || parts.length < 2 || parts.length > 5)
    return [whole.plain];
  // two things in one breath, or one said in two halves?
  const seen = (means: string) => all.find((x) => x.means === means)?.sure ?? 0;
  for (const groups of groupings(parts)) {
    const each = groups.map((g) => ({ ...one(g.words), by: g.by }));
    const meant = new Set(each.map((x) => x.means));
    // "play for an hour, then stop" is one thing, and so is "this one still, then the end"
    const ends =
      ENDINGS.has(all[0]?.means ?? "") ||
      (meant.has("stop") && [...meant].some((m) => ENDINGS.has(m)));
    const least = Math.min(...each.map((x) => x.sure));
    const and = each.every((x) => x.by !== "comma");
    if (
      meant.size === each.length &&
      !ends &&
      ![...meant].some((m) => AS_SAID.has(m)) &&
      least >= (and ? HALVES.and : HALVES.comma) &&
      (and || each.every((x) => seen(x.means) >= HALVES.seen))
    )
      return each.map((x) => x.plain);
  }
  return [whole.plain];
}
