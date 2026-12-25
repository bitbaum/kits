/**
 * From words to music: "something melancholic for a rainy night, piano, no
 * singing, an hour" becomes a wish the catalogue can answer.
 *
 * No model and no network, so it answers at once and offline, and a test can
 * hold it. It knows its limits: `unknown` lists the words it could not use, and
 * an app with a language model (a chat guide) can have the model write the same
 * `Wish` instead; `answerWish` does not care who filled it in.
 */
import type { Catalogue, Track } from "./catalogue.js";
import { instrumentsOf, selectTracks, type Selection } from "./filters.js";
import { energyOf } from "./sound.js";

export type Arc = "steady" | "rise" | "fall" | "wave";

export type Wish = {
  /** Must be so: instruments, genres, regions, eras, "no singing". */
  must: Selection;
  /** Should feel so, with weights: vibes and moods. */
  feel: Record<string, number>;
  /** 0 (still) to 1 (stirring), when the words say. */
  energy?: number;
  /** Values the words refuse ("not dark", "without piano"). */
  not: string[];
  /** Names or titles the words mention: a composer, a player, a piece. */
  like: string[];
  minutes?: number;
  arc?: Arc;
  /** Words that meant nothing to it. */
  unknown: string[];
};

export type Lexicon = {
  /** Word or phrase → vibes and moods with weights ("sad" → Melancholic). */
  feel: Record<string, Record<string, number>>;
  /** Word or phrase → the energy it asks for. */
  energy: Record<string, number>;
  /** Word or phrase → one of the catalogue's genres, regions, eras or instruments. */
  must: Record<string, string>;
  /** Words that say nothing about music. */
  skip: string[];
  /** The small words of the language; English when there are none. */
  grammar?: Grammar;
};

/**
 * The small words of a language: what refuses the next one, how long it should
 * be and where it should go. Regular expressions as text, over a sentence
 * without accents, and without groups that capture.
 */
export type Grammar = {
  /** "No", "without", "less": what comes next is not wanted. */
  no: string;
  /** Of those, the ones that leave nothing: "no singing" is no "less singing". */
  none: string;
  /** Singing, after one of them. */
  sung: string;
  /** Begins a new thought, so that nothing is refused any longer: "but". */
  but: string;
  /** Carries the refusal on: "no piano or strings". */
  or: string;
  hours: string;
  minutes: string;
  /** Times said in one go, in minutes: "half an hour". */
  times: readonly (readonly [string, number])[];
  numbers: Record<string, number>;
  rise: string;
  fall: string;
  wave: string;
  /** Within what falls or rises: somebody wants to sleep, or to wake up. */
  sleep: string;
  wake: string;
};

export const GRAMMAR: Grammar = {
  no: "no|not|without|nothing|never|except|avoid|less",
  none: "no|without|not",
  sung: "singing|singers?|vocals?|voices?|words|lyrics",
  but: "but",
  or: "or|nor",
  hours: "hours?|hrs?|h",
  minutes: "minutes?|mins?",
  times: [
    ["half an? hour", 30],
    ["(?:an|one) hour and a half", 90],
  ],
  numbers: { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 },
  rise:
    "build(?:s|ing)? up|rising|(?:wake|waking)(?: me)?(?: up)?|getting stronger|" +
    "faster and faster|louder and louder|stronger and stronger|wilder and wilder|livelier and livelier|" +
    "more and more(?! (?:calm|quiet|relaxed|slow|gentle|sleepy))",
  fall:
    "wind(?:ing)?(?: me)? down|calm(?:ing)?(?: me)? down|fading|slow(?:ing)? down|" +
    "(?:fall(?:ing)?|go(?:ing)?|get(?:ting)?) (?:asleep|to sleep)|" +
    "slower and slower|calmer and calmer|quieter and quieter|softer and softer|" +
    "more and more (?:calm|quiet|relaxed|slow|gentle|sleepy)",
  wave: "ups and downs|waves|journey",
  sleep: "sleep",
  wake: "\\bwak",
};

