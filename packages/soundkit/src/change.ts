/**
 * Changing a piece by saying so: "no drums in it, slower, darker, more echo on
 * the piano", "another bass", "drums like jungle", "no hi-hats", "in D minor",
 * "as if it came from under the sea". Word lists, no model: at once, offline,
 * in five languages, and honest about what they did not know.
 */
import type { Drum } from "./beat.js";
import { bendOf, bent } from "./bend.js";
import { parseKey, type Key } from "./keys.js";
import {
  cutBeats,
  hushed,
  repeatBeats,
  transpose,
  type Hit,
  type Knob,
  type Project,
  type Role,
  type StudioTrack,
} from "./project.js";
import type { Track } from "./catalogue.js";
import { readIdea } from "./idea.js";
import { likeWhom, onlyPlayed, OUT_OF } from "./like.js";
import { moveIn } from "./moves.js";
import { plain } from "./names.js";
import { KIT, list, NOISES, PARTS, PLAYED } from "./parts.js";
import { isLent, nextTake } from "./remix.js";
import type { Retake } from "./writing.js";
import { bare, feltIn, langOf, saidIn, type Lang } from "./said.js";
import { STYLES } from "./styles.js";
import { hearTouch, isEmptyTouch, NO, type Touch } from "./touch.js";
import { soundingIn } from "./wheel.js";

/** Words above that say something else in another language: "das hat", "o tom" (the pitch). */
const NOT_KIT: Partial<Record<Lang, string>> = { de: "hat", pt: "tom" };
/** Nor are these a part: "más bajo", "mais alto" (how loud), "bajo el agua", "la pièce d'à côté" (a room). */
const NOT_PART: Partial<Record<Lang, RegExp>> = {
  en: / (?:out of|in) tune(?= )/g,
  fr: / (?:grande |petite )?piece(?= (?:a cote|voisine) )| (?:grande|petite) piece(?= )/g,
  es: / (?:mas|paso) bajo(?= )| alto(?= )| bajo(?= (?:el|la|los|las|un|una|agua|tierra) )/g,
  pt: / mais baixo(?= )| alto(?= )/g,
};
/** Where a drum comes in that was not there: beats of a bar of four, and how loud. */
const PLACED: Record<Exclude<Drum, "tom">, readonly (readonly [number, number])[]> = {
  kick: [0, 1, 2, 3].map((at) => [at, at % 2 ? 0.85 : 0.92] as const),
  snare: [1, 3].map((at) => [at, 0.8] as const),
  clap: [1, 3].map((at) => [at, 0.7] as const),
  hat: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((at) => [at, at % 1 ? 0.5 : 0.34] as const),
  open: [0.5, 1.5, 2.5, 3.5].map((at) => [at, 0.45] as const),
  rim: [0.75, 2.5].map((at) => [at, 0.58] as const),
  ride: [0, 1, 2, 3].map((at) => [at, 0.42] as const),
};
/** Bar after bar; toms run into the next round, once. */
function placed(drum: Drum, loop: number, metre: number): Hit[] {
  if (drum === "tom")
    return [1, 0.75, 0.5, 0.25]
      .filter((b) => b <= loop)
      .map((b, i) => ({ drum, at: loop - b, loud: 0.5 + i * 0.1 }));
  const out: Hit[] = [];
  for (let bar = 0; bar < loop; bar += metre)
    for (const [at, loud] of PLACED[drum])
      if (at < metre && bar + at < loop) out.push({ drum, at: bar + at, loud });
  return out;
}

const LESS = list(
  "less, quieter, softer, lower, weniger, leiser, sanfter, moins, menos, turn down, down, plus doucement, plus doux, plus douce, moins fort, moins forte, " +
    "mas bajo, mas baja, mas suave, menos fuerte, mais baixo, mais baixa, mais suave, menos forte",
);
const MORE = list(
  "more, louder, stronger, bigger, harder, up, mehr, lauter, plus, mas, mais, turn up, plus fort, plus forte, " +
    "mas fuerte, mas alto, mas alta, mais forte, mais alto, mais alta",
);
/** "Too much bass" is less of it, "too slow" faster; "not enough" is more. */
const TOO =
  / (?:too(?= \p{L})|trop|demasiad[oa]|demais|zu(?= (?:viel|viele|laut|schnell|langsam|dunkel|hell|dreckig|trocken|tief|hoch|lang|kurz) )) /u;
const FEW = list(
  "not enough, zu wenig, pas assez, trop peu, too little, muy poco, muito pouco, pouco",
);
const NONE = list(
  "no, without, remove, kill, drop the, take out, mute, delete, ohne, kein, keine, sans, sin, sem",
);
const ONLY = list(
  "only, just, solo, nur, allein, seulement, uniquement, rien que, seul, seule, solamente, unicamente, apenas, somente, so o, so a, so os, so as",
);
const BACK = list(
  "add, bring back, unmute, with, put back, mit, avec, con, com, ajoute, fuge, anade, agrega, adiciona, adicione",
);
/** All of its parts, and the words that bring them back. */
const ALL = list(
  "everything, all, all parts, all of it, the rest, alles, alle, den rest, tout, tous, toutes, le reste, todo, todos, todas, el resto, tudo, o resto",
);
const RETURN =
  / (?:back|again|unmute|wieder|zuruck|remets|remettre|de nouveau|vuelve|devuelve|de vuelta|de nuevo|otra vez|de volta|volta|de novo|outra vez) | (?:in|on|rein|an) $/;
