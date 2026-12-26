/**
 * "Something calm from my music", "was Eigenes", "algo mío": somebody's own
 * pieces are meant, and not those that are there for everybody.
 */
import { folded } from "./letters.js";
import type { Lang } from "./said.js";

type Own = {
  /** "my own", and what one has: several of them, for "my song" is the one that plays. */
  my: string;
  things: string;
  /** "From my music" asks for a piece; "in my music" may be about what plays. */
  from: string;
  near: string;
  /** It by itself: "one of mine". */
  mine: string;
  /** "I want to make my own music" asks for none that is there. */
  makes: string;
};
const OWN: Record<Lang, Own> = {
  en: {
    my: "my(?: own)?",
    things:
      "(?:music|record|song|vinyl) (?:collection|library|folder)|music|files|songs|tracks|records|pieces|tunes|albums|collection|library|uploads|stuff",
    from: "(?:out )?of|from|among|through",
    near: "in|with|on",
    mine: "of mine|of my own|my own(?: ones?)?",
    makes: "(?:make|making|create|creating|write|writing|compose|produce|producing|build) my",
  },
  de: {
    my: "mein(?:e[nmrs]?)?(?: eigene[nr]?)?",
    things:
      "(?:musik|platten)sammlung|musikordner|musik|dateien|songs|liedern?|tracks|platten|stucken?|alben|sammlung|bibliothek|sachen",
    from: "aus|von|unter",
    near: "in|mit|auf",
    mine: "von mir(?! aus)|(?:et)?was eigenes|eigene[nr]? (?:musik|dateien|songs|liedern?|tracks|platten|stucken?|sachen)",
    makes:
      "machen|eine?n? eigene[ns]?|(?:mach|erstell|schreib|komponier|produzier)e? (?:meine[ns]? )?eigene[ns]?|erstellen|schreiben|komponieren|produzieren",
  },
  fr: {
    my: "m(?:a|es)(?: propres?)?",
    things:
      "musiques?|fichiers|morceaux|titres|chansons|disques|pistes|sons|albums|collection|bibliotheque|discotheque",
    from: "de|parmi|depuis",
    near: "dans|avec|sur",
    mine: "a moi|[dl]es mien(?:ne)?s",
    makes: "(?:faire|fais|creer|cree|composer|compose|ecrire|ecris|produire) m(?:a|es|on)",
  },
  es: {
    my: "mis?(?: propi[oa]s?)?",
    things:
      "musica|archivos|canciones|temas|piezas|pistas|discos|albumes|coleccion|biblioteca|cosas",
    from: "de|entre|desde",
    near: "en|con",
    mine: "(?:de l[oa]s )?mi[oa]s?",
    makes: "(?:hacer|haz|crear|crea|componer|escribir|producir) mis?",
  },
  pt: {
    my: "(?:minhas?|meus?)(?: propri[oa]s?)?",
    things:
      "musicas?|arquivos|ficheiros|cancoes|faixas|pecas|discos|albuns|colecao|biblioteca|coisas",
    from: "d[aeo]s?|entre(?: [ao]s)?",
    near: "n[ao]s?|com(?: [ao]s?)?",
    mine: "(?<=(?:algo|uma?) )(?:meu|minha)|d[ao]s (?:meus|minhas)(?! \\p{L})",
    makes: "(?:fazer|faz|criar|cria|compor|escrever|produzir) (?:[ao]s? )?(?:minhas?|meus?)",
  },
};
/** "Where is my music?", "zeig mir meine Musik", "abre mi colección": it is asked for, and nothing more is said of it. */
export const WANTS: ReadonlySet<string> = new Set(
  (
    "i me want need show open see hear where is are use have " +
    "will mochte zeig zeige offne wo ist sind nimm nutze habe " +
    "veux montre montre-moi montrez ouvre ouvrez ou est sont " +
    "quiero muestra muestrame abre donde esta estan " +
    "quero mostra mostre abra onde estao"
  ).split(" "),
);

const whole = (...any: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${any.join("|")})(?![\\p{L}\\p{N}])`, "u");
const read = new Map<Lang, { sure: RegExp; perhaps: RegExp; makes: RegExp }>();
function wordsOf(lang: Lang) {
  let w = read.get(lang);
  if (!w) {
    const { my, things, from, near, mine, makes } = OWN[lang];
    const these = `(?:${my}) (?:${things})`;
    w = {
      sure: whole(`(?:${from}) ${these}`, mine),
      perhaps: whole(`(?:(?:${near}) )?${these}`),
      makes: whole(makes),
    };
    read.set(lang, w);
  }
  return w;
}

export type OfMine = {
  /** What else was said, without accents: "something calm". */
  rest: string;
  /** Whether a piece is asked for. "My music" may also be what plays: "turn up my music". */
  sure: boolean;
};

const lineOf = (text: string) => folded(text).replace(/\s+/g, " ").trim();
const tonguesOf = (lang: Lang) => [...new Set<Lang>([lang, "en"])];

/** "I want to make my own music", in this language or in English. */
export function makesOwn(text: string, lang: Lang = "en"): boolean {
  const line = lineOf(text);
  return (
    /\b(?:own|eigene[ns]?|propres?|propi[oa]s?|propri[oa]s?)\b/.test(line) &&
    tonguesOf(lang).some((l) => wordsOf(l).makes.test(line))
  );
}

/** Whether a sentence is about somebody's own pieces, in this language or in English. */
export function ofMine(text: string, lang: Lang = "en"): OfMine | null {
  const line = lineOf(text);
  const tongues = tonguesOf(lang);
  for (const l of tongues) if (wordsOf(l).makes.test(line)) return null;
  for (const kind of ["sure", "perhaps"] as const)
    for (const l of tongues) {
      const is = wordsOf(l)[kind].exec(line);
      if (!is) continue;
      const rest = `${line.slice(0, is.index)} ${line.slice(is.index + is[0].length)}`;
      return { rest: rest.replace(/\s+/g, " ").trim(), sure: kind === "sure" };
    }
  return null;
}
