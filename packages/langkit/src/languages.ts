/**
 * The languages the fleet writes in, and what is true of each wherever it is
 * used: its own name, its English name (for a model's instruction), the way it
 * is read, and — for a regional variant — the language it is spelled from.
 *
 * An app does not offer all of these. It names the ones it has with
 * `defineLanguages`, and everything else (the switcher, the picker, the
 * message tables, the check) reads that one list.
 */
import { pseudoLocalize } from "./pseudo.js";
import { swissGerman, type Spelling } from "./spelling.js";

export interface LanguageInfo {
  /** The language named in itself, as a switcher shows it. */
  name: string;
  /** The language named in English, e.g. for the instruction a model is given. */
  english: string;
  dir: "ltr" | "rtl";
  /**
   * A regional variant of another language: it has no table of its own. Its
   * messages are that language's, passed through `spell`.
   */
  variantOf?: string;
  spell?: Spelling;
  /** `<html lang>` when it is not the code itself (zh → zh-Hans). */
  htmlLang?: string;
  /** The tag `Intl` formats with when it is not the code (an app's `formatTags` wins). */
  formatTag?: string;
}

/**
 * Every language some app in the fleet serves (docs/survey.md, 2026-11-29).
 * `gsw` (Swiss German, the spoken language) is a language with its own table;
 * `de-CH` (Swiss Standard German) is German respelled. `pt-BR` has its own
 * table too: Brazil and Portugal differ in words, not only in spelling.
 */
export const LANGUAGES = {
  en: { name: "English", english: "English", dir: "ltr" },
  de: { name: "Deutsch", english: "German", dir: "ltr" },
  "de-CH": {
    name: "Deutsch (Schweiz)",
    english: "Swiss Standard German",
    dir: "ltr",
    variantOf: "de",
    spell: swissGerman,
  },
  gsw: { name: "Schwiizerdütsch", english: "Swiss German", dir: "ltr" },
  fr: { name: "Français", english: "French", dir: "ltr" },
  it: { name: "Italiano", english: "Italian", dir: "ltr" },
  rm: { name: "Rumantsch", english: "Romansh", dir: "ltr" },
  es: { name: "Español", english: "Spanish", dir: "ltr" },
  pt: { name: "Português", english: "Portuguese", dir: "ltr" },
  "pt-BR": { name: "Português (Brasil)", english: "Brazilian Portuguese", dir: "ltr" },
  ru: { name: "Русский", english: "Russian", dir: "ltr" },
  uk: { name: "Українська", english: "Ukrainian", dir: "ltr" },
  tr: { name: "Türkçe", english: "Turkish", dir: "ltr" },
  sq: { name: "Shqip", english: "Albanian", dir: "ltr" },
  so: { name: "Soomaali", english: "Somali", dir: "ltr" },
  ti: { name: "ትግርኛ", english: "Tigrinya", dir: "ltr" },
  ar: { name: "العربية", english: "Arabic", dir: "rtl" },
  fa: { name: "فارسی", english: "Persian", dir: "rtl" },
  ja: { name: "日本語", english: "Japanese", dir: "ltr" },
  ko: { name: "한국어", english: "Korean", dir: "ltr" },
  zh: { name: "中文", english: "Chinese", dir: "ltr", htmlLang: "zh-Hans" },
} as const satisfies Record<string, LanguageInfo>;

export type LanguageCode = keyof typeof LANGUAGES;

/**
 * Test languages, made from the default language's messages (see
 * `pseudoLocalize`): list one in `defineLanguages` and it has a table with no
 * file, the way `de-CH` has. Kept out of LANGUAGES, so code that lists every
 * real language never offers a test one.
 */
export const PSEUDO_LANGUAGES = {
  "en-XA": {
    name: "Ëñĝļîšĥ (accented)",
    english: "Pseudo-English: accented, 40% longer",
    dir: "ltr",
    variantOf: "en",
    spell: (text: string) => pseudoLocalize(text, "en-XA"),
    formatTag: "en",
  },
  "ar-XB": {
    name: "RTL (test)",
    english: "Pseudo-RTL: the default language written right to left",
    dir: "rtl",
    variantOf: "en",
    spell: (text: string) => pseudoLocalize(text, "ar-XB"),
    formatTag: "en",
  },
} as const satisfies Record<string, LanguageInfo>;

