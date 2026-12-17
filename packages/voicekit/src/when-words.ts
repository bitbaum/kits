/** The words the rules know, per language. Regex source, matched case-insensitively. */
import type { Lang } from "./types.ts";

export type Part = "morning" | "noon" | "afternoon" | "evening" | "night";

export interface LangWords {
  /** January..December, each an alternation. */
  months: string[];
  /** Sunday..Saturday. */
  weekdays: string[];
  /** Longest first: "the day before yesterday" before "yesterday". */
  relative: { re: string; days: number; part?: Part }[];
  /** A part of the day, read only next to a date. */
  parts: { re: string; part: Part }[];
  /** Words next to a weekday that point to the future: no date is resolved. */
  future: string;
  /** A number that says it is a time ("14 Uhr", "3 pm"): group "h", optional "min". */
  times: string[];
  /** A preposition and a number ("um 3"): a time only if nothing else is being counted. */
  atTimes: string[];
  /** Between an hour and the part of day that follows it ("3 de la tarde"). */
  link: string;
  /** Suffixes that glue a part of day to a weekday ("Montagabend"). */
  compound?: { re: string; part: Part }[];
  /** 24-hour speech: "3 Uhr" means 03:00 unless a part of day says otherwise. */
  clock24: boolean;
}

const H = "(?<h>\\d{1,2})";
const HM = "(?<h>\\d{1,2})(?:[:.h](?<min>\\d{2}))?";

