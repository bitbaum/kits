/**
 * "A playlist for my friend Anna, she wrote me such a kind New Year message":
 * somebody makes this for another person.
 *
 * Three things are then other than in any other wish. Whom it is for is not
 * what it should sound like: Anna is no performer and "my mother" no kind of
 * music. The occasion says why, not how: a New Year greeting is not a New
 * Year's party. And where no mood is named at all, a present is warm.
 *
 * Only what is sure is read as a present: a person by what they are to the one
 * who writes ("my friend", "meine Mutter", "mon frère"), or "for her", "for
 * somebody I love". A bare name after "for" is not: "something for Berghain",
 * "Für Elise" and "music for airports" are no presents.
 */
import type { Wish } from "./ask.js";

/** Whom it is for ("" where nobody is named), and the words that are left to say how it should sound. */
export type GiftAsk = { to: string; words: string };

const WHO = {
  en: "friend|girlfriend|boyfriend|wife|husband|partner|mother|mom|mum|mam|father|dad|sister|brother|daughter|son|grandmother|grandma|granny|grandfather|grandpa|love|sweetheart|colleague|neighbou?r|teacher|aunt|uncle|cousin|niece|nephew",
  de: "freundin|freund|frau|mann|partnerin|partner|mutter|mama|vater|papa|schwester|bruder|tochter|sohn|oma|grossmutter|großmutter|opa|grossvater|großvater|liebe|liebsten?|schatz|kollegin|kollegen|nachbarin|nachbarn|lehrerin|lehrer|tante|onkel|cousine|cousin",
  fr: "amie?|copine|copain|femme|mari|compagne|compagnon|mère|maman|père|papa|sœur|soeur|frère|fille|fils|grand-mère|grand-père|amour|collègue|voisine?|tante|oncle|cousine?",
  es: "amig[oa]|novi[oa]|espos[oa]|mujer|marido|pareja|madre|mamá|padre|papá|herman[oa]|hij[oa]|abuel[oa]|amor|colega|vecin[oa]|tía|tío|prim[oa]",
  pt: "amig[oa]|namorad[oa]|espos[oa]|mulher|marido|mãe|pai|irmã|irmão|filh[oa]|avó|avô|amor|colega|vizinh[oa]|tia|tio|prim[oa]",
} as const;
/**
 * A name as it is written, right after the person: a capital, then letters; two
 * of them at most ("Anna Maria"). Looked for with capitals meaning capitals,
 * which the patterns for the person do not.
 */
