import { test } from "node:test";
import assert from "node:assert/strict";

import {
  LANGUAGES,
  LOCALE_COOKIE,
  defineLanguages,
  matchLocale,
  parseAcceptLanguage,
  pickLocale,
} from "@bitbaum/langkit";

const biaslens = defineLanguages({ locales: ["en", "de", "de-CH", "fr"], defaultLocale: "en" });
const sink = defineLanguages({
  locales: ["en", "de-CH", "fr", "tr", "zh", "ja", "ko"],
  defaultLocale: "en",
});
const heidi = defineLanguages({
  locales: ["de", "gsw", "fr", "it", "rm", "en", "ru"],
  defaultLocale: "de",
  formatTags: { de: "de-CH", fr: "fr-CH", it: "it-CH" },
});

test("every language names itself, in English too, and says how it is read", () => {
  for (const [code, info] of Object.entries(LANGUAGES)) {
    assert.ok(info.name.trim(), code);
    assert.ok(info.english.trim(), code);
    assert.ok(info.dir === "ltr" || info.dir === "rtl", code);
    // A code Intl does not know cannot format a date or choose a plural.
    assert.doesNotThrow(() => new Intl.PluralRules(code), code);
  }
  assert.equal(LANGUAGES.ar.dir, "rtl");
  assert.equal(LANGUAGES.fa.dir, "rtl");
});

test("a variant names the language it is spelled from, and that language exists", () => {
  for (const [code, info] of Object.entries(LANGUAGES)) {
    if (!info.variantOf) continue;
    assert.ok(LANGUAGES[info.variantOf], `${code} → ${info.variantOf}`);
    assert.equal(typeof info.spell, "function", code);
  }
});

test("an app's list answers the questions each app answered for itself", () => {
  assert.deepEqual(biaslens.locales, ["en", "de", "de-CH", "fr"]);
  assert.equal(biaslens.name("de-CH"), "Deutsch (Schweiz)");
  assert.equal(biaslens.english("fr"), "French");
  assert.deepEqual(sink.html("zh"), { lang: "zh-Hans", dir: "ltr" });
  assert.equal(heidi.formatTag("de"), "de-CH");
  assert.equal(heidi.formatTag("ru"), "ru");
  assert.equal(biaslens.isLocale("de-CH"), true);
  assert.equal(biaslens.isLocale("it"), false);
  assert.equal(biaslens.isLocale(undefined), false);
});

test("fallbacks: the language, what it is a variant of, the default", () => {
  assert.deepEqual(biaslens.fallbacks("de-CH"), ["de-CH", "de", "en"]);
  assert.deepEqual(biaslens.fallbacks("fr"), ["fr", "en"]);
  assert.deepEqual(biaslens.fallbacks("en"), ["en"]);
  assert.deepEqual(sink.fallbacks("de-CH"), ["de-CH", "de", "en"]);
});

test("a list with an unknown language, a repeat or a foreign default is refused", () => {
  assert.throws(() => defineLanguages({ locales: ["en", "xx"], defaultLocale: "en" }), /xx/);
  assert.throws(() => defineLanguages({ locales: ["en", "en"], defaultLocale: "en" }), /twice/);
  assert.throws(() => defineLanguages({ locales: ["en"], defaultLocale: "de" }), /default/);
  const custom = defineLanguages({
    locales: ["en", "pt"],
    defaultLocale: "en",
    custom: { pt: { name: "Português", english: "Portuguese", dir: "ltr" } },
  });
  assert.equal(custom.name("pt"), "Português");
});

test("Accept-Language: most wanted first, q=0 and * dropped, order kept on a tie", () => {
  assert.deepEqual(parseAcceptLanguage("fr-CH, fr;q=0.9, en;q=0.8, de;q=0.7, *;q=0.5"), [
    "fr-CH",
    "fr",
    "en",
    "de",
  ]);
  assert.deepEqual(parseAcceptLanguage("en;q=0.2, de;q=0.9, it;q=0"), ["de", "en"]);
  assert.deepEqual(parseAcceptLanguage(""), []);
  assert.deepEqual(parseAcceptLanguage(null), []);
  assert.deepEqual(parseAcceptLanguage("de;q=abc, en"), ["en"]);
});