/** English. An app adds its own words, or another language, by passing its own. */
export const LEXICON: Lexicon = {
  feel: {
    passionate: { Passionate: 1 },
    passion: { Passionate: 1 },
    intense: { Passionate: 1 },
    ardent: { Passionate: 1 },
    "in love": { Passionate: 0.8, Tender: 0.8 },
    love: { Tender: 0.8, Passionate: 0.6 },
    romantic: { Tender: 0.8, Passionate: 0.8 },
    heartbroken: { Melancholic: 1, Passionate: 0.6 },
    heartbreak: { Melancholic: 1, Passionate: 0.6 },
    angry: { Passionate: 1, Dark: 0.6 },
    psychedelic: { Psychedelic: 1 },
    trippy: { Psychedelic: 1 },
    weird: { Psychedelic: 1 },
    strange: { Psychedelic: 1, Dreamlike: 0.4 },
    surreal: { Psychedelic: 0.8, Dreamlike: 0.8 },
    hypnotic: { Psychedelic: 0.8 },
    dream: { Dreamlike: 1 },
    dreamy: { Dreamlike: 1 },
    dreamlike: { Dreamlike: 1 },
    floating: { Dreamlike: 1, Vast: 0.4 },
    hazy: { Dreamlike: 1 },
    sad: { Melancholic: 1 },
    melancholic: { Melancholic: 1 },
    melancholy: { Melancholic: 1 },
    sadness: { Melancholic: 1 },
    grief: { Melancholic: 1, Dark: 0.4 },
    lonely: { Melancholic: 1 },
    longing: { Melancholic: 0.8, Passionate: 0.5 },
    nostalgic: { Melancholic: 0.8, Tender: 0.5 },
    tender: { Tender: 1 },
    gentle: { Tender: 1 },
    gently: { Tender: 1 },
    softly: { Tender: 1 },
    warm: { Tender: 1 },
    cosy: { Tender: 1 },
    cozy: { Tender: 1 },
    soft: { Tender: 0.8, Serene: 0.6 },
    calm: { Serene: 1 },
    calming: { Serene: 1 },
    serene: { Serene: 1 },
    peaceful: { Serene: 1 },
    peace: { Serene: 1 },
    quiet: { Serene: 1 },
    relax: { Serene: 1 },
    relaxed: { Serene: 1 },
    relaxing: { Serene: 1 },
    tired: { Serene: 1, Night: 0.4 },
    stressed: { Serene: 1 },
    anxious: { Serene: 1, Tender: 0.6 },
    sacred: { Sacred: 1 },
    spiritual: { Sacred: 1 },
    holy: { Sacred: 1 },
    prayer: { Sacred: 1 },
    meditate: { Sacred: 0.5, Serene: 1 },
    meditation: { Sacred: 0.5, Serene: 1 },
    vast: { Vast: 1 },
    wide: { Vast: 1 },
    spacious: { Vast: 1 },
    endless: { Vast: 1 },
    immense: { Vast: 1 },
    epic: { Vast: 1, Passionate: 0.5 },
    grand: { Vast: 1 },
    space: { Vast: 1 },
    cosmic: { Vast: 1, Psychedelic: 0.5 },
    dark: { Dark: 1 },
    gloomy: { Dark: 1, Melancholic: 0.5 },
    haunting: { Dark: 0.8, Melancholic: 0.6 },
    mysterious: { Dark: 0.7, Dreamlike: 0.7 },
    playful: { Playful: 1 },
    happy: { Playful: 1, Morning: 0.6 },
    joyful: { Playful: 1, Morning: 0.6 },
    cheerful: { Playful: 1, Morning: 0.6 },
    light: { Playful: 0.7, Morning: 0.5 },
    bright: { Playful: 0.7, Morning: 0.7 },
    hopeful: { Morning: 1, Tender: 0.4 },
    night: { Night: 1 },
    evening: { Night: 0.8 },
    midnight: { Night: 1, Deep: 0.6 },
    sleep: { Night: 1, Serene: 1 },
    sleepy: { Night: 1, Serene: 1 },
    asleep: { Night: 1, Serene: 1 },
    sleeping: { Night: 1, Serene: 1 },
    rain: { Rain: 1 },
    rainy: { Rain: 1 },
    autumn: { Rain: 0.7, Melancholic: 0.4 },
    winter: { Deep: 0.7, Night: 0.5 },
    morning: { Morning: 1 },
    sunrise: { Morning: 1 },
    dawn: { Morning: 1 },
    spring: { Morning: 0.8 },
    summer: { Morning: 0.7 },
    deep: { Deep: 1 },
    work: { Serene: 0.7, Deep: 0.4 },
    working: { Serene: 0.7, Deep: 0.4 },
    focus: { Serene: 0.7, Deep: 0.6 },
    coding: { Serene: 0.5, Deep: 0.6, Psychedelic: 0.3 },
    study: { Serene: 0.8 },
    studying: { Serene: 0.8 },
    concentrate: { Serene: 0.7, Deep: 0.6 },
    concentration: { Serene: 0.7, Deep: 0.6 },
    think: { Serene: 0.7, Deep: 0.6 },
    thinking: { Serene: 0.7, Deep: 0.6 },
    read: { Serene: 0.8 },
    reading: { Serene: 0.8 },
  },
  energy: {
    sleep: 0.05,
    sleepy: 0.05,
    calm: 0.2,
    calming: 0.2,
    quiet: 0.15,
    still: 0.05,
    slow: 0.15,
    relax: 0.2,
    relaxing: 0.2,
    meditation: 0.1,
    focus: 0.35,
    work: 0.4,
    working: 0.4,
    coding: 0.45,
    lively: 0.8,
    fast: 0.9,
    energetic: 0.9,
    energy: 0.8,
    dance: 0.95,
    awake: 0.7,
    intense: 0.75,
    epic: 0.8,
  },
  must: {
    renaissance: "Renaissance",
    medieval: "Medieval",
    baroque: "Baroque",
    choral: "choir",
    choir: "choir",
    flute: "flute",
    strings: "strings",
    orchestral: "orchestra",
    synth: "synthesizer",
    "drum and bass": "Drum & Bass",
    "drum n bass": "Drum & Bass",
    dnb: "Drum & Bass",
    jungle: "Drum & Bass",
    japan: "East Asia",
    japanese: "East Asia",
    china: "East Asia",
    chinese: "East Asia",
    india: "South Asia",
    indian: "South Asia",
    african: "Sub-Saharan Africa",
    africa: "Sub-Saharan Africa",
    russian: "Eastern Europe",
    ukrainian: "Eastern Europe",
    persian: "Middle East",
    iranian: "Middle East",
    indonesian: "Southeast Asia",
    bali: "Southeast Asia",
  },
  skip: (
    "a an and the of to for with in on at by it is be i i'm im me my we us you your some something anything music piece pieces " +
    "song songs playlist set mix sound sounds sounding tracks track play put make give want would like feel feeling feels mood vibe " +
    "help please maybe slowly " +
    "very really bit little more most kind sort that this but or so just please while when from into through day today now then time " +
    "can could need let lets go going get am are was as if not too also old good nice beautiful great long short start end ending"
  ).split(" "),
};

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'");

