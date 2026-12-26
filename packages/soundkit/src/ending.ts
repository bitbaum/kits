/**
 * When the music should end, said in words: "stop in 20 minutes", "nach diesem
 * Lied aufhören", "encore une demi-heure", "stop at midnight", "bis 23 Uhr",
 * "sleep timer, 45 minutes". It is said of what plays; a length of time beside a
 * feeling ("20 minutes of calm") is a wish for so much music (`readWish`).
 */
import { GRAMMAR, minutesOf } from "./ask.js";
import { commandIn, kernel, words } from "./command.js";
import { folded } from "./letters.js";
import { moveIn } from "./moves.js";
import { plain } from "./names.js";
import { LANGS, langFrom, saidIn, type Lang } from "./said.js";

/** Minutes from now, the end of the piece that plays, or not after all ("don't stop"). */
export type Ending = number | "piece" | "never";
/** What "until I fall asleep" and a timer without a number stand for, in minutes. */
export const SLEEPY = 30;

/**
 * Times of the clock: what stands before one until which the music goes on,
 * before one at which it stops, what midnight is called, and what an hour looks
 * like (#, then the minutes, then the half of the day), and one with its half.
 */
type Clock = readonly [until: string, at: string, midnight: string, hour: string, half: string];
const CLOCK: Record<Lang, Clock> = {
  en: [
    "until|till|til",
    "at|by",
    "midnight",
    "(#)(?:[:.](\\d\\d))?(?: ?([ap])\\.? ?m\\b\\.?| ?o ?'?clock)?",
    "half past (#)",
  ],
  de: [
    "bis(?: um)?",
    "um",
    "mitternacht",
    "(#)(?:[:.](\\d\\d))?(?: ?uhr(?: (\\d\\d))?)?",
    "halb (#)",
  ],
  fr: [
    "jusqu ?'?a",
    "a",
    "minuit",
    "(#) ?h(?:eures?)?\\b ?(\\d\\d)?",
    "(#) ?h(?:eures?)? et demie?",
  ],
  es: [
    "hasta(?: las?)?",
    "a(?: las?)?",
    "medianoche",
    "(#)(?:[:.](\\d\\d))?(?: ?h(?:oras?)?\\b)?",
    "(#) y media",
  ],
  pt: [
    "ate(?: as?)?",
    "as?",
    "meia[ -]noite",
    "(#)(?:[:.h](\\d\\d))?(?: ?h(?:oras?)?\\b)?",
    "(#) e meia",
  ],
};
/** The hours that are not said for a length of time. */
const HOURS: Record<string, number> = {
  eleven: 11,
  twelve: 12,
  elf: 11,
  zwolf: 12,
  onze: 11,
  douze: 12,
  once: 11,
  doce: 12,
  doze: 12,
};
/** The clock time in a sentence, in minutes from now, whether the music goes on until then, and the rest of the sentence. */
export function clockIn(text: string, lang: Lang, now: Date) {
  const g = saidIn(lang).lexicon.grammar;
  if (!g) return null;
  const [until, at, midnight, hour, half] = CLOCK[lang];
  const numbers = { ...g.numbers, ...HOURS };
  const names = Object.keys(numbers).filter((w) => (numbers[w] as number) <= 12);
  const one = `\\d{1,2}|\\b(?:${names.join("|")})\\b`;
  const time = new RegExp(
    `(?:^| )(?:(${until})|${at}) (?:(${midnight})|${half}|${hour})(?= |$)`.replaceAll("#", one),
  );
  const s = folded(text)
    .replace(/[,;!?]+|\.(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const m = time.exec(s);
  if (!m) return null;
  const [, on, atMidnight, halfOf, whole, ...more] = m;
  const said = numbers[(halfOf ?? whole) as string] ?? Number(halfOf ?? whole ?? 0);
  // "halb elf" is half past ten
  const minute = halfOf
    ? lang === "de"
      ? -30
      : 30
    : Number(more.find((x) => /^\d/.test(x ?? "")) ?? 0);
  if (said > 24 || minute > 59) return null;
  // "at 11" is the next one, by day or by night, unless it says which
  const noon = more.find((x) => x === "a" || x === "p");
  const hours = atMidnight
    ? [0]
    : noon
      ? [(said % 12) + (noon === "p" ? 12 : 0)]
      : said > 12
        ? [said % 24]
        : [said, (said + 12) % 24];
  const from = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const left = hours.map((h) => (((h * 60 + minute - from) % 1440) + 1440) % 1440 || 1440);
  return { minutes: Math.min(...left), on: !!on, rest: tidy(s.replace(time, " ")) };
}

/** Over the shortest form of a sentence, where "it" is what plays. */
const AFTER_IT = words(
  "after it|(?:when|once) it (?:is over|is done|is finished|ends|finishes|stops)|at the end(?: of it)?|" +
    "nach it|(?:wenn|sobald) it (?:zu ende|vorbei|fertig|aus) ist|am ende(?: von it)?|" +
    "apres it|(?:quand|des que) it (?:(?:se )?termine|finit|est (?:fini|termine)e?)|a la fin(?: d[eu]l?| it)*|" +
    "despues de it|(?:cuando|al) (?:it )?(?:termine|acabe|terminar|acabar)(?: it)?|al final(?: del?| it)*|" +
    "depois(?: de)? it|quando (?:it )?(?:terminar|acabar)(?: it)?|no (?:final|fim)(?: d[aeo]| it)*",
);
const IN =
  "in|after|within|from|nach|dans|apres|au bout d[eu]|en|dentro de|despues de|al cabo de|em|daqui a|depois de|de";
const MORE = "another|more|noch|weitere|encore|de plus|plus que|otr[oa]s|mas|mais";
const FOR = "for|fur|pendant|durante|por";
const TIMER = words("timer|(?:ein)?schlaftimer|minut(?:eur|erie)|temporizador");
const ANY = words(
  `${IN}|${MORE}|${FOR}|sleep|to|on|a|an|the|it|set|start|make|stell|stelle|starte|auf|einen?|mit|` +
    "sommeil|mets|regle|lance|sur|une?|d|avec|pon|activa|inicia|una|dormir|para|con|coloca|bota|liga|ativa|um|uma|com",
);
const NEVER = words(
  "(?:do ?nt|do not|never) (?:stop|end)|(?:cancel|delete|remove|stop|no)(?: the| a| it)?(?: sleep)? timer|(?:sleep )?timer off|" +
    "hor nicht auf|nicht aufhoren|nicht stoppen|(?:kein|ohne|losche|stopp)(?: it)?(?: \\p{L}+)? ?timer|timer (?:aus|weg)|" +
    "n ?arrete pas|(?:annule|enleve|arrete|pas de)(?: it| le| la)? minut(?:eur|erie)|" +
    "no pares|no (?:lo |la )?detengas|(?:cancela|quita|sin)(?: it| el)? temporizador|" +
    "nao (?:pare|para|parar)|(?:cancela|tira|sem)(?: it| o)? (?:temporizador|timer)",
);
/** "Pause for ten minutes" goes on again, and "20 Minuten Ruhe" is quiet music. */
const NO_END = /^(?:pause|pausa|ruhe|silence|silencio|be quiet)/;
/** "Until I fall asleep": nobody hears when that is. */
const ASLEEP = words(
  "(?:until|till|til|when|once) (?:i|we) ?(?:'?m|am|are|have|'?ve)? (?:fall(?:en)? )?asleep|(?:until|till|til) (?:i|we) (?:am |are )?sleep(?:ing)?|" +
    "(?:bis|wenn|sobald) (?:ich|wir) (?:einschlafe|eingeschlafen (?:bin|sind)|einschlafen|schlafen?)|" +
    "jusqu ?'?a ce que je (?:m ?'?endorme|dorme)|quand je (?:dors|dormirai|m ?'?endors|serai endormie?)|" +
    "(?:hasta que|cuando) (?:me )?(?:duerma|haya dormido|este dormid[oa])|" +
    "(?:ate|quando) (?:eu )?(?:dormir|adormecer|pegar no sono|estiver dormindo)",
);
/** "Only 20 more minutes", "dann ist Schluss": what else is said around an end. */
const AROUND = words(
  "only|just|then|and then|nur|nur noch|dann|und dann|ist|seulement|juste|plus que|puis|et puis|solo|solamente|nada mas|y luego|luego|so|apenas|e depois|e",
);
const OVER = words(
  "schluss|schluss machen|mach schluss|feierabend|(?:c ?'?|it )?est (?:fini|termine)|se acabo|acabou",
);
/** "…, and then stop": what comes before has said already when that is. */
const THEN =
  /^(.*?[^\s,;.])[\s,;.]+(?:(?:and|und|et|y|e) )?(?:then|dann|danach|puis|apr[eè]s|luego|despu[eé]s|depois|a[ií]|and|und|et|y|e) (\S+(?: \S+)?)$/iu;
/** What plays, and that it may come to its end. */
const THIS = words(
  "(?:let|lass|laisse|deja|deixa)?(?: que)?(?: (?:finish|finir|acabe|termine|acabar|terminar))? ?" +
    "(?:(?:only|just|nur|nur noch|noch|encore|seulement|solo|so|apenas) )?(?:it|cel(?:le|ui) ci)" +
    "(?: (?:noch|encore|still|todavia|ainda))?(?: (?:finish|end|zu ende|acabar|terminar))?",
);
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const without = (s: string, list: string) => tidy(s.replace(words(list), " "));

export function endingIn(text: string, lang = "en", now = new Date()): Ending | null {
  const own = langFrom(lang);
  const all = kernel(text);
  if (tidy(all.replace(NEVER, " ")) === "" && all) return "never";
  const isOver = (s: string, l: string) =>
    commandIn(s, l) === "stop" || moveIn(s, l)?.do === "fade" || !tidy(s.replace(OVER, " "));
  /** An order to stop, with or without the small words around it. */
  const isStop = (s: string, l: string) =>
    s !== "" &&
    (isOver(s, l) ||
      (tidy(s.replace(AROUND, " ")) !== "" && isOver(tidy(s.replace(AROUND, " ")), l)));
  const isPlay = (s: string, l: string) => {
    const left = tidy(s.replace(AROUND, " "));
    return left === "" || commandIn(left, l) === "play";
  };
  const [, first, last] = THEN.exec(text.trim().replace(/[.!]+$/, "")) ?? [];
  if (first && last && [own, ...LANGS].some((l) => isStop(kernel(last), l))) {
    if (!tidy(kernel(first).replace(THIS, " "))) return "piece";
    const end = endingIn(first, lang, now);
    if (end !== null) return end;
    // "joue 20 minutes" may ask for so much music; "puis arrête" says that it is the end
    for (const l of [own, "en" as const]) {
      const { minutes, rest } = minutesOf(
        ` ${plain(first)} `,
        saidIn(l).lexicon.grammar ?? GRAMMAR,
      );
      if (minutes !== undefined && isPlay(without(kernel(rest), `${MORE}|${FOR}`), l))
        return minutes;
    }
  }
  if (all.search(ASLEEP) >= 0) {
    const left = tidy(all.replace(ASLEEP, " "));
    if ([own, ...LANGS].some((l) => isPlay(left, l) || isStop(left, l))) return SLEEPY;
  }
  if (all.search(TIMER) >= 0 && !tidy(all.replace(TIMER, " ").replace(ANY, " "))) return SLEEPY;
  for (const l of [own, ...LANGS.filter((x) => x !== own)]) {
    const g = saidIn(l).lexicon.grammar;
    if (!g) continue;
    const clock = clockIn(text, l, now);
    if (clock) {
      const left = kernel(clock.rest);
      const order = without(left, MORE);
      if (isStop(order, l) || (clock.on && isPlay(order, l))) return clock.minutes;
      if (left.search(TIMER) >= 0 && !tidy(left.replace(TIMER, " ").replace(ANY, " ")))
        return clock.minutes;
    }
    // "20 more minutes"
    const said = ` ${plain(text)} `.replace(
      / (\S+) (more|further|weitere|mehr) (?=\p{L})/u,
      " $2 $1 ",
    );
    const { minutes, rest } = minutesOf(said, g);
    if (minutes === undefined) {
      if (all.search(AFTER_IT) >= 0 && isStop(tidy(all.replace(AFTER_IT, " ")), l)) return "piece";
      continue;
    }
    const left = kernel(rest);
    const order = without(left, `${MORE}|${IN}|${FOR}`);
    if (isStop(order, l) && !NO_END.test(order)) return minutes;
    if (left.search(TIMER) >= 0 && !tidy(left.replace(TIMER, " ").replace(ANY, " ")))
      return minutes;
    if (left.search(words(MORE)) >= 0 && !tidy(order.replace(AROUND, " "))) return minutes;
    if (left.search(words(`${MORE}|${FOR}`)) >= 0 && commandIn(order, l) === "play") return minutes;
  }
  return null;
}
