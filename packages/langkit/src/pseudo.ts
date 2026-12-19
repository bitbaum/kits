/**
 * Pseudo-locales: test languages made from the source, for seeing a page's
 * layout in a language nobody has translated yet.
 *
 *   en-XA  accented and about 40% longer, in brackets: "⟦Ŕéàđ ţĥé þàþéŕ  ·⟧".
 *          Text that overflows, is cut off or was never put through a message
 *          shows at a glance (it is the only unaccented text on the page).
 *   ar-XB  every run of words written right to left (U+202E … U+202C), for a
 *          page served with dir="rtl": what does not mirror shows.
 *
 * Only the words change. Arguments, plural and select syntax, `#`, quoting
 * and tags (`<b>`, `<0>…</0>`, `<1/>`) are left exactly as they were, so a
 * pseudo message formats with the same values as its source. The two are the
 * ones the Tlonix site built for itself (lokios-site tools/i18n/build.py,
 * `pseudo_xa`, `pseudo_xb`): the same letters, the same length.
 */
import { parseMessage, type Part } from "./format.js";
import type { MessageTree } from "./messages.js";
import { spellTree } from "./spelling.js";

export type PseudoLocale = "en-XA" | "ar-XB";

export const PSEUDO_LOCALES: readonly PseudoLocale[] = ["en-XA", "ar-XB"];

const PLAIN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const FANCY = "àƀçđéƒĝĥîĵķļɱñöþǫŕšţûṽŵẋýžÀßÇÐÉƑĜĤÎĴĶĻṀÑÖÞǪŔŠŢÛṼŴẊÝŽ";
const ACCENT = new Map([...PLAIN].map((ch, n) => [ch, [...FANCY][n]!]));

const accent = (text: string) => text.replace(/[A-Za-z]/g, (ch) => ACCENT.get(ch) ?? ch);

/** The words of a message: each text part's span in the source, and its text. */
function words(message: string): { start: number; end: number; text: string }[] {
  const out: { start: number; end: number; text: string }[] = [];
  const walk = (parts: Part[]) => {
    for (const part of parts) {
      if (part.kind === "text") out.push({ start: part.start, end: part.end, text: part.value });
      else if (part.kind === "tag") walk(part.children);
      else if (part.kind === "plural" || part.kind === "select") {
        for (const branch of Object.values(part.options)) walk(branch);
      }
    }
  };
  try {
    walk(parseMessage(message));
  } catch {
    // Not ICU (a hand-written copy string): everything outside {…} and <…> is words.
    for (const m of message.matchAll(/[^{}<>]+|<[^>]*>|\{[^{}]*\}|[{}<>]/g)) {
      const start = m.index ?? 0;
      if (!/^[{<]/.test(m[0])) out.push({ start, end: start + m[0].length, text: m[0] });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

function pseudoMessage(message: string, locale: PseudoLocale): string {
  if (!message.trim()) return message;
  const spans = words(message);
  let out = "";
  let at = 0;
  for (const span of spans) {
    out += message.slice(at, span.start);
    // The source slice, not the parsed text: quoting ('{') stays as written.
    const raw = message.slice(span.start, span.end);
    if (locale === "en-XA") out += accent(raw);
    else out += span.text.trim() ? `‮${raw}‬` : raw;
    at = span.end;
  }
  out += message.slice(at);
  if (locale === "ar-XB") return out;
  // Longer by about 40%, as German and French run: two brackets, a space and
  // " ·" pairs that wrap like words, so the length tests wrapping, not one
  // unbreakable run.
  const length = spans.reduce((n, span) => n + [...span.text].length, 0);
  return `⟦${out} ${" ·".repeat(Math.max(1, Math.floor(length * 0.2) - 1))}⟧`;
}

/**
 * A message, or every message of a table, in a pseudo-locale.
 *
 *   pseudoLocalize("Hello {name}", "en-XA")   // "⟦Ĥéļļö {name}  ·⟧"
 *   pseudoLocalize(en, "ar-XB")               // the whole table, same keys
 */
export function pseudoLocalize(message: string, locale: PseudoLocale): string;
export function pseudoLocalize<T extends MessageTree>(table: T, locale: PseudoLocale): T;
export function pseudoLocalize(input: string | MessageTree, locale: PseudoLocale) {
  if (!PSEUDO_LOCALES.includes(locale)) {
    throw new Error(`langkit: "${locale}" is not a pseudo-locale (${PSEUDO_LOCALES.join(", ")}).`);
  }
  const one = (text: string) => pseudoMessage(text, locale);
  return typeof input === "string" ? one(input) : spellTree(input, one);
}
