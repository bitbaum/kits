/**
 * What a sentence asks to be made: which piece is meant, or which two, and in
 * which manner.
 */
import type { Track } from "./catalogue.js";
import { isWork, nameWord, piecesNamed, plain } from "./names.js";
import { STYLES } from "./styles.js";

const JOINS = / (?:with|and|plus|x|meets|over|mit|und|avec|et|con|y|com|e) /;
const FILLER = new Set(
  "a an the of in on to for and or with my me us our i we want would like please make create do give produce add put play load find search hear listen there now remix rework version edit cover flip turn into sound sounds sounding like style styled manner way la le les der die das ein eine von zu im wie mach mache aus spiel spiele lade such suche finde hor leg lege auf dazu hinzu fuge stil de du des un une et en el los las una y con como estilo haz hazme do da dos das um uma e com faz no number nr n op track song piece music tune something some it its this that as if by from together both mash mashup mix combine einen einem eines dem den von vom zum zur bitte zusammen mische einmal ma mon mes du au aux fais ensemble avec comme maniere facon un hazme juntas juntos del al remezcla remezclar remixar juntas como joue mets ajoute cherche trouve ecoute pon ponme toca anade busca escucha agrega toque poe ponha coloca adiciona adicione procura another other else different new again next andere anderes anderer neue neues nochmal autre autres nouvelle nouveau encore otra otro nueva nuevo outra outro nova novo over under top on drunter druber daruber dessus encima cima".split(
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

/** "make a remix of the fifth sonata a la boards of canada". `more` adds names for styles in other languages. */
export function readIdea(
  text: string,
  tracks: readonly Track[],
  more: Record<string, string> = {},
): Idea {
  let s = ` ${plain(text)} `;
  const names: [string, string][] = Object.entries(STYLES).flatMap(([k, v]) =>
    [k, ...v.called].map((n): [string, string] => [plain(n), k]),
  );
  names.push(["drumnbass", "liquid drum and bass"], ["rhythmnsound", "dub techno"]);
  for (const [n, k] of Object.entries(more)) if (STYLES[k]) names.push([plain(n), k]);
  names.sort((a, b) => b[0].length - a[0].length);
  let style: string | null = null;
  for (const [n, k] of names)
    if (s.includes(` ${n} `)) {
      style ??= k;
      s = s.replace(` ${n} `, " ");
      // a second style word ("dub techno, dark") only helps to say it: the longest won
    }
  const asked = s
    .split(" ")
    .filter((w) => w && !FILLER.has(w))
    .map(nameWord);
  if (!asked.length) return { style, tracks: [], second: null, unsure: false, rest: "" };
  // "this with that": both halves must name a piece clearly, or it is one title with a joining word in it
  const halves = s.split(JOINS);
  if (halves.length === 2) {
    const [a, b] = halves.map((x) => readIdea(x, tracks)) as [Idea, Idea];
    if (a.tracks[0] && b.tracks[0] && !a.unsure && !b.unsure && a.tracks[0].id !== b.tracks[0].id)
      return { ...a, style, second: b.tracks[0], rest: asked.join(" ") };
  }
  const { found, all, has } = piecesNamed(asked, tracks);
  const best = found[0];
  return {
    style,
    tracks: found.slice(0, 5).map((x) => x.t),
    second: null,
    // asked for a sonata and only the symphony is here: play it, but say so
    unsure: !best || best.score < all * 0.55 || asked.some((w) => isWork(w) && !has(best.t, w)),
    rest: asked.join(" "),
  };
}
