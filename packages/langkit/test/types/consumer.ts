/**
 * What an app sees through the published types. Compiled by `typecheck`,
 * never run: each `@ts-expect-error` is a mistake that must not compile.
 */
import { createMessages, defineLanguages, pickLocale } from "@bitbaum/langkit";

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