const NAME = /^,? (\p{Lu}[\p{L}'’-]{1,24}(?: \p{Lu}[\p{L}'’-]{1,24})?)/u;
/** After a German noun stands another noun as often as a name: a name only where the sentence goes on or ends. */
const GOES_ON = /^\s*(?:[,.;:!?]|$| (?:die|der|sie|er|hat|ist|zum|zur|zu|mit|und|als|weil|denn) )/u;
/** Somebody by what they are to whoever writes: a name may follow. */
const PEOPLE: readonly { who: RegExp; nouns?: true }[] = [
  {
    who: new RegExp(
      `\\bfor (?:my|a|an|our|the)(?: (?:dear(?:est)?|best|old|good|close|sweet|lovely|little|big))* (?:${WHO.en})\\b`,
      "iu",
    ),
  },
  {
    who: new RegExp(
      `\\bfür (?:meine[nrm]?|eine[nrm]?|unsere[nrm]?|den|die)(?: (?:liebe[nrs]?|beste[nr]?|alte[nr]?|gute[nr]?|kleine[nr]?|grosse[nr]?|große[nr]?))* (?:${WHO.de})\\b`,
      "iu",
    ),
    nouns: true,
  },
  {
    who: new RegExp(
      `\\bpour (?:mon|ma|mes|un|une|notre)(?: (?:cher|chère|meilleure?|vieil|vieille|petite?|grande?))* (?:${WHO.fr})(?![\\p{L}-])`,
      "iu",
    ),
  },
  {
    who: new RegExp(
      `\\bpara (?:mi|un|una|nuestr[oa])(?: (?:querid[oa]|mejor|viej[oa]|buen[oa]?|pequeñ[oa]))* (?:${WHO.es})(?![\\p{L}-])`,
      "iu",
    ),
  },
  {
    who: new RegExp(
      `\\bpara (?:(?:o |a )?(?:meu|minha)|um|uma|noss[oa])(?: (?:querid[oa]|melhor|velh[oa]|bo[am]|pequen[oa]))* (?:${WHO.pt})(?![\\p{L}-])`,
      "iu",
    ),
  },
];
/** Nobody is named, and it is still for somebody. */
const SOMEBODY: readonly RegExp[] = [
  /\bfor (?:her|him|them|someone|somebody)\b/iu,
  /\bfür (?:sie|ihn|jemanden)\b/iu,
  /\bpour (?:elle|lui|quelqu['’]un)(?![\p{L}-])/iu,
  /\bpara (?:ella|él|alguien|ela|ele|alguém)(?![\p{L}-])/iu,
];

/** Why it is given, in the languages of the page: said of the day, not of the music. */
const OCCASION = new RegExp(
  "\\b(?:(?:happy |merry |frohes |frohe |gutes |bonne |joyeux |joyeuse |feliz |felices |bom |boa )?(?:" +
    [
      "new year(?:['’]s)?(?: eve| day)?|birthday|christmas|xmas|easter|valentine(?:['’]s)?(?: day)?|anniversary|mother['’]s day|father['’]s day|name day",
      "neujahr|neues jahr|silvester|geburtstag|weihnachten|ostern|valentinstag|jahrestag|hochzeitstag|muttertag|vatertag|namenstag",
      "nouvel an|nouvelle année|anniversaire|noël|pâques|saint-valentin|fête des mères|fête des pères",
      "año nuevo|cumpleaños|navidad|pascua|san valentín|aniversario|día de la madre|día del padre",
      "ano novo|aniversário|natal|páscoa|dia dos namorados|dia das mães|dia dos pais",
    ].join("|") +
    "))(?![\\p{L}-])",
  "giu",
);
/** Words of warmth: where one of them is said, the present is tender whatever else it is. */
const WARM =
  /(?<![\p{L}])(?:heartfelt|thank|thanks|grateful|gratitude|kind|dear|love|loving|miss|sorry|hug|comfort|danke|dankbar|herzlich|lieb|liebe|vermisse|trost|merci|reconnaissant|tendresse|cher|chère|aime|manque|gracias|agradecid[oa]|cariño|querid[oa]|quiero|extraño|obrigad[oa]|grat[oa]|carinho|amo|saudade)/iu;
/** What is said of the letter and the giving, and says nothing of the music: not to be reported as not understood. */
const SAID =
  /^(?:wrote|written|write|sent|send|gave|give|made|make|message|letter|card|note|words|heartfelt|thank|thanks|grateful|gratitude|kind|dear|say|said|tell|told|playlist|present|gift|who|she|he|they|her|his|me|such|really|nice|lovely|geschrieben|schrieb|nachricht|brief|karte|geschenk|danke|dankbar|herzlich|écrit|message|lettre|carte|cadeau|merci|escribió|mensaje|carta|regalo|gracias|escreveu|mensagem|presente|obrigad[oa])$/iu;

/**
 * Is this for somebody? Then for whom, and what is left to say how it should
 * sound: without the person and without the occasion. Null where it is not
 * surely a present.
 */
export function giftIn(text: string): GiftAsk | null {
  const left = (from: number, to: number) =>
    (text.slice(0, from) + " " + text.slice(to)).replace(OCCASION, " ").replace(/\s+/g, " ").trim();
  for (const { who, nouns } of PEOPLE) {
    const m = who.exec(text);
    if (!m) continue;
    const end = m.index + m[0].length;
    const name = NAME.exec(text.slice(end));
    const named = name && (!nouns || GOES_ON.test(text.slice(end + name[0].length)));
    return named
      ? { to: name[1] as string, words: left(m.index, end + name[0].length) }
      : { to: "", words: left(m.index, end) };
  }
  for (const who of SOMEBODY) {
    const m = who.exec(text);
    if (m) return { to: "", words: left(m.index, m.index + m[0].length) };
  }
  return null;
}

/**
 * The wish of a present: `wish` is what was read from its words, `said` the
 * whole sentence. Warm where no mood is named or a word of warmth is said, and
 * silent about the words that tell of the letter and not of the music.
 */
export function asGift(wish: Wish, said: string): Wish {
  const named = Object.keys(wish.feel).length > 0;
  const feel = { ...wish.feel };
  if (!named) Object.assign(feel, { Tender: 1, Serene: 0.6 });
  else if (WARM.test(said)) feel["Tender"] = Math.max(feel["Tender"] ?? 0, 1);
  return { ...wish, feel, unknown: wish.unknown.filter((w) => !SAID.test(w)) };
}
