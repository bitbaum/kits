/**
 * What an app sees through the published types. Compiled by `typecheck`,
 * never run: each `@ts-expect-error` is a mistake that must not compile.
 */
import { createMessages, defineLanguages, pickLocale, pseudoLocalize } from "@bitbaum/langkit";
import { createFormatter, format } from "@bitbaum/langkit/format";

const languages = defineLanguages({ locales: ["en", "de", "de-CH", "fr"], defaultLocale: "en" });

const en = {
  title: "Rewrite studio",
  by: { ask: "Write AI {name}’s answer" },
  evidence: "Cites {count, plural, one {# finding} other {# findings}}.",
} as const;

const messages = createMessages({
  languages,
  tables: { en, de: { title: "Umschreib-Studio" } },
});

const t = messages.translator("de-CH");
export const ok: string[] = [
  t("title"),
  t("by.ask", { name: "Ada" }),
  t("evidence", { count: 2 }),
  messages.translator("fr", "by")("ask", { name: "Ada" }),
];

// @ts-expect-error a key that is not in the default language's table
t("titel");
// @ts-expect-error a message that takes {name} cannot be called without it
t("by.ask");
// @ts-expect-error not one of this app's languages
messages.translator("it");
// @ts-expect-error the default language must be in the list
defineLanguages({ locales: ["en", "de"], defaultLocale: "fr" });

export const picked: "en" | "de" | "de-CH" | "fr" = pickLocale(languages, { chosen: "de" }).locale;

// Test languages: listed like any other, made from the default language.
const withPseudo = defineLanguages({ locales: ["en", "en-XA", "ar-XB"], defaultLocale: "en" });
export const rtl: "ltr" | "rtl" = withPseudo.dir("ar-XB");
export const longer: { title: string } = pseudoLocalize({ title: "Title" }, "en-XA");
// @ts-expect-error only en-XA and ar-XB are pseudo-locales
pseudoLocalize("Title", "fr");

// The browser formatter: a string in, a string out; a tag takes a function.
export const formatted: string = format("{n, plural, one {# day} other {# days}}", { n: 2 }, "de");
const page = createFormatter({ locale: "de", messages: { Hello: "Hallo <b>{name}</b>" } });
export const said: string = page("Hello", { name: "Ada", b: (words) => `<b>${words}</b>` });
// @ts-expect-error a value is a string, number, date or a tag function, not an object
format("{n}", { n: { nested: true } });