/** "Drop the beat" lets it in. Any other thing that is dropped is gone. */
const DROPPED = / drop (?:the |a |that |some |me (?:the|a) )?(?:beat|bass) /;
/** What a word does to a knob: the name of it, which knob, how far. */
const TURNS: readonly (readonly [string, Knob, number, readonly string[]])[] = [
  [
    "darker",
    "tone",
    -0.22,
    list(
      "darker, dark, duller, warmer, dunkler, dunkel, sombre, oscuro, oscura, escuro, escura, plus sombre, plus chaud, plus chaude, plus chaleureux, plus chaleureuse, " +
        "mas oscuro, mas oscura, mas calido, mas calida, mais escuro, mais escura, mais quente, sombrio, sombria",
    ),
  ],
  [
    "brighter",
    "tone",
    0.2,
    list(
      "brighter, bright, clearer, heller, plus clair, plus claire, plus brillant, plus brillante, mas claro, mas clara, mas brillante, mais claro, mais clara, mais brilhante",
    ),
  ],
  [
    "dirtier",
    "drive",
    0.25,
    list(
      "dirtier, dirty, crunchy, gritty, rougher, schmutziger, schmutzig, dreckiger, dreckig, plus sale, sale, mas sucio, mas sucia, sucio, sucia, mais sujo, mais suja, sujo, suja",
    ),
  ],
  // who says "distort it" wants to hear it
  [
    "dirtier",
    "drive",
    0.45,
    list(
      "distorted, distort, distortion, overdriven, verzerrt, verzerrter, verzerr, verzerre, verzerren, verzerrung, " +
        "distorsion, distordu, distordue, sature, saturee, saturer, saturation, " +
        "distorsionado, distorsionada, distorsiona, distorsionar, saturado, saturada, distorcido, distorcida, distorce, distorca, distorcer, distorcao",
    ),
  ],
  ["cleaner", "drive", -0.3, list("cleaner, clean, sauberer, plus propre, mas limpio, mais limpo")],
  ["echo", "echo", 0.28, list("echo, echoes, delay, eco")],
  [
    "space",
    "space",
    0.28,
    list(
      "space, reverb, spacious, wider, raum, hall, nachhall, espace, reverbe, reverberation, espacio, reverberacion, espaco, reverberacao",
    ),
  ],
  ["dry", "space", -0.35, list("dry, drier, closer, intimate, trocken, seco")],
  ["wobble", "wow", 0.3, list("wobble, wobbly, seasick, detuned, leiern, ondulant")],
  ["crushed", "crush", 0.3, list("crushed, bitcrushed")],
  ["pumping", "duck", 0.35, list("pump, pumping, sidechain, breathing, pumpen")],
];
const LOT = list("much, a lot, lots, way, very, viel, beaucoup, mucho, muito");
const LITTLE = list("a little, a bit, slightly, little, etwas, un peu, un poco, um pouco");
const SLOWER = list(
  "slower, slow, slow down, slow it down, lower the tempo, less tempo, langsamer, langsam, weniger tempo, plus lent, lent, plus lentement, mas lento, mas despacio, lento, mais lento, mais devagar",
);
const FASTER = list(
  "faster, fast, quicker, speed up, speed it up, raise the tempo, more tempo, more speed, schneller, schnell, mehr tempo, plus vite, plus rapide, rapide, vite, mas rapido, rapido, mais rapido",
);
const HALF = list(
  "half speed, half the speed, half time, halftime, half tempo, halbes tempo, halbe geschwindigkeit, halb so schnell, deux fois plus lent, deux fois moins vite, mitad de velocidad, la mitad, metade da velocidade, a metade",
);
const DOUBLE = list(
  "double speed, double the speed, double time, double tempo, twice as fast, doppeltes tempo, doppelte geschwindigkeit, doppelt so schnell, deux fois plus vite, doble de rapido, doble velocidad, el doble, dobro da velocidade, o dobro, duas vezes mais rapido",
);
/** "120 bpm", "slow it down to 90", or the number alone. */
const TEMPO = /\b(\d{2,3}) ?(?:bpm|beats)\b|(?:^| (?:to|at|auf|bei|a|para|em)) (\d{2,3}) $/;
/** One to twelve, in the five languages. */
const STEPS_SAID = [
  "one a an ein eine einen un une uno um uma",
  "two zwei deux dos dois duas",
  "three drei trois tres",
  "four vier quatre cuatro quatro",
  "five funf cinq cinco",
  "six sechs seis",
  "seven sieben sept siete sete",
  "eight acht huit ocho oito",
  "nine neun neuf nueve nove",
  "ten zehn dix diez dez",
  "eleven elf onze once",
  "twelve zwolf douze doce doze",
].map((s) => s.split(" "));
const SEMITONES =
  / (\d{1,2}|[a-z]+) (?:semitones?|half ?tones?|half ?steps?|halbtone?n?|demi-?tons?|semitonos?|semitons?) /;
const DOWN =
  / (?:down|lower|deeper|runter|tiefer|nach unten|plus bas|plus grave|vers le bas|abajo|mas bajo|mas grave|para baixo|abaixo|mais baixo|mais grave) /;
const HIGHER = list("pitch up, key up, higher, hoher, plus haut, plus aigu, mas agudo, mais agudo");
const DEEPER = list(
  "pitch down, key down, lower, deeper, tiefer, plus bas, plus grave, mas grave, mais grave",
);
/** On the drums and the bass, unless something else was named. */
const HEAVIER = list(
  "heavier, punchier, punchy, fatter, phat, more punch, more power, more powerful, schwerer, fetter, wuchtiger, druckvoller, mehr druck, plus lourd, plus puissant, plus percutant, plus de punch, mas duro, mas pesado, mas contundente, mas potente, mais pesado, mais potente, mais peso",
);
const SWUNG = list(
  "groovier, groovy, groove, funky, funkier, jazzier, swing, swingier, swung, bounce, bouncy, bouncier, shuffle, grooviger, beschwingter, schwungvoller, plus dansant, mas bailable, mais dancante",
);
const STRAIGHT = list("straighter, straight, gerader, gerade, plus droit, mas recto, mais reto");
const BACKWARDS = list(
  "backwards, backward, reverse, reversed, in reverse, ruckwarts, a l'envers, al reves, ao contrario, de tras para frente",
);
/** One part out, or one more in: the first of these that is there, or is not. */
const SIMPLER = list(
  "simpler, simple, simplify, less busy, minimal, sparser, sparse, emptier, strip it down, strip it back, stripped down, einfacher, schlichter, reduzierter, sparsamer, weniger los, plus simple, plus sobre, plus epure, mas simple, mas sencillo, mais simples, minimalista",
);
const FULLER = list(
  "fuller, busier, richer, denser, more complex, more layers, more going on, voller, dichter, reicher, komplexer, plus riche, plus dense, plus rempli, mas lleno, mas rico, mas denso, mas completo, mais cheio, mais rico, mais denso, mais completo",
);
const [LEAVES, COMES]: [Role[], Role[]] = [
  ["noise", "cloud", "lead", "chords", "bass"],
  ["drums", "bass", "chords", "lead", "cloud", "noise"],
];
/** The beat stops for a while; the beat stops for two bars, and comes back with everything. */
const BREAK = list(
  "break, breakdown, breakdowns, a pause, eine pause, une pause, una pausa, uma pausa",
);
const DROP =
  / (?:a|an|the|one|another|big|bigger|more|ein|einen|noch einen|un|una|um|otro|outro) drop | (?:build up|buildup|build-up|aufbau|montee|subida|virada) /;
const SHORTER = list("shorter, kurzer, plus court, mas corto, mais curto");
const LONGER = list("longer, extend, langer, plus long, mas largo, mais longo");