/** How long, in minutes, and the sentence without it. */
function minutesOf(s: string, g: Grammar): { minutes?: number; rest: string } {
  for (const [said, minutes] of g.times) {
    const time = new RegExp(`\\b(?:${said})\\b`, "g");
    if (time.test(s)) return { minutes, rest: s.replace(time, " ") };
  }
  const time = new RegExp(
    `(?:(\\d+(?:[.,]\\d+)?)[\\s-]*|\\b(${Object.keys(g.numbers).join("|")})[\\s-]+)(?:(${g.hours})|${g.minutes})\\b`,
  );
  const m = time.exec(s);
  if (!m) return { rest: s };
  const n = m[1] ? Number(m[1].replace(",", ".")) : (g.numbers[m[2] as string] ?? 1);
  return {
    minutes: Math.min(600, Math.max(5, Math.round(m[3] ? n * 60 : n))),
    rest: s.replace(new RegExp(time.source, "g"), " "),
  };
}

/** The words of a plain sentence; French ones without the letter before an apostrophe ("l'orgue"). */
const wordsIn = (s: string): string[] =>
  s
    .split(/[^a-z0-9'-]+/)
    .map((w) => w.replace(/^(?:[cdjlmnst]|qu)'(?=[a-z]{2})/, ""))
    .filter(Boolean);

/** The same word with another ending: "vertraumt" and "vertraumtes", "oscuro" and "oscura". */
function sameWord(known: string, said: string): boolean {
  let same = 0;
  while (same < known.length && known[same] === said[same]) same++;
  const [a, b] = [known.slice(same), said.slice(same)];
  if (same === 4) return /^[aeo]$/.test(a) && /^[aeo]s?$/.test(b);
  return same > 4 && /^[aeos]?$/.test(a) && /^(e[mnrs]?|[ao]?s?|n(es?)?|x|les)$/.test(b);
}

/** Read a wish out of plain words, against what this catalogue holds. */
export function readWish(text: string, cat: Catalogue, lex: Lexicon = LEXICON): Wish {
  const wish: Wish = { must: {}, feel: {}, not: [], like: [], unknown: [] };
  const g = lex.grammar ?? GRAMMAR;
  const { minutes, rest } = minutesOf(` ${plain(text)} `, g);
  if (minutes !== undefined) wish.minutes = minutes;
  let s = rest;
  for (const arc of ["rise", "fall", "wave"] as const) {
    const said = new RegExp(`\\b(?:${g[arc]})\\b`, "g");
    if (!said.test(s)) continue;
    wish.arc ??= arc;
    if (arc === "fall")
      Object.assign(
        wish.feel,
        new RegExp(g.sleep).test(s) ? { Serene: 1, Night: 1 } : { Serene: 1 },
      );
    if (arc === "rise" && new RegExp(g.wake).test(s)) wish.feel["Morning"] = 1;
    s = s.replace(said, " ");
  }
  // a small word may stand between: "pas de chant", "without any vocals"
  const unsung = new RegExp(
    `\\b(?:${g.none}) (?:[a-z]{1,3} )?(?:${g.sung})\\b|\\binstrumental\\b`,
    "g",
  );
  if (unsung.test(s)) {
    wish.must.instrumental = ["1"];
    s = s.replace(unsung, " ");
  }

  // everything the catalogue can be asked for, by its own names, and the lexicon's words for it
  const facets: [keyof Selection, readonly string[]][] = [
    ["instrument", instrumentsOf(cat)],
    ["genre", cat.genres],
    ["region", cat.regions],
    ["era", cat.eras.filter((e) => !["Classical", "Romantic", "Modern"].includes(e))], // also genre or feeling words
  ];
  const known = new Map<string, () => void>();
  const refuse = new Map<string, () => void>();
  const must = (key: keyof Selection, value: string) => () => {
    const cur = wish.must[key] ?? [];
    if (!cur.includes(value)) wish.must[key] = [...cur, value];
  };
  const no = (value: string) => () => {
    if (!wish.not.includes(value)) wish.not.push(value);
  };
  // a name as the words of a sentence have it: "Drum & Bass" is "drum bass" there
  const named = (v: string) => wordsIn(plain(v)).join(" ");
  for (const [key, values] of facets)
    for (const v of values)
      for (const w of [v, ...Object.keys(lex.must).filter((x) => lex.must[x] === v)].map(named)) {
        // "piano" is an instrument before it is a genre, so "classical piano" asks for both
        if (known.has(w)) continue;
        known.set(w, must(key, v));
        refuse.set(w, no(v));
      }
  for (const [w, f] of Object.entries({
    ...lex.feel,
    ...Object.fromEntries([...(cat.vibes ?? []), ...cat.moods].map((v) => [plain(v), { [v]: 1 }])),
  })) {
    if (known.has(w)) continue;
    known.set(w, () => {
      for (const [v, n] of Object.entries(f)) wish.feel[v] = Math.max(wish.feel[v] ?? 0, n);
    });
    const main = Object.entries(f).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (main) refuse.set(w, no(main));
  }
  // names: every word of a composer's or player's name of four letters or more
  const names = new Map<string, string>();
  for (const t of cat.tracks)
    for (const who of [t.composer, t.performer ?? ""])
      for (const w of plain(who).split(/[^a-z]+/))
        if (w.length > 3 && !known.has(w) && !lex.skip.includes(w)) names.set(w, w);

  const words = wordsIn(s);
  const only = (said: string) => new RegExp(`^(?:${said})$`);
  const refuses = only(g.no);
  const turns = only(g.but);
  const goesOn = only(g.or);
  let negated = false;
  let carried = false; // "no piano or strings": the refusal carries over an "or", not over a new thought
  for (let i = 0; i < words.length; i++) {
    const w = words[i] as string;
    if (refuses.test(w)) {
      negated = true;
      carried = false;
      continue;
    }
    if (turns.test(w)) {
      negated = carried = false;
      continue;
    }
    if (goesOn.test(w) && carried) {
      negated = true;
      continue;
    }
    let hit = "";
    for (const n of [3, 2, 1]) {
      const phrase = words.slice(i, i + n).join(" ");
      const forms = [phrase, phrase.replace(/s$/, "")];
      const found = forms.find((p) => known.has(p));
      if (found && words.length >= i + n) {
        hit = found;
        i += n - 1;
        break;
      }
    }
    if (!hit && !names.has(w) && !lex.skip.includes(w) && lex.energy[w] === undefined)
      hit = [...known.keys()].find((k) => sameWord(k, w)) ?? "";
    if (hit) {
      if (negated) refuse.get(hit)?.();
      else {
        known.get(hit)?.();
        const e = lex.energy[hit];
        if (e !== undefined) wish.energy = wish.energy === undefined ? e : (wish.energy + e) / 2;
      }
      carried = negated;
      negated = false;
    } else if (lex.energy[w] !== undefined && !negated) {
      const e = lex.energy[w] as number;
      wish.energy = wish.energy === undefined ? e : (wish.energy + e) / 2;
    } else if (names.has(w) && !negated) wish.like.push(w);
    else if (!lex.skip.includes(w) && !/^\d+$/.test(w)) wish.unknown.push(w);
  }
  return wish;
}

/** Did the words say anything it can act on? */
export function isEmptyWish(w: Wish): boolean {
  return (
    !Object.keys(w.feel).length &&
    !w.not.length &&
    !w.like.length &&
    w.energy === undefined &&
    !Object.values(w.must).some((v) => v?.length)
  );
}

function values(t: Track): string[] {
  return [
    t.mood,
    ...(t.vibes ?? []),
    ...t.genres,
    ...(t.region ? [t.region] : []),
    t.era,
    ...(t.instruments ?? []),
  ];
}

/** How well a piece answers the feeling of a wish, 0–1. The musts are not looked at. */
export function wishScore(w: Wish, t: Track): number {
  const has = new Set(values(t));
  if (w.not.some((v) => has.has(v))) return 0;
  const feel = Object.entries(w.feel);
  const total = feel.reduce((s, [, n]) => s + n, 0);
  const felt = total ? feel.reduce((s, [v, n]) => s + (has.has(v) ? n : 0), 0) / total : 0.5;
  const energy = w.energy === undefined ? 0.5 : 1 - Math.abs(energyOf(t) - w.energy);
  return total ? 0.8 * felt + 0.2 * energy : energy;
}

/**
 * The pieces that answer a wish, best first. What must be so is kept as long as
 * anything is left; `relaxed` names the demands that had to be dropped, so an
 * app can say so instead of pretending.
 */
export function answerWish(cat: Catalogue, w: Wish): { tracks: Track[]; relaxed: string[] } {
  const relaxed: string[] = [];
  let must: Selection = { ...w.must };
  const refused = (t: Track) => values(t).some((v) => w.not.includes(v));
  const find = () => selectTracks(cat, must).filter((t) => !refused(t));
  let pool = find();
  for (const key of ["era", "region", "genre", "instrument", "instrumental"] as const) {
    if (pool.length) break;
    if (!must[key]) continue;
    relaxed.push(...(must[key] ?? []));
    const { [key]: _gone, ...rest } = must;
    void _gone;
    must = rest;
    pool = find();
  }
  if (w.like.length) {
    const named = pool.filter((t) => {
      const who = plain(`${t.composer} ${t.performer ?? ""}`).split(/[^a-z]+/);
      return w.like.some((n) => who.includes(n));
    });
    if (named.length) pool = named;
  }
  const scored = pool.map((t, i) => ({ t, i, s: wishScore(w, t) }));
  const best = Math.max(0, ...scored.map((x) => x.s));
  return {
    tracks: scored
      .filter((x) => x.s >= best * 0.6)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.t),
    relaxed,
  };
}
