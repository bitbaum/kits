/**
 * "Calmer", "a bit darker", "much happier, please", said while something plays:
 * more music like it, further that way. `steerIn` hears that this is all that
 * was said, `steered` finds the pieces.
 *
 * How dark a piece is, is known twice: by what somebody wrote about it, which is
 * yes or no, and by how it sounds beside all the pieces that are called dark and
 * all that are not. Together that says of two dark pieces which one is darker.
 */
import { hasBeat, isEmptyWish, readWish, type Lexicon, type Wish } from "./ask.js";
import type { Catalogue, Track } from "./catalogue.js";
import { amount } from "./degree.js";
import { folded } from "./letters.js";
import { bare, langFrom, langOf, saidIn, type Lang } from "./said.js";
import { energyOf, soundDistance } from "./sound.js";
import { hearTouch } from "./touch.js";

/** What it is to have more of (above 0) or less of: feelings by their names in the catalogue, and what can be measured. */
export type Steer = {
  feel: Record<string, number>;
  /** How awake it is, how fast, how bright and how deep it sounds. */
  awake?: number;
  pace?: number;
  bright?: number;
  low?: number;
  /** How far: 0.5 a little, 1, 1.8 much. */
  by: number;
};

/** What is said around it, and changes nothing. */
const AROUND: Record<Lang, string> = {
  en:
    "something|anything|some|music|songs?|tracks?|pieces?|tunes?|a|bit|little|lot|much|way|even|still|far|slightly|more of|please|now|" +
    "make|it|this|that|play|put|on|me|can|could|you|i|want|would|like|need|i'd|let|lets|let's|be|to|the|than|but|and|then|" +
    "maybe|perhaps|rather|ok|okay|one|ones|next|another|other|else|different|go|get|give|just|instead|should|with|vibes?|mood|feel|sound",
  de:
    "etwas|was|irgendwas|musik|lied|lieder|stuck|stucke|song|songs|ein|eine|einen|bisschen|wenig|viel|deutlich|noch|weit|bitte|jetzt|mal|" +
    "mach|mache|es|das|dies|spiel|spiele|leg|auf|mir|kannst|konntest|du|ich|will|mochte|hatte|gern|gerne|lieber|brauche|sein|soll|als|und|aber|" +
    "dann|vielleicht|eher|ok|okay|gib|einfach|stattdessen|mit|stimmung|klingen|ander|andere|anderes|anderen|anders|eins|nachste|nachstes",
  fr:
    "quelque|chose|de|d|du|un|une|peu|petit|beaucoup|bien|nettement|encore|musique|chanson|morceau|titre|s'il|te|vous|plait|stp|maintenant|" +
    "mets|mettre|joue|passe|fais|rends|le|la|les|l|ca|moi|je|j|veux|voudrais|aimerais|que|et|mais|puis|plutot|peut|etre|ok|avec|ambiance|autre|autres",
  es:
    "algo|un|una|poco|poquito|mucho|bastante|todavia|aun|musica|cancion|tema|pieza|por|favor|ahora|pon|ponme|poner|toca|haz|hazlo|lo|la|" +
    "me|quiero|quisiera|gustaria|que|esto|eso|y|pero|luego|quizas|mejor|ok|con|ambiente|otro|otra",
  pt:
    "algo|alguma|coisa|um|uma|pouco|pouquinho|bem|muito|ainda|musica|cancao|faixa|por|favor|agora|poe|bota|coloca|toca|deixa|faz|faca|o|a|" +
    "me|eu|quero|queria|gostaria|que|isso|isto|e|mas|depois|talvez|melhor|ok|com|clima|outro|outra",
};
const MORE: Record<Lang, RegExp> = {
  en: /^more$/,
  de: /^mehr$/,
  fr: /^(?:plus|davantage)$/,
  es: /^mas$/,
  pt: /^mais$/,
};
const LESS: Record<Lang, RegExp> = {
  en: /^less$/,
  de: /^weniger$/,
  fr: /^moins$/,
  es: /^menos$/,
  pt: /^menos$/,
};
/** One word that compares by itself. */
const BETTER: Partial<Record<Lang, Record<string, string>>> = {
  fr: { ralentis: "lent", accelere: "rapide" },
};
/** "Happier" is "happy", "ruhigeres" is "ruhig": what a word may have been before it compared. */
function stems(word: string, lang: Lang): string[] {
  const own = BETTER[lang]?.[word];
  if (own) return [own];
  if (lang === "en") {
    const [, s] = /^(.{2,})er$/.exec(word) ?? [];
    if (!s) return [];
    return [s, `${s}e`, s.replace(/i$/, "y"), s.replace(/([bdgmnpt])\1$/, "$1")];
  }
  if (lang === "de") {
    const [, s] = /^(.{3,}?)er(?:e[nmrs]?)?$/.exec(word) ?? [];
    if (!s) return [];
    return [s, `${s}e`, s.replace(/([^aeiou])l$/, "$1el"), s.replace(/([^aeiou])r$/, "$1er")];
  }
  return [];
}

