/**
 * What a sentence asks to be made: which piece is meant, or which two, and in
 * which manner. A composer is a piece ("Chopin as deep house") until somebody says
 * "like Chopin": then it is how another piece is to be played.
 */
import type { Track } from "./catalogue.js";
import { comparedWith, likeWhom, withoutName } from "./like.js";
import { asCalledHere, isWork, nameWord, piecesNamed, plain, titleIn } from "./names.js";
import { onlyParts } from "./parts.js";
import { ARTISTS, byHand, STYLES } from "./styles.js";

const JOINS = / (?:with|and|plus|x|meets|over|mit|und|avec|et|con|y|com|e) /;
const FILLER = new Set(
  "a an the of in on to for and or with my me us our i we want would like please make create do give produce add put play load find search hear listen there now remix rework version versao fassung variante edit cover take flip turn into sound sounds sounding like style styled manner way la le les der die das ein eine von zu im wie mach mache aus spiel spiele lade such suche finde hor leg lege auf dazu hinzu fuge stil de du des un une et en el los las una y con como estilo haz hazme do da dos das um uma e com faz no number nr n op track song piece music tune something some it its this that as if by from together both mash mashup mix combine einen einem eines dem den von vom zum zur bitte zusammen mische einmal ma mon mes du au aux fais ensemble avec comme maniere facon un hazme juntas juntos del al remezcla remezclar remixar juntas como joue mets ajoute cherche trouve ecoute pon ponme toca anade busca escucha agrega toque poe ponha coloca adiciona adicione procura had has have been written wrote writes would could played plays playing composed composes sounded hatte hat haben geschrieben komponiert gespielt klingt klingen klange lassen lass soll avait ecrit ecrivait compose joue jouee sonner sonne hubiera hubiese escrito escribiera tocado tocada compuesto suene suena sonar tivesse composto tocasse soe soar another other else different new again next andere anderes anderer neue neues nochmal autre autres nouvelle nouveau encore otra otro nueva nuevo outra outro nova novo over under top on drunter druber daruber dessus encima cima what sung sing performed arranged gesungen singen chante chantee cantado cantada compose write invent improvise komponier komponiere schreib schreibe erfinde improvisiere ecris compon escribe inventa componha escreva o os as ao aos als ob wenn dans be been was were is are etwas was irgendwas quelque chose algo alguna algun more mehr plus mas mais less weniger bit mood moods vibe vibes stimmung laune humeur ambiance animo clima i'm i've j'ai".split(
    " ",
  ),
);

export type Idea = {
  style: string | null;
  /** The piece meant, and the next likely ones; empty when none was named. */
  tracks: Track[];
  /** The other piece of "this with that", when two are named. */
  second: Track | null;
  /** True when the sentence names something no piece here answers to. */
  unsure: boolean;
  /** The words that were not about the style. */
  rest: string;
  /** The same as a sentence: every word that is not about the style, folded. */
  left: string;
};

const OF_KIND: Record<string, string> = {
  House: "deep house",
  Techno: "dub techno",
  "Drum & Bass": "liquid drum and bass",
  Dubstep: "dubstep",
  IDM: "broken machines",
  Ambient: "ambient drift",
  Electronic: "melodic electronica",
};
const OF_FEELING: Record<string, string> = {
  Melancholic: "faded tape",
  Dreamlike: "ambient drift",
  Dark: "dub techno",
  Playful: "melodic electronica",
  Passionate: "synthwave",
  Serene: "ambient drift",
  Sacred: "ambient drift",
  Vast: "night drive cinema",
  Tender: "lo-fi beats",
  Psychedelic: "broken machines",
};
/**
 * The style in which to make what was wished for, where none was named: that of
 * the music it names ("jazz"), of the kind that suits it ("for the gym"), or of
 * what it feels like. One of `STYLES`, always.
 */
