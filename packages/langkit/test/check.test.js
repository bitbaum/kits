import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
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
