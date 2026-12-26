/**
 * What somebody who makes music wants, from one sentence: a piece in a manner
 * ("Für Elise as if Satie had written it"), new music ("something dark, as a
 * tango"), or what is open, changed ("for strings", "no drums, slower").
 *
 * No model and no network. Where nothing was understood it says so, and an app
 * may ask a model to say the same thing in words that are known here.
 */
import { isBy, isEmptyWish, readWish, type Lexicon, type Wish } from "./ask.js";
import type { Catalogue, Track } from "./catalogue.js";
import { changeByWords, keyWords, modeSaid, type Changed } from "./change.js";
import { FEELINGS } from "./compose.js";
import { degreeIn, howMuch } from "./degree.js";
import { readIdea, styleFor } from "./idea.js";
import { makesOwn } from "./mine.js";
import { folded } from "./letters.js";
import { isForm, kindIn, likeWhom, mannerBy, OUT_OF } from "./like.js";
import { escaped, nameWord, plain, wordsOfName } from "./names.js";
import { onlyParts } from "./parts.js";
import type { Project } from "./project.js";
import { bare, feltAs, langOf, saidIn, type Lang } from "./said.js";
import { PUTS_ON, readSay } from "./say.js";
import { STYLES } from "./styles.js";
import { hearTouch, isEmptyTouch } from "./touch.js";

export type Brief =
  | {
      do: "piece";
      piece: Track;
      /** The other one of "this with that". */
      second: Track | null;
      /** Pieces that may have been meant as well. */
      others: Track[];
      /** Null where nothing was said about it. */
      style: string | null;
      /** "Add the Swan": it is to be played over the one that is open. */
      over: boolean;
      /** False when it is a guess: say so. */
      sure: boolean;
      /** What else was said, of the piece that is made: "slower, with strings". */
      also: string;
    }
  | {
      do: "new";
      /** One of `FEELINGS`. */
      feeling: string;
      style: string;
      /** The recordings it is to move like, where somebody or a piece was named: "like Satie". Else ask `learnFrom`. */
      after?: Track[];
      /** "In C minor", "in Dur": to be written in such a key; `also` has the key itself. */
      minor?: boolean;
      also: string;
      /** Kinds of music that were named and cannot be made here; `style` is the nearest. */
      absent?: string[];
    }
  /**
   * Something is wanted, and nobody says what: "write something". `surprise`: whatever
   * it is ("surprise me"), so where a piece is open that one may become something else.
   * `unknown`: what it is to be about, where those words say nothing here ("for my uncle
   * Bob"): somebody who understands them may still answer. `also`: "slower".
   */
  | { do: "any"; surprise?: true; unknown?: string[]; minor?: boolean; also?: string }
  /** Only a manner was named, and nothing is open: of whatever piece the app offers. `also`: "slow". */
  | { do: "manner"; style: string; also?: string }
  | { do: "change"; changed: Changed; absent?: string[] }
  | { do: "nothing"; changed: Changed | null };

export type BriefOptions = {
  /** What is open; without it there is nothing to change. */
  project?: Project | null;
  /** The page's language; the sentence may be in another. */
  lang?: string;
  /** What the manners are called on the page, in its language: name → one of `STYLES`. */
  styles?: Record<string, string>;
  /** The page's own words for feelings and instruments. */
  lexicon?: Lexicon;
};

const has = (s: string, words: string) => new RegExp(` (?:${words})(?= )`, "u").test(s);
/** Whoever is named with one of these is to be written like: there is no new piece by Satie to be found. */
const WRITES =
  "(?:compose|write|invent|improvise)(?: me| us)?|(?:komponiere?|schreibe?|erfinde?|improvisiere?)(?: mir| uns)?|" +
  "(?:ecris|ecrivez|composez|invente|inventez|improvisez|compose)(?:-moi|-nous)?|" +
  "(?:compon|escribe|inventa|improvisa)(?:me|nos)?|(?:componha|escreva|escreve|invente)(?:-me|-nos)?";
/**
 * How it should go is no name of a piece, though "lent" and "lento" stand in many a title. "Slower",
 * "plus lent" and "langsamer" alone ask for a change.
 */
const GOES =
  / (?:slow|slowly|fast|quick|langsame[ns]?|schnelle[ns]?|(?<= ein(?:en|em)? )(?:langsamer|schneller)|(?<! (?:plus|moins|mas|mais|menos) )(?:lente?|lentement|rapide|vite|lent[oa]|despacio|rapid[oa]|devagar))(?= )/g;
/** "A sad piano piece", "ein fröhliches Lied": one that is not there yet, whatever is open. "Ein Stück langsamer" is a little slower. */
const A_WHOLE_ONE =
  /^ (?:an? (?:[\p{L}'-]+ ){0,5}?(?:song|piece|track)(?! of )|(?:eine?n?|une?|una?|uma?) (?:[\p{L}'-]+ ){0,5}?(?:\p{L}*lied|(?!fruh)\p{L}*stuck(?! (?!uber)\p{L}+er )|song|track|titel|chanson|morceau|titre|cancion|pieza|tema|musica|peca|cancao|faixa)) /u;
/** Somebody who says so wants something that is not there yet. */
const ASKS =
  "something|anything|irgendwas|irgendetwas|was neues|(?:et)?was (?:mit|ohne|von|wie|aus|fur|zum|zur|ganz|neues|anderes|\\p{L}+es)|" +
  `quelque chose|algo(?! (?:mas|mais|menos))|${WRITES}`;