/** What there is less of when there is more of this. */
const AGAINST: Record<string, Record<string, number>> = {
  Playful: { Melancholic: 0.6, Dark: 0.4 },
  Melancholic: { Playful: 0.6 },
  Dark: { Playful: 0.4, Serene: 0.2 },
  Serene: { Passionate: 0.3 },
  Tender: { Dark: 0.3 },
};
/** How awake a feeling is by itself. */
const AWAKE: Record<string, number> = {
  Serene: -0.7,
  Tender: -0.2,
  Sacred: -0.2,
  Playful: 0.3,
  Passionate: 0.6,
};

/** What was said, where that is only how the music should be other than now; else null. */
export function steerIn(
  text: string,
  cat: Catalogue,
  o: { lang?: string; lexicon?: Lexicon } = {},
): Steer | null {
  const lang = langOf(text, langFrom(o.lang ?? "en"));
  const lexicon = o.lexicon ?? saidIn(lang).lexicon;
  const around = new RegExp(`^(?:${AROUND[lang]})$`);
  const all = folded(text)
    .replace(/([dljs])'/g, "$1 ")
    .split(/[^\p{L}\p{N}'-]+/u)
    .filter(Boolean);
  const steer: Steer = { feel: {}, by: 1 };
  const add = (k: "awake" | "pace" | "bright" | "low", n: number) => {
    steer[k] = (steer[k] ?? 0) + n;
  };
  let found = 0;
  for (let i = 0; i < all.length; i++) {
    const word = all[i] as string;
    const from = i;
    const more = MORE[lang].test(word);
    const less = LESS[lang].test(word);
    let said: string[] = [];
    if (more || less) {
      // "more of a dark", "plus d'energie"
      let j = i + 1;
      while (j < all.length - 1 && around.test(all[j] as string)) j++;
      if (!all[j]) return null;
      said = [all[j] as string];
      i = j;
    } else {
      said = stems(word, lang);
      if (!said.length || around.test(word)) {
        if (around.test(word)) continue;
        return null;
      }
    }
    const way = less ? -1 : 1;
    const known = [...said, word].some((base) => {
      const w = readWish(bare(base, lang), cat, lexicon);
      if (!isOnlyFelt(w)) return false;
      if (isEmptyWish(w)) {
        // "heller", "plus lumineux": known as a sound, just as it was said
        const as = less || base !== word ? base : all.slice(from, i + 1).join(" ");
        const { touch, unknown } = hearTouch(bare(as, lang), saidIn(lang).touches);
        if (unknown.length || !(touch.rate || touch.tone || touch.low)) return false;
        if (touch.rate) add("pace", touch.rate < 1 ? -way : way);
        else if (touch.tone) add("bright", Math.sign(touch.tone) * way);
        else add("low", Math.sign(touch.low as number) * way);
        return true;
      }
      if (base === word && !said.includes(word)) return false;
      for (const [v, n] of Object.entries(w.feel))
        steer.feel[v] = (steer.feel[v] ?? 0) + way * (n as number);
      if (w.energy !== undefined && Math.abs(w.energy - 0.5) > 0.05) {
        const n = way * Math.sign(w.energy - 0.5);
        // a happy piece is livelier than a sad one, and that is not the first thing about it
        add("awake", Object.keys(w.feel).length ? n / 2 : n);
        // slow and fast are about the pace as well
        if (hearTouch(bare(base, lang), saidIn(lang).touches).touch.rate) add("pace", n);
      }
      return true;
    });
    if (!known) return null;
    found++;
  }
  if (!found) return null;
  // "etwas Ruhigeres", "algo más tranquilo" is something, and not somewhat
  const some = /^(?:.* )?(?:etwas \S+eres|algo m[aá]i?s \S+)$/iu.test(text.trim());
  const much = amount(some ? text.replace(/etwas|algo/i, " ") : text, lang);
  steer.by = much.startsWith("a little") ? 0.5 : much ? 1.8 : 1;
  return steer;
}
/** "More" of it, "a bit less", "the opposite" (`onwardIn`): the way to go on from there. */
export function steerOnward(s: Steer, by: number): Steer {
  const way = by < 0 ? -1 : 1;
  const turned = (n?: number) => (n === undefined ? undefined : way * n);
  // the opposite is not only a little less of it
  const size = by <= -1 ? 1.4 : Math.abs(by);
  const next: Steer = {
    feel: Object.fromEntries(Object.entries(s.feel).map(([v, n]) => [v, way * n])),
    by: size < 1 ? 0.5 : Math.min(1.8, size),
  };
  for (const k of ["awake", "pace", "bright", "low"] as const) {
    const n = turned(s[k]);
    if (n !== undefined) next[k] = n;
  }
  return next;
}
const isOnlyFelt = (w: Wish) =>
  !w.unknown.length &&
  !w.not.length &&
  !w.like.length &&
  !w.titles?.length &&
  !w.minutes &&
  !Object.keys(w.kinds ?? {}).length &&
  !Object.values(w.must).some((v) => v?.length);

/** By how it sounds: 0 as the pieces that are not called this, 1 as those that are. */
type Sounds = Map<string, (t: Track) => number>;
const heard = new WeakMap<Catalogue, Sounds>();
function soundsLike(cat: Catalogue, name: string): (t: Track) => number {
  const known = heard.get(cat) ?? new Map();
  heard.set(cat, known);
  const had = known.get(name);
  if (had) return had;
  const all = cat.tracks.filter((t) => t.sound?.ear?.length);
  const of = (is: boolean) => all.filter((t) => isCalled(t, name) === is);
  const mean = (list: readonly Track[]) => {
    const size = all[0]?.sound?.ear?.length ?? 0;
    return Array.from(
      { length: size },
      (_, i) => list.reduce((n, t) => n + (t.sound?.ear?.[i] ?? 0), 0) / Math.max(1, list.length),
    );
  };
  const [yes, no] = [of(true), of(false)];
  // of three pieces nobody can say what they have in common
  const [a, b] = yes.length > 3 && no.length > 3 ? [mean(yes), mean(no)] : [[], []];
  const way = a.map((v, i) => v - (b[i] as number));
  const long = way.reduce((n, v) => n + v * v, 0);
  const tell = (t: Track) => {
    const ear = t.sound?.ear;
    if (!long || ear?.length !== way.length) return 0.5;
    const at = way.reduce((n, v, i) => n + v * ((ear[i] as number) - (b[i] as number)), 0) / long;
    return Math.max(-0.5, Math.min(1.5, at));
  };
  known.set(name, tell);
  return tell;
}
const isCalled = (t: Track, name: string) => t.mood === name || !!t.vibes?.includes(name);
/** How fast it feels: a calm piece is slower than any with a beat. */
const paceOf = (t: Track) =>
  t.sound?.bpm && hasBeat(t)
    ? Math.min(1, Math.max(0, (t.sound.bpm - 60) / 120))
    : 0.5 * (t.sound?.motion ?? 0.5);

/** How much further `t` is than `x` that way, about -1 to 1. */
export function furtherThan(s: Steer, x: Track, t: Track, cat: Catalogue): number {
  const feel: Record<string, number> = {};
  let awake = s.awake ?? 0;
  for (const [v, n] of Object.entries(s.feel)) {
    feel[v] = (feel[v] ?? 0) + n;
    for (const [other, m] of Object.entries(AGAINST[v] ?? {}))
      feel[other] = (feel[other] ?? 0) - n * m;
    if (s.awake === undefined) awake += n * (AWAKE[v] ?? 0);
  }
  let sum = 0;
  let of = 0;
  const count = (weight: number, value: (t: Track) => number) => {
    if (!weight) return;
    sum += weight * (value(t) - value(x));
    of += Math.abs(weight);
  };
  for (const [v, n] of Object.entries(feel))
    count(n, (y) => 0.55 * (isCalled(y, v) ? 1 : 0) + 0.45 * soundsLike(cat, v)(y));
  count(awake, (y) => 1.4 * energyOf(y));
  count(s.pace ?? 0, paceOf);
  count(s.bright ?? 0, (y) => y.sound?.bright ?? 0.5);
  count(s.low ?? 0, (y) => y.sound?.low ?? 0.5);
  return of ? sum / of : 0;
}

/**
 * The pieces that are like `x`, only further that way; those first that are as
 * much further as was asked for and nearest to it in everything else. What is
 * darker than the darkest is another one that is as dark.
 */
export function steered(
  s: Steer,
  x: Track,
  cat: Catalogue,
  o: { without?: Iterable<string>; odds?: (t: Track) => number } = {},
): Track[] {
  const without = new Set(o.without ?? []);
  const want = 0.3 * s.by;
  // less happy is called sad
  const named = Object.entries(s.feel).flatMap(([v, n]) =>
    n > 0 ? [[v]] : AGAINST[v] ? [Object.keys(AGAINST[v])] : [],
  );
  /** 0–1: is it called what was asked for? */
  const called = (t: Track) =>
    named.length ? named.filter((any) => any.some((v) => isCalled(t, v))).length / named.length : 0;
  return cat.tracks
    .filter((t) => t.id !== x.id && !without.has(t.id))
    .map((t) => {
      const by = furtherThan(s, x, t, cat);
      const far = soundDistance(t, x) ?? 0.5;
      const off = by < want ? 1.6 * (want - by) : 0.6 * (by - want);
      // happier music that is dark as well is not the first thing one would think of
      const spoilt = named.some(([v]) =>
        Object.keys(AGAINST[v as string] ?? {}).some((w) => isCalled(t, w) && !isCalled(x, w)),
      );
      const liked = 0.2 * Math.log(Math.max(0.05, o.odds?.(t) ?? 1));
      return { t, by, v: 1 - 1.4 * far - off + 0.15 * called(t) - (spoilt ? 0.12 : 0) + liked };
    })
    .filter((y) => y.by > 0.06 || (y.by > -0.1 && called(y.t) === 1))
    .sort((a, b) => b.v - a.v)
    .map((y) => y.t);
}
