import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { createTranslator } from "use-intl/core";

import { createFormatter, format, parseMessage } from "@bitbaum/langkit/format";

/**
 * The formatter's promise: where use-intl (next-intl's engine) reads a
 * message, this formats it the same. Every row runs through both.
 */
const when = new Date(Date.UTC(2026, 11, 19, 15, 30, 5));
const bold = (words) => `<b>${words}</b>`;
const TABLE = [
  ["Hello {name}", { name: "Ada" }, ["en"]],
  ["{n} new", { n: 1234 }, ["en", "de"]],
  ["{count, plural, one {# day} other {# days}}", { count: 1 }, ["en", "de"]],
  ["{count, plural, one {# day} other {# days}}", { count: 5 }, ["en", "de"]],
  ["{count, plural, one {# day} other {# days}}", { count: 1000 }, ["en", "de", "fr"]],
  ["{count, plural, =0 {no files} one {# file} other {# files}}", { count: 0 }, ["en"]],
  [
    "{n, plural, offset:1 =0 {nobody} =1 {only {name}} one {{name} and # other} other {{name} and # others}}",
    [{ n: 0 }, { n: 1 }, { n: 2 }, { n: 3 }].map((v) => ({ ...v, name: "Ada" })),
    ["en"],
  ],
  ["{g, select, female {She} male {He} other {They}} left", { g: "female" }, ["en"]],
  ["{g, select, female {She} male {He} other {They}} left", { g: "x" }, ["en"]],
  [
    "{place, selectordinal, one {#st} two {#nd} few {#rd} other {#th}}",
    [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map((place) => ({ place })),
    ["en"],
  ],
  ["It''s '{'literal'}' and '<b>' here", {}, ["en"]],
  ["Don't stop", {}, ["en"]],
  ["{n, number}", { n: 1234.5 }, ["en", "de", "fr"]],
  ["{n, number, percent}", { n: 0.25 }, ["en", "de"]],
  ["{n, number, integer}", { n: 3.7 }, ["en"]],
  ["{d, date, long}", { d: when }, ["en", "de", "fr"]],
  ["{d, date, short}", { d: when }, ["en", "de"]],
  ["{d, time, short}", { d: when }, ["en", "de"]],
  [
    "{n, plural, one {# день} few {# дня} many {# дней} other {# дня}}",
    [1, 2, 5, 21, 1.5].map((n) => ({ n })),
    ["ru"],
  ],
  [
    "{n, plural, zero {zero} one {one} two {two} few {few} many {many} other {other}}",
    [0, 1, 2, 3, 11, 100].map((n) => ({ n })),
    ["ar"],
  ],
  ["{n, plural, other {{g, select, other {# stays a #}}}}", { n: 2, g: "x" }, ["en"]],
  ["Read <b>the {doc}</b> now", { doc: "paper", b: bold }, ["en"]],
  ["{n, plural, one {<b>#</b> day} other {<b>#</b> days}}", { n: 2, b: bold }, ["en", "de"]],
];

function useIntl(message, values, locale) {
  const t = createTranslator({
    locale,
    messages: { m: message },
    timeZone: "UTC",
    onError: (error) => {
      throw error;
    },
  });
  return Object.values(values).some((v) => typeof v === "function")
    ? t.markup("m", values)
    : t("m", values);
}

test("formats every row of the table as use-intl does", () => {
  let rows = 0;
  for (const [message, valueRows, locales] of TABLE) {
    for (const values of Array.isArray(valueRows) ? valueRows : [valueRows]) {
      for (const locale of locales) {
        const label = `${locale} ${message} ${JSON.stringify(values)}`;
        assert.equal(
          format(message, values, locale, { timeZone: "UTC" }),
          useIntl(message, values, locale),
          label,
        );
        rows++;
      }
    }
  }
  assert.ok(rows > 50, `${rows} rows`);
});

test("numbered placeholders: a function value wraps the words, none keeps them as written", () => {
  const link = (words) => `<a href="/paper">${words}</a>`;
  assert.equal(
    format("Read <0>the paper</0> now.", { 0: link }),
    'Read <a href="/paper">the paper</a> now.',
  );
  assert.equal(format("Read <0>the paper</0> now."), "Read <0>the paper</0> now.");
  assert.equal(format("Run <1/> again.", { 1: "nix build" }), "Run nix build again.");
  assert.equal(format("Run <1/> again."), "Run <1/> again.");
  assert.equal(
    format("<0>09 · <1>works today</1></0>Inside", { 0: (w) => `[${w}]`, 1: (w) => `(${w})` }),
    "[09 · (works today)]Inside",
  );
});

test("a value not given stays visible as written, never 'undefined'", () => {
  assert.equal(format("Hello {name}"), "Hello {name}");
  assert.equal(
    format("{n, plural, one {# try} other {# tries}} left"),
    "{n, plural, one {# try} other {# tries}} left",
  );
  assert.equal(format("{n} and {m}", { n: 0, m: null }), "0 and ");
});

test("a < that is not a tag is a character", () => {
  assert.equal(format("I <3 you, and x < y", {}), "I <3 you, and x < y");
});

test("a select value is matched against the message's own options only", () => {
  assert.equal(format("{v, select, a {A} other {O}}", { v: "constructor" }), "O");
  assert.equal(format("{v, select, a {A} other {O}}", { v: "toString" }), "O");
});

test("a message that is not ICU throws from format, never from a page's t()", () => {
  for (const broken of ["Hello {name", "<b>open", "{n, plural, one {x}}", "a </b> b"]) {
    assert.throws(() => format(broken, {}), SyntaxError, broken);
  }
  const errors = [];
  const t = createFormatter({ locale: "en", onError: (e, key) => errors.push(key) });
  assert.equal(t("Hello {name", { name: "Ada" }), "Hello {name");
  assert.deepEqual(errors, ["Hello {name"]);
});

test("createFormatter: English text as the key (a static page), or dotted keys", () => {
  const t = createFormatter({
    locale: "de",
    messages: {
      "Too many tries; try again in {n, plural, one {# minute} other {# minutes}}.":
        "Zu viele Versuche; versuch es in {n, plural, one {# Minute} other {# Minuten}} noch einmal.",
      nav: { home: "Start", count: "{n, number} Seiten" },
    },
  });
  assert.equal(
    t("Too many tries; try again in {n, plural, one {# minute} other {# minutes}}.", { n: 2 }),
    "Zu viele Versuche; versuch es in 2 Minuten noch einmal.",
  );
  assert.equal(t("nav.home"), "Start");
  assert.equal(t("nav.count", { n: 1200 }), "1.200 Seiten");
  // Not translated yet: the English, formatted in the page's language.
  assert.equal(t("{n, number} stars", { n: 9096 }), "9.096 stars");
});

test("parseMessage gives each part's place in the source", () => {
  const parts = parseMessage("Hi <0>{name}</0>!");
  assert.deepEqual(
    parts.map((p) => [p.kind, p.start, p.end]),
    [
      ["text", 0, 3],
      ["tag", 3, 16],
      ["text", 16, 17],
    ],
  );
});

const dist = (file) => new URL(`../dist/${file}`, import.meta.url);

test("dist/format.js imports nothing and stays small", () => {
  const code = readFileSync(dist("format.js"), "utf8");
  assert.doesNotMatch(code, /^\s*import\s/m);
  const size = gzipSync(code).length;
  assert.ok(size < 6000, `format.js is ${size} bytes gzipped`);
});

test("dist/format.global.js works from a <script> tag, beside another langkit global", () => {
  const code = readFileSync(dist("format.global.js"), "utf8");
  const page = { langkit: { other: true } };
  runInNewContext(code, page);
  assert.equal(page.langkit.other, true);
  assert.equal(page.langkit.format("{n, plural, one {# day} other {# days}}", { n: 3 }), "3 days");
  const t = page.langkit.createFormatter({
    locale: "de",
    messages: { "Hello {name}": "Hallo {name}" },
  });
  assert.equal(t("Hello {name}", { name: "Ada" }), "Hallo Ada");
});