export function styleFor(w: {
  feel?: Record<string, number>;
  kinds?: Record<string, number>;
  manner?: string;
}): string {
  const first = (of: Record<string, string>, weights: Record<string, number> = {}) =>
    Object.entries(weights)
      .sort((a, b) => b[1] - a[1])
      .flatMap(([v]) => of[v] ?? [])[0];
  const kind = Object.entries(w.kinds ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  return (
    (w.manner && STYLES[w.manner] ? w.manner : undefined) ??
    (kind ? OF_KIND[kind] : undefined) ??
    first(OF_FEELING, w.feel) ??
    "faded tape"
  );
}

/** Stands for a title while the rest of a sentence is read. */
const TITLE = "\u266a";

/** "No guitar", "without jazz": it is named, and not wanted. */
const refused = (s: string, name: string) =>
  / (?:no|not|without|never|ohne|kein|keine|keinen|sans|pas de|sin|sem) (?:an? |the |le |la |el |die |das |den |der |o )?$/.test(
    s.slice(0, s.indexOf(` ${name} `) + 1),
  );

const NO_MORE: Record<string, string> = {};
const called = new WeakMap<Record<string, string>, [string, string][]>();
/** What every style is called, in the order in which they are looked for. */
function namesOf(more: Record<string, string>): readonly [string, string][] {
  let names = called.get(more);
  if (names) return names;
  names = Object.entries(STYLES).flatMap(([k, v]) =>
    [k, ...v.called].map((n): [string, string] => [plain(n), k]),
  );
  names.push(["drumnbass", "liquid drum and bass"], ["rhythmnsound", "dub techno"]);
  for (const [n, k] of Object.entries(more)) if (STYLES[k]) names.push([plain(n), k]);
  // "an orchestral dubstep" is dubstep: what has a beat goes before what is played by hand, and "no
  // drums" is a manner only where nothing else is
  const last = ([n, k]: [string, string]) => (n.startsWith("no ") ? 2 : byHand(k) ? 1 : 0);
  names.sort((a, b) => last(a) - last(b) || b[0].length - a[0].length);
  called.set(more, names);
  return names;
}

/** "make a remix of the fifth sonata a la boards of canada". `more` adds names for styles in other languages. */
export function readIdea(
  text: string,
  tracks: readonly Track[],
  more: Record<string, string> = NO_MORE,
): Idea {
  let s = asCalledHere(` ${plain(text)} `);
  // what stands in a title says nothing of a manner: "Music for Piano, Koto and Tape"
  const title = titleIn(s, tracks);
  if (title) s = s.replace(` ${title.said} `, ` ${TITLE} `);
  const names = namesOf(more);
  let style: string | null = null;
  let rest = s;
  // "minimal music" is not "minimal", whichever of the two has a beat
  const there = names.filter(([n]) => s.includes(` ${n} `));
  const named = there.filter(
    ([n]) => !there.some(([m]) => m.length > n.length && ` ${m} `.includes(` ${n} `)),
  );
  // "dubstep à la Burial": it is to sound like his, with the drums of the other
  const wanted = named.filter(([n, k]) => !byHand(k) && !refused(s, n));
  const manner = wanted.find(([n]) => ARTISTS.has(n) || comparedWith(s, n));
  const kind =
    manner && wanted.find(([n, k]) => k !== manner[1] && !ARTISTS.has(n) && !comparedWith(s, n));
  if (kind) style = (manner as [string, string])[1];
  for (const [n, k] of named)
    if (s.includes(` ${n} `) && !refused(s, n)) {
      style ??= k;
      s = withoutName(s, n);
      // the longest won, but "deep house, no drums" is no drums as well
      if (style === k || k === kind?.[1]) rest = withoutName(rest, n);
    }
  // "like Clair de lune": the way that one is written, and no piece either
  const model = title ? comparedWith(s, TITLE) : null;
  if (title && model) {
    for (const x of [title.said, plain(title.piece.composer)])
      style ??= likeWhom(` like ${x} `, tracks, true)?.style ?? null;
    s = s.replace(model, "");
    rest = rest.replace(model, "");
  }
  // "as if Satie had written it" is how it is played: he is no piece then
  const like = style ? null : likeWhom(s, tracks, tracks.length > 0);
  if (like) {
    style = like.style;
    s = rest = like.rest;
  }
  const halves = s.split(JOINS).map((x) => (title ? x.replace(TITLE, title.said) : x));
  if (title) [s, rest] = [s, rest].map((x) => x.replace(TITLE, title.said)) as [string, string];
  const asked = s
    .split(" ")
    // "l'hiver", "d'amour"
    .map((w) => w.replace(/^(?:[cdjlmnst]|qu)'(?=\p{L}{2})/u, ""))
    .filter((w) => w && !FILLER.has(w))
    .map(nameWord);
  if (kind) rest += ` , drums like ${kind[1]}`;
  const left = rest.trim().replace(/ +/g, " ");
  if (!asked.length) return { style, tracks: [], second: null, unsure: false, rest: "", left };
  // "this with that": both halves must name a piece clearly, or it is one title with a joining word in it
  if (halves.length === 2) {
    const [a, b] = halves.map((x) => readIdea(x, tracks)) as [Idea, Idea];
    // "the Swan with strings": a part of it, no second piece
    if (a.tracks[0] && !a.unsure && onlyParts(b.rest))
      return { ...a, style, rest: asked.join(" "), left };
    if (a.tracks[0] && b.tracks[0] && !a.unsure && !b.unsure && a.tracks[0].id !== b.tracks[0].id)
      return { ...a, style, second: b.tracks[0], rest: asked.join(" "), left };
  }
  const { found, all, has } = piecesNamed(asked, tracks);
  const best = found[0];
  const whole = title && !model ? title.piece : null;
  return {
    style,
    tracks: [...(whole ? [whole] : []), ...found.map((x) => x.t).filter((t) => t !== whole)].slice(
      0,
      5,
    ),
    second: null,
    // asked for a sonata and only the symphony is here: play it, but say so
    unsure:
      !whole &&
      (!best || best.score < all * 0.55 || asked.some((w) => isWork(w) && !has(best.t, w))),
    rest: asked.join(" "),
    left,
  };
}