export interface LanguagesOptions<L extends string, D extends L> {
  /** The languages this app serves, in the order a switcher lists them. */
  locales: readonly L[];
  /** The language every message exists in, and the last fallback. */
  defaultLocale: D;
  /**
   * A language this list does not know yet, or a different fact about one it
   * does. Adding it to LANGUAGES here is better: the next app needs it too.
   */
  custom?: Partial<Record<L, LanguageInfo>>;
  /**
   * The tag dates and numbers are formatted with, where it is not the code:
   * `{ de: 'de-CH', fr: 'fr-CH' }` for an app whose readers are in Switzerland.
   */
  formatTags?: Partial<Record<L, string>>;
}

export interface Languages<L extends string = string, D extends L = L> {
  readonly locales: readonly L[];
  readonly defaultLocale: D;
  isLocale(value: unknown): value is L;
  info(locale: L): LanguageInfo;
  /** The language named in itself. */
  name(locale: L): string;
  english(locale: L): string;
  dir(locale: L): "ltr" | "rtl";
  /** `lang` and `dir` for `<html>` or any element written in this language. */
  html(locale: L): { lang: string; dir: "ltr" | "rtl" };
  /** The BCP 47 tag `Intl` formats dates, numbers and plurals with. */
  formatTag(locale: L): string;
  /**
   * Where a message is looked for, in order: the language, the language it is
   * a variant of, the default. `de-CH` → `['de-CH', 'de', 'en']`.
   */
  fallbacks(locale: L): string[];
  /** The spelling rule of a variant; the identity for a language of its own. */
  spell(locale: L, text: string): string;
}

export function defineLanguages<const L extends string, const D extends L>(
  options: LanguagesOptions<L, D>,
): Languages<L, D> {
  const { locales, defaultLocale, custom = {}, formatTags = {} } = options;
  const known = LANGUAGES as Record<string, LanguageInfo>;
  const pseudo = PSEUDO_LANGUAGES as Record<string, LanguageInfo>;
  const table = new Map<string, LanguageInfo>();
  for (const locale of locales) {
    const info =
      (custom as Record<string, LanguageInfo | undefined>)[locale] ??
      known[locale] ??
      // A test language is made from this app's default language, whichever it is.
      (pseudo[locale] && {
        ...pseudo[locale],
        variantOf: defaultLocale,
        formatTag:
          (formatTags as Record<string, string | undefined>)[defaultLocale] ?? defaultLocale,
      });
    if (!info) {
      throw new Error(
        `langkit: "${locale}" is not a language langkit knows. Add it to LANGUAGES, or pass it in \`custom\`.`,
      );
    }
    table.set(locale, info);
  }
  if (new Set(locales).size !== locales.length) {
    throw new Error("langkit: a language is listed twice.");
  }
  if (!table.has(defaultLocale)) {
    throw new Error(`langkit: the default language "${defaultLocale}" is not in the list.`);
  }
  const info = (locale: L): LanguageInfo => {
    const found = table.get(locale);
    if (!found) throw new Error(`langkit: "${locale}" is not one of this app's languages.`);
    return found;
  };
  return {
    locales,
    defaultLocale,
    isLocale: (value): value is L => typeof value === "string" && table.has(value),
    info,
    name: (locale) => info(locale).name,
    english: (locale) => info(locale).english,
    dir: (locale) => info(locale).dir,
    html: (locale) => ({ lang: info(locale).htmlLang ?? locale, dir: info(locale).dir }),
    formatTag: (locale) =>
      (formatTags as Record<string, string | undefined>)[locale] ??
      table.get(locale)?.formatTag ??
      locale,
    fallbacks: (locale) => {
      const chain: string[] = [locale];
      const base = info(locale).variantOf;
      if (base && !chain.includes(base)) chain.push(base);
      if (!chain.includes(defaultLocale)) chain.push(defaultLocale);
      return chain;
    },
    spell: (locale, text) => info(locale).spell?.(text) ?? text,
  };
}