test("one tag: itself, its language, the written form of a spoken one, the only variant", () => {
  assert.equal(matchLocale(biaslens, "de-CH"), "de-CH");
  assert.equal(matchLocale(biaslens, "DE-ch"), "de-CH");
  assert.equal(matchLocale(biaslens, "de-AT"), "de");
  assert.equal(matchLocale(biaslens, "gsw"), "de-CH");
  assert.equal(matchLocale(biaslens, "gsw-CH"), "de-CH");
  assert.equal(matchLocale(heidi, "gsw-CH"), "gsw");
  assert.equal(matchLocale(sink, "de"), "de-CH");
  assert.equal(matchLocale(sink, "de-DE"), "de-CH");
  assert.equal(matchLocale(sink, "zh-TW"), "zh");
  assert.equal(matchLocale(biaslens, "it"), undefined);
  assert.equal(matchLocale(biaslens, ""), undefined);
});

test("the order is choice, browser, content, default", () => {
  const all = { chosen: "fr", acceptLanguage: "de-CH,de;q=0.9", content: "de" };
  assert.deepEqual(pickLocale(biaslens, all), { locale: "fr", source: "choice" });
  assert.deepEqual(pickLocale(biaslens, { ...all, chosen: null }), {
    locale: "de-CH",
    source: "browser",
  });
  assert.deepEqual(pickLocale(biaslens, { acceptLanguage: "it,es;q=0.8", content: "de" }), {
    locale: "de",
    source: "content",
  });
  assert.deepEqual(pickLocale(biaslens, { acceptLanguage: "it" }), {
    locale: "en",
    source: "default",
  });
  assert.deepEqual(pickLocale(biaslens), { locale: "en", source: "default" });
  // A choice that is not one of the app's languages is no choice.
  assert.equal(pickLocale(biaslens, { chosen: "xx", content: "fr" }).source, "content");
});

test("it picks what BiasLens's languageFromLocales picked from navigator.languages", () => {
  // bitbaum/biaslens src/lib/config/languages.ts at c3497b7, copied as the reference.
  function languageFromLocales(locales) {
    for (const locale of locales) {
      const lower = locale.toLowerCase();
      if (lower === "de-ch" || lower === "gsw" || lower.startsWith("gsw-")) return "de-CH";
      if (lower.startsWith("de")) return "de";
      if (lower.startsWith("fr")) return "fr";
      if (lower.startsWith("en")) return "en";
    }
    return "en";
  }
  const cases = [
    ["de-CH", "de", "en"],
    ["gsw"],
    ["gsw-CH", "fr"],
    ["de-AT"],
    ["de"],
    ["fr-CH", "de-CH"],
    ["en-GB"],
    ["it", "fr-FR"],
    ["ja", "ko"],
    [],
  ];
  for (const browser of cases) {
    assert.equal(pickLocale(biaslens, { browser }).locale, languageFromLocales(browser), browser);
  }
});

test("the cookie is the one next-intl already writes", () => {
  assert.equal(LOCALE_COOKIE, "NEXT_LOCALE");
});

test("Portuguese: Brazil has its own table, and serves every Portuguese reader when alone", () => {
  const klangy = defineLanguages({ locales: ["en", "pt-BR"], defaultLocale: "en" });
  assert.equal(klangy.name("pt-BR"), "Português (Brasil)");
  assert.deepEqual(klangy.fallbacks("pt-BR"), ["pt-BR", "en"]);
  assert.deepEqual(klangy.html("pt-BR"), { lang: "pt-BR", dir: "ltr" });
  assert.equal(matchLocale(klangy, "pt-PT"), "pt-BR");
  assert.equal(matchLocale(klangy, "pt"), "pt-BR");
});