/** The same where no part was named: "a new bass" is a part. */
const NEW =
  "new|another|other|next|neue[nrs]?|andere[nrs]?|nachste[nrs]?|nouvelle|nouveau|nouvel|autre|suivante?|nuev[oa]|otr[oa]|siguiente|nov[oa]|outr[oa]|proxim[oa]";
const ANOTHER =
  "another|other|next|different|andere[nrs]?|nachste[nrs]?|noch eine[nrs]?|autre|suivante?|otr[oa]|siguiente|outr[oa]|proxim[oa]";
/** "Like moonlight on water": how what is there should be. */
const LIKENESS = / (?:like|as if|as though|wie|als ob|als|comme|como) /;
/** The same of somebody's music: "write something after Für Elise". */
const AFTER =
  "after|based on|inspired by|in the (?:style|spirit|manner) of|nach|inspiriert von|im stil(?:e)? von|" +
  "variations? (?:on|of|sur|de|von)|variation(?:en)? (?:uber|zu|von)|variaciones? (?:sobre|de)|variac(?:ao|oes) (?:sobre|de)|" +
  "d'apres|inspiree? (?:de|par)|dans le style de|basado en|inspirad[oa] (?:en|por|em)|al estilo de|a la manera de|" +
  "baseado em|no estilo de|a maneira de";

/** A beat of that kind is wished for, not a piece of it. */
const OF_THE_BEAT =
  "beats?|drums?|drumming|grooves?|rhythms?|percussion|bassline|schlagzeug|trommeln|rhythmus|batterie|rythme|bateria|ritmo|percusion|percussao|batidas?";
/** The verbs that ask for something to be made, where what is to be made follows: "make me a slow song", not "a song to make me cry". */
const BUILDS =
  "make|create|generate|produce|mach|mache|erzeuge|generiere|fais|faites|cree|genere|haz|hazme|crea|genera|faz|faca|crie|cria|gere";
const A_SONG =
  "something|etwas|was|quelque chose|algo|song|piece|track|tune|lied|stuck|song|titel|chanson|morceau|titre|cancion|pieza|tema|peca|cancao|faixa|melod(?:y|ie|ia)|uma (?:\\p{L}+ )?musica";
/** "Music to write to", "while I write": there somebody writes, and no song is asked for. "I want you to write" asks for one. */
const SOMEBODY_WRITES =
  / (?:i|we|they|who|ich|wir|(?<! (?:you|want|like|love|need|try|us) )to) (?:write|compose|invent|improvise|schreibe|komponiere|erfinde|improvisiere)(?= )/gu;
/** "Make the drums louder", "mach diesen Track dunkler": that is there already. */
const THIS_SAME =
  " (?:the|this|that|these|das|den|dem|die|der|dies|diese[rnsm]?|la|le|les|ce|cet|cette|el|los|est[ea]|es[ea]|o|ess[ea]|a(?= (?:mus|can|fai|pec|bat|mel)))";
/** Whether something is asked for that is not there yet: "write me a song", "make a slow track". */
const asksToWrite = (s: string): boolean =>
  has(s.replace(SOMEBODY_WRITES, ""), WRITES) ||
  has(s, `(?:${BUILDS})(?:[ -]\\p{L}+){0,6}? (?<!${THIS_SAME} )(?:${A_SONG}|${OF_THE_BEAT})`);
/** "Write", "schreib", "\u00e9cris-moi": what somebody is asked to do says nothing of the music. */
const ASKING = new RegExp(`^(?:${WRITES}|(?:${BUILDS})(?:-moi|-nous)?)$`, "u");
/** "Something similar", "more like this": as what is open. */
const SIMILAR =
  "similar|alike|(?:something|another(?: one)?|more|one|a (?:piece|song)) like (?:it|this|that|these)(?: one)?|" +
  "ahnlich(?:es|e|er|en)?|(?:was|etwas|mehr) (?:wie|in der art von) (?:das|dies|dieses|dem)(?: hier)?|mehr davon|" +
  "similaires?|semblables?|ressemblant|(?:quelque chose|plus) comme (?:ca|cela|ceci)|" +
  "parecid[oa]s?|(?:algo|mas) como (?:este|esto|eso|esta)|" +
  "semelhantes?|(?:algo|mais) como (?:este|esta|isto|isso)";
