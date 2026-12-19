import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { checkMessages, formatProblems, leaves } from "@bitbaum/langkit/check";

const en = {
  title: "Reports",
  hello: "Hello {name}",
  days: "{count, plural, one {# day} other {# days}}",
  link: "See <docs>the guide</docs>.",
  Essays: { one: "An essay", two: "Another" },
  notice: "",
};

const kinds = (result) => result.problems.map((p) => `${p.locale} ${p.kind} ${p.key}`).sort();

test("languages that say what the source says pass", () => {
  const de = {
    title: "Berichte",
    hello: "Hallo {name}",
    days: "{count, plural, one {# Tag} other {# Tage}}",
    link: "Siehe <docs>die Anleitung</docs>.",
    Essays: { one: "Ein Essay", two: "Noch einer" },
    notice: "Nur auf Englisch.",
  };
  const result = checkMessages({ source: "en", tables: { en, de }, swiss: ["de"] });
  assert.deepEqual(result.problems, []);
  assert.equal(result.ok, true);
  assert.deepEqual(result.counts, { en: 7, de: 7 });
  assert.match(formatProblems(result), /every language says what the source says \(en 7, de 7\)/);
});

test("each way a translation can fall short is named, with its key", () => {
  const de = {
    title: "  ",
    hello: "Hallo {nmae}",
    days: "{count, plural, one {# Tag} other {# Tage}",
    link: "Siehe die Anleitung.",
    Essays: { one: "Ein Essay" },
    notice: "",
    stray: "Niemand sieht das.",
    street: "Straße",
  };
  const result = checkMessages({ source: "en", tables: { en, de: { ...de } }, swiss: ["de"] });
  assert.equal(result.ok, false);
  assert.deepEqual(kinds(result), [
    "de arguments hello",
    "de arguments link",
    "de empty title",
    "de extra stray",
    "de extra street",
    "de missing Essays.two",
    "de syntax days",
  ]);
  const hello = result.problems.find((p) => p.key === "hello");
  assert.equal(hello.detail, 'takes {nmae}; "en" takes {name}');
  assert.match(formatProblems(result), /7 finding\(s\)/);
});

test("ß in a language written in Swiss spelling is a finding; elsewhere it is German", () => {
  const de = { ...en, title: "Straße" };
  assert.deepEqual(kinds(checkMessages({ source: "en", tables: { en, de }, swiss: ["de"] })), [
    "de spelling title",
  ]);
  assert.equal(checkMessages({ source: "en", tables: { en, de } }).ok, true);
});

test("a plural must have the forms the language's small numbers use", () => {
  const ru = { ...en, days: "{count, plural, one {# день} other {# дня}}" };
  const fr = { ...en, days: "{count, plural, =1 {# jour} other {# jours}}" };
  const ja = { ...en, days: "{count, plural, other {#日}}" };
  const ok = { ...en, days: "{count, plural, =0 {aucun jour} one {# jour} other {# jours}}" };
  const result = checkMessages({ source: "en", tables: { en, ru, fr, ja, ok } });
  assert.deepEqual(
    result.problems.map((p) => `${p.locale}: ${p.detail}`),
    // French counts 0 as singular; "many" (whole millions) is not asked for.
    ["ru: {count} has no form for: many, few", "fr: {count} has no form for: one"],
  );
});

test("a translation may format an argument differently, but not drop it", () => {
  const ja = { ...en, days: "{count}日" };
  assert.equal(checkMessages({ source: "en", tables: { en, ja } }).ok, true);
  const gone = { ...en, days: "日" };
  assert.deepEqual(kinds(checkMessages({ source: "en", tables: { en, gone } })), [
    "gone arguments days",
  ]);
});

test("a pending namespace may be missing, for every language or for one", () => {
  const de = { ...en, Essays: undefined };
  delete de.Essays;
  const fr = { ...de };
  assert.equal(checkMessages({ source: "en", tables: { en, de }, pending: ["Essays"] }).ok, true);
  const per = checkMessages({ source: "en", tables: { en, de, fr }, pending: { de: ["Essays"] } });
  assert.deepEqual(kinds(per), ["fr missing Essays.one", "fr missing Essays.two"]);
});

test("a broken message in the source is found too", () => {
  const result = checkMessages({ source: "en", tables: { en: { a: "Hello {name" } } });
  assert.deepEqual(kinds(result), ["en syntax a"]);
});

// Numbered placeholders: the markup of messages extracted from HTML, as the
// Tlonix site writes them (lokios-site tools/i18n/messages.py). The fixture
// is 48 of its messages, verbatim, in English, German and French.
const fixture = (locale) =>
  JSON.parse(readFileSync(new URL(`./fixtures/tlonix/${locale}.json`, import.meta.url), "utf8"));

test("numbered placeholders are markup, not syntax errors: the site's own tables pass", () => {
  const tables = { en: fixture("en"), de: fixture("de"), fr: fixture("fr") };
  const result = checkMessages({ source: "en", tables, strictOrder: true });
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.counts, { en: 48, de: 48, fr: 48 });
});

const site = {
  link: "Read <0>the paper</0> now.",
  code: "Run <0/>, then <1>check</1>.",
  nested: "<0>09 · <1>works today</1></0>Inside the living sky",
  count: "{n, plural, one {<0>#</0> try} other {<0>#</0> tries}}",
};