/** The words that join two wishes. "Mais" is "but" in French and "more" in Portuguese. */
const JOINED: Record<Lang, RegExp> = {
  en: /\b(?:and|but|then|plus)\b|(?=\b(?:with|without)\b)/iu,
  de: /\b(?:und|aber|dann)\b|(?=\b(?:mit|ohne)\b)/iu,
  fr: /\b(?:et|mais|puis|and)\b|(?=\b(?:avec|sans)\b)/iu,
  es: /\b(?:y|pero|e|luego|and)\b|(?=\b(?:con|sin)\b)/iu,
  pt: /\b(?:e|mas|depois|and)\b|(?=\b(?:com|sem)\b)/iu,
};
const HELP = /^(help|hilf|aid|ayud|ajud|me ajud)/;
/** "Keep the piano", "don't touch the drums". */
const KEEP =
  /\b(?:keep|leave|do(?: not|n'?t) (?:change|touch)|behalte?|lass|garde|laisse|mant[eé]n|deja|mant[eé]m|deixa|nicht (?:ändern|andern))\b/u;
const AGAIN = list(
  "again, else, noch, nochmal, noch einmal, encore, otra vez, de nuevo, outra vez, de novo",
);
const BUT = "(?:but|except|besides|außer|bis auf|sauf|excepto|menos|exceto)";
const WHOLE = "(?:everything|all|anything|alles|alle|tout|todo|tudo)";
/** "Mute everything but the piano" is the piano alone; "everything but the piano" is all the others. */
const ALONE = new RegExp(
  `\\b(?:mute|remove|kill|delete|silence|drop|take out|no|entferne?|stumm|coupe|enlève|supprime|quita|elimina|silencia|tira|remova|corta)\\s+${WHOLE}\\s+${BUT}\\b`,
  "giu",
);
const OTHERS = new RegExp(`\\b${WHOLE}\\s+${BUT}\\b`, "giu");
/** "Alles stumm außer dem Klavier". */
const ALONE_NEXT = new RegExp(
  `\\b(?:(?:turn|switch|schalte?|mach|stell)\\s+)?${WHOLE}\\s+(?:off|out|away|muted|weg|raus|aus|stumm)\\s+${BUT}\\b`,
  "giu",
);
/** "Alles außer dem Klavier weg": the word that takes them out comes last. */
const ALONE_LAST = new RegExp(
  `\\b${WHOLE}\\s+${BUT}\\b(?=[^,;.!?\\n]*\\s(?:off|out|away|muted|weg|raus|aus|stumm)\\s*(?:[,;.!?\\n]|$))`,
  "giu",
);
/** "another bass", "different drums": the same music, that part otherwise. */
const OTHER = list(
  "another, other, different, differently, new, change, swap, andere, anderen, anderer, anderes, anders, neue, neuer, neuen, neues, wechsle, " +
    "autre, autres, differente, autrement, nouveau, nouvelle, otro, otra, otros, otras, diferente, distinto, distinta, nuevo, nueva, cambia, " +
    "outro, outra, outros, outras, novo, nova, muda, troca",
);
/** "Something else", "another song": not this one played otherwise. */
const PIECE = list(
  "something, piece, song, track, tune, etwas, was, stuck, lied, titel, chose, morceau, chanson, titre, algo, cosa, cancion, pieza, tema, coisa, musica, peca, faixa",
);

/** The manner a groove belongs to: where a sentence names drums, this is whose they are. */
const homeOf = (groove: string): string | undefined =>
  Object.keys(STYLES).find((s) => STYLES[s]?.grooves[0] === groove) ??
  Object.keys(STYLES).find((s) => STYLES[s]?.grooves.includes(groove));
/** The manner a sentence names, by its own names; "bass" and "ambient" are parts and rooms before they are manners. */
const mannerIn = (w: string): string | undefined => readIdea(w, []).style ?? undefined;
/** As `plain`, and without what French puts before a vowel or behind a verb: "plus d'écho", "sature-le". */
const flat = (s: string) =>
  plain(s)
    .replace(/(^|[ -])(?:qu|[cdjlmnst])'(?=\p{L})/gu, "$1")
    .replace(/-(?=(?:les?|la|lui|moi|[ao]s?)(?: |$))/g, " ");
const has = (s: string, l: readonly string[]) => l.some((w) => s.includes(` ${flat(w)} `));
/** Words with a verb or a knob of their own. "Plus sombre" is two of them and still only "darker", "a concert hall" is a picture. */
const SIMPLE = new Set(
  [...TURNS.flatMap((t) => t[3]), MORE, LESS, SLOWER, FASTER, HIGHER, DEEPER].flat().map(flat),
);

const SOLFEGE: Record<string, string> = {
  do: "C",
  re: "D",
  mi: "E",
  fa: "F",
  sol: "G",
  la: "A",
  si: "B",
};
const A_KEY =
  "([a-h]|do|re|mi|fa|sol|la|si)(is|es|s)?[ -]?(sharp|flat|#|b|diese|bemol|sostenido|sustenido)?[ -]?(major|minor|dur|moll|majeur|mineur|mayor|menor|maior)";
const KEY_SAID = new RegExp(` ${A_KEY} $`);
/** "In Dur", "en mode mineur", "in a major key": only whether it is minor. */
const A_MODE =
  "(?:in|en|em)(?: an?| einer?| une?| una| uma?)?(?: mode| modo| ton| tonart| tonalite| tonalidade?)? (major|minor|dur|moll|majeur|mineur|mayor|menor|maior)(?: key)?";
const keyIn = (s: string) =>
  new RegExp(` ${A_KEY}(?! key)(?= )`).exec(s) ?? new RegExp(` ${A_MODE}(?= )`).exec(s);
/** Whether a sentence, folded, wants a minor key or a major one; undefined where it says neither. */
export function modeSaid(s: string): boolean | undefined {
  const mode = keyIn(s)?.at(-1);
  return mode ? /^(?:minor|moll|mineur|menor)$/.test(mode) : undefined;
}
/** A key with something after it: "in D major slower" are two wishes, "in a major way" is none. */
const KEY_FIRST = new RegExp(
  `(?<=(?:^|\\s)(?:in|en|em|to|nach|auf)\\s+)${A_KEY}(?=\\s+(?!key|way|scale|mode|mood)[^\\s,;.!?])`,
  "gi",
);
/** The words that say so: "c" and "minor". */
export const keyWords = (s: string): string[] => keyIn(s)?.[0].trim().split(/[ -]/) ?? [];
/** "In D minor", "cis-Moll", "en la menor". The German B is the B flat of the others. */
function keySaid(w: string): Key | null {
  const m = KEY_SAID.exec(w);
  if (!m) return null;
  const [, letter = "", bent = "", sign = "", mode = ""] = m;
  const german = mode === "dur" || mode === "moll";
  if (letter === "h" && !german) return null;
  const root = letter === "h" ? "B" : german && letter === "b" ? "Bb" : SOLFEGE[letter];
  const sharp = bent === "is" || /^(sharp|#|diese|sostenido|sustenido)$/.test(sign);
  const flat = bent.endsWith("s") && bent !== "is" ? true : /^(flat|b|bemol)$/.test(sign);
  const minor = /^(minor|moll|mineur|menor)$/.test(mode);
  return parseKey(
    `${root ?? letter.toUpperCase()}${sharp ? "#" : flat ? "b" : ""} ${minor ? "minor" : "major"}`,
  );
}
/** The C of a key's notes: D minor and F major have the same ones. */
const notesOf = (k: Key) => (k.minor ? k.tonic + 3 : k.tonic) % 12;

/** Every word above, so that none of them loses its ending: "einfacher" asks for less, "einfach" says nothing. */
const OURS = new Set(
  [
    ...[...PARTS, ...KIT, ...PLAYED, ...NOISES, ...TURNS].map((x) => x[x.length - 1] as string[]),
    ...[LESS, MORE, FEW, NONE, ONLY, BACK, ALL, LOT, LITTLE, SLOWER, FASTER, HALF, DOUBLE],
    ...[HIGHER, DEEPER, HEAVIER, SWUNG, STRAIGHT, BACKWARDS, SIMPLER, FULLER, BREAK],
    ...[SHORTER, LONGER, AGAIN, OTHER, PIECE],
  ].flatMap((l) => l.flatMap((w) => flat(w).split(" "))),
);

/** One of these words, with its capitals and accents, as it stands in what somebody wrote. */
function asWritten(raw: string, words: readonly string[]): string {
  const said = raw.split(/[^\p{L}\p{N}'’-]+/u).filter(Boolean);
  for (const long of [3, 2, 1])
    for (let i = 0; i + long <= said.length; i++) {
      const x = said.slice(i, i + long).join(" ");
      if (words.includes(flat(x))) return x;
    }
  return words[0] as string;
}

/** One thing that was done, for an app to say in its own words. */
export type Did = {
  /**
   * To its `parts`: "with", "without", "only", "more", "less", "another"
   * (played otherwise) and "like" (as `style` has them). A sound, of parts or
   * of the whole: one of `Sound`, or "picture", something said in the
   * person's own `words` ("under the sea") and what it is made of (`by`).
   * "backwards" and "less backwards" are for recordings only.
   * The whole: "tempo", "slower", "faster" (`bpm`), "key", "higher", "lower"
   * (`key`), "swing" and "less swing", "break" and "drop", "shorter",
   * "longer", "all" (every part is back), "reset", "style", "other" (another
   * version), "else" (another piece). Where a part was called by who plays it
   * ("a guitar", "ohne Streicher"), its `words` are that.
   */
  what: string;
  parts?: (Role | Drum)[];
  words?: string;
  by?: string[];
  style?: string;
  key?: string;
  bpm?: number;
};
/**
 * The names of what can happen to a sound; each but the last two also as "less …", and "no …" where
 * there is none of it left (dirtier, echo, space, wobble, crushed, pumping).
 */
export const SOUND_WORDS = [
  "darker",
  "brighter",
  "dirtier",
  "cleaner",
  "echo",
  "space",
  "dry",
  "wobble",
  "crushed",
  "pumping",
  "louder",
  "quieter",
] as const;
export type Changed = {
  project: Project;
  did: Did[];
  /** The whole of it in another manner. */
  style?: string;
  /** Parts to be played otherwise: `retaken(project, again.roles, again.take, make)`. */
  again?: { roles: Role[]; take: Retake };
  /** Another version of the whole was asked for, or another piece altogether. */
  other?: "version" | "piece";
  /** What it did not know. */
  unknown: string[];
};

type Verb = "only" | "without" | "less" | "more" | "with";

/** What a verb does to some drums of a loop. One that is not there comes in, a clap where the snare is. */
function kitBy(
  hits: readonly Hit[],
  drums: readonly Drum[],
  does: Verb,
  o: { lot: number; loop: number; metre: number },
): Hit[] {
  const ours = (h: Hit) => drums.includes(h.drum);
  if (does === "without") return hits.filter((h) => !ours(h));
  if (does === "only") return hits.filter(ours);
  if (hits.some(ours) || does === "less") {
    const by = does === "less" ? 1 - 0.35 * Math.min(2, o.lot) : 1 + 0.3 * o.lot;
    return hits.map((h) => (ours(h) ? { ...h, loud: Math.min(1, h.loud * by) } : h));
  }
  const drum = drums[0] as Drum;
  const beside = drum === "clap" ? "snare" : drum === "snare" ? "clap" : null;
  const there = hits.filter((h) => h.drum === beside && h.loud > 0.45);
  const put = there.length ? there.map((h) => ({ ...h, drum })) : placed(drum, o.loop, o.metre);
  return [...hits, ...put].sort((a, b) => a.at - b.at);
}

/** What only a record on a deck can do, as a track that is made does it: what wanders is its tape, the treble its tone. It has no middle to turn. */
function asMade<T extends { touch: Touch; unknown: string[] }>(h: T, words: string): T {
  // how loud its drums are is read from the words, as it is for every part
  const { swirl, sway, high, mid, drums, ...touch } = h.touch;
  if (drums) touch.beat ??= true;
  const wander = Math.max(swirl ?? 0, sway ?? 0) * 0.6;
  if (wander) touch.wow = Math.max(touch.wow ?? 0, wander);
  if (high) touch.tone = Math.max(-1, Math.min(1, (touch.tone ?? 0) + 0.4 * high));
  else if (high === 0) touch.tone ??= 0;
  return { ...h, touch, unknown: mid ? [...h.unknown, words.trim()] : h.unknown };
}
/** What a touch does to a sound, by the names of `SOUND_WORDS`. */
function soundOf(t: Touch): string[] {
  const out: string[] = [];
  const add = (what: string, v: number | undefined) => {
    if (v !== undefined) out.push(v > 0 ? what : `${v ? "less" : "no"} ${what}`);
  };
  if (t.tone) out.push(t.tone < 0 ? "darker" : "brighter");
  add("dirtier", t.effects?.drive);
  add("echo", t.effects?.echo);
  add("space", t.effects?.space);
  add("wobble", t.wow);
  add("pumping", t.pump ?? t.pads?.chop);
  add("crushed", t.pads?.stutter);
  if (t.level) out.push(t.level > 0 ? "louder" : "quieter");
  return out;
}
/** And what else it does: to the tempo, the key, the drums, the bass. */
function restOf(t: Touch, p: Project): Did[] {
  const out: Did[] = [];
  if (t.reset) out.push({ what: "reset" });
  if (t.bpm !== undefined) out.push({ what: "tempo", bpm: p.bpm });
  else if (t.rate !== undefined && t.rate !== 1)
    out.push({ what: t.rate < 1 ? "slower" : "faster", bpm: p.bpm });
  if (t.semitones) out.push({ what: t.semitones < 0 ? "lower" : "higher", key: p.key });
  const style = typeof t.beat === "string" ? homeOf(t.beat) : undefined;
  if (style) out.push({ what: "like", parts: ["drums"], style });
  else if (t.beat !== undefined) out.push({ what: t.beat ? "with" : "without", parts: ["drums"] });
  if (t.low)
    out.push({ what: t.low === -1 ? "without" : t.low < 0 ? "less" : "more", parts: ["bass"] });
  else if (t.bass) out.push({ what: "with", parts: ["bass"] });
  return out;
}

/**
 * Each part of the sentence is one wish, done one after the other. `lang` is
 * the page's language; a sentence in another one is understood in that. With
 * the catalogue's `tracks`, "like" anybody in it is a manner as well. `felt` is
 * done where the words themselves do nothing.
 */
export function changeByWords(
  p: Project,
  text: string,
  lang = "en",
  tracks: readonly Track[] = [],
  felt?: Touch,
): Changed {
  const did: Did[] = [];
  const unknown: string[] = [];
  const said = saidIn(langOf(text, lang));
  let now = p;
  let style: string | undefined;
  let again: Changed["again"];
  let other: Changed["other"];
  const retake = (roles: Role[], as?: string) => {
    const takes = roles.map((r) => nextTake(now, r));
    const wide = [...new Set([...(again?.take.wide ?? []), ...takes.flatMap((t) => t.wide ?? [])])];
    const [parts, turns] = [{ ...again?.take.parts }, { ...again?.take.turns }];
    takes.forEach((t, i) => {
      const r = roles[i] as Role;
      Object.assign(parts, t.parts, again?.take.parts, { [r]: as ?? t.parts?.[r] });
      Object.assign(turns, t.turns, again?.take.turns, { [r]: t.turns?.[r] });
    });
    again = {
      roles: [...new Set([...(again?.roles ?? []), ...roles])],
      take: { parts, turns, ...(wide.length ? { wide } : {}) },
    };
  };
  const eachOf = (roles: readonly Role[] | null, by: (t: StudioTrack) => StudioTrack) => {
    now = {
      ...now,
      tracks: now.tracks.map((t) => (!roles || roles.includes(t.role) ? by(t) : t)),
    };
  };
  /** Turn a knob of a part by so much, and what moves it by itself along with it. */
  const turned = (t: StudioTrack, k: Knob, by: number): StudioTrack => {
    const go = (v: number) => Math.min(1, Math.max(k === "tone" ? -1 : 0, v + by));
    const moved = t.moves?.[k];
    return {
      ...t,
      fx: { ...t.fx, [k]: go(t.fx[k]) },
      ...(moved ? { moves: { ...t.moves, [k]: moved.map((m) => ({ ...m, to: go(m.to) })) } } : {}),
    };
  };
  const knob = (roles: Role[] | null, k: Knob, by: number) =>
    eachOf(roles, (t) =>
      !roles &&
      (t.role === "noise" ||
        ((k === "echo" || k === "space" || k === "crush") &&
          (t.role === "bass" || t.role === "drums")))
        ? t
        : turned(t, k, by),
    );
  const bendBy = (x: number, y: number) => {
    const b = bendOf(now);
    now = bent(now, { x: b.x + x, y: b.y + y });
  };
  const faster = (by: number) => {
    now = { ...now, bpm: Math.min(220, Math.max(40, Math.round(now.bpm * by))) };
  };
  /** Parts that are there are heard again; those that are not are written. */
  const comeIn = (roles: Role[]) => {
    eachOf(roles, (t) => ({ ...t, mute: false }));
    const missing = roles.filter((r) => !now.tracks.some((t) => t.role === r));
    if (missing.length) retake(missing);
  };
  /** The same for single drums, in every loop they play. */
  const drummed = (drums: readonly Drum[], does: Verb, lot: number) =>
    eachOf(["drums"], (t) => ({
      ...t,
      mute: does === "without" || does === "less" ? t.mute : false,
      clips: t.clips.map((c) =>
        c.kind === "drums"
          ? { ...c, hits: kitBy(c.hits, drums, does, { lot, loop: c.loop, metre: now.metre }) }
          : c,
      ),
    }));
  /** "Under the sea": on the parts that were named, or as the point that bends the whole. */
  const paint = (t: Touch, roles: Role[]) => {
    const e = t.effects ?? {};
    if (t.reset) {
      const master = STYLES[now.style ?? ""]?.master;
      now = bent({ ...now, ...(master ? { master: { ...master, gain: 1 } } : {}) }, { x: 0, y: 0 });
    }
    /** "Open the filter": what was dark is brighter, what was thin is darker, and what was neither is as it was. */
    const opened = (was: number, parts = {}) => {
      if (t.tone === 0 && was) did.push({ what: was < 0 ? "brighter" : "darker", ...parts });
    };
    if (roles.length) {
      const to = (k: Knob, v: number | undefined) => {
        // below 0 is less of what is there; a tone goes both ways
        const by = (was: number) => (k !== "tone" && (v as number) < 0 ? was : 0);
        if (v !== undefined)
          eachOf(roles, (x) => turned(x, k, by(x.fx[k]) ? v * x.fx[k] : v - x.fx[k]));
      };
      opened(now.tracks.find((x) => roles.includes(x.role))?.fx.tone ?? 0, { parts: roles });
      to("tone", t.tone);
      to("drive", e.drive);
      to("echo", e.echo);
      to("space", e.space);
      to("wow", t.wow);
      to("duck", t.pump ?? t.pads?.chop);
      to("crush", t.pads?.stutter);
      if (t.level)
        eachOf(roles, (x) => ({ ...x, gain: Math.min(2, x.gain * (1 + (t.level as number))) }));
    } else {
      const was = bendOf(now);
      opened(was.x);
      const dream = Math.max(e.space ?? 0, e.echo ?? 0);
      const dirt = e.drive ?? 0;
      // "less echo": the point goes back by so much of the way
      const less = Math.min(0, was.y > 0 ? Math.min(e.space ?? 0, e.echo ?? 0) : (e.drive ?? 0));
      const rest = less ? was.y * (1 + less) : t.effects ? 0 : was.y;
      const y = dirt > dream ? -dirt : dream || rest;
      now = bent(now, { x: t.tone === undefined ? was.x : t.tone * (t.tone > 0 ? 1.3 : 1), y });
      // the point is up or down, not both: the smaller of the two goes on the knobs
      if (dirt && dream >= dirt)
        now = { ...now, master: { ...now.master, drive: Math.max(now.master.drive, dirt) } };
      if (dream && dirt > dream) knob(null, "space", dream * 0.5);
      if (t.wow !== undefined) now = { ...now, master: { ...now.master, wow: t.wow } };
      const pumps = t.pump ?? t.pads?.chop;
      if (pumps) knob(null, "duck", pumps);
      if (t.pads?.stutter) knob(null, "crush", t.pads.stutter * 0.7);
      if (t.level) {
        const gain = Math.min(1.4, Math.max(0.3, now.master.gain * (1 + t.level * 0.6)));
        now = { ...now, master: { ...now.master, gain } };
      }
    }
    if (t.rate !== undefined && t.rate !== 1) {
      faster(t.rate);
      if (t.vinyl) now = transpose(now, Math.round(12 * Math.log2(t.rate)));
    }
    if (t.semitones) now = transpose(now, t.semitones);
    if (t.bpm !== undefined) now = { ...now, bpm: t.bpm };
    if (t.low !== undefined)
      eachOf(["bass"], (x) => ({
        ...x,
        mute: t.low === -1,
        gain: Math.min(2, x.gain * (1 + 0.6 * Math.max(-0.9, t.low as number))),
      }));
    if (t.beat === false) eachOf(["drums"], (x) => ({ ...x, mute: true }));
    else if (typeof t.beat === "string") retake(["drums"], homeOf(t.beat));
    else if (t.beat) comeIn(["drums"]);
    if (t.bass) comeIn(["bass"]);
  };

  /** What a picture has done: its sound in one, in the words it was said in, and beside it the drums, the tempo … */
  const pictureOf = (t: Touch, words: string, roles: Role[]) => {
    const by = soundOf(t);
    const parts = roles.length ? { parts: roles } : {};
    if (by.length) did.push({ what: "picture", words, by, ...parts });
    for (const d of restOf(t, now)) {
      // "the drums under water" names the drums, it does not ask for them
      if (d.what === "with" && d.parts?.every((x) => (roles as string[]).includes(x))) continue;
      // "slower and sadder" is slower once, by both
      const same = did.find((x) => x.what === d.what && !x.parts && !d.parts);
      if (same) Object.assign(same, d);
      else did.push(d);
    }
  };

  /** "Quita", "enlève", "tira": what takes something out in this language, beside the words above. */
  const takesOut = [
    ...NO,
    ...Object.keys(said.touches).filter((x) => said.touches[x] === "no"),
  ].filter((x) => !LESS.includes(plain(x).split(" ")[0] as string) && said.touches[x] !== "yes");
  // "no baixo" is on the bass, in Portuguese
  const none = NONE.filter((x) => said.touches[x] !== "yes");
  /** "A drop", "a big build-up", and what a DJ says: "build it up", "bau es auf". */
  const drops = (w: string) => DROP.test(w) || moveIn(w, said.lang)?.do === "build";
  const verbOf = (w: string): Verb | null => {
    if (KEEP.test(w) || DROPPED.test(w) || drops(w)) return "with";
    if (has(w, FEW)) return "more";
    if (TOO.test(w)) return "less";
    if (has(w, ONLY)) return "only";
    if (
      has(w, none) ||
      has(w, takesOut) ||
      / (off|out|away|weg|raus|aus) $| cut (?:out )?(?:the|all|that|this) /.test(w)
    )
      return "without";
    return has(w, LESS) ? "less" : has(w, MORE) ? "more" : has(w, BACK) ? "with" : null;
  };
  const kitIn = (w: string) => {
    const s = NOT_KIT[said.lang] ? w.replaceAll(` ${NOT_KIT[said.lang]} `, "  ") : w;
    return KIT.filter(([, n]) => has(s, n)).map(([d]) => d);
  };
  const partsIn = (w: string) => {
    const not = NOT_PART[said.lang];
    const s = not ? w.replace(not, "") : w;
    return PARTS.filter(([, n]) => has(s, n)).map(([r]) => r);
  };
  const wishes = bare(text, said.lang, OURS)
    .replace(/\b(drum|rhythm)( and | & |&|n)(bass|sound)\b/giu, "$1n$3")
    .replace(ALONE, " only ")
    .replace(ALONE_NEXT, " only ")
    .replace(ALONE_LAST, " only ")
    .replace(OTHERS, " without ")
    .replace(KEY_FIRST, "$&,")
    .split(/[,;.!?\n]/u)
    .flatMap((x) =>
      x.split(JOINED[said.lang]).reduce<string[]>((l, y) => {
        // "played with a guitar" is no "with a guitar"
        if (l.length && onlyPlayed(l[l.length - 1] as string)) l[l.length - 1] += y;
        else l.push(y);
        return l;
      }, []),
    )
    .map((raw) => ({ raw, w: ` ${flat(raw)} ` }))
    .filter((x) => x.w.trim())
    .flatMap((x): { raw: string; w: string; own: Verb | null; as?: string }[] => {
      const own = verbOf(x.w.replace(OUT_OF, ""));
      // "as if Satie had written it, slower": how all of it is played, and then the rest
      const like =
        own === "without" || own === "less" ? null : likeWhom(` ${plain(x.raw)} `, tracks);
      // "more echo for the guitar", "the bass like Chopin": of a part
      const part =
        !like ||
        partsIn(` ${flat(like.rest)} `).some(isLent) ||
        (partsIn(x.w).length &&
          ((own && own !== "with") || TURNS.some(([, , , n]) => has(x.w, n))));
      if (part) return [{ ...x, own }];
      const w = ` ${flat(like.rest)} `;
      return [
        { ...x, own: null, as: like.style },
        ...(w.trim() ? [{ raw: like.rest, w, own: verbOf(w) }] : []),
      ];
    })
    // "only the kick and the bass" is one wish
    .reduce<{ raw: string; w: string; own: Verb | null; as?: string }[]>((l, x) => {
      const last = l[l.length - 1];
      const more = last?.own === "only" && !x.own && (partsIn(x.w).length || kitIn(x.w).length);
      if (last && more && !TURNS.some(([, , , n]) => has(x.w, n))) {
        last.raw += ` ${x.raw}`;
        last.w = ` ${flat(last.raw)} `;
      } else l.push({ ...x });
      return l;
    }, []);
  const wantsAny = said.offers.filter((x) => !HELP.test(plain(x)));
  /** What the wish before did with its parts: "add a melody and strings" adds both. */
  let verb: Verb | null = null;
  /** Parts that were named before what is to be done with them: "drums and bass off". */
  let held: { roles: Role[]; kit: (readonly Drum[])[] } = { roles: [], kit: [] };
  /** The drums went out in this sentence: "no drums, but keep the hats" is the hats alone. */
  let hush = false;
  for (const [at, { raw, w, own, as }] of wishes.entries()) {
    const before = did.length;
    const untouched = now;
    if (as) {
      style = as;
      did.push({ what: "style", style });
      continue;
    }
    const heard = asMade(hearTouch(raw, said.touches), raw);
    const refused = own === "without";
    /** What was not understood here, but for the words that were understood as something else. */
    const missed = (but: readonly string[] = []) => {
      const known = ` ${[...[PARTS, KIT, PLAYED].flatMap((l) => l.flatMap((x) => x[x.length - 1] as string[])), ...but].map(flat).join(" ")} `;
      unknown.push(...heard.unknown.filter((x) => !known.includes(` ${flat(x)} `)));
    };
    const adding = !own || own === "with";
    const turning = TURNS.some(([, , , n]) => has(w, n));
    const { beat, ...picture } = heard.touch;
    delete picture.bass;
    delete picture.low;
    const manner = mannerIn(w);
    const called = partsIn(w);
    /** Parts that were called by who plays them, and the word for that as it was written. */
    const players = new Map<Role, string>();
    // "strings" are the part they play, or are to play; where they are not one, they are in the recording
    for (const [r, by, n] of PLAYED) {
      if (!has(w, n)) continue;
      const play = STYLES[by]?.[r as "lead"]?.play;
      const there = now.tracks.find((t) => t.instrument === play);
      if (there) {
        called.push(there.role);
        players.set(there.role, asWritten(raw, n));
      } else if (adding && !has(w, OTHER)) {
        retake([r], by);
        did.push({ what: "with", parts: [r], words: asWritten(raw, n) });
      } else if (!called.length) called.push("original");
    }
    if (did.length > before) {
      verb = "with";
      continue;
    }
    // one drum has no knobs of its own: "more echo on the snare" is on the drums
    let kit = called.includes("drums") ? [] : kitIn(w);
    if (kit.length && (turning || manner || has(w, OTHER) || (!own && !isEmptyTouch(picture)))) {
      called.push("drums");
      kit = [];
    }
    const asked = [...new Set([...held.roles, ...called])];
    kit = [...held.kit, ...kit];
    held = { roles: [], kit: [] };
    const roles = asked.filter((r) => now.tracks.some((t) => t.role === r));
    // "bring everything back"
    if (
      !asked.length &&
      !kit.length &&
      !refused &&
      has(w, ALL) &&
      (own === "with" || RETURN.test(w))
    ) {
      eachOf(null, (t) => ({ ...t, mute: false, solo: false }));
      if (heard.touch.reset) paint(heard.touch, []);
      did.push({ what: heard.touch.reset ? "reset" : "all" });
      continue;
    }
    // "drums like jungle", "a dub techno bass": a part as another manner has it
    const lent = asked.filter(isLent);
    if (manner && lent.length && !refused && !has(w, LESS)) {
      retake(lent, manner);
      did.push({ what: "like", parts: lent, style: manner });
      continue;
    }
    // "with rain": the noise is rain, whatever it was
    const [noise, sort] = NOISES.find(([, n]) => has(w, n)) ?? [];
    if (noise && sort && !refused && !has(w, LESS)) {
      const r = now.sounds.noise;
      const from = Object.keys(STYLES).find((x) => STYLES[x]?.noise === noise);
      if (r?.make === "noise" && r.kind === noise)
        eachOf(["noise"], (t) => ({ ...t, mute: false }));
      else retake(["noise"], from);
      const words = sort.find((x) => has(w, [x])) ?? noise;
      did.push({ what: "with", parts: ["noise"], words });
      continue;
    }
    // "another bass"; but "another piece" is none of this one's parts
    if (asked.length && has(w, OTHER) && !KEEP.test(w)) {
      if (asked.join() === "original" && has(w, PIECE)) {
        other = "piece";
        did.push({ what: "else" });
        continue;
      }
      retake(asked);
      did.push({ what: "another", parts: asked });
      continue;
    }
    const too = TOO.test(w);
    const lot = too ? 1 : has(w, LOT) ? 1.8 : has(w, LITTLE) ? 0.5 : 1;
    const tempo = TEMPO.exec(w);
    const beats = Number(tempo?.[1] ?? tempo?.[2]);
    if (tempo && (tempo[1] || (beats >= 50 && beats <= 220))) {
      now = { ...now, bpm: Math.min(220, Math.max(40, beats)) };
      did.push({ what: "tempo", bpm: now.bpm });
      continue;
    }
    const steps = SEMITONES.exec(w)?.[1] ?? "";
    const by = Number(steps) || STEPS_SAID.findIndex((l) => l.includes(steps)) + 1;
    if (by) {
      now = transpose(now, Math.min(12, by) * (DOWN.test(w) ? -1 : 1));
      did.push({ what: DOWN.test(w) ? "lower" : "higher", key: now.key });
      continue;
    }
    if (has(w, HALF) || has(w, DOUBLE)) {
      faster(has(w, HALF) ? 0.5 : 2);
      did.push({ what: has(w, HALF) ? "slower" : "faster", bpm: now.bpm });
      continue;
    }
    const [key, was] = [keySaid(w), parseKey(now.key)];
    if (key && was) {
      const shift = ((notesOf(key) - notesOf(was) + 18) % 12) - 6;
      if (shift) now = transpose(now, shift);
      did.push({ what: "key", key: now.key });
      continue;
    }
    if (has(w, SLOWER) || has(w, FASTER)) {
      const down = has(w, SLOWER) !== too;
      faster(1 + (down ? -0.08 : 0.08) * lot);
      did.push({ what: down ? "slower" : "faster", bpm: now.bpm });
    }
    if (has(w, SWUNG) || has(w, STRAIGHT)) {
      const more =
        has(w, SWUNG) !== (own === "less" || refused || has(w, STRAIGHT) === has(w, SWUNG));
      now = {
        ...now,
        swing: Math.min(0.72, Math.max(0.5, now.swing + (more ? 0.07 : -0.07) * lot)),
      };
      did.push({ what: more ? "swing" : "less swing" });
    }
    if (has(w, BACKWARDS)) {
      const which: Role[] = roles.length ? roles : ["original"];
      const theirs = now.tracks
        .filter((t) => which.includes(t.role))
        .flatMap((t) => t.clips.filter((c) => c.kind === "sound"));
      if (theirs.length) {
        const reverse = !refused && theirs.some((c) => !c.reverse);
        eachOf(which, (t) => ({
          ...t,
          clips: t.clips.map((c) => (c.kind === "sound" ? { ...c, reverse } : c)),
        }));
        did.push({ what: reverse ? "backwards" : "less backwards", parts: which });
        continue;
      }
    }
    if (has(w, HEAVIER)) {
      const parts: Role[] = roles.length ? roles : ["drums", "bass"];
      comeIn(parts);
      eachOf(parts, (t) => ({
        ...turned(t, "drive", 0.12 * lot),
        gain: Math.min(2, t.gain * (1 + 0.25 * lot)),
      }));
      did.push({ what: "more", parts });
      continue;
    }
    if (!asked.length && !kit.length) {
      const heardNow = (r: Role) => now.tracks.some((t) => t.role === r && !t.mute);
      if (has(w, SIMPLER) !== has(w, FULLER)) {
        const fuller = has(w, FULLER);
        const one = fuller ? COMES.find((r) => !heardNow(r)) : LEAVES.find(heardNow);
        if (one && fuller) comeIn([one]);
        else if (one) eachOf([one], (t) => ({ ...t, mute: true }));
        if (one) {
          did.push({ what: fuller ? "with" : "without", parts: [one] });
          continue;
        }
        // everything plays already: fuller is a bigger room then
        if (fuller) {
          knob(null, "space", 0.25);
          did.push({ what: "space" });
          continue;
        }
      }
      if (!refused && (has(w, BREAK) || drops(w))) {
        const drop = drops(w);
        const next = pausedAt(now, drop);
        if (next) {
          now = next;
          did.push({ what: drop ? "drop" : "break" });
          continue;
        }
      }
    }
    if (has(w, HIGHER) && !too) {
      now = transpose(now, Math.max(1, Math.round(2 * lot)));
      did.push({ what: "higher", key: now.key });
    } else if (!roles.length && !kit.length && !too && has(w, DEEPER)) {
      now = transpose(now, -Math.max(1, Math.round(2 * lot)));
      did.push({ what: "lower", key: now.key });
    }
    // "make it techno" is all of it; "a techno beat" has been its drums by now
    if (typeof beat === "string" && !asked.length && own !== "with") {
      style = manner ?? homeOf(beat);
      if (style) {
        did.push({ what: "style", style });
        continue;
      }
    }
    // "a slow tango": the manner, and how; but "a slow waltz" is called so, and "like an old tape" is a sound
    const isSound = heard.heard.some((x) => x.includes(" ") && mannerIn(` ${flat(x)} `) === manner);
    if (manner && !own && !too && !asked.length && !kit.length && !isSound) {
      const rest = w
        .split(" ")
        .filter((x) => !SIMPLE.has(x))
        .join(" ");
      const itsName = mannerIn(rest) !== manner;
      if (itsName) {
        now = untouched;
        did.length = before;
      }
      style = manner;
      did.splice(before, 0, { what: "style", style });
      if (itsName) continue;
    }
    // "a dreamy piano": a feeling, of a part that is there
    const felt = feltIn(heard.unknown, said.lexicon);
    const feeling = !refused && !isEmptyTouch(felt.touch) && (roles.length > 0 || !asked.length);
    const pictured = !isEmptyTouch(picture) || typeof beat === "string" || feeling;
    // a picture of several words is one thing: the hall in "a concert hall", the space in "outer space"
    const whole =
      pictured &&
      !too &&
      heard.heard.some(
        (x) => x.includes(" ") && !SIMPLE.has(flat(x)) && !/^(no|kein|sans|sin|sem) /.test(x),
      );
    const sound = did.length;
    if (!whole)
      for (const [what, k, by, called] of TURNS)
        if (has(w, called)) {
          const neg = refused || too || has(w, LESS);
          // "no echo" is none, however much there was; "not so dry" is a step the other way
          const none = refused && !too && !has(w, LESS) && by > 0 && k !== "tone";
          const go = none ? -1 : by * lot * (neg ? -1 : 1);
          // said of all of it, dark and dirt are the point that bends the whole
          if (roles.length || (k !== "tone" && k !== "drive"))
            knob(roles.length ? roles : null, k, go);
          else if (k === "tone") bendBy(go * 1.5, 0);
          else if (go < 0 ? bendOf(now).y < 0 : bendOf(now).y <= 0)
            bendBy(0, go < 0 ? Math.min(-go * 1.4, -bendOf(now).y) : -go * 1.4);
          else knob(null, k, go);
          did.push({
            what: none ? `no ${what}` : neg ? `less ${what}` : what,
            ...(roles.length ? { parts: roles } : {}),
          });
        }
    // "darker, like in a cave": the cave as well
    if (did.length > sound && !too) {
      const more = hearTouch(
        heard.heard.filter((x) => !SIMPLE.has(flat(x))).join(", "),
        said.touches,
      ).touch;
      const { tone, effects, pads, wow } = more;
      const rest: Touch = {
        ...(tone ? { tone } : {}),
        ...(effects ? { effects } : {}),
        ...(pads ? { pads } : {}),
        ...(wow ? { wow } : {}),
      };
      if (!refused && !isEmptyTouch(rest)) {
        paint(rest, roles);
        pictureOf(rest, heard.heard.filter((x) => !SIMPLE.has(flat(x))).join(" "), roles);
      }
    }
    if (has(w, SHORTER) && now.sections.length > 3) {
      const x = now.sections[Math.floor(now.sections.length / 2)] as Project["sections"][number];
      now = cutBeats(now, x.at, x.at + x.beats);
      did.push({ what: "shorter" });
    } else if (has(w, LONGER)) {
      const x = [...now.sections].sort((a, b) => thick(now, b) - thick(now, a))[0];
      if (x) now = repeatBeats(now, x.at, x.at + x.beats);
      did.push({ what: "longer" });
    }
    const named = asked.length || kit.length;
    if (did.length === before && named && (own || !pictured) && !whole) {
      const does: Verb | null = own ?? (verb === "only" ? "with" : verb);
      if (!does && at < wishes.length - 1) {
        held = { roles: asked, kit };
        continue;
      }
      const drums = kit.flat();
      const single = kit.map((d) => d[0] as Drum);
      const say = (what: Verb, parts: (Role | Drum)[]) => {
        const words = parts.length === 1 ? players.get(parts[0] as Role) : undefined;
        did.push({ what, parts, ...(words ? { words } : {}) });
      };
      if (does === "only" && (roles.length || drums.length)) {
        const with_ = drums.length ? [...roles, "drums" as const] : roles;
        eachOf(null, (t) => ({ ...t, solo: false, mute: !with_.includes(t.role) }));
        if (drums.length) drummed(drums, "only", lot);
        say("only", [...roles, ...single]);
      } else if (does === "without") {
        eachOf(roles, (t) => ({ ...t, mute: true }));
        if (drums.length) drummed(drums, "without", lot);
        hush ||= roles.includes("drums");
        say("without", [...asked, ...single]);
      } else if (does === "less") {
        eachOf(roles, (t) => ({ ...t, gain: t.gain * (1 - 0.3 * Math.min(2, lot)) }));
        if (drums.length) drummed(drums, "less", lot);
        say("less", [...asked, ...single]);
      } else if (does === "more" && (roles.length || drums.length)) {
        eachOf(roles, (t) => ({ ...t, mute: false, gain: Math.min(2, t.gain * (1 + 0.3 * lot)) }));
        for (const d of kit) drummed(d, "more", lot);
        say("more", [...roles, ...single]);
      } else {
        // new music has no recording: what is asked for is played as its tune
        const no = !now.from && !roles.includes("original");
        const parts = asked.filter((r) => r !== "original" || !no);
        if (parts.length) comeIn(parts);
        else if (asked.length) retake(["lead"], "faded tape");
        if (drums.length && hush) drummed(drums, "only", lot);
        else if (drums.length && now.tracks.some((t) => t.role === "drums"))
          for (const d of kit) drummed(d, "with", lot);
        else if (drums.length) comeIn(["drums"]);
        say("with", [...(asked.length && !parts.length ? ["lead" as const] : parts), ...single]);
      }
      verb = does ?? "with";
    }
    if (did.length === before && !isEmptyTouch(heard.touch)) {
      paint(heard.touch, roles);
      pictureOf(
        heard.touch,
        heard.heard.filter((x) => !partsIn(` ${plain(x)} `).length).join(" "),
        roles,
      );
      missed();
    }
    if (did.length === before && manner && !refused && own !== "less") {
      style = manner;
      did.push({ what: "style", style });
    }
    if (did.length === before) {
      if (feeling) {
        paint(felt.touch, roles);
        pictureOf(felt.touch, felt.said.join(" "), roles);
        missed(felt.said);
      } else if (
        heard.unknown.every((x) => has(` ${flat(x)} `, OTHER) || has(` ${flat(x)} `, PIECE)) &&
        (has(w, OTHER) || has(w, AGAIN) || has(w, wantsAny))
      ) {
        other = has(w, PIECE) ? "piece" : "version";
        did.push({ what: other === "piece" ? "else" : "other" });
      } else missed();
    }
  }
  if (felt && !did.length) {
    paint(felt, []);
    pictureOf(felt, text.trim(), []);
  }
  return {
    project: now,
    did,
    unknown,
    ...(style ? { style } : {}),
    ...(again ? { again } : {}),
    ...(other ? { other } : {}),
  };
}

/**
 * The beat out for a few bars in the middle of the longest section; or, for a
 * drop, for the two bars before the fullest section that has none before it
 * yet. The beat is the kick and the snare: hats alone are none.
 */
function pausedAt(p: Project, drop: boolean): Project | null {
  const kit = p.tracks.filter((t) => t.role === "drums" && !t.mute);
  const beaten = (a: number, z: number) =>
    kit.some((t) => soundingIn(t, a, z).some((x) => x.drum === "kick" || x.drum === "snare"));
  const two = p.metre * 2;
  const far = (s: { at: number; beats: number }) => Math.abs(s.at + s.beats / 2 - p.beats / 2);
  const half = (s: { at: number; beats: number }) => s.at + s.beats / 2;
  const [s] = p.sections
    .filter((x) =>
      drop ? x.at >= two && beaten(x.at - two, x.at) : beaten(half(x), half(x) + two),
    )
    .filter((x) => beaten(x.at, x.at + two))
    .sort((a, b) => (drop ? 0 : b.beats - a.beats) || thick(p, b) - thick(p, a) || far(a) - far(b));
  if (!s) return null;
  const [from, to] = drop
    ? [s.at - two, s.at]
    : [half(s), half(s) + Math.min(s.beats / 2, Math.max(two * 2, s.beats / 4))];
  return hushed(p, ["drums", "bass"], from, to);
}

const thick = (p: Project, s: { at: number; beats: number }) =>
  p.tracks.filter(
    (t) => !t.mute && t.clips.some((c) => c.at < s.at + s.beats && c.at + c.beats > s.at),
  ).length;
