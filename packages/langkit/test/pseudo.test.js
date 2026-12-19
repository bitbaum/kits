import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  LANGUAGES,
  PSEUDO_LANGUAGES,
  createMessages,
  defineLanguages,
  pseudoLocalize,
} from "@bitbaum/langkit";
import { checkMessages } from "@bitbaum/langkit/check";
import { format } from "@bitbaum/langkit/format";

const RLO = "‮";
const PDF = "‬";

test("en-XA: accented, longer, bracketed; arguments untouched", () => {
  assert.equal(pseudoLocalize("Hello {name}", "en-XA"), "⟦Ĥéļļö {name}  ·⟧");
  assert.equal(
    pseudoLocalize("Read <0>the paper</0> now.", "en-XA"),
    "⟦Ŕéàđ <0>ţĥé þàþéŕ</0> ñöŵ.  · ·⟧",
  );
  assert.equal(pseudoLocalize("<b>bold</b>", "en-XA"), "⟦<b>ƀöļđ</b>  ·⟧");
});

test("en-XA keeps ICU syntax: the pseudo message formats with the same values", () => {
  const days = pseudoLocalize("{count, plural, one {# day} other {# days}}", "en-XA");
  assert.equal(days, "⟦{count, plural, one {# đàý} other {# đàýš}}  ·⟧");
  assert.equal(format(days, { count: 2 }), "⟦2 đàýš  ·⟧");
  const quoted = pseudoLocalize("It''s '{'x'}'", "en-XA");
  assert.equal(quoted, "⟦Îţ''š '{'ẋ'}'  ·⟧");
  assert.equal(format(quoted), "⟦Îţ'š {ẋ}  ·⟧");
  // Long text grows by about 40%, in pieces that wrap like words.
  const long = "The sky above every page of this site is now the one over you.";
  const grown = [...format(pseudoLocalize(long, "en-XA"))].length / [...long].length;
  assert.ok(grown > 1.3 && grown < 1.5, String(grown));
});

test("ar-XB: each run of words right to left, markup and blanks as they were", () => {
  assert.equal(
    pseudoLocalize("Read <0>the paper</0> now.", "ar-XB"),
    `${RLO}Read ${PDF}<0>${RLO}the paper${PDF}</0>${RLO} now.${PDF}`,
  );
  assert.equal(
    pseudoLocalize("<0>a</0> <1>b</1>", "ar-XB"),
    `<0>${RLO}a${PDF}</0> <1>${RLO}b${PDF}</1>`,
  );
  assert.equal(
    pseudoLocalize("{n, plural, one {# day} other {# days}}", "ar-XB"),
    `{n, plural, one {#${RLO} day${PDF}} other {#${RLO} days${PDF}}}`,
  );
});

test("a whole table keeps its keys; blank and non-ICU messages do not throw", () => {
  const table = { a: "Hi", b: { c: "Yo {n}" }, blank: "" };
  const out = pseudoLocalize(table, "ar-XB");
  assert.deepEqual(Object.keys(out), ["a", "b", "blank"]);
  assert.equal(out.b.c, `${RLO}Yo ${PDF}{n}`);
  assert.equal(out.blank, "");
  assert.match(pseudoLocalize("Hello {name", "en-XA"), /^⟦Ĥéļļö \{/);
  assert.throws(() => pseudoLocalize("x", "fr"), /not a pseudo-locale/);
});

test("pseudo tables say what the source says: the check passes them", () => {
  const en = JSON.parse(
    readFileSync(new URL("./fixtures/tlonix/en.json", import.meta.url), "utf8"),
  );
  // ar-XB is checked under an English tag: Intl reads "ar-XB" as Arabic, whose
  // plural forms (zero, two, few, many) an English message never has.
  const tables = {
    en,
    "en-XA": pseudoLocalize(en, "en-XA"),
    "en-XB": pseudoLocalize(en, "ar-XB"),
  };
  const result = checkMessages({ source: "en", tables, strictOrder: true });
  assert.deepEqual(result.problems, []);
});

test("listed in defineLanguages, a pseudo-locale is a language with no file", () => {
  assert.equal("en-XA" in LANGUAGES, false, "never offered by code that lists real languages");
  assert.equal(PSEUDO_LANGUAGES["ar-XB"].dir, "rtl");
  const languages = defineLanguages({
    locales: ["en", "de", "en-XA", "ar-XB"],
    defaultLocale: "en",
  });
  assert.deepEqual(languages.html("ar-XB"), { lang: "ar-XB", dir: "rtl" });
  assert.deepEqual(languages.fallbacks("en-XA"), ["en-XA", "en"]);
  assert.equal(languages.formatTag("ar-XB"), "en");
  const messages = createMessages({
    languages,
    tables: { en: { hi: "Hello {name}" }, de: { hi: "Hallo {name}" } },
  });
  assert.equal(messages.translator("en-XA")("hi", { name: "Ada" }), "⟦Ĥéļļö Ada  ·⟧");
  assert.equal(messages.translator("ar-XB")("hi", { name: "Ada" }), `${RLO}Hello ${PDF}Ada`);

  // Made from the default language, whichever it is.
  const german = defineLanguages({
    locales: ["de", "en-XA"],
    defaultLocale: "de",
    formatTags: { de: "de-CH" },
  });
  assert.deepEqual(german.fallbacks("en-XA"), ["en-XA", "de"]);
  assert.equal(german.formatTag("en-XA"), "de-CH");
});

const bin = fileURLToPath(new URL("../bin/langkit.js", import.meta.url));

test("langkit pseudo writes both test languages beside, never into, the messages", () => {
  const dir = mkdtempSync(join(tmpdir(), "langkit-pseudo-"));
  writeFileSync(join(dir, "en.json"), JSON.stringify({ hi: "Hello {name}" }));
  const out = join(dir, "pseudo");
  const run = spawnSync("node", [bin, "pseudo", dir, "--out", out], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  const xa = JSON.parse(readFileSync(join(out, "en-XA.json"), "utf8"));
  assert.deepEqual(xa, { hi: "⟦Ĥéļļö {name}  ·⟧" });
  assert.ok(readFileSync(join(out, "ar-XB.json"), "utf8").includes(RLO));

  for (const args of [[], ["--out", dir], ["--out", out, "--locales", "fr"]]) {
    const refused = spawnSync("node", [bin, "pseudo", dir, ...args], { encoding: "utf8" });
    assert.equal(refused.status, 2, args.join(" "));
  }
});
