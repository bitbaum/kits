/**
 * When the music should end, said in words: "stop in 20 minutes", "nach diesem
 * Lied aufhören", "encore une demi-heure", "sleep timer, 45 minutes". It is
 * said of what plays; a length of time beside a feeling ("20 minutes of calm")
 * is a wish for so much music (`readWish`).
 */
import { minutesOf } from "./ask.js";
import { commandIn, kernel, words } from "./command.js";
import { plain } from "./names.js";
import { LANGS, langFrom, saidIn } from "./said.js";

/** Minutes from now, the end of the piece that plays, or not after all ("don't stop"). */
export type Ending = number | "piece" | "never";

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
const MORE = "another|more|noch|weitere|encore|de plus|otr[oa]s|mas|mais";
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
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const without = (s: string, list: string) => tidy(s.replace(words(list), " "));

export function endingIn(text: string, lang = "en"): Ending | null {
  const own = langFrom(lang);
  const all = kernel(text);
  if (tidy(all.replace(NEVER, " ")) === "" && all) return "never";
  const isStop = (s: string, l: string) => s !== "" && commandIn(s, l) === "stop";
  for (const l of [own, ...LANGS.filter((x) => x !== own)]) {
    const g = saidIn(l).lexicon.grammar;
    if (!g) continue;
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
    if (left.search(words(MORE)) >= 0 && !order) return minutes;
    if (left.search(words(`${MORE}|${FOR}`)) >= 0 && commandIn(order, l) === "play") return minutes;
  }
  return null;
}
