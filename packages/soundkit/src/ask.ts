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
import { LOCKS } from "./fit.js";
import { folded as plain } from "./letters.js";
import { meansIn, type Means } from "./moments.js";
import { asCalledHere, isKindOfPiece, isWork, nameWord, piecesNamed } from "./names.js";
import { RESTFUL, restOf } from "./rest.js";
import { energyOf, soundDistance } from "./sound.js";

export type Arc = "steady" | "rise" | "fall" | "wave";

export type Wish = {
  /** Must be so: instruments, genres, regions, eras, "no singing". */
  must: Selection;
  /** Should feel so, with weights: vibes and moods. */
  feel: Record<string, number>;
  /** What would spoil it, with weights: said by nobody, but nobody wants a lament at a wedding. */
  less?: Record<string, number>;
  /** Genres, instruments, regions and eras that would do, with weights: the best one a piece has counts. */
  kinds?: Record<string, number>;
  /** 0 (still) to 1 (stirring), when the words say. */
  energy?: number;
  /** With a beat one can move to, or without one; undefined when nothing was said about it. */
  beat?: boolean;
  /** How fast, in beats a minute. */
  bpm?: number;
  /** Better without singing: for what needs the words in one's own head. */
  unsung?: true;
  /** Values the words refuse ("not dark", "without piano"). */
  not: string[];
  /** Names the words mention: a composer, a player. */
  like: string[];
  /** The pieces that are meant by their title, by id. */
  titles?: string[];
  /** "Like Satie": also what sounds like it, not only what is by them. */
  akin?: true;
  /** Kinds of music and people the words name and this catalogue does not have. What comes nearest is in `kinds` and `feel`. */
  absent?: string[];
  /** One of `STYLES`: the manner that comes nearest to what is named, for music that is made anew (`styleFor`). */
  manner?: string;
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
  /** What people say who do not say how it sounds: an occasion, a place, the weather, a kind of music, somebody's name. */
  means?: Record<string, Means>;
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
  /** "Like": what comes next is an example. */
  akin?: string;
  /** How long one piece should be. */
  length?: LengthWords;
};
/** "A short piece", "something long", "nothing longer than three minutes". */
export type LengthWords = {
  piece: string;
  some: string;
  short: string;
  long: string;
  /** What may stand before them: "very". */
  very: string;
  /** What makes the long ones short: "not too". */
  not: string;
  under: string;
  over: string;
  /** What can be long itself, where that word comes before it: a drive, a night. */
  other?: string;
};

/** "a 1, two 2, forty-five 45": the numbers of a language, as they are said. */
export const counted = (row: string): Record<string, number> =>
  Object.fromEntries(
    row
      .split(", ")
      .map((x) => [x.slice(0, x.lastIndexOf(" ")), Number(x.slice(x.lastIndexOf(" ")))]),
  );

export const GRAMMAR: Grammar = {
  no: "no|not|without|nothing|never|except|avoid|less|don't|doesn't|didn't|won't|isn't",
  none: "no|without|not",
  sung: "singing|singers?|vocals?|voices?|words|lyrics",
  but: "but",
  or: "or|nor",
  hours: "hours?|hrs?|h",
  minutes: "minutes?|mins?",
  times: [
    ["(?:a )?quarter of an hour", 15],
    ["(?:a )?half (?:an? )?hour", 30],
    ["three quarters of an hour", 45],
    ["(?:an|one) hour and a half", 90],
  ],
  numbers: counted(
    "a 1, an 1, one 1, two 2, three 3, four 4, five 5, six 6, seven 7, eight 8, nine 9, ten 10, fifteen 15, " +
      "twenty 20, thirty 30, forty 40, forty-five 45, sixty 60, ninety 90",
  ),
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
  // "I would like some Satie" asks for Satie
  akin: "(?<!\\b(?:would|i|we|you|'d) )like(?! to)|similar to|(?:in the )?style of|reminds? me of|along the lines of",
  length: {
    piece:
      "pieces?|songs?|tracks?|tunes?|ones?|recordings?|music|melod(?:y|ies)|waltz(?:es)?|nocturnes?|preludes?|sonatas?|dances?|lullab(?:y|ies)",
    some: "something|anything",
    short: "short(?:er|est)?|brief(?:er)?",
    long: "long(?:er|est)?|lengthy",
    very: "very|really|quite|pretty|rather|nice and|a bit|a little|much|even",
    not: "(?:not|nothing|isn't|aren't) (?:too |so |that |very |all that )?",
    under:
      "under|below|less than|shorter than|(?:no|not|nothing) (?:longer|more) than|at most|up to|max(?:imum)?",
    over: "over|above|more than|longer than|(?:no|not|nothing) (?:shorter|less) than|at least|min(?:imum)?",
    other:
      "and|for|with|to|of|on|in|at|drive|driving|walks?|day|nights?|trips?|flights?|journey|way|run|week|ride|road|work|train|car|evening|" +
      "morning|summer|winter|distance|time|term|hair|hours?|breaths?|notes?|loops?|echo",
  },
};