test("a dropped, added, repeated or moved placeholder is a markup finding", () => {
  const de = {
    link: "Lies jetzt das Papier.",
    code: "Führe <0/> und <2/> aus, dann <1>prüfe</1>.",
    nested: "<0>09 · </0><1>funktioniert heute</1>Im Innern des lebendigen Himmels",
    count: "{n, plural, one {<0>#</0> Versuch} other {<0>#</0> Versuche}}",
  };
  const result = checkMessages({ source: "en", tables: { en: site, de } });
  assert.deepEqual(kinds(result), ["de markup code", "de markup link", "de markup nested"]);
  const detail = (key) => result.problems.find((p) => p.key === key).detail;
  assert.equal(detail("link"), 'has {}; "en" has {<0>}');
  assert.equal(detail("code"), 'has {<0/>, <1>, <2/>}; "en" has {<0/>, <1>}');
  assert.equal(detail("nested"), 'has {<0>, <1>}; "en" has {<0>, <1> in <0>}');

  const twice = { ...site, link: "Lies <0>das</0> <0>Papier</0>." };
  assert.deepEqual(
    checkMessages({ source: "en", tables: { en: site, de: twice } }).problems.map((p) => p.detail),
    ['has <0> 2 times; "en" has it 1'],
  );
});

test("a self-closing placeholder is not text: dropping one, or opening it, is found", () => {
  const dropped = { ...site, code: "Führe es aus, dann <1>prüfe</1>." };
  const opened = { ...site, code: "Führe <0>es</0> aus, dann <1>prüfe</1>." };
  for (const de of [dropped, opened]) {
    assert.deepEqual(kinds(checkMessages({ source: "en", tables: { en: site, de } })), [
      "de markup code",
    ]);
  }
});

test("a translation may reorder placeholders; strictOrder makes that a finding", () => {
  const de = { ...site, code: "Erst <1>prüfen</1>, dann <0/> ausführen." };
  assert.equal(checkMessages({ source: "en", tables: { en: site, de } }).ok, true);
  const strict = checkMessages({ source: "en", tables: { en: site, de }, strictOrder: true });
  assert.deepEqual(strict.problems, [
    {
      locale: "de",
      key: "code",
      kind: "markup",
      detail: 'has <1> <0/> in that order; "en" has <0/> <1>',
    },
  ]);
});

test("placeholders in every plural form of a language with more forms are not repeats", () => {
  const ru = {
    ...site,
    count:
      "{n, plural, one {<0>#</0> попытка} few {<0>#</0> попытки} many {<0>#</0> попыток} other {<0>#</0> попытки}}",
  };
  assert.deepEqual(checkMessages({ source: "en", tables: { en: site, ru } }).problems, []);
});

test("an apostrophe before a placeholder quotes it away in ICU, and that is found", () => {
  // French "l'<0>image</0>": in ICU '< starts quoted text, so <0> is no longer
  // markup and any ICU formatter prints it as text. l’<0> (U+2019) is right.
  const quoted = { ...site, link: "Lisez l'<0>article</0> maintenant." };
  const typographic = { ...site, link: "Lisez l’<0>article</0> maintenant." };
  assert.deepEqual(kinds(checkMessages({ source: "en", tables: { en: site, fr: quoted } })), [
    "fr markup link",
  ]);
  assert.equal(checkMessages({ source: "en", tables: { en: site, fr: typographic } }).ok, true);
});

test("named tags and arguments are checked as before", () => {
  const de = { ...site, link: "Lies <docs>das Papier</docs> {when}." };
  const result = checkMessages({ source: "en", tables: { en: site, de } });
  assert.deepEqual(kinds(result), ["de arguments link", "de markup link"]);
});

test("leaves gives every message its dotted key", () => {
  assert.deepEqual(
    [...leaves({ a: { b: "x", c: { d: "y" } }, e: "z" })],
    [
      ["a.b", "x"],
      ["a.c.d", "y"],
      ["e", "z"],
    ],
  );
});

const bin = fileURLToPath(new URL("../bin/langkit.js", import.meta.url));

function folder(files) {
  const dir = mkdtempSync(join(tmpdir(), "langkit-"));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), typeof content === "string" ? content : JSON.stringify(content));
  }
  return dir;
}

test("the command passes a complete folder and exits 0", () => {
  const dir = folder({ "en.json": en, "de.json": en, "_baseline.json": { ignored: true } });
  const out = execFileSync("node", [bin, "check", dir, "--swiss", "de"], { encoding: "utf8" });
  assert.match(out, /every language says what the source says \(en 7, de 7\)/);
});

test("the command fails a folder with a gap, exits 1 and names the key", () => {
  const dir = folder({ "en.json": en, "fr.json": { title: "Rapports" } });
  const run = spawnSync("node", [bin, "check", dir], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /fr {2}missing {4}hello/);
  const json = spawnSync("node", [bin, "check", dir, "--json", "--pending", "Essays"], {
    encoding: "utf8",
  });
  assert.equal(JSON.parse(json.stdout).problems.length, 4);
});

test("the command says what is wrong with how it was called, and exits 2", () => {
  const noSource = folder({ "de.json": en });
  for (const args of [[], ["check"], ["check", noSource], ["check", "/nonexistent-langkit"]]) {
    const run = spawnSync("node", [bin, ...args], { encoding: "utf8" });
    assert.equal(run.status, 2, args.join(" "));
    assert.ok(run.stderr.trim(), args.join(" "));
  }
  const bad = folder({ "en.json": "{ not json" });
  assert.match(
    spawnSync("node", [bin, "check", bad], { encoding: "utf8" }).stderr,
    /not valid JSON/,
  );
});

test("the command takes --strict-order", () => {
  const de = { ...site, code: "Erst <1>prüfen</1>, dann <0/> ausführen." };
  const dir = folder({ "en.json": site, "de.json": de });
  assert.equal(spawnSync("node", [bin, "check", dir]).status, 0);
  const run = spawnSync("node", [bin, "check", dir, "--strict-order"], { encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stdout, /de {2}markup {5}code/);
});
