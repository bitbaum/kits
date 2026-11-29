/**
 * Proof on a real app, without touching it.
 *
 * test/fixtures/biaslens/rewrite-copy.ts is BiasLens's rewrite studio copy
 * table as the app ships it (the file's header says which commit): three
 * hand-written languages of strings and small functions, and a Swiss German
 * derived by its own `swiss()` walk. test/fixtures/biaslens/messages/*.json
 * is the same copy as ICU messages — drafted by `toIcu`, with the one plural
 * written by hand.
 *
 * Every entry, in all four languages, is asked of both. They must say the
 * same thing. The two places where they do not are asserted as differences,
 * so they cannot drift unnoticed either.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { createMessages, defineLanguages } from "@bitbaum/langkit";
import { checkMessages } from "@bitbaum/langkit/check";
import { toIcu } from "@bitbaum/langkit/migrate";

import { rewriteCopy } from "./fixtures/biaslens/rewrite-copy.ts";

const read = (locale) =>
  JSON.parse(
    readFileSync(new URL(`./fixtures/biaslens/messages/${locale}.json`, import.meta.url), "utf8"),
  );

// BiasLens's OUTPUT_LANGUAGES: en, de, de-CH, fr. No de-CH file exists.
const languages = defineLanguages({ locales: ["en", "de", "de-CH", "fr"], defaultLocale: "en" });
const tables = { en: read("en"), de: read("de"), fr: read("fr") };
const messages = createMessages({
  languages,
  tables,
  onError: (error) => {
    throw error;
  },
});

/** The parameter names of `(a, b) => …`, which are the ICU argument names. */
const parameters = (fn) =>
  fn
    .toString()
    .match(/^\(?([^)=]*)\)?\s*=>/)[1]
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

const TEXT = ["Hannah Arendt", "Neue Zürcher Zeitung", "Le Temps"];
const NUMBERS = [1, 2, 5, 21, 100, 1200];

/** Argument lists to try: every parameter text, then every parameter a number. */
function samples(names) {
  return [
    ...TEXT.map((text, i) => names.map((_, j) => TEXT[(i + j) % TEXT.length])),
    ...NUMBERS.map((n) => names.map((_, j) => n + j)),
  ];
}

/** Every entry of the hand-written table: [dotted key, string or function]. */
function entries(table, prefix = "") {
  return Object.entries(table).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "object" ? entries(value, path) : [[path, value]];
  });
}

const NAMED = Object.fromEntries(entries(rewriteCopy("de")));

for (const locale of languages.locales) {
  test(`${locale}: every entry of rewrite-copy says the same through langkit`, () => {
    const t = messages.translator(locale);
    let strings = 0;
    let calls = 0;
    for (const [key, original] of entries(rewriteCopy(locale))) {
      if (typeof original === "string") {
        assert.equal(t(key), original, key);
        strings++;
        continue;
      }
      // The Swiss table's functions are swiss()'s wrappers, `(...args) =>`;
      // their parameters are the German ones.
      const names = parameters(NAMED[key]);
      for (const args of samples(names)) {
        const values = Object.fromEntries(names.map((name, i) => [name, args[i]]));
        assert.equal(t(key, values), original(...args), `${key}(${args.join(", ")})`);
        calls++;
      }
    }
    // The whole table, not a corner of it: 91 strings and 16 functions.
    assert.equal(strings, 91);
    assert.equal(calls, 16 * (TEXT.length + NUMBERS.length));
  });
}

test("the Swiss variant is derived, and differs from German exactly where ß stood", () => {
  const de = entries(rewriteCopy("de")).filter(([, v]) => typeof v === "string");
  const t = messages.translator("de-CH");
  const respelled = de.filter(([key, german]) => t(key) !== german);
  assert.deepEqual(
    respelled.map(([key]) => key),
    ["notes.explain.assumed", "notes.close", "notes.none", "ownApp.supplied"],
  );
  for (const [key, german] of respelled) {
    assert.ok(german.includes("ß"), key);
    assert.equal(t(key), german.replaceAll("ß", "ss"), key);
  }
  assert.equal(t("notes.close"), "Schliessen");
  assert.equal(messages.translator("de")("notes.close"), "Schließen");
  assert.equal(Object.keys(tables).includes("de-CH"), false);
});

test("difference 1: langkit respells the sentence, not the name put into it", () => {
  // BiasLens's swiss() respells whatever the function returns, so a person
  // called Weiß is renamed on Swiss pages. langkit leaves arguments alone.
  assert.equal(rewriteCopy("de-CH").by.aiName("Alice Weiß"), "KI-Alice Weiss");
  assert.equal(messages.translator("de-CH")("by.aiName", { name: "Alice Weiß" }), "KI-Alice Weiß");
  // The sentence around the name is respelled by both.
  const brought = messages.translator("de-CH")("by.brought", { author: "A", voice: "B" });
  assert.equal(brought, rewriteCopy("de-CH").by.brought("A", "B"));
  assert.match(brought, /ausserhalb/);
});

test("difference 2: French counts zero as singular", () => {
  // The table's `count === 1 ? '' : 's'` writes "0 résultats"; French plural
  // rules (CLDR, which Intl and ICU follow) make 0 singular.
  assert.match(rewriteCopy("fr").evidence(0), /^Cite 0 résultats /);
  assert.match(messages.translator("fr")("evidence", { count: 0 }), /^Cite 0 résultat /);
  // English and German agree with the table at zero as everywhere else.
  for (const locale of ["en", "de", "de-CH"]) {
    assert.equal(
      messages.translator(locale)("evidence", { count: 0 }),
      rewriteCopy(locale).evidence(0),
    );
  }
});

test("the three message files pass langkit check", () => {
  const result = checkMessages({ source: "en", tables });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.counts, { en: 107, de: 107, fr: 107 });
});

test("the message files are what toIcu drafts from the table, plus the one plural", () => {
  for (const locale of ["en", "de", "fr"]) {
    const draft = toIcu(rewriteCopy(locale));
    assert.deepEqual(draft.manual, ["evidence"], locale);
    const { evidence, ...rest } = tables[locale];
    assert.match(evidence, /\{count, plural, one \{/);
    assert.deepEqual(rest, draft.messages, locale);
  }
});
