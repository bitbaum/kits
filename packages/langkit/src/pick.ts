/**
 * Which language a page is written in.
 *
 * The order is the owner's (2026-11-29) and it is the whole point: what the
 * reader chose, then what their browser asks for, then the language of the
 * content on the page, then the app's default. A choice always beats a guess.
 * The fleet had eight private copies of the Accept-Language half of this
 * (docs/survey.md); this is the one.
 */
import type { Languages } from "./languages.js";

/** The cookie next-intl reads and writes; the name most of the fleet already uses. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** A year: a language preference is not a session. */
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** The tags of an Accept-Language header, most wanted first; `q=0` and `*` dropped. */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(",")
    .map((part, index) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim(), q: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter(({ tag, q }) => tag.length > 0 && tag !== "*" && q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)
    .map(({ tag }) => tag);
}

const baseOf = (tag: string) => tag.toLowerCase().split("-")[0] ?? "";

/**
 * The app's language for one tag, or undefined.
 *
 * The tag itself (`de-CH`); else its language (`de-AT` → `de`); else the
 * language a spoken variety is written in (`gsw` → `de-CH`, then `de`: a
 * Swiss German reader gets Swiss spelling); else a regional variant of it,
 * when that is the only form the app has (`de` → `de-CH`).
 */
export function matchLocale<L extends string>(
  languages: Languages<L>,
  tag: string | null | undefined,
): L | undefined {
  if (!tag) return undefined;
  const wanted = tag.trim().toLowerCase();
  if (!wanted) return undefined;
  const { locales } = languages;
  const exact = locales.find((l) => l.toLowerCase() === wanted);
  if (exact) return exact;
  const base = baseOf(wanted);
  const language = locales.find((l) => l.toLowerCase() === base);
  if (language) return language;
  if (base === "gsw") {
    return matchLocale(languages, "de-CH") ?? matchLocale(languages, "de");
  }
  return locales.find((l) => baseOf(l) === base);
}

export interface PickInput {
  /** What the reader chose: the URL's language, else the cookie. */
  chosen?: string | null;
  /** The request's Accept-Language header. */
  acceptLanguage?: string | null;
  /** Or the browser's own list, `navigator.languages`. */
  browser?: readonly string[] | null;
  /** The language the page's content is written in (a report, an article). */
  content?: string | null;
}

export interface Picked<L extends string> {
  locale: L;
  /** Why: useful in a test, and for "shown in English because …" notices. */
  source: "choice" | "browser" | "content" | "default";
}

export function pickLocale<L extends string>(
  languages: Languages<L>,
  input: PickInput = {},
): Picked<L> {
  const chosen = matchLocale(languages, input.chosen);
  if (chosen) return { locale: chosen, source: "choice" };
  const tags = [...(input.browser ?? []), ...parseAcceptLanguage(input.acceptLanguage)];
  for (const tag of tags) {
    const match = matchLocale(languages, tag);
    if (match) return { locale: match, source: "browser" };
  }
  const content = matchLocale(languages, input.content);
  if (content) return { locale: content, source: "content" };
  return { locale: languages.defaultLocale, source: "default" };
}
