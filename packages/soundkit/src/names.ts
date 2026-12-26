/**
 * Which pieces somebody means by a name: a title, a kind of work, a number or a
 * composer, in the languages people ask in, with a slip of the finger forgiven.
 * "The fifth sonata", "Mondscheinsonate", "gymnopdie", "Beethoven's fifth".
 */
import type { Track } from "./catalogue.js";
import { folded } from "./letters.js";

/** A sentence as it is compared: small letters, no accents, one space between words. */
export const plain = (s: string) =>
  folded(s)
    .replace(/[^\p{L}\p{N}#&'-]+/gu, " ")
    .trim();
const ORDINALS: Record<string, string> = {
  first: "1",
  second: "2",
  third: "3",
  fourth: "4",
  fifth: "5",
  sixth: "6",
  seventh: "7",
  eighth: "8",
  ninth: "9",
  erste: "1",
  zweite: "2",
  dritte: "3",
  vierte: "4",
  funfte: "5",
  sechste: "6",
  siebte: "7",
  achte: "8",
  neunte: "9",
  ersten: "1",
  zweiten: "2",
  dritten: "3",
  vierten: "4",
  funften: "5",
  sechsten: "6",
  siebten: "7",
  achten: "8",
  neunten: "9",
  premiere: "1",
  deuxieme: "2",
  troisieme: "3",
  quatrieme: "4",
  cinquieme: "5",
  sixieme: "6",
  septieme: "7",
  huitieme: "8",
  neuvieme: "9",
  primera: "1",
  segunda: "2",
  tercera: "3",
  cuarta: "4",
  quinta: "5",
  sexta: "6",
  septima: "7",
  octava: "8",
  novena: "9",
  primeira: "1",
  terceira: "3",
  quarta: "4",
  setima: "7",
  oitava: "8",
  nona: "9",
  "1st": "1",
  "2nd": "2",
  "3rd": "3",
  "4th": "4",
  "5th": "5",
  "6th": "6",
  "7th": "7",
  "8th": "8",
  "9th": "9",
};
/** Names a piece has in other languages, as the catalogue says it. */
const SAID: Record<string, string> = {
  mondscheinsonate: "moonlight",
  mondschein: "moonlight",
  luar: "moonlight",
  schwan: "swan",
  cygne: "swan",
  cisne: "swan",
  hiver: "winter",
  invierno: "winter",
  inverno: "winter",
  kanon: "canon",
  turkischer: "turkish",
  turque: "turkish",
  turca: "turkish",
  marsch: "march",
  marche: "march",
  marcha: "march",
  nocturno: "nocturne",
  noturno: "nocturne",
  notturno: "nocturne",
  regentropfen: "raindrop",
  vier: "four",
  quatre: "four",
  cuatro: "four",
  quatro: "four",
  ...Object.fromEntries(
    (
      [
        ["waltz", "waltzes walzer valse valses vals valsa valsas"],
        ["prelude", "praludium praludien preludio preludios"],
        ["overture", "ouverture obertura abertura"],
        ["variation", "variations variationen variacion variaciones variacao variacoes"],
        ["elegy", "elegie elegia"],
        ["hymn", "hymne himno hino"],
        ["seasons", "jahreszeiten saisons estaciones estacoes"],
      ] as const
    ).flatMap(([k, l]) => l.split(" ").map((w) => [w, k])),
  ),
};
/** What famous pieces are called elsewhere, and what the catalogue calls them. All of it folded. */
const FAMOUS: readonly (readonly [string, string])[] = [
  [
    "moonlight sonata",
    "mondscheinsonate, sonate au clair de lune, sonata claro de luna, sonata al claro de luna, sonata ao luar",
  ],
  ["fur elise", "para elisa, pour elise, for elise, lettre a elise, carta a elisa"],
  [
    "ode to joy",
    "ode an die freude, freude schoner gotterfunken, hymne a la joie, ode a la joie, himno a la alegria, oda a la alegria, himno de la alegria, hino a alegria, ode a alegria",
  ],
  [
    "hall of the mountain king",
    "mountain king, halle des bergkonigs, bergkonig, bergkonigs, antre du roi de la montagne, roi de la montagne, gruta del rey de la montana, rey de la montana, gruta do rei da montanha, salao do rei da montanha, rei da montanha",
  ],
  ["clair de lune", "claro de luna, clair de lune de debussy"],
  ["morning mood", "morgenstimmung, estado de animo matinal"],
  ["waltz of the flowers", "blumenwalzer, valse des fleurs, vals de las flores, valsa das flores"],
  [
    "dance of the sugar plum fairy",
    "tanz der zuckerfee, zuckerfee, danse de la fee dragee, fee dragee, danza del hada de azucar, hada de azucar, danca da fada acucarada, fada acucarada",
  ],
  ["anitra's dance", "anitras tanz, danse d'anitra, danza de anitra, danca de anitra"],
  [
    "minute waltz",
    "minutenwalzer, valse minute, valse du petit chien, vals del minuto, vals del perrito, valsa do minuto",
  ],
  [
    "raindrop",
    "regentropfenprelude, regentropfen prelude, goutte d'eau, gota de agua, gota d'agua, gotas de lluvia, gotas de chuva",
  ],
  [
    "marriage of figaro",
    "hochzeit des figaro, figaros hochzeit, nozze di figaro, noces de figaro, bodas de figaro, casamento de figaro",
  ],
  ["turkish march", "turkischer marsch, turkischen marsch, marche turque, marcha turca"],
  [
    "jesu joy of man's desiring",
    "jesus bleibet meine freude, jesus que ma joie demeure, jesus alegria de los hombres, jesus alegria dos homens",
  ],
  [
    "song to the moon",
    "lied an den mond, chant a la lune, hymne a la lune, cancion a la luna, cancao a lua",
  ],
  [
    "symphony 5",
    "schicksalssinfonie, schicksalssymphonie, fate symphony, symphonie du destin, sinfonia del destino, sinfonia do destino",
  ],
  [
    "orchestral suite 3 air",
    "air auf der g-saite, air on the g string, air on a g string, air sur la corde de sol, aire para la cuerda de sol, aria na corda sol, aria para a corda sol",
  ],
  ["salut d'amour", "liebesgruss, love's greeting, saludo de amor, saudacao de amor"],
  ["sonata facile", "easy sonata, sonata facil, sonate facile, sonata semplice"],
  ["fantaisie-impromptu", "fantasie-impromptu, fantasia impromptu, fantasia improviso"],
  [
    "four seasons winter",
    "winter von vivaldi, vivaldis winter, hiver de vivaldi, invierno de vivaldi, inverno de vivaldi",
  ],
];
const SO_CALLED = new RegExp(
  // what they are called here stands in it as well, so that nothing within it is taken for a name
  ` (${FAMOUS.flatMap(([here, l]) => [here, ...l.split(", ")])
    .sort((a, b) => b.length - a.length)
    .join("|")})(?= )`,
  "g",
);
const HERE = new Map(FAMOUS.flatMap(([here, l]) => l.split(", ").map((x) => [x, here])));
/** A sentence with the famous pieces in it as the catalogue calls them. It is plain, with a space at both ends. */
export const asCalledHere = (s: string): string =>
  s.replace(SO_CALLED, (all, name: string) => ` ${HERE.get(name) ?? all.trim()}`);

/** A name as a part of a search pattern: "lo-fi", "no. 1". */
export const escaped = (name: string): string => name.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");

const titles = new WeakMap<readonly Track[], [string, Track][]>();
/** Movements are called the same in many pieces: "first movement", "Adagio". */
const MOVEMENT =
  /^(?:(?:first|second|third|fourth) movement|two fragments|(?:poco |assez )?(?:adagio|allegro|allegretto|andante|largo|lento?|aria|air|prelude|notturno|overture|variation)(?: .*)?)$/;
/**
 * The piece whose title stands in the sentence word for word, and that title: the
 * longest one there is. Of two words at least, for "Sleep" may be what somebody
 * wants to do. `s` is plain, with a space at both ends.
 */
export function titleIn(
  s: string,
  tracks: readonly Track[],
): { piece: Track; said: string } | null {
  let all = titles.get(tracks);
  if (!all) {
    all = tracks
      .flatMap((t) => {
        // "Moonlight Sonata: first movement", "The Four Seasons, Winter: Largo", "Illusion (Original)"
        const parts = [
          t.title,
          ...t.title.split(/: /),
          ...[/ \(/, /:/, /,/].map((x) => t.title.split(x)[0]),
        ];
        return [...new Set(parts.map((x) => plain(x ?? "")))]
          .filter((x) => x.includes(" ") && !MOVEMENT.test(x))
          .map((x): [string, Track] => [x, t]);
      })
      .sort((a, b) => b[0].length - a[0].length);
    titles.set(tracks, all);
  }
  const hit = all.find(([x]) => s.includes(` ${x} `));
  return hit ? { piece: hit[1], said: hit[0] } : null;
}

/** Every word a piece is called by, as `plain` has it and as `nameWord` does. */
export const wordsOfName = (
  t: Track,
  of: readonly ("title" | "work" | "composer" | "performer")[],
) =>
  new Set(
    plain(of.map((k) => t[k] ?? "").join(" "))
      .split(/[\s'-]+/)
      .flatMap((w) => [w, nameWord(w)]),
  );

/** Kinds of work, in the languages people ask in. Someone who says "the fifth sonata" may mean the symphony. */
const WORKS: Record<string, string> = Object.fromEntries(
  (
    [
      ["symphony", "symphony symphonie sinfonie sinfonia"],
      ["sonata", "sonata sonate"],
      ["concerto", "concerto konzert concierto"],
      ["quartet", "quartet quartett quatuor cuarteto quarteto"],
    ] as const
  ).flatMap(([k, l]) => l.split(" ").map((w) => [w, k])),
);
/** A word of a name as it is compared: "fifth" is 5, "Sinfonie" a symphony, "Schwan" a swan. */
export const nameWord = (w: string): string => ORDINALS[w] ?? WORKS[w] ?? SAID[w] ?? w;

function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        (row[j] as number) + 1,
        (next[j - 1] as number) + 1,
        (row[j - 1] as number) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length] as number;
}

type Index = {
  /** Everything a piece may be called by, and its title alone, as single words. */
  words: ReadonlySet<string>[];
  titles: ReadonlySet<string>[];
  /** The numbers it has within its kind: 5 of "Symphony No. 5". */
  numbered: ReadonlySet<string>[];
  /** How much a word says: one that many pieces have says little. */
  rare: (w: string) => number;
  /** How near a word is to one of each piece. */
  near: (w: string, strict: boolean) => readonly number[];
};
const indexes = new WeakMap<readonly Track[], Index>();
const forms = new Set(Object.values(WORKS));
/** Is it a kind of work, "sonata"? */
export const isWork = (w: string): boolean => forms.has(w);
const pieces = new Set(
  "waltz nocturne prelude mazurka polonaise etude fugue toccata requiem aria minuet serenade".split(
    " ",
  ),
);
/** Is it what one piece may be, "waltz"? Nobody means anything else by it; a march may be a month. */
export const isKindOfPiece = (w: string): boolean => forms.has(w) || pieces.has(w);
function indexOf(tracks: readonly Track[]): Index {
  const old = indexes.get(tracks);
  if (old) return old;
  const words = tracks.map((t) => {
    const l = plain(
      [
        t.title,
        t.work,
        t.composer,
        t.performer,
        ...(t.instruments ?? []),
        t.id.replace(/-/g, " "),
      ].join(" "),
    ).replace(/['#-]/g, " ");
    return new Set(l.split(/\s+/).flatMap((w) => [w, nameWord(w)]));
  });
  const titles = tracks.map(
    (t) =>
      new Set(
        plain(t.title)
          .split(/[\s-]+/)
          .flatMap((w) => [w, nameWord(w)]),
      ),
  );
  const numbered = tracks.map(
    (t) =>
      new Set(
        [...plain(`${t.title} ; ${t.work}`).matchAll(/(\p{L}+) (?:(?:no|nr) )?(\d)(?= |$)/gu)]
          .filter((m) => isWork(WORKS[m[1] as string] ?? ""))
          .map((m) => m[2] as string),
      ),
  );
  const seen = new Map<string, number>();
  const rare = (w: string) => {
    let n = seen.get(w);
    if (n === undefined) seen.set(w, (n = words.filter((l) => l.has(w)).length));
    return Math.log(1 + tracks.length / (1 + n));
  };
  const nears = new Map<string, readonly number[]>();
  const near = (w: string, strict: boolean) => {
    const key = `${strict} ${w}`;
    let all = nears.get(key);
    if (!all) {
      // the words of a sentence are looked for many times over, and those of the last ones no more
      if (nears.size > 500) nears.clear();
      nears.set(key, (all = words.map((l) => nearness(w, l, strict))));
    }
    return all;
  };
  const index = { words, titles, numbered, rare, near };
  indexes.set(tracks, index);
  return index;
}

/** How near a word is to one of a piece: 1 is the word itself, less the beginning of one or a slip of the finger. */
function nearness(w: string, l: ReadonlySet<string>, strict: boolean): number {
  if (l.has(w)) return 1;
  if (w.length < 4) return 0;
  for (const x of l) {
    if (x.length < 4) continue;
    if (strict) {
      // in the middle of a sentence "lake" is no slip for "lark": only longer words, that begin alike
      if (w.length < 6 || x[0] !== w[0] || Math.abs(x.length - w.length) > 1) continue;
      if (slips(x, w) <= (w.length > 8 ? 2 : 1)) return 0.7;
      continue;
    }
    if (x.startsWith(w) || w.startsWith(x)) return 0.8;
    // nobody misses the first letter of a short word: "hello" is no cello
    if (w.length < 7 && x[0] !== w[0]) continue;
    if (Math.abs(x.length - w.length) <= 1 && slips(x, w) <= (w.length > 6 ? 2 : 1)) return 0.7;
  }
  return 0;
}

export type Named = {
  /** The pieces that have any of the words, the best first. */
  found: { t: Track; score: number }[];
  /** What a piece that had them all would score. */
  all: number;
  /** Has the piece this word, or one next to it? */
  has: (t: Track, w: string) => boolean;
};
/**
 * The pieces that are called so. `words` are plain and went through `nameWord`.
 * `strict` is for words out of a whole sentence, where most are no names.
 */
export function piecesNamed(
  words: readonly string[],
  tracks: readonly Track[],
  strict = false,
): Named {
  const index = indexOf(tracks);
  const { rare } = index;
  const near = words.map((w) => index.near(w, strict));
  const number = words.find((w) => /^\d$/.test(w));
  const found = tracks
    .map((t, i) => {
      const [title, numbers] = [index.titles[i], index.numbered[i]] as [
        ReadonlySet<string>,
        ReadonlySet<string>,
      ];
      let score = 0;
      let hit = 0;
      for (const [k, w] of words.entries()) {
        const n = near[k]?.[i] ?? 0;
        if (!n && !isWork(w)) continue;
        score += n * rare(w);
        // a word of the title says more than the same word among the instruments
        if (n === 1 && title.has(w)) score += 0.15 * rare(w);
        if (n) hit++;
        else if (isWork(w) && numbers.has(number ?? "")) score += 0.5 * rare(w);
      }
      // "the fifth": the one that is number five of its kind, not the fifth of a set
      if (number && hit && numbers.has(number)) score += 0.6 * rare(number);
      return { t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return {
    found,
    all: words.reduce((a, w) => a + rare(w), 0),
    has: (t, w) => nearness(w, index.words[tracks.indexOf(t)] ?? new Set(), strict) > 0,
  };
}