export const WORDS: Record<Lang, LangWords> = {
  de: {
    months: [
      "januar|jänner",
      "februar|feber",
      "märz",
      "april",
      "mai",
      "juni",
      "juli",
      "august",
      "september",
      "oktober",
      "november",
      "dezember",
    ],
    weekdays: [
      "sonntag",
      "montag",
      "dienstag",
      "mittwoch",
      "donnerstag",
      "freitag",
      "samstag|sonnabend",
    ],
    relative: [
      { re: "vorgestern", days: -2 },
      { re: "gestern nacht|letzte nacht|letzter nacht", days: -1, part: "night" },
      { re: "gestern", days: -1 },
      { re: "heute", days: 0 },
    ],
    parts: [
      { re: "vormittags?|morgens?|in der früh|früh", part: "morning" },
      { re: "nachmittags?", part: "afternoon" },
      { re: "mittags?", part: "noon" },
      { re: "abends?", part: "evening" },
      { re: "nachts?", part: "night" },
    ],
    future: "nächste[nmr]?|kommende[nmr]?",
    times: [`${H}(?:[:.](?<min>\\d{2}))?\\s*uhr(?:\\s*(?<min2>\\d{2}))?`],
    atTimes: [`um\\s+${HM}`],
    link: "am|in der",
    compound: [
      { re: "morgen|vormittag", part: "morning" },
      { re: "nachmittag", part: "afternoon" },
      { re: "mittag", part: "noon" },
      { re: "abend", part: "evening" },
      { re: "nacht", part: "night" },
    ],
    clock24: true,
  },
  en: {
    months: [
      "january",
      "february",
      "march",
      "april",
      "may",
      "june",
      "july",
      "august",
      "september",
      "october",
      "november",
      "december",
    ],
    weekdays: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"],
    relative: [
      { re: "(?:the )?day before yesterday", days: -2 },
      { re: "last night|yesterday night", days: -1, part: "night" },
      { re: "yesterday", days: -1 },
      { re: "this morning", days: 0, part: "morning" },
      { re: "this afternoon", days: 0, part: "afternoon" },
      { re: "this evening|tonight", days: 0, part: "evening" },
      { re: "today", days: 0 },
    ],
    parts: [
      { re: "morning", part: "morning" },
      { re: "noon|lunchtime|midday", part: "noon" },
      { re: "afternoon", part: "afternoon" },
      { re: "evening", part: "evening" },
      { re: "night", part: "night" },
    ],
    future: "next|coming",
    times: [`${HM}\\s*(?<ampm>a\\.?m\\.?|p\\.?m\\.?)`, `${H}\\s*o'clock`],
    atTimes: [`(?:at|around)\\s+${HM}`],
    link: "in the|at",
    clock24: false,
  },
  fr: {
    months: [
      "janvier",
      "février",
      "mars",
      "avril",
      "mai",
      "juin",
      "juillet",
      "août",
      "septembre",
      "octobre",
      "novembre",
      "décembre",
    ],
    weekdays: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
    relative: [
      { re: "avant[- ]hier", days: -2 },
      { re: "la nuit dernière", days: -1, part: "night" },
      { re: "hier", days: -1 },
      { re: "ce matin", days: 0, part: "morning" },
      { re: "cet après[- ]midi", days: 0, part: "afternoon" },
      { re: "ce soir", days: 0, part: "evening" },
      { re: "aujourd['’]hui", days: 0 },
    ],
    parts: [
      { re: "matin(?:ée)?", part: "morning" },
      { re: "après[- ]midi", part: "afternoon" },
      { re: "midi", part: "noon" },
      { re: "soir(?:ée)?", part: "evening" },
      { re: "nuit", part: "night" },
    ],
    future: "prochain",
    times: [`${H}\\s*(?:heures?|h)(?:\\s*(?<min>\\d{2}))?`],
    atTimes: [`à\\s+${HM}`],
    link: "du|de l['’]|le|ce",
    clock24: true,
  },
  it: {
    months: [
      "gennaio",
      "febbraio",
      "marzo",
      "aprile",
      "maggio",
      "giugno",
      "luglio",
      "agosto",
      "settembre",
      "ottobre",
      "novembre",
      "dicembre",
    ],
    weekdays: ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"],
    relative: [
      { re: "l['’]altro ieri|l['’]altroieri|avantieri|ieri l['’]altro", days: -2 },
      { re: "ieri notte|la notte scorsa", days: -1, part: "night" },
      { re: "ieri", days: -1 },
      { re: "stamattina|stamane", days: 0, part: "morning" },
      { re: "stasera", days: 0, part: "evening" },
      { re: "oggi", days: 0 },
    ],
    parts: [
      { re: "mattin[ao]|mattinata", part: "morning" },
      { re: "mezzogiorno", part: "noon" },
      { re: "pomeriggio", part: "afternoon" },
      { re: "sera(?:ta)?", part: "evening" },
      { re: "notte", part: "night" },
    ],
    future: "prossim[oa]",
    times: [`(?:alle ore|ore)\\s+${HM}`],
    atTimes: [`alle\\s+${HM}`],
    link: "di|del|della",
    clock24: true,
  },
  ru: {
    months: [
      "января",
      "февраля",
      "марта",
      "апреля",
      "мая",
      "июня",
      "июля",
      "августа",
      "сентября",
      "октября",
      "ноября",
      "декабря",
    ],
    weekdays: [
      "воскресенье",
      "понедельник",
      "вторник",
      "среду|среда",
      "четверг",
      "пятницу|пятница",
      "субботу|суббота",
    ],
    relative: [
      { re: "позавчера", days: -2 },
      { re: "прошлой ночью|вчера ночью", days: -1, part: "night" },
      { re: "вчера", days: -1 },
      { re: "сегодня", days: 0 },
    ],
    parts: [
      { re: "утром|утра", part: "morning" },
      { re: "в полдень", part: "noon" },
      { re: "днём|днем|дня", part: "afternoon" },
      { re: "вечером|вечера", part: "evening" },
      { re: "ночью|ночи", part: "night" },
    ],
    future: "следующ(?:ий|ую|ее)|будущ(?:ий|ую|ее)",
    times: [`${H}\\s*(?:часов|часа|час)(?:\\s*(?<min>\\d{2}))?`],
    atTimes: [`в\\s+${HM}`],
    link: "",
    clock24: true,
  },
  es: {
    months: [
      "enero",
      "febrero",
      "marzo",
      "abril",
      "mayo",
      "junio",
      "julio",
      "agosto",
      "septiembre|setiembre",
      "octubre",
      "noviembre",
      "diciembre",
    ],
    weekdays: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
    relative: [
      { re: "anteayer|antes de ayer|antier", days: -2 },
      { re: "anoche|ayer por la noche", days: -1, part: "night" },
      { re: "ayer", days: -1 },
      { re: "esta mañana", days: 0, part: "morning" },
      { re: "esta tarde", days: 0, part: "afternoon" },
      { re: "esta noche", days: 0, part: "evening" },
      { re: "hoy", days: 0 },
    ],
    parts: [
      { re: "mañana|madrugada", part: "morning" },
      { re: "mediodía", part: "noon" },
      { re: "tarde", part: "afternoon" },
      { re: "noche", part: "night" },
    ],
    future: "próxim[oa]|que viene",
    times: [],
    atTimes: [`a las?\\s+${HM}`],
    link: "de la|del|por la",
    clock24: true,
  },
};