const words = (s: string) => new Set(s.split(" "));
/** Who says one of these, and nothing else that means something, will take whatever comes. */
const ANY = words(
  "surprise something anything whatever random " +
    "uberrasch uberrasche uberraschung irgendwas irgendetwas etwas was egal " +
    "surprends surprenez chose n'importe hasard " +
    "sorprendeme sorprende sorpresa algo cualquier azar " +
    "surpreenda surpreende surpresa qualquer aleatorio",
);
/** Those of them that ask for a surprise, whatever is open. */
const SURPRISE = words(
  "surprise whatever random uberrasch uberrasche uberraschung egal surprends surprenez n'importe hasard " +
    "sorprendeme sorprende sorpresa cualquier azar surpreenda surpreende surpresa qualquer aleatorio",
);
/** With a piece open these are said of it, unless it is a song that is to be made. */
const MAKES = words(
  "make write compose create invent improvise generate produce play " +
    "mach mache schreib schreibe komponier komponiere erfind erfinde improvisier improvisiere erzeuge spiel spiele " +
    "fais faites ecris ecrivez invente joue jouez " +
    "haz hazme escribe escribeme compon componme inventa toca " +
    "faz faca escreve escreva componha compoe toque",
);
const SONG = words(
  "music song piece track tune musik lied stuck titel song musique morceau chanson titre musica cancion pieza tema peca cancao faixa",
);
/** With nothing open, somebody who has no idea wants something as well, and so does who wants another. */
const UNSURE = words(
  "know idea sure decide choose pick help new another other different else next " +
    "weiss ahnung sicher entscheide entscheidest wahl wahle such hilf hilfe neues neue anderes andere anders nachstes " +
    "sais idee choisis choisir aide nouveau nouvelle autre " +
    "se elige elegir ayuda nuevo nueva otro otra " +
    "sei ideia escolhe escolha ajuda novo nova outro outra",
);
/** And who names only a part of one. */
const PARTLY = words("melody loop idea jingle melodie idee boucle melodia bucle");
/** What may stand beside them and says no more. */
const BESIDE = words(
  "a an the me us you i i'm it it's its to for of up please just some new nice good great cool beautiful lovely pretty interesting fun one don't dont do not no want would like can could have here now " +
    "mich mir uns du ich ein eine einen einem es zu fur bitte mal doch neues neue neuen schones schone schon gutes tolles keine kein nicht aus will mochte hab habe dir einfach " +
    "moi toi te je tu un une de la le les du au ne n'en pas en s'il plait vous nouveau nouvelle beau belle joli jolie bon aucune veux voudrais ai quelque importe quoi " +
    "yo una el lo los que por favor nuevo nueva bonito bonita bueno buena quiero quisiera ni tengo al cosa " +
    "eu voce um uma o os novo nova bom boa quero queria nao tenho tanto coisa",
);
const wordsIn = (s: string) => s.split(/[^\p{L}']+/u).filter(Boolean);
/** Whether a sentence only says that something is wanted. */
function wantsAny(s: string, open: boolean): boolean {
  const said = wordsIn(s.replace(/ (?:lo que sea|tanto faz)(?= )/g, " algo"));
  const one = (l: ReadonlySet<string>) => said.some((w) => l.has(w));
  return (
    (one(ANY) ||
      (one(MAKES) && (!open || one(SONG))) ||
      (!open && (one(UNSURE) || one(SONG) || one(PARTLY)))) &&
    said.every((w) =>
      [ANY, MAKES, SONG, BESIDE, UNSURE, ...(open ? [] : [PARTLY])].some((l) => l.has(w)),
    )
  );
}

/**
 * How new music after some recordings is made, where nobody said it: as most of them
 * feel, in the manner of whoever wrote them, or in the one that comes nearest.
 */
export function mannerAfter(theirs: readonly Track[]): { feeling: string; style: string } {
  const feel: Record<string, number> = {};
  for (const t of theirs)
    for (const v of t.vibes ?? []) if (FEELINGS.includes(v)) feel[v] = (feel[v] ?? 0) + 1;
  const [who, ...others] = new Set(theirs.map((t) => t.composer));
  const own = who && !others.length ? likeWhom(` like ${plain(who)} `, theirs) : null;
  const style = own?.style ?? mannerBy(theirs) ?? styleFor({ feel });
  const most = Object.entries(feel).sort((a, b) => b[1] - a[1])[0]?.[0];
  return { feeling: most ?? STYLES[style]?.mood ?? "Dreamlike", style };
}

const LINKS = words(
  "about in to can on with at by is my your our and uber mit im am zum zur den dem der die das mein meine meinen meiner und ist " +
    "sur dans avec pour mon ma mes et des sobre acerca con sin del mi mis y em com sem do da meu minha e " +
    // "something nobody has ever heard before"
    "nobody noone ever never before else heard has been that who was niemand je nie zuvor noch gehort hat das " +
    "personne n'a jamais entendu qui nadie nunca jamas oido ha ninguem jamais ouviu ouvido",
);
/** What says nothing of the music itself: "write me a song about". */
const FILL = [MAKES, ANY, SONG, BESIDE, UNSURE, LINKS];
const isFill = (w: string) => FILL.some((l) => l.has(w)) || isForm(w) || ASKING.test(w);
/** Without the words that only ask for it: "write me", "something". Nothing where no other word is left. */
function saidBeside(l: readonly string[]): string[] {
  const rest = l.filter(
    (w) => !MAKES.has(w) && !ANY.has(w) && !/^(?:me|us|mir|uns|after|nach|d'apres)$/.test(w),
  );
  return rest.every(isFill) ? [] : rest;
}
/** The words that are neither the name of a piece nor a number of it; `with` is one of them before the name. */
function beside(left: string, pieces: readonly (Track | null)[]): { also: string; with: boolean } {
  const theirs = new Set(
    pieces.flatMap((t) =>
      t ? [...wordsOfName(t, ["title", "work", "composer", "performer"])] : [],
    ),
  );
  // "no 5" is a number, "no drums" is not
  const words = ` ${left} `
    .replace(/ (?:no|nr|op) (?=\d)/g, " ")
    .split(" ")
    .filter(Boolean);
  const isName = (w: string) =>
    w !== "no" && [w, nameWord(w), w.replace(/'s$/, "")].some((x) => theirs.has(x));
  const first = words.findIndex(isName);
  return {
    also: saidBeside(words.filter((x) => !isName(x))).join(" "),
    with: words.slice(0, Math.max(0, first)).some((x) => /^(?:with|mit|avec|con|com)$/.test(x)),
  };
}

/** "Too sad, and too slow": what is wanted instead, one thing after the other in plain words; `null` where nobody minds anything. */
function mindedIn(text: string, lang: string): string | null {
  const parts = text.split(/[,;.!]+| (?:and|und|et|y|e) /iu).filter((x) => x.trim());
  const all = parts.map((x) => {
    const d = degreeIn(x, lang, { studio: true });
    return d?.minds && !d.asks ? d : null;
  });
  if (!all.some(Boolean)) return null;
  return parts
    .map((x, i) => (all[i] ? howMuch(all[i].means, x, langOf(x, lang)) : x.trim()))
    .join(", ");
}

/** Whose name has all the words, or where nobody's has, any of them: "Scott Buckley" is one person, "Satie and Chopin" are two. */
function by(cat: Catalogue, names: readonly string[]): Track[] {
  const one = cat.tracks.filter((t) => names.length && names.every((n) => isBy(t, [n])));
  return one.length ? one : cat.tracks.filter((t) => isBy(t, names));
}

export function readBrief(text: string, cat: Catalogue, o: BriefOptions = {}): Brief {
  // "too sad": whoever minds how the open piece is wants it the other way
  const minds = o.project ? mindedIn(text, o.lang ?? "en") : null;
  if (minds) return readBrief(minds, cat, o);
  // "ein Techno-Stück"
  const whole = text
    .trim()
    .replace(/-(?=(?:stücke?|lied|song|track|titel|musik)(?!\p{L}))/giu, " ");
  const open = o.project ?? null;
  const lang = o.lang ?? "en";
  const said = saidIn(langOf(whole, lang));
  const lexicon = o.lexicon ?? said.lexicon;
  const s = ` ${plain(whole)} `;
  if (open && A_WHOLE_ONE.test(s) && !has(s, NEW)) {
    const anew = readBrief(text, cat, { ...o, project: null });
    if (anew.do === "new" || anew.do === "any") return anew;
  }
  /** "Slow", "rapide", and the sentence without it. */
  const goes = (s.match(GOES) ?? []).join("").trim();
  const still = s.replace(GOES, "");
  const writes = open ? has(s.replace(SOMEBODY_WRITES, ""), WRITES) : asksToWrite(s);
  const words = writes
    ? whole
        .split(/\s+/)
        .filter((x) => !ASKING.test(plain(x)))
        .join(" ")
    : whole;
  const heard = readIdea(words, cat.tracks, o.styles);
  const { left } = heard;
  // a piece that is only found by how it goes is none: "un tango lent" is not the one that is marked "Assez lent"
  const known = goes && still.trim() ? readIdea(still, cat.tracks, o.styles).tracks : null;
  const idea =
    known && !cat.tracks.some((t) => plain(t.title) === left)
      ? { ...heard, tracks: heard.tracks.filter((t) => known.includes(t)) }
      : heard;
  const feels = (x: string) => readWish(bare(x, said.lang), cat, lexicon);
  const wish = feels(idea.rest || (idea.style ? "" : words));
  const strongest = (feel: Record<string, number>) =>
    Object.entries(feel)
      .filter(([v]) => FEELINGS.includes(v))
      .sort((a, b) => b[1] - a[1])[0]?.[0];
  const feeling = strongest(wish.feel);

  // "Moonlight, slower, no strings": what is said of the sound is no part of the name
  const names = hearTouch(bare(left, said.lang), said.touches)
    .unknown.map(plain)
    .filter((x) => !onlyParts(x))
    .join(" ");
  const alone = names && !idea.second ? readIdea(names, cat.tracks) : null;
  // by its title or whom it is by: "a heavy metal band" is not the band that plays it
  const isMeant = (t: Track) => {
    const theirs = [...wordsOfName(t, ["title", "work", "composer"])];
    return names
      .split(" ")
      .some((x) => x.length > 2 && theirs.some((y) => y.startsWith(x.slice(0, 5))));
  };
  const meant = alone?.tracks[0] && !alone.unsure && isMeant(alone.tracks[0]) ? alone : idea;
  const tracks = [...meant.tracks];
  // "another Chopin" is not the one that is on
  if (open && tracks.length > 1 && tracks[0]?.id === open.from && has(s, ANOTHER))
    tracks.push(tracks.shift() as Track);
  const [piece, ...others] = tracks;

  // a word that is a feeling names no piece, unless it is a title: "something dark" is not The Long Dark
  const isTitle = cat.tracks.some((t) => {
    const title = plain(t.title);
    return title === left || (left.includes(" ") && title.startsWith(`${left} `));
  });
  const isNamed = (x: Track) =>
    isTitle ||
    !feeling ||
    wish.like.length > 0 ||
    [wish, feels(names)].some((f) => f.titles?.length) ||
    // "Moonlight with rain": the rain is a feeling, the moonlight is not
    wish.unknown.some((y) => wordsOfName(x, ["title", "work"]).has(plain(y)));
  const changed = open ? changeByWords(open, words, lang, cat.tracks) : null;
  const own = changed?.did.filter((d) => d.what !== "style") ?? [];
  if (open && has(s, SIMILAR)) {
    const from = [...(open.after ?? []), ...(open.from ? [open.from] : [])];
    const after = cat.tracks.filter((t) => from.includes(t.id));
    const mood = open.feeling ?? after[0]?.vibes?.find((v) => FEELINGS.includes(v));
    const style = open.style ?? "faded tape";
    if (after.length || open.feeling)
      return {
        do: "new",
        feeling: mood ?? STYLES[style]?.mood ?? "Dreamlike",
        style,
        ...(after.length ? { after } : {}),
        also: "",
      };
  }

  // "another version" and "something else" are about what is open
  const instead = own.some((d) => d.what === "other" || d.what === "else");
  const surprise = wordsIn(s).some((w) => SURPRISE.has(w)) || has(s, "lo que sea|tanto faz");
  if (((!instead || surprise) && wantsAny(still, !!open)) || (!open && has(s, SIMILAR)))
    return { do: "any", ...(surprise ? { surprise } : {}), ...(goes ? { also: goes } : {}) };

  // "back to normal speed" of what goes at its own: that was understood, and nothing is to be done
  if (changed && !changed.did.length && !changed.unknown.length) {
    const { touch } = hearTouch(bare(words, said.lang), said.touches);
    if (!isEmptyTouch(touch)) return { do: "nothing", changed };
  }

  // whose music it is to move like: "something like Satie", "write a new Chopin", "a new piece like Für Elise"
  const named = feels(words);
  const likes = named.like.filter((x) => !isForm(x));
  const titled = cat.tracks.filter((t) => named.titles?.includes(t.id));
  const key = new Set(keyWords(s));
  // "a waltz in A minor", "an album", "a Chopin nocturne": there are some, and none of them is meant
  const inTitle = wordsIn(plain(words)).filter(
    (x) =>
      !isFill(x) &&
      !key.has(x) &&
      titled.some((t) => wordsOfName(t, ["title", "work"]).has(x)) &&
      !isBy(titled[0] as Track, [x]),
  );
  const after =
    titled.length && (inTitle.length || likes.length || !writes) ? titled : by(cat, likes);
  const isLike = LIKENESS.test(s) || has(s, AFTER);
  const isNew =
    after.length > 0 &&
    (isLike ? has(s, NEW) || has(s, ASKS) : writes && (!inTitle.length || has(s, NEW)));
  const isMeantAsNew = writes && !inTitle.length;
  if (
    piece &&
    !isNew &&
    !isMeantAsNew &&
    !meant.unsure &&
    isNamed(piece) &&
    !(own.length && !changed?.unknown.length)
  ) {
    const rest = beside(left, [piece, idea.second]);
    return {
      do: "piece",
      piece,
      second: idea.second,
      others,
      style: idea.style,
      over:
        !!open?.from &&
        !idea.second &&
        open.from !== piece.id &&
        (rest.with || has(s, said.adds.map(folded).join("|"))),
      sure: true,
      also: rest.also,
    };
  }

  // "make a techno track": nothing is open, so it is no wish for another manner
  const makes = !open && wordsIn(s).some((w) => MAKES.has(w));
  const isSong = makes && wordsIn(s).some((w) => SONG.has(w));
  // "make me a beat", "a beat", and there is nothing yet that it could go under
  const isBeat =
    (makes || (!open && !piece && /^ (?:an?|some|eine?n?|une?|una?|uma?) /.test(s))) &&
    has(s, OF_THE_BEAT);
  const asked =
    isNew ||
    writes ||
    isSong ||
    isBeat ||
    has(s, ASKS) ||
    (has(s, NEW) && !own.some((d) => d.parts || d.what === "other" || d.what === "else"));
  const absent = wish.absent && !idea.style ? { absent: wish.absent } : {};
  if (changed && !asked) {
    if (changed.did.length && changed.unknown.length <= 2 * changed.did.length)
      return { do: "change", changed };
    // "like Johnny Cash": the piece that is on, in the manner that comes nearest
    if (wish.absent) {
      const style = styleFor(wish);
      const did = [{ what: "style", style }];
      return { do: "change", changed: { ...changed, did, unknown: [], style }, ...absent };
    }
    // "like moonlight on water": only the feeling of it was understood
    const touch = feltAs(wish.feel);
    if (open && !changed.did.length && LIKENESS.test(s) && !isEmptyTouch(touch))
      return { do: "change", changed: changeByWords(open, words, lang, cat.tracks, touch) };
  }
  const theirs = after.length ? mannerAfter(after) : null;
  const manner = idea.style ?? kindIn(s) ?? (isBeat ? "lo-fi beats" : null);
  // "in the style of Chopin, for strings": theirs is how it moves, the strings are what it is for
  const kind =
    theirs && manner === theirs.style
      ? (likeWhom(` ${left} `, cat.tracks)?.style ?? manner)
      : manner;
  const shaped = kind || after.length > 0 || Object.keys(wish.must).length > 0;
  const mode = modeSaid(s);
  const inMode = mode === undefined ? {} : { minor: mode };
  // "about the end of the world": whole phrases are only in the whole sentence
  const about = feeling ?? (writes ? strongest(named.feel) : undefined);
  if (about || (asked && shaped)) {
    const style = kind ?? theirs?.style ?? styleFor(feeling ? wish : named);
    // in their own manner it feels as theirs does; "like Für Elise, as a tango" is a tango first
    const felt = theirs && (theirs.style === style || theirs.style === manner);
    const mood = about ?? (felt ? theirs.feeling : undefined) ?? STYLES[style]?.mood ?? "Dreamlike";
    // what is said beside the feeling: "with rain, no drums"
    const theirNames = new Set([...likes, ...inTitle].map(plain));
    const also = saidBeside(
      left
        .split(" ")
        .filter(
          (x) =>
            !theirNames.has(x) &&
            !(writes && isForm(x)) &&
            !((readWish(x, cat, lexicon).feel[mood] ?? 0) > 0),
        ),
    ).join(" ");
    return {
      do: "new",
      feeling: mood,
      style,
      ...(after.length ? { after } : {}),
      ...inMode,
      also,
      ...absent,
    };
  }
  if (writes) {
    const unknown = named.unknown.map(plain).filter((x) => !isFill(x) && !key.has(x));
    const also = saidBeside(left.split(" ").filter((x) => !unknown.includes(x))).join(" ");
    return {
      do: "any",
      ...(unknown.length ? { unknown } : {}),
      ...inMode,
      ...(also ? { also } : {}),
    };
  }
  if (piece)
    return {
      do: "piece",
      piece,
      second: null,
      others,
      style: idea.style,
      over: false,
      sure: false,
      also: "",
    };
  if (idea.style && !open) {
    // "a slow waltz" is called so
    const slow = goes && readIdea(still, cat.tracks, o.styles).style === idea.style;
    return { do: "manner", style: idea.style, ...(slow ? { also: goes } : {}) };
  }
  if (changed?.did.length) return { do: "change", changed };
  return { do: "nothing", changed };
}

/** A piece in another manner, wished for beside a record: the one that is on, or one that is named. */
export type Version = {
  style: string;
  /** Null for the one that is on. */
  piece: Track | null;
  /** What else was said: "but slower". */
  also: string;
  /** It is to be like somebody or something ("like Satie", "for strings"). Where no record is on, that may as well be a wish for another piece. */
  like: boolean;
};

/** What leads to a kind of music when a piece is to become it, folded; articles may stand between. */
const INTO =
  "as|into|like|(?:make|turn|play) (?:it|this|that)(?: into| as| sound(?: like)?)?|" +
  "als|wie|im|in|mach(?:e)?(?: es| das| dies)?(?: zu| zum| zur)?|" +
  "en|comme|(?:fais|rends)-(?:en|le|la|moi)|" +
  "como|hazl[oa]|(?:pasal[oa]|cambial[oa]) a|haz esto|conviertel[oa] en|" +
  "em|faz(?: isso| disso)?|transforma(?: isso)? em|vira";
const ARTICLES =
  "(?:(?:an?|the|some|pure|ein|eine|einen|einem|une?|una?|du|de la|de l'|uma?) ){0,2}";
const VERSION =
  "version|versions|remix|rework|edit|cover|mix|style|fassung|variante|stil|versao|estilo|take|treatment";
/**
 * "Make it sound like Satie", "as a tango", "a techno version", "Für Elise as drum
 * and bass", said beside a record. Null where something else is wished for:
 * "something like Satie" is another piece, "a techno beat" a beat. `loaded`: a
 * record is on, so that "as techno" is about something.
 */
export function readVersion(
  text: string,
  cat: Catalogue,
  o: Pick<BriefOptions, "lang" | "styles"> & { loaded?: boolean } = {},
): Version | null {
  const whole = versionIn(text, cat, o);
  if (whole || has(` ${plain(text)} `, ASKS)) return whole;
  // "slower, add a beat, as a tango": what else is wished for stands beside it
  const said = text.split(/[,;!?]|\.(?=\s+\p{Lu}|\s*$)/u).filter((x) => x.trim());
  for (const x of said.length > 1 ? said : []) {
    const v = versionIn(x, cat, o);
    if (!v) continue;
    const also = [v.also, ...said.filter((y) => y !== x)].map((y) => y.trim()).filter(Boolean);
    return { ...v, also: also.join(", ") };
  }
  return null;
}

function versionIn(
  text: string,
  cat: Catalogue,
  o: Pick<BriefOptions, "lang" | "styles"> & { loaded?: boolean },
): Version | null {
  // "eine Techno-Version"
  const words = text.trim().replace(new RegExp(`-(?=(?:${VERSION})(?!\\p{L}))`, "giu"), " ");
  const s = ` ${plain(words)} `;
  const said = saidIn(langOf(words, o.lang ?? "en"));
  if (has(s, ASKS)) return null;
  const idea = readIdea(words, cat.tracks, o.styles);
  const { style, left } = idea;
  if (!style || has(` ${left} `, OF_THE_BEAT) || has(` ${left} `, said.adds.map(folded).join("|")))
    return null;
  const names = [style, ...(STYLES[style]?.called ?? [])]
    .concat(Object.entries(o.styles ?? {}).flatMap(([n, k]) => (k === style ? [n] : [])))
    .map(plain)
    .filter((n) => s.includes(` ${n} `))
    .map(escaped)
    .join("|");
  const isKind =
    names &&
    (has(s, `(?:${INTO}) ${ARTICLES}(?:${names})`) ||
      has(s, `(?:${names}) (?:${VERSION})`) ||
      has(s, `(?:${VERSION}) (?:(?:en|in|de|do|als|as|im|em) )?${ARTICLES}(?:${names})`) ||
      OUT_OF.test(s));
  if (!isKind && !likeWhom(s, cat.tracks, true)) return null;
  const b = readBrief(words, cat, { lang: o.lang, styles: o.styles });
  if (b.do === "piece" && b.sure && b.style)
    return { style: b.style, piece: b.piece, also: b.also, like: !isKind };
  return o.loaded ? { style, piece: null, also: left, like: !isKind } : null;
}

/** It is said of what plays: "make it sound like Satie". */
const OF_IT =
  "(?:make|turn|play|let) (?:it|this|that)|(?:mach|mache|lass|spiel|spiele) (?:es|das|dies)|" +
  "(?:fais|rends|joue)[- ](?:le|la|ca)|hazl[oa]|tocal[oa]|que suene|haz que|(?:faz|faca|toca|toque) (?:isso|isto|isto aqui)";

/** It is to get something: "give it a beat", "it needs drums", "put drums under it". */
const GETS =
  "give (?:it|this|that)|(?:it|this|that) needs|under (?:it|this|that)|" +
  "gib (?:ihm|ihr|dem|der)|verpass (?:ihm|ihr)|(?:es|das) braucht|" +
  "(?:donne|mets|ajoute)[- ]lui|il lui faut|(?:en )?dessous|" +
  "le falta|por debajo|(?:dale|ponle) (?:un|una|algo|mas)|" +
  "da-lhe|por baixo|(?:poe|coloca|coloque|bota|bote) [^,]+ (?:embaixo|em cima)";
/** Whether a sentence lays something over what plays. */
function adds(text: string, cat: Catalogue, o: Pick<BriefOptions, "lang" | "lexicon">): boolean {
  const said = saidIn(langOf(text, o.lang ?? "en"));
  if (PUTS_ON.test(folded(text))) return false;
  if (!has(` ${plain(text)} `, [...said.adds.map(plain).map(escaped), GETS].join("|")))
    return false;
  const { lexicon } = o;
  return !!readSay(text, cat, { ...said, ...(lexicon ? { lexicon } : {}), loaded: true }).change;
}

/** It is about what plays: "make it slower", "accélère-la", "mach das lauter"; an article at the start is none ("das Schnellste"). */
const THIS =
  "it|this|that|es|ihn|ca|cela|essa|esse|isso|isto|deixa|deixe|(?<=\\p{L} )(?:das|den|die|sie|la|le)|" +
  "\\p{L}+-(?:la|le|moi)|(?:haz|pon|deja|sube|baja|quita)(?:lo|la)|\\p{L}{3,}[aei](?:lo|la)|que (?:suene|soe)";
/** How it sounds, not what it is: "make it sound like the sea", "an octave lower". */
const SOUNDS = "sounds?|klingen|klingt|klinge|sonner?|sonnait|suen[ea]|sonar|so[ea]|soar";
const OCTAVE = "o(?:c|k)ta[vb][ea]n?|oitavas?";
/** "Take the drums out": out of what plays. */
const OUT =
  "take|cut|kill|lose|remove|turn off|switch off|raus|weg|nimm|entferne|enl[ei]ve|retire|vire|supprime|coupe|" +
  "quit[ae]|saca|fuera|elimina|apaga|tir[ae]|corta|remov[ae]|desliga|fora";
/** What plays, called a song or not called at all: "goes with this song", "goes with this", not "goes with this weather". */
const TUNE =
  "(?:song|track|tune|piece|record|lied|stuck|titel|musik|platte|morceau|titre|chanson|musique|disque|cancion|tema|pieza|disco|musica|faixa|peca)";
const THIS_ONE =
  "(?:it|es|dazu|hierzu|ca|cela|esto|eso|isso|isto|(?:this|that|das|dies|dem|diesem|dieser|ce|cette|esta|este|essa|esse)" +
  `(?= ${TUNE} | (?:one|with|and|mit|und|avec|et|con|y|com|e) | $))`;
/** Another record is meant for beside it: "mix it with Satie", "was passt dazu?", "un deuxième disque". */
const WITH_IT =
  `(?:mix|mixe|blend|combine|layer|mische?|kombiniere?|verbinde|melange|mezcla|combina|mistura|misture) ${THIS_ONE}|` +
  `(?:melange|mixe|combine)-l[ea]|(?:mezcla|combina)l[oa]|(?:mistura|misture) com|` +
  `(?:fits?|goes|go|works?|passt|passen|passend) (?:well |zu )?(?:with )?${THIS_ONE}|dazu (?:passt|passen)|` +
  `(?:beside|next to|avec|con|com) ${THIS_ONE}|avec(?= $)|daneben|a cote|al lado|ao lado|` +
  `(?:second|zweite|zweites|deuxieme|seconde|segund[oa]) ${TUNE}`;
/** "What would fit?": with what plays, where nothing else is named. */
const FITS =
  "fits?|goes|passt|passen|passend|passende[ns]?|irait|convient|pega|encaja|combina|encaixa";
/** What plays has these, or they lie on it. */
const PARTS =
  "drums?|drum ?beat|beats?|percussion|bass|bass ?line|treble|mids|highs|lows|schlagzeug|trommeln?|rhythmus|basse|hohen|mitten|" +
  "batterie|rythme|percussions|tambours?|basses|aigus|graves?|mediums|bateria|ritmo|percusion|tambor(?:es)?|bajos?|agudos?|medios|" +
  "baixos?|batida|percussao|echos?|ecos?|delay|reverb|reverbe|reverberation|reverberacion|reverberacao|distortion|verzerrung|" +
  "distorsion|distorcao|phaser|flanger|tremolo|wobble|filter|filtre|filtro";
/** With a word that points at them: "the bass is too loud", "take the drums out". "De la basse" is some of it. */
const POINTED: Record<Lang, string> = {
  en: "(?:the|these|those|this|that) ",
  de: "(?:de[rnms]|die|das|diese[rnms]?) (?:hall|",
  fr: "(?<! de )(?:(?:la|le|les|cet|cette|ces?) |l')",
  es: "(?:el|la|los|las|est[ea]|es[ea]) ",
  pt: "(?:o|a|os|as|est[ea]|ess[ea]) ",
};
/** Or with a word for more of them, or less: "more bass", "zu viel Schlagzeug". */
const MORE_OF_IT: Record<Lang, string> = {
  en: "(?:more|less|fewer|no more|too much|too many|not enough|not so much|enough) (?:of the )?",
  de: "(?:mehr|weniger|zu viel|zu wenig|nicht so viel|nicht genug|genug) (?:hall|",
  fr: "(?:plus|moins|trop|assez|pas tant) (?:de |d')",
  es: "(?:mas|menos|demasiad[oa]s?|faltan?|basta de) ",
  pt: "(?:mais|menos|faltam?|basta de|chega de|pouc[oa]) ",
};
/** Somebody who asks for music says so: "a song without the drums", "etwas mit mehr Bass". */
const MUSIC =
  "(?:musik|music|musique|musica|songs?|tracks?|tunes?|pieces?|lied|lieder|stucke?|chansons?|morceaux?|cancion|canciones|temas?|piezas?|musicas|faixas?|pecas?)";
const ASKS_FOR = new RegExp(
  `^ (?:(?:play|find|search|spiele?|suche?|finde|joue|trouve|cherche|toca|busca|encuentra|toque|encontre)(?: me| mir| moi|-moi)? )?(?:some |any |de la |des )?${MUSIC} |` +
    ` (?:an?|some|any|ein(?:e[nmrs]?)?|une?|una?|uma?|uns|umas|unos|unas) (?:\\p{L}+ )?${MUSIC} `,
  "u",
);
/** "Make the song slower", "mach diesen Track dunkler": this one, and no other. */
const THE_TUNE = `(?:the|this|that|das|dies|diese[rnsm]?|den|la|le|cet|cette|ce|el|est[ea]|es[ea]|a|o|ess[ea]) ${TUNE}`;
/** Is it said of a part of what plays? */
function ofAPart(s: string, lang: Lang): boolean {
  if (has(s, ASKS) || ASKS_FOR.test(s)) return false;
  const of = (before = "") => `${before}${before.includes("(?:hall|") ? "" : "(?:"}${PARTS})`;
  return [POINTED, MORE_OF_IT].some((l) => new RegExp(` ${of(l[lang])}(?= )`, "u").test(s));
}
/**
 * Whether a sentence is about what plays, which goes on: another record beside
 * it, or another sound for it: "slowed and reverb", "make it slower", "like
 * through a wall". Where a word also stands for music that can be found, that
 * is meant: "under water", "slower", "darker" alone.
 */
function staysOn(
  text: string,
  cat: Catalogue,
  wish: Wish,
  o: Pick<BriefOptions, "lang" | "lexicon">,
) {
  const said = saidIn(langOf(text, o.lang ?? "en"));
  const { lexicon } = o;
  const deck = readSay(text, cat, { ...said, ...(lexicon ? { lexicon } : {}), loaded: true });
  const s = ` ${plain(text)} `;
  const open = isEmptyWish(wish) && !wish.unknown.length;
  if (deck.find?.where === "beside") return has(s, WITH_IT) || (open && has(s, FITS));
  // "techno" alone is no change, though a techno beat could be put under it
  if (!deck.change || deck.unknown.length) return false;
  if (ofAPart(s, said.lang) || has(s, THE_TUNE)) return true;
  if (Object.keys(deck.change).join() === "beat") return deck.change.beat === false && has(s, OUT);
  const points = has(s, THIS);
  const feels = Object.keys(wish.feel).length || Object.keys(wish.must).length;
  // a name nobody here has: "like an old radio"
  const names = wish.titles?.length || (wish.like.length && !wish.akin) || wish.bpm || wish.arc;
  // "dreh auf" says nothing at all where music is found
  if (has(s, OCTAVE) || open) return true;
  if (feels || names) return points && has(s, SOUNDS);
  // the search does not know the word and the deck does, or the sentence points at what plays
  return wish.unknown.length > 0 || !!wish.akin || points;
}

/**
 * What a sentence wants that is said where music is found:
 *
 * - `find`: music that is there. Most sentences.
 * - `make`: something that has to be made first: "Für Elise as a tango", "write me a song".
 * - `remake`: what plays now, made anew: "make it a tango". Only where something is on (`loaded`).
 * - `add`: something for what plays, which goes on: "add a beat", "slowed and reverb", "make it
 *   slower", "mix it with Satie", "what goes with this?". Only where something is on. "Techno",
 *   "with a beat", "slower" are music to be found.
 * - `any`: whatever comes: "surprise me", "play something".
 */
export type Aim = "find" | "make" | "remake" | "add" | "any";
export function aimOf(
  text: string,
  cat: Catalogue,
  o: Pick<BriefOptions, "lang" | "styles" | "lexicon"> & { loaded?: boolean } = {},
): Aim {
  const s = ` ${plain(text)} `;
  const lang = langOf(text, o.lang ?? "en");
  if (asksToWrite(s) || makesOwn(text, lang)) return "make";
  if (o.loaded && adds(text, cat, o)) return "add";
  const v = readVersion(text, cat, o);
  const said = saidIn(lang);
  const wish = readWish(bare(text, said.lang), cat, o.lexicon ?? said.lexicon);
  if (v?.piece) {
    // "Chopin for strings" may be either, so there it is the title that counts
    if (!v.like || wish.titles?.length) return "make";
  } else if (v && (!v.like || has(s, OF_IT))) return "remake";
  if (o.loaded && !v && staysOn(text, cat, wish, o)) return "add";
  // "something beautiful" wants something, but not just anything
  const any = s.search(SOMEBODY_WRITES) < 0 && wantsAny(s, false) && isEmptyWish(wish);
  return any ? "any" : "find";
}
