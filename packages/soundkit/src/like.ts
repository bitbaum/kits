/**
 * "As if Satie had written it", "for strings", "played on a guitar", "mach einen
 * Walzer daraus": how a piece is to be played, said by somebody or something it
 * should be like. A name alone is no such thing: "Chopin" is a piece by Chopin.
 */
import type { Track } from "./catalogue.js";
import { escaped, plain } from "./names.js";
import { byHand, STYLES } from "./styles.js";

const or = (words: string) => words.replaceAll(" ", "|");

/** What stands before the name, in the five languages, folded as `plain` leaves it. */
const BEFORE = [
  "like|as|into|for|a la|ala|(?:style|manner|way|spirit|vein|mood) of|(?:make|turn) it(?: sound| all)?",
  "wie|als|fur|zum|zur|zu eine[mr]|mach es|stil|(?:stile?|art|geiste?|sinne|klang|manier) (?:von|vom|der|des|eines|einer)",
  "comme|pour|en|facon|style|mode|(?:style|maniere|esprit|mode) d[eu']|(?:fais|rends)-(?:en|le|la)",
  "como|para|estilo|(?:estilo|manera|espiritu|modo) del?|hazl[oa]",
  "em|(?:maneira|moda|jeito|espirito|estilo) d[eoa]",
].join("|");
const AS_IF = "as if|as though|als ob|als|wie wenn|comme si|como si|como se";
/** "Make a tango out of it": these are such words only with the end of it. */
const MAKES = "make|mach|mache|fais|haz|faz|faca";
export const OUT_OF =
  / (?:out of (?:it|this|that)|daraus|draus|de (?:ca|cela|esto|eso)|disso|disto)(?= )/;
/** "Played on a guitar", "auf der Gitarre gespielt"; and "on a church organ", where a wish begins so. */
const PLAYED =
  / (?:play(?:ed|s)?|performed|arranged|sung|sing|spiele?|spielt|gespielt|gesungen|singen|arrangiert|jouee?s?(?:-l[ae]s?)?|jouer|chantee?s?|tocal[oa]s?|toca(?:d[ao]s?|r|-[oa]s?)?|toqu[ea](?:-[oa]s?)?|cantad[ao]s?)(?: (?:it|this|es|das|isso|isto))?(?= )/;
/** Is a word for playing it all there is: "spiel es"? What it is played with is to follow. */
export const onlyPlayed = (s: string): boolean => {
  const said = ` ${plain(s)} `;
  return PLAYED.exec(said)?.[0] === said.trimEnd();
};
/** "No violão" is Portuguese for "on the guitar", "no piano" may be English for none. */
const ON = "on|auf|sur|au|a(?= l')|al|en|ao|na|no(?= (?:violao|orgao|cravo|acordeao) )";
const WITH = "by|with|von|mit|durch|par|avec|dans|con|com|por|pela|pelo|no|nos|nas";
/** Articles and first names may stand between, and French has its "d'" on the name itself. */
const BETWEEN = `(?:(?:${or(
  "a an the of by from in at some just only one two three four old real zwei drei vier deux trois quatre dos tres cuatro dois duas quatro ein eine einen einem einer eines der die das dem den des von vom bei im in un une le la les de du des par del el los las una por o os as um uma do da dos das pelo pela " +
    "mr johann johannes js j s sebastian george georg frideric friedrich domenico francois jean philippe frederic fryderyk franz robert sergei sergey john ludwig van wolfgang amadeus joseph muzio claude maurice gabriel mikhail antonio arcangelo niccolo edvard edward samuel gustav antonin felix josef alexander richard pyotr peter ilyich piotr camille carlo thomas gregorio giovanni pierluigi alonso tomas luis william claudio dmitry arvo eric morten philip steve michael yann terry dave duke keith scott francisco isaac andres dietrich olivier cesar erik",
)}) )*(?:[dl]')?`;
/** What may stand beside the name: "a Chopin nocturne", "eine Sonate von Beethoven". */
const WORKS =
  "piece pieces song tune track music work score nocturne nocturnes sonata sonate sonaten sonatas symphony symphonie sinfonie sinfonia concerto konzert concierto fugue fuge fuga prelude praludium preludio waltz walzer valse vals valsa etude etudes ballade mazurka polonaise quartet quartett quatuor cuarteto quarteto madrigal motet mass messe misa missa aria invention suite stuck stucke musik morceau morceaux musique pieza musica cancion peca cancao lied chanson solo trio";
const WORK = `(?:${or(WORKS)})`;
/** "If Satie had written it", and what is left standing of that. */
const WOULD =
  "had has have wrote would hatte schrieb schriebe geschrieben avait l'avait ecrivait hubiera hubiese lo escribiera tivesse o escrevesse";
const LEFT = `(?: (?:${or(`${WOULD} could written it this that composed played sung es das ware wurde komponiert gespielt gesungen ecrit compose joue chante la escrito compuesto tocado composto a been`)}))*`;
/** "A Chopin version", "im Chopin-Stil", "Bach-like". */
const STYLED =
  "(?:'?s)?(?:[ -](?:style|styled|stil|manier|art|version|fassung|arrangement|mode|vibes?|feel)|-?(?:like|esque|ish|artig))";
