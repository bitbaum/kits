/**
 * Slips of the finger: "lautr" is "lauter", "srcatch" is "scratch", "nunka" is
 * "nunca". A word nobody here knows is put right where a word that is said to
 * music here is one slip away (two for a long one) and begins with the same
 * letter. A name stays as it is, and so does anything short.
 */
import { candidates, createVocabulary, type Vocabulary } from "@bitbaum/searchkit";
import type { Catalogue } from "./catalogue.js";
import { commandWords } from "./command.js";
import { folded } from "./letters.js";
import { moveWords } from "./moves.js";
import { isWordOf, LANGS, saidIn, wordsOf, type Lang } from "./said.js";

const POLICY = { oneTypoFrom: 5, twoTyposFrom: 9 };
/** What is counted. */
const UNITS: Record<Lang, string> = {
  en: "second seconds minute minutes hour hours beat beats bar bars measure measures",
  de: "sekunde sekunden minute minuten stunde stunden schlag schläge takt takte",
  fr: "seconde secondes minute minutes heure heures temps mesure mesures",
  es: "segundo segundos minuto minutos hora horas tiempo tiempos compás compases",
  pt: "segundo segundos minuto minutos hora horas batida batidas compasso compassos",
};
const words = (s: string) => folded(s).match(/[\p{L}\p{N}]+/gu) ?? [];

const vocabularies = new Map<Lang, Vocabulary>();
/** Every word an order or a wish is made of in one language; one that is said in many ways counts for more. */
function vocabularyOf(lang: Lang): Vocabulary {
  let v = vocabularies.get(lang);
  if (!v) {
    const numbers = Object.keys(saidIn(lang).lexicon.grammar?.numbers ?? {});
    v = createVocabulary(
      [
        ...commandWords(lang),
        ...moveWords(lang),
        ...wordsOf(lang),
        UNITS[lang],
        ...numbers,
      ].flatMap(words),
    );
    vocabularies.set(lang, v);
  }
  return v;
}

const names = new WeakMap<Catalogue, ReadonlySet<string>>();
/** Who made and who plays what is here, and what it is called. */
function namesIn(cat: Catalogue): ReadonlySet<string> {
  let all = names.get(cat);
  if (!all) {
    all = new Set(
      cat.tracks.flatMap((t) => words(`${t.title} ${t.composer} ${t.performer ?? ""}`)),
    );
    names.set(cat, all);
  }
  return all;
}

export function mended(text: string, lang: Lang, cat: Catalogue): string {
  return text.normalize("NFC").replace(/\p{L}{5,}/gu, (w) => {
    const f = folded(w);
    const known =
      LANGS.some((l) => vocabularyOf(l).counts.has(f)) || isWordOf(w, lang) || namesIn(cat).has(f);
    if (known) return w;
    const near = candidates(vocabularyOf(lang), f, { prefix: false, policy: POLICY });
    return near.find((c) => c.term[0] === f[0])?.term ?? w;
  });
}
