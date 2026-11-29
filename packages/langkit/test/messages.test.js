import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createMessages,
  defineLanguages,
  spellTree,
  swissGerman,
  withFallback,
} from "@bitbaum/langkit";

const languages = defineLanguages({
  locales: ["en", "de", "de-CH", "fr", "ru"],
  defaultLocale: "en",
  formatTags: { "de-CH": "de-CH", fr: "fr-CH" },
});

const en = {
  nav: { close: "Close", outside: "Written outside the app." },
  quote: "He said “no”.",
  days: "{count, plural, one {# day} other {# days}}",
  price: "Costs {amount, number, ::currency/CHF}",
  onlyEnglish: "Not translated yet.",
  rich: "Read <b>this</b> first.",
};
const de = {
  nav: { close: "Schließen", outside: "Außerhalb der App geschrieben." },
  quote: "Er sagte „nein“.",
  days: "{count, plural, one {# Tag} other {# Tage}}",
  price: "Kostet {amount, number, ::currency/CHF}",
};
const fr = { nav: { close: "Fermer" }, days: "{count, plural, one {# jour} other {# jours}}" };
const ru = {
  days: "{count, plural, one {# день} few {# дня} many {# дней} other {# дня}}",
};

const strict = (error) => {
  throw error;
};
const messages = createMessages({ languages, tables: { en, de, fr, ru }, onError: strict });

test("Swiss German is German respelled: ss for ß, guillemets for low-high quotes", () => {
  assert.equal(swissGerman("Schließen"), "Schliessen");
  assert.equal(swissGerman("Er sagte „nein“ und „doch”."), "Er sagte «nein» und «doch».");
  // A quotation mark with no partner on its line is left for a person.
  assert.equal(swissGerman("„offen\nzu“"), "„offen\nzu“");
  const t = messages.translator("de-CH");
  assert.equal(t("nav.close"), "Schliessen");
  assert.equal(t("nav.outside"), "Ausserhalb der App geschrieben.");
  assert.equal(t("quote"), "Er sagte «nein».");
  // German itself is untouched.
  assert.equal(messages.translator("de")("nav.close"), "Schließen");
});

test("a variant has no table of its own, and its table is never a second translation", () => {
  assert.deepEqual(messages.table("de-CH").nav, {
    close: "Schliessen",
    outside: "Ausserhalb der App geschrieben.",
  });
  assert.equal(messages.table("de-CH"), messages.table("de-CH"));
});

test("a message a translation has not reached is the default language's sentence", () => {
  assert.equal(messages.translator("fr")("nav.outside"), "Written outside the app.");
  assert.equal(messages.translator("de-CH")("onlyEnglish"), "Not translated yet.");
  assert.equal(messages.translator("fr", "nav")("close"), "Fermer");
});

test("plurals follow the language's own rules", () => {
  const forms = (locale) =>
    [1, 2, 5, 21].map((count) => messages.translator(locale)("days", { count }));
  assert.deepEqual(forms("en"), ["1 day", "2 days", "5 days", "21 days"]);
  assert.deepEqual(forms("de-CH"), ["1 Tag", "2 Tage", "5 Tage", "21 Tage"]);
  assert.deepEqual(forms("ru"), ["1 день", "2 дня", "5 дней", "21 день"]);
});

test("numbers and dates use the tag the app set for the language", () => {
  const when = new Date("2026-11-29T12:00:00Z");
  const swiss = messages.formatter("de-CH");
  // The Swiss thousands mark is ’ or ' depending on the ICU data Node was built with.
  assert.match(swiss.number(1234567.5), /^1[’']234[’']567\.5$/);
  assert.equal(
    swiss.dateTime(when, { dateStyle: "long", timeZone: "Europe/Zurich" }),
    "29. November 2026",
  );
  assert.equal(messages.formatter("en").number(1234567.5), "1,234,567.5");
  assert.equal(swiss.list(["a", "b", "c"]), "a, b und c");
  const now = new Date("2026-11-29T13:00:00Z");
  assert.equal(messages.formatter("de", { now }).relativeTime(when), "vor 1 Stunde");
  assert.match(messages.translator("de-CH")("price", { amount: 1200 }), /CHF\s1[’']200\.00/);
});

test("rich text keeps the sentence whole and lets the page supply the tag", () => {
  assert.equal(
    messages.translator("en").markup("rich", { b: (chunks) => `<strong>${chunks}</strong>` }),
    "Read <strong>this</strong> first.",
  );
});

test("a missing key reaches the app's onError", () => {
  assert.throws(() => messages.translator("en")("nav.nope"), /MISSING_MESSAGE/);
});

test("spelling can be set for a whole language: an app whose German is Swiss throughout", () => {
  const app = defineLanguages({ locales: ["en", "de"], defaultLocale: "en" });
  const swiss = createMessages({
    languages: app,
    tables: { en, de },
    spelling: { de: swissGerman },
  });
  assert.equal(swiss.translator("de")("nav.close"), "Schliessen");
});

test("a table for a language that is not listed is refused; a variant's base is welcome", () => {
  const app = defineLanguages({ locales: ["en", "de-CH"], defaultLocale: "en" });
  assert.throws(() => createMessages({ languages: app, tables: { en, it: {} } }), /"it"/);
  const ok = createMessages({ languages: app, tables: { en, de } });
  assert.equal(ok.translator("de-CH")("nav.close"), "Schliessen");
});

test("withFallback fills holes at any depth and leaves both inputs alone", () => {
  const base = { a: { b: "B", c: "C" }, d: "D" };
  const over = { a: { b: "b" } };
  assert.deepEqual(withFallback(base, over), { a: { b: "b", c: "C" }, d: "D" });
  assert.deepEqual(base, { a: { b: "B", c: "C" }, d: "D" });
});

test("spellTree respells what a function returns, for tables not converted yet", () => {
  const table = { close: "Schließen", by: (name) => `Außer ${name}`, n: 3 };
  const out = spellTree(table, swissGerman);
  assert.equal(out.close, "Schliessen");
  assert.equal(out.by("Groß"), "Ausser Gross");
  assert.equal(out.n, 3);
});