/** "I would like a guitar" compares nothing. */
const WANTED =
  / (?:i|we|you|i'd|we'd|you'd)(?: would| do| might)?(?: really| also| just)? like(?= )/g;

const quoted = (names: readonly string[]) =>
  `(?:${[...names]
    .sort((a, b) => b.length - a.length)
    .map(escaped)
    .join("|")})`;

/** Only words that compare: "like Clair de lune", "im Stil der Gymnopédie". "For Elise" and "as a tango" do not. */
const COMPARES =
  "like|a la|ala|wie|comme|como|(?:style|manner|way|spirit|vein|mood) of|(?:stile?|art|geiste?|sinne|klang|manier) (?:von|vom|der|des)|(?:style|maniere|esprit|mode) d[eu']|(?:estilo|manera|espiritu|modo) del?|(?:maneira|moda|jeito|espirito|estilo) d[eoa]";
/** What it is to be like, where that is `name`, a word of the sentence: the words that say so. */
export const comparedWith = (s: string, name: string): string | null =>
  new RegExp(
    `(?: (?:in|im|dans|a|al|no|na)(?: the| dem| le| el| o| a)?)? (?:${COMPARES}) ${escaped(name)}(?= )`,
  ).exec(s)?.[0] ?? null;

/** The sentences in which one of these names is what it should be like. */
function patterns(
  names: readonly string[],
  everybody: string,
): Record<"any" | "made" | "on" | "with", RegExp[]> {
  const name = quoted(names);
  const after =
    `(?: ${BETWEEN}(?:${name}|${WORK}))*` +
    `(?: (?:by|of|from|von|de|du|par|del|do|da|d') ?${BETWEEN}${everybody})?(?:${STYLED})?${LEFT}`;
  const what = `${BETWEEN}(?:${WORK} ${BETWEEN})?${name}s?${after}`;
  const all = (l: string[]) => l.map((x) => new RegExp(` ${x}(?= )`));
  return {
    any: all([
      `(?:${BEFORE}) ${what}`,
      // "as if it was written by Bach", "als hätte es Bach geschrieben"
      `(?:${AS_IF}) (?:[^ ]+ ){0,5}?${what}`,
      `(?:if|wenn|si|se) ${BETWEEN}${name} (?:(?:it|this|that|es|das|dies|isso|isto) )?(?:${or(WOULD)})${LEFT}`,
      `${name}${STYLED}`,
    ]),
    made: all([`(?:${MAKES}) ${what}`]),
    on: all([`(?:${ON}) ${what}`]),
    with: all([`(?:${ON}|${WITH}) ${what}`]),
  };
}

/** The sentence without a name in it, and without what leads up to it: "Clair de lune en tango" is "Clair de lune". */
export const withoutName = (s: string, name: string): string =>
  s.replace(
    new RegExp(
      `(?: (?:in|im|dans|a|no|na|al|ao)(?: the| dem| le| la| el)?)?(?: (?:${AS_IF}|${BEFORE}))? ` +
        `${BETWEEN}${quoted([name])}(?:${STYLED})?${LEFT}(?= )`,
    ),
    " ",
  );

type Names = { style: string; names: string[]; said: ReturnType<typeof patterns> };
let known: { all: Names[]; everybody: string } | undefined;
/** The manners that are played by hand and all they are called; those with a beat are known by their names alone. */
function knownNames() {
  if (known) return known;
  const of = Object.entries(STYLES)
    .filter(([style, v]) => byHand(style) || v.like?.length)
    .map(([style, v]) => ({
      style,
      names: [
        ...new Set([...(v.like ?? []), ...(byHand(style) ? [style, ...v.called] : [])].map(plain)),
      ],
    }));
  const everybody = quoted(of.flatMap((x) => x.names));
  return (known = {
    everybody,
    all: of.map((x) => ({ ...x, said: patterns(x.names, everybody) })),
  });
}

/** Forms that are no manner of their own, and the one they are written in here. */
const FORMS: readonly (readonly [string, string])[] = [
  [
    "night piano",
    "nocturne nocturnes notturno nocturno noturno ballad ballads ballade ballades balada balade impromptu impromptus rhapsody rhapsodie rapsodia fantasia fantasie",
  ],
  ["slow waltz", "mazurka mazurkas polonaise polonaisen polonesa"],
  [
    "running lines",
    "prelude preludes praludium praludien preludio fugue fugues fuge fugen fuga toccata tocata invention inventions",
  ],
  [
    "sonatina",
    "sonata sonatas sonate sonaten sonates minuet minuets menuett menuet minueto rondo rondeau divertimento march marches marsch marche marcha",
  ],
  ["circles", "etude etudes estudio estudo"],
  ["water and light", "barcarolle barcarole barcarola arabesque arabeske arabesco"],
  [
    "evening strings",
    "quartet quartett quatuor cuarteto quarteto symphony symphonie sinfonie sinfonia adagio",
  ],
  ["storm of strings", "concerto concertos konzert concierto"],
  [
    "still choir",
    "hymn hymns psalm psalms psaume salmo choral chorale mass messe misa missa motet motette gloria",
  ],
  ["dark choir", "requiem"],
  ["evening guitar", "serenade serenata bolero"],
  ["ragtime", "polka"],
];
const formOf = new Map(FORMS.flatMap(([style, l]) => l.split(" ").map((x) => [x, style] as const)));
const SHAPES = new Set([
  ...WORKS.split(" "),
  ...formOf.keys(),
  ..."waltzes valses album albums single ep hit hits banger bangers record records tracks songs lieder chansons canciones cancoes platte schallplatte disque disques tunes jingle theme score melody melodies melodie melodien melodia duet duett duo".split(
    " ",
  ),
]);
/** Is a word one for a piece of music, and names none: "nocturne", "album"? */
export const isForm = (w: string): boolean => SHAPES.has(w);

/** A manner that is played by hand, by any of its names, wherever they stand: "a sad waltz", "something with strings"; or the one a form is written in. */
export function kindIn(s: string): string | null {
  const [best] = knownNames()
    .all.filter((x) => byHand(x.style))
    .flatMap(({ style, names }) =>
      names.filter((n) => s.includes(` ${n} `)).map((n) => ({ style, n })),
    )
    .sort((a, b) => b.n.length - a.n.length);
  if (best) return best.style;
  const form = s.split(/[ -]/).find((w) => formOf.has(w));
  return form ? (formOf.get(form) as string) : null;
}

/** What most of somebody's music is, and the manner that comes nearest to it. */
const BY_SORT: readonly (readonly [string, string])[] = [
  ["House", "deep house"],
  ["Techno", "dub techno"],
  ["Drum & Bass", "liquid drum and bass"],
  ["Dubstep", "dubstep"],
  ["IDM", "broken machines"],
  ["choir", "still choir"],
  ["harp", "water and light"],
  ["guitar", "evening guitar"],
  ["organ", "church organ"],
  ["harpsichord", "running lines"],
  ["string quartet", "evening strings"],
  ["string orchestra", "evening strings"],
  ["Ambient", "ambient drift"],
  ["Electronic", "melodic electronica"],
  ["orchestra", "evening strings"],
  ["piano", "night piano"],
];
/** In which manner the music of an artist would be made here; null where nothing here comes near it. */
export function mannerBy(theirs: readonly Track[]): string | null {
  const much = (x: string) =>
    theirs.filter((t) => [...(t.genres ?? []), ...(t.instruments ?? [])].includes(x)).length;
  return BY_SORT.find(([x]) => much(x) && much(x) * 2 >= theirs.length)?.[1] ?? null;
}

/**
 * The manner that is meant by being like somebody or something, and the
 * sentence without it. `text` is plain, with a space at both ends; `tracks` are
 * for artists nobody has written down here: theirs is the manner of their music.
 * With `anywhere`, "the Swan on a guitar" is one as well; where parts may be
 * meant ("more echo on the guitar"), only a sentence that begins so.
 */
export function likeWhom(
  text: string,
  tracks: readonly Track[] = [],
  anywhere = false,
): { style: string; rest: string } | null {
  let s = text.replace(WANTED, " want");
  const out = OUT_OF.exec(s)?.[0];
  if (out) s = s.replace(out, "");
  const { all, everybody } = knownNames();
  const played = PLAYED.exec(s)?.[0];
  let best: { style: string; said: string; name: number } | null = null;
  const look = (
    style: string,
    names: readonly string[],
    said: () => ReturnType<typeof patterns>,
  ) => {
    if (!names.some((n) => s.includes(n))) return;
    const p = said();
    const hits = (l: RegExp[]) => l.flatMap((x) => x.exec(s) ?? []);
    for (const m of [
      ...hits(p.any),
      ...(out ? hits(p.made) : []),
      ...(played ? hits(p.with) : hits(p.on).filter((x) => anywhere || s.startsWith(x))),
    ]) {
      // of two that say it with as many words the longer name was meant: "a piano concerto"
      const name = Math.max(...names.map((n) => (m.includes(n) ? n.length : 0)));
      if (m.length > (best?.said.length ?? 0) || (m === best?.said && name > best.name))
        best = { style, said: m, name };
    }
  };
  for (const x of all) look(x.style, x.names, () => x.said);
  if (!best)
    for (const who of new Set(tracks.map((t) => t.composer))) {
      const names = [plain(who), plain(who).split(" ").at(-1) as string].filter(
        (n) => n.length > 2,
      );
      if (/[(,&]/.test(who) || !names.some((n) => s.includes(` ${n}`))) continue;
      const style = mannerBy(tracks.filter((t) => t.composer === who));
      if (style) look(style, names, () => patterns(names, everybody));
    }
  const found = best as { style: string; said: string } | null;
  if (!found) return null;
  const rest = s.replace(found.said, " ");
  return { style: found.style, rest: played ? rest.replace(played, " ") : rest };
}