/** English. An app adds its own words, or another language, by passing its own. */
export const LEXICON: Lexicon = {
  feel: {
    passionate: { Passionate: 1 },
    passion: { Passionate: 1 },
    intense: { Passionate: 1 },
    ardent: { Passionate: 1 },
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
    ethereal: { Dreamlike: 1, Vast: 0.5 },
    liquid: { Dreamlike: 0.8, Serene: 0.5 },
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
    sacred: { Sacred: 1 },
    spiritual: { Sacred: 1 },
    holy: { Sacred: 1 },
    prayer: { Sacred: 1 },
    vast: { Vast: 1 },
    wide: { Vast: 1 },
    spacious: { Vast: 1 },
    endless: { Vast: 1 },
    immense: { Vast: 1 },
    epic: { Vast: 1, Passionate: 0.5 },
    grand: { Vast: 1 },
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
    night: { Night: 1 },
    evening: { Night: 0.8 },
    midnight: { Night: 1, Deep: 0.6 },
    tonight: { Night: 1 },
    sleep: { Night: 1, Serene: 1 },
    sleepy: { Night: 1, Serene: 1 },
    asleep: { Night: 1, Serene: 1 },
    sleeping: { Night: 1, Serene: 1 },
    morning: { Morning: 1 },
    sunrise: { Morning: 1 },
    dawn: { Morning: 1 },
    deep: { Deep: 1 },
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
    lively: 0.8,
    fast: 0.9,
    energetic: 0.9,
    energy: 0.8,
    awake: 0.7,
    intense: 0.75,
    epic: 0.8,
    happy: 0.55,
    joyful: 0.55,
    cheerful: 0.55,
  },
  must: {
    renaissance: "Renaissance",
    medieval: "Medieval",
    baroque: "Baroque",
    choral: "choir",
    choir: "choir",
    choirs: "choir",
    synth: "synthesizer",
    "drum and bass": "Drum & Bass",
    "drum n bass": "Drum & Bass",
    dnb: "Drum & Bass",
    jungle: "Drum & Bass",
    japan: "East Asia",
    japanese: "East Asia",
    china: "East Asia",
    chinese: "East Asia",
    korea: "East Asia",
    korean: "East Asia",
    asia: "East Asia",
    asian: "East Asia",
    india: "South Asia",
    indian: "South Asia",
    african: "Sub-Saharan Africa",
    africa: "Sub-Saharan Africa",
    russian: "Eastern Europe",
    ukrainian: "Eastern Europe",
    persian: "Middle East",
    iranian: "Middle East",
    iran: "Middle East",
    persia: "Middle East",
    arabic: "Middle East",
    arabian: "Middle East",
    oriental: "Middle East",
    indonesian: "Southeast Asia",
    bali: "Southeast Asia",
  },
  means: meansIn("en"),
  skip: (
    "a an and the of to for with in on at by it is be i i'm im me my we us you your some something anything music piece pieces " +
    "song songs playlist set mix sound sounds sounding tracks track play put make give want would like feel feeling feels mood vibe " +
    "help please maybe slowly " +
    "very really bit little more most kind sort that this but or so just please while when from into through day today now then time " +
    "can could need let lets go going get getting ready am are was as if not too also old good nice great long short start end ending " +
    "pretty wonderful amazing awesome cool best better favourite favorite famous popular new random whatever special surprise " +
    "everything all any one ones who which he she they them his her their there here what how wants perfect right proper real lot lots " +
    "full during after before around about than up down out off over have has had having do does doing did makes making come comes " +
    "can't cannot couldn't i've it's that's there's let's know year years times days week weekend lately still where's late session glass cup only solely purely simply falling " +
    "monday tuesday wednesday thursday friday saturday " +
    "style genre type should must might other another different again listen listening hear show find search looking look ideas idea stuff thing things kinda " +
    "these those yes much its our whom whose where why even yet ever always both each few such own same will shall may done been being " +
    "got made goes take quite way until"
  ).split(" "),
};

/** How long, in minutes, and the sentence without it. */
export function minutesOf(s: string, g: Grammar): { minutes?: number; rest: string } {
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
    minutes: Math.round(m[3] ? n * 60 : n),
    rest: s.replace(new RegExp(time.source, "g"), " "),
  };
}

/**
 * How long one piece should be, by the three lengths there are, and the
 * sentence without it. "A long drive" says nothing about that: the word has to
 * stand beside one for music, or alone.
 */
function lengthIn(s: string, g: Grammar): { length?: string[]; rest: string } {
  const w = g.length;
  if (!w) return { rest: s };
  const number = Object.keys(g.numbers).join("|");
  const time = (than: string) =>
    new RegExp(`(?<![a-z])(?:${than}) (?:(\\d{1,2})[\\s-]*|(${number})[\\s-]+)(?:${g.minutes})\\b`);
  for (const [than, most] of [
    [w.under, true],
    [w.over, false],
  ] as const) {
    const m = time(than).exec(s);
    const n = m && (m[1] ? Number(m[1]) : (g.numbers[m[2] as string] ?? 0));
    // longer than that is how long all of the music should be
    if (!m || !n || n > 10) continue;
    const length = most
      ? n > 6
        ? undefined
        : n > 3
          ? ["short", "medium"]
          : ["short"]
      : n < 3
        ? undefined
        : n < 6
          ? ["medium", "long"]
          : ["long"];
    return { ...(length && { length }), rest: s.replace(m[0], " ") };
  }
  const [very, piece] = [`(?:(?:${w.very}) )*`, `(?:${w.piece})`];
  const beside = (said: string, between: string) =>
    new RegExp(
      `(?<![a-z])(?:(?:${w.some}) ${very}(?:${said})|(?:${said}),? ${between}${piece}|` +
        `${piece} ${between}${very}(?:${said}))(?![a-z])|^\\W*(?:[a-z]{1,4} )?${very}(?:${said})\\W*$`,
    );
  const is = (said: string) => new RegExp(`(?<![a-z])(?:${said})(?![a-z])`, "g");
  // "nicht so lang" is short; "a short, calm piece" may have words between, "a long walk with music" may not
  for (const [length, re, word] of [
    [
      "short",
      new RegExp(`(?<![a-z])(?:${w.not})(?:${w.long})(?![a-z])`),
      is(`(?:${w.not})(?:${w.long})`),
    ],
    ["short", beside(w.short, "(?:[a-z'-]+,? ){0,2}"), is(w.short)],
    // "long ambient tracks"
    [
      "long",
      beside(w.long, w.other ? `(?:(?!(?:${w.other})\\b)[a-z'-]+,? ){0,2}` : ""),
      is(w.long),
    ],
  ] as const) {
    const m = re.exec(s);
    if (m) return { length: [length], rest: s.replace(m[0], m[0].replace(word, " ")) };
  }
  return { rest: s };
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

const BPM =
  /(?:^|[^\d.,])(\d{2,3})\s*(?:bpm|beats? (?:per|a) minute|schlage (?:pro|die) minute|(?:battements|pulsations) par minute|(?:pulsaciones|latidos) por minuto|batidas por minuto)\b/;

/** The words of every part of every title: "Peer Gynt Suite No. 1: Morning Mood" is also "Morning Mood". */
type Titled = { id: string; parts: string[][] };
type Titles = { all: Titled[]; by: Map<string, number[]> };
const titles = new WeakMap<readonly Track[], Titles>();
/** The titles that have any of these words, in the order of the pieces. */
function titlesWith(words: readonly string[], tracks: readonly Track[]): Titled[] {
  let mine = titles.get(tracks);
  if (mine?.all.length !== tracks.length) {
    const all = tracks.map((t) => {
      const parts = t.title.split(/[:;,()“”"]| – /).map((p) => wordsIn(plain(p)));
      return { id: t.id, parts: [wordsIn(plain(t.title)), ...parts].filter((p) => p.length) };
    });
    const by = new Map<string, number[]>();
    all.forEach(({ parts }, i) => {
      for (const w of new Set(parts.flat())) by.set(w, [...(by.get(w) ?? []), i]);
    });
    titles.set(tracks, (mine = { all, by }));
  }
  const { all, by } = mine;
  const some = new Set(words.flatMap((w) => by.get(w) ?? []));
  return [...some].sort((a, b) => a - b).map((i) => all[i] as Titled);
}
/**
 * The pieces whose title was said, all of it or a part that stands by itself,
 * and where in the sentence. `little` are words that do not make a title.
 */
function titleIn(
  words: readonly string[],
  tracks: readonly Track[],
  little: (w: string) => boolean,
  common: (w: string) => boolean,
  pace: (w: string) => boolean,
): { ids: string[]; at: number; length: number } | null {
  let best: { ids: string[]; at: number; length: number } | null = null;
  const lone = words.filter((w) => !little(w)).length === 1;
  // a word that means something is a title only by itself: "winter" is Vivaldi's, "music for winter" is not.
  // One that says how fast has to be all of it: "Sleep" is a piece, the Spanish "lento" is not
  const plainly = (w: string | undefined, all: boolean) =>
    !!w && ((!common(w) && !pace(w)) || (words.length === 1 && (all || !pace(w))));
  for (const { id, parts } of titlesWith(words, tracks)) {
    let mine: { at: number; length: number } | null = null;
    for (const part of parts) {
      const own = part.filter((w) => !little(w)).length;
      if (!own) {
        // "Largo" is a small word in Spanish, but nobody says it alone who does not mean the piece
        if (part.join(" ") === words.join(" ")) mine ??= { at: 0, length: part.length };
        continue;
      }
      for (let at = 0; at < words.length; at++) {
        let length = 0;
        while (
          at + length < words.length &&
          length < part.length &&
          words[at + length] === part[length]
        )
          length++;
        const said = words.slice(at, at + length);
        const real = said.filter((w) => !little(w)).length;
        // all of it; or two words of it that mean nothing else ("cathédrale engloutie").
        // A sonata is no title: there are more of them
        const whole =
          length === part.length &&
          (real > 1 ||
            (lone &&
              !said.every((w) => little(w) || isWork(nameWord(w))) &&
              plainly(
                said.find((w) => !little(w)),
                part === parts[0],
              )));
        const enough = real > 1 && said.some((w) => !little(w) && !common(w));
        if ((whole || enough) && length > (mine?.length ?? 0)) mine = { at, length };
      }
      // "the swan" is The Swan, and so is "swan"
      if (!mine && lone && own === 1 && part.length === 2) {
        const at = words.findIndex((w) => !little(w));
        if (words[at] === part.find((w) => !little(w)) && plainly(words[at], true))
          mine = { at, length: 1 };
      }
    }
    if (!mine) continue;
    if (!best || mine.length > best.length) best = { ids: [id], ...mine };
    else if (mine.length === best.length && mine.at === best.at) best.ids.push(id);
  }
  return best;
}

/** What each word of a lexicon does to a wish, said and refused, and whose names are known. */
type Table = {
  /** Of so many pieces it was made. */
  of: number;
  known: Map<string, (w: Wish) => void>;
  refuse: Map<string, (w: Wish) => void>;
  names: ReadonlySet<string>;
  skip: ReadonlySet<string>;
  refuses: RegExp;
  turns: RegExp;
  goesOn: RegExp;
};
const stir = (w: Wish, e: number | undefined) => {
  if (e !== undefined) w.energy = w.energy === undefined ? e : (w.energy + e) / 2;
};
/** Everything a catalogue can be asked for, by its own names, and the lexicon's words for it. */
function tableFor(cat: Catalogue, lex: Lexicon): Table {
  const facets: [keyof Selection, readonly string[]][] = [
    ["instrument", instrumentsOf(cat)],
    ["genre", cat.genres],
    ["region", cat.regions],
    ["era", cat.eras.filter((e) => !["Classical", "Romantic", "Modern"].includes(e))], // also genre or feeling words
  ];
  const known: Table["known"] = new Map();
  const refuse: Table["refuse"] = new Map();
  const must = (key: keyof Selection, value: string) => (w: Wish) => {
    const cur = w.must[key] ?? [];
    if (!cur.includes(value)) w.must[key] = [...cur, value];
  };
  const no = (value: string) => (w: Wish) => {
    if (!w.not.includes(value)) w.not.push(value);
  };
  const most = (of: Record<string, number>, more: Record<string, number> = {}) => {
    for (const [v, n] of Object.entries(more)) of[v] = Math.max(of[v] ?? 0, n);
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
  const feels = (word: string, f: Record<string, number>) => {
    if (known.has(word)) return;
    known.set(word, (w) => most(w.feel, f));
    const main = Object.entries(f).sort((a, b) => b[1] - a[1])[0]?.[0];
    if (main) refuse.set(word, no(main));
  };
  for (const [w, f] of Object.entries(lex.feel)) feels(w, f);
  // names: every word of a composer's or player's name of four letters or more
  const people = new Set<string>();
  for (const t of cat.tracks)
    for (const who of [t.composer, t.performer ?? ""])
      for (const w of plain(who).split(/[^a-z]+/)) if (w.length > 3) people.add(w);
  for (const [word, m] of Object.entries(lex.means ?? {})) {
    const by = m.by?.filter((n) => people.has(n));
    if (known.has(word) || (by && !by.length)) continue;
    known.set(word, (w) => {
      if (by) w.like.push(...by);
      most(w.feel, m.feel);
      if (m.less) most((w.less ??= {}), m.less);
      if (m.kinds) most((w.kinds ??= {}), m.kinds);
      stir(w, m.energy);
      if (m.beat !== undefined) w.beat ??= m.beat;
      if (m.unsung) w.unsung = true;
      if (m.name && !w.absent?.includes(m.name)) (w.absent ??= []).push(m.name);
      if (m.manner) w.manner ??= m.manner;
    });
    refuse.set(word, (w) => {
      if (m.name) return; // it is not here anyway
      const kinds = Object.entries(m.kinds ?? {}).filter(([, n]) => n === 1);
      const main = Object.entries(m.feel ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (kinds.length && !m.feel) for (const [v] of kinds) no(v)(w);
      else if (m.beat) w.beat = false;
      else if (main) no(main)(w);
    });
  }
  for (const v of [...(cat.vibes ?? []), ...cat.moods]) feels(plain(v), { [v]: 1 });
  const g = lex.grammar ?? GRAMMAR;
  const only = (said: string) => new RegExp(`^(?:${said})$`);
  return {
    of: cat.tracks.length,
    known,
    refuse,
    names: new Set([...people].filter((w) => !known.has(w) && !lex.skip.includes(w))),
    skip: new Set(lex.skip),
    refuses: only(g.no),
    turns: only(g.but),
    goesOn: only(g.or),
  };
}
const tables = new WeakMap<Catalogue, WeakMap<Lexicon, Table>>();
/** The same, made once for each: a sentence is read many times over. */
function tableOf(cat: Catalogue, lex: Lexicon): Table {
  let mine = tables.get(cat);
  if (!mine) tables.set(cat, (mine = new WeakMap()));
  let table = mine.get(lex);
  if (table?.of !== cat.tracks.length) mine.set(lex, (table = tableFor(cat, lex)));
  return table;
}

/**
 * Read a wish out of plain words, against what this catalogue holds. What it
 * does not hold is read as what comes nearest, and named in `absent`.
 */
export function readWish(text: string, cat: Catalogue, lex: Lexicon = LEXICON): Wish {
  const wish: Wish = { must: {}, feel: {}, not: [], like: [], unknown: [] };
  const g = lex.grammar ?? GRAMMAR;
  let s = asCalledHere(` ${plain(text)} `);
  // "Ambient-Tracks"
  if (g.length)
    s = s.replace(new RegExp(`(?<=[a-z])-(?=(?:${g.length.piece})(?![a-z]))`, "g"), " ");
  const tempo = BPM.exec(s);
  if (tempo) {
    wish.bpm = Math.min(240, Math.max(40, Number(tempo[1])));
    wish.beat = true;
    s = s.replace(BPM, " ");
  }
  const long = lengthIn(s, g);
  if (long.length) wish.must.length = long.length;
  const { minutes, rest } = minutesOf(long.rest, g);
  if (minutes !== undefined) wish.minutes = Math.min(600, Math.max(5, minutes));
  s = rest;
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
    // "waves" are the sea as well, and "eine Reise" is one
    s = s.replace(said, (w) => (arc === "wave" && lex.means?.[w] ? w : " "));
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

  const { known, refuse, names, skip, refuses, turns, goesOn } = tableOf(cat, lex);
  // "Beethoven's" is Beethoven
  let words = wordsIn(s).map((w) => w.replace(/'s$/, ""));
  const littles = new Map<string, boolean>();
  const little = (w: string) => {
    let is = littles.get(w);
    if (is === undefined) littles.set(w, (is = skip.has(w) || turns.test(w) || goesOn.test(w)));
    return is;
  };
  const title = titleIn(
    words,
    cat.tracks,
    little,
    (w) => known.has(w) || isWork(nameWord(w)),
    (w) => lex.energy[w] !== undefined,
  );
  if (title) {
    wish.titles = title.ids;
    // one word means what it means as well: "sleep" is a piece, and what it is for
    const alone = words.slice(title.at, title.at + title.length).filter((w) => !little(w));
    if (alone.length > 1 || !known.has(alone[0] as string))
      words = [...words.slice(0, title.at), ...words.slice(title.at + title.length)];
  }
  const numbers: string[] = [];
  let negated = false;
  let carried = false; // "no piano or strings": the refusal carries over an "or", not over a new thought
  for (let i = 0; i < words.length; i++) {
    const w = words[i] as string;
    // several words that mean one thing, a refusal among them: "I cannot sleep"
    const several = [4, 3, 2].find(
      (n) => words.length >= i + n && known.has(words.slice(i, i + n).join(" ")),
    );
    if (!several && refuses.test(w)) {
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
    for (const n of [4, 3, 2, 1]) {
      const phrase = words.slice(i, i + n).join(" ");
      const forms = [phrase, phrase.replace(/s$/, "")];
      const found = forms.find((p) => known.has(p));
      if (found && words.length >= i + n) {
        hit = found;
        i += n - 1;
        break;
      }
    }
    if (!hit && !names.has(w) && !skip.has(w) && lex.energy[w] === undefined)
      hit = [...known.keys()].find((k) => sameWord(k, w)) ?? "";
    if (hit) {
      if (negated) refuse.get(hit)?.(wish);
      else {
        known.get(hit)?.(wish);
        stir(wish, lex.energy[hit]);
      }
      carried = negated;
      negated = false;
    } else if (lex.energy[w] !== undefined && !negated) stir(wish, lex.energy[w]);
    else if (names.has(w) && !negated) wish.like.push(w);
    else if (/^\d+$/.test(nameWord(w)))
      numbers.push(w); // "the fifth" says something only next to a name
    else if (!skip.has(w)) wish.unknown.push(w);
  }

  // what nothing else knows may be a name all the same: "Beethoven's fifth", "a sonata", "Mondscheinsonate".
  // One such word next to others that do mean something is none ("a calm soul"), unless it is all of a title
  // or a kind of piece ("a slow waltz")
  if (!wish.titles && (wish.unknown.length || (wish.like.length && numbers.length))) {
    const said = [...wish.like, ...wish.unknown, ...numbers].map(nameWord);
    const { found, all, has } = piecesNamed(said, cat.tracks, true);
    const best = found[0];
    const is = (w: string) => !!best && has(best.t, nameWord(w));
    const called = wish.unknown.filter((x) => x.length > 2 && is(x));
    const byThem = wish.like.some(is);
    const whole = () =>
      wordsIn(plain((best as { t: Track }).t.title)).every((w) => little(w) || said.includes(w));
    if (
      best &&
      best.score >= 0.55 * all &&
      (called.length > 1 ||
        (called.length === 1 &&
          (byThem ||
            isEmptyWish(wish) ||
            isKindOfPiece(nameWord(called[0] as string)) ||
            whole())) ||
        (byThem && numbers.some(is)))
    ) {
      wish.titles = found.filter((x) => x.score >= 0.85 * best.score).map((x) => x.t.id);
      wish.unknown = wish.unknown.filter((w) => !is(w));
    }
  }
  if ((wish.titles || wish.like.length) && g.akin && new RegExp(`\\b(?:${g.akin})\\b`).test(s))
    wish.akin = true;
  return wish;
}

/** Is it for falling asleep? "Something to sleep to", "a lullaby", "I cannot sleep": still, and for the night. */
export const isForSleep = (w: Wish): boolean =>
  !w.beat &&
  (w.feel["Serene"] ?? 0) >= 1 &&
  ((w.energy ?? 1) <= 0.05 || (w.arc === "fall" && (w.feel["Night"] ?? 0) >= 1));

/** Did the words say anything it can act on? */
export function isEmptyWish(w: Wish): boolean {
  return (
    !Object.keys(w.feel).length &&
    !Object.keys(w.kinds ?? {}).length &&
    !w.not.length &&
    !w.like.length &&
    !w.titles?.length &&
    w.energy === undefined &&
    w.beat === undefined &&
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
    `${t.era} era`, // "Classical" is a kind of music as well as a time
    ...(t.instruments ?? []),
  ];
}

/** A beat one can move to: steady, and struck. A held chord that swells in time has none. */
export const hasBeat = (t: Track) =>
  (t.sound?.steady ?? 0) >= LOCKS && (t.sound?.punch ?? 1) >= 0.4;
/** 0–1: how near a piece is to a tempo; twice as fast and half as fast are felt as the same. */
function pace(t: Track, bpm: number): number {
  if (!t.sound?.bpm || !hasBeat(t)) return 0;
  const own = t.sound.bpm;
  const off = Math.min(...[0.5, 1, 2].map((k) => Math.abs(Math.log2((own * k) / bpm))));
  return Math.max(0, 1 - off / 0.25);
}

/** How well a piece answers the feeling of a wish, 0–1. The musts are not looked at. */
export function wishScore(w: Wish, t: Track): number {
  const has = new Set(values(t));
  if (w.not.some((v) => has.has(v))) return 0;
  const feel = Object.entries(w.feel);
  const total = feel.reduce((s, [, n]) => s + n, 0);
  const felt = feel.reduce((s, [v, n]) => s + (has.has(v) ? n : 0), 0) / (total || 1);
  const kinds = Object.entries(w.kinds ?? {});
  const kind = Math.max(0, ...kinds.map(([v, n]) => (has.has(v) ? n : 0)));
  const spoilt = Object.entries(w.less ?? {}).reduce((s, [v, n]) => s + (has.has(v) ? n : 0), 0);
  const energy = w.energy === undefined ? 0.5 : 1 - Math.abs(energyOf(t) - w.energy);
  // for sleeping or running it matters more how much happens than for a dinner
  const pull = 0.2 + 0.4 * Math.abs((w.energy ?? 0.5) - 0.5);
  const told = Math.max(
    0,
    (total && kinds.length ? (felt + kind) / 2 : total ? felt : kind) - 0.4 * spoilt,
  );
  let score = total || kinds.length ? (1 - pull) * told + pull * energy : energy;
  // "violin and piano": one of them will do, both are better
  const wanted = Object.entries(w.must).flatMap(([key, v]) =>
    v && v.length > 1 && key !== "length" ? [v] : [],
  );
  for (const all of wanted)
    score = 0.6 * score + (0.4 * all.filter((v) => has.has(v)).length) / all.length;
  // whoever wants to sleep is helped by what does not wake, whatever its label says
  const rest = isForSleep(w) ? restOf(t) : null;
  if (rest !== null) {
    const stirs = ["Passionate", "Dark", "Playful"].filter((v) => has.has(v)).length;
    score = Math.max(0, 0.3 * score + 0.7 * rest - 0.12 * stirs);
  }
  return w.bpm ? 0.4 * score + 0.6 * pace(t, w.bpm) : score;
}

/** 0–1: how close a piece is to the closest of some others, by ear where both are measured. */
export function closeness(t: Track, to: readonly Track[]): number {
  return Math.max(
    0,
    ...to.map((x) => {
      if (x.id === t.id) return 1;
      const far = soundDistance(t, x);
      // two pieces chosen at random are about 0.45 apart, the nearest fifteen within 0.25
      if (far !== null) return 1 - far / 0.4;
      const [a, b] = [new Set(values(t)), new Set(values(x))];
      return [...a].filter((v) => b.has(v)).length / new Set([...a, ...b]).size;
    }),
  );
}

export type Answer = {
  /** The pieces that answer it, the best first. */
  tracks: Track[];
  /** The demands that had to be dropped, by the catalogue's names; "beat" when none has one, or none is without. */
  relaxed: string[];
  /** What comes after them, the nearest first: for a set that is longer than its answers. */
  more: Track[];
};

/**
 * The pieces that answer a wish, best first. What must be so is kept as long as
 * anything is left; `relaxed` names the demands that had to be dropped, so an
 * app can say so instead of pretending.
 */
export function answerWish(cat: Catalogue, w: Wish): Answer {
  const relaxed: string[] = [];
  let must: Selection = { ...w.must };
  let beat = w.beat;
  const refused = (t: Track) => values(t).some((v) => w.not.includes(v));
  const find = () =>
    selectTracks(cat, must).filter(
      (t) => !refused(t) && (beat === undefined || !t.sound || hasBeat(t) === beat),
    );
  let pool = find();
  for (const key of [
    "length",
    "era",
    "region",
    "beat",
    "genre",
    "instrument",
    "instrumental",
  ] as const) {
    if (pool.length) break;
    if (key === "beat") {
      if (beat === undefined) continue;
      relaxed.push("beat");
      beat = undefined;
    } else {
      if (!must[key]) continue;
      relaxed.push(...(must[key] ?? []));
      const { [key]: _gone, ...rest } = must;
      void _gone;
      must = rest;
    }
    pool = find();
  }
  if (w.unsung && !must.instrumental) {
    const quiet = pool.filter((t) => t.vocals !== true);
    if (quiet.length) pool = quiet;
  }
  const all = pool;
  let named: Track[] = [];
  if (w.titles?.length) {
    // a title is meant, whatever else the words say
    const byId = new Map(cat.tracks.map((t) => [t.id, t]));
    named = w.titles.flatMap((id) => byId.get(id) ?? []);
    const by = named.filter((t) => isBy(t, w.like));
    if (by.length) named = by;
  } else if (w.like.length) named = pool.filter((t) => isBy(t, w.like));
  // "like Chopin, but electronic": nothing of theirs is, so what comes nearest to them among what is
  const heart = named.length || !w.like.length ? named : cat.tracks.filter((t) => isBy(t, w.like));
  const best = (tracks: readonly Track[], score: (t: Track) => number) =>
    tracks
      .map((t, i) => ({ t, i, s: score(t) }))
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .filter((x) => x.s > 0);
  if (heart.length) {
    const asked = !isEmptyWish({ ...w, like: [], titles: [], must: {} });
    const near = (t: Track) =>
      asked ? 0.5 * closeness(t, heart) + 0.5 * wishScore(w, t) : closeness(t, heart);
    const own = best(named, (t) => wishScore(w, t));
    const top = own[0]?.s ?? 0;
    const first = w.titles ? own : own.filter((x) => x.s >= top * 0.6);
    const has = new Set(first.map((x) => x.t));
    const others = best(
      all.filter((t) => !has.has(t)),
      near,
    ).map((x) => x.t);
    // "like Satie": what is nearest to it belongs to the answer
    const akin = w.akin || !first.length ? others.splice(0, Math.max(6, 12 - first.length)) : [];
    return { tracks: [...first.map((x) => x.t), ...akin], relaxed, more: others };
  }
  const scored = best(all, (t) => wishScore(w, t));
  // what wakes comes last, unless there is nothing else ("piano to fall asleep to")
  const wakes = (t: Track) => (restOf(t) ?? 1) < RESTFUL;
  const some = isForSleep(w) && scored.some((x) => !wakes(x.t));
  if (some) scored.sort((a, b) => Number(wakes(a.t)) - Number(wakes(b.t)));
  const cut = scored.findIndex((x) => (some && wakes(x.t)) || x.s < (scored[0]?.s ?? 0) * 0.6);
  const at = cut < 0 ? scored.length : cut;
  return {
    tracks: scored.slice(0, at).map((x) => x.t),
    relaxed,
    more: scored.slice(at).map((x) => x.t),
  };
}
/** Whether one of these names, as a wish has them in `like`, is somebody's who wrote or plays it. */
export const isBy = (t: Track, names: readonly string[]) => {
  const who = plain(`${t.composer} ${t.performer ?? ""}`).split(/[^a-z]+/);
  return names.some((n) => who.includes(n));
};
