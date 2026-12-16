import { test } from "node:test";
import assert from "node:assert/strict";
import { FIXTURES } from "./fixtures.ts";
import { extractWhenByRules } from "./when.ts";
import { LANGS, type Lang } from "./types.ts";

const NOW = new Date("2026-12-16T10:00:00+01:00");

test("there are enough fixtures in every language", () => {
  for (const lang of LANGS) {
    const count = FIXTURES.filter((f) => f.lang === lang).length;
    assert.ok(count >= (lang === "de" || lang === "en" ? 10 : 5), `${lang}: ${count}`);
  }
});

for (const [i, f] of FIXTURES.entries()) {
  test(`fixture ${i} (${f.lang}): ${f.when?.iso ?? "no date"}`, () => {
    const got = extractWhenByRules(f.text, f.lang, NOW);
    if (!f.when) return assert.equal(got, null);
    assert.ok(got, "nothing found");
    assert.equal(got.iso, f.when.iso ?? undefined);
    assert.ok(f.text.includes(got.text), `"${got.text}" is not what was said`);
  });
}

const iso = (text: string, lang: Lang, now: string) =>
  extractWhenByRules(text, lang, new Date(now))?.iso;

test("relative days turn at midnight in Zurich, not in UTC", () => {
  assert.equal(iso("gestern", "de", "2026-12-15T22:59:00Z"), "2026-12-14");
  assert.equal(iso("gestern", "de", "2026-12-15T23:01:00Z"), "2026-12-15");
});

test("another zone moves the day", () => {
  const got = extractWhenByRules("today", "en", new Date("2026-12-15T23:30:00Z"), "UTC");
  assert.equal(got?.iso, "2026-12-15");
});

test("offsets follow daylight saving (Europe/Zurich, 28 March and 31 October 2027)", () => {
  const spring = "2027-03-29T12:00:00+02:00";
  assert.equal(iso("gestern um 14 Uhr", "de", spring), "2027-03-28T14:00:00+02:00");
  assert.equal(iso("vorgestern um 14 Uhr", "de", spring), "2027-03-27T14:00:00+01:00");
  const autumn = "2027-11-01T12:00:00+01:00";
  assert.equal(iso("gestern um 14 Uhr", "de", autumn), "2027-10-31T14:00:00+01:00");
  assert.equal(iso("vorgestern um 14 Uhr", "de", autumn), "2027-10-30T14:00:00+02:00");
});

test("a wall time that does not exist, or happens twice, keeps only the day", () => {
  assert.equal(iso("am 28.03.2027 um 02:30", "de", "2027-04-01T12:00:00Z"), "2027-03-28");
  assert.equal(iso("am 31.10.2027 um 02:30", "de", "2027-11-02T12:00:00Z"), "2027-10-31");
});

test("a weekday is the last past one, even when it is today", () => {
  assert.equal(iso("am Mittwoch", "de", "2026-12-16T10:00:00+01:00"), "2026-12-09");
});

test("a day without a year is the last one that has passed", () => {
  assert.equal(iso("on 24 December", "en", "2026-12-16T10:00:00Z"), "2025-12-24");
});

test("no date is invented", () => {
  for (const text of ["next Monday", "um 14:30", "31.02.2026", "irgendwann", "morgen"]) {
    const lang = text === "next Monday" ? "en" : "de";
    assert.equal(iso(text, lang, "2026-12-16T10:00:00Z"), undefined, text);
  }
});

test("two different days are left for the person to settle", () => {
  const got = extractWhenByRules("Gestern passiert, heute melde ich es.", "de", NOW);
  assert.equal(got?.iso, undefined);
  assert.equal(got?.text, "Gestern");
});

test("a longer word that begins like a part of day is not one", () => {
  const now = "2026-12-16T10:00:00+01:00";
  assert.equal(iso("Gestern vor dem grossen Abendessen", "de", now), "2026-12-15");
});

test("a counted thing after a preposition is not a time", () => {
  const cases: [Lang, string][] = [
    ["de", "um 3 Franken"],
    ["en", "at 5 minutes notice"],
    ["fr", "à 3 personnes"],
    ["it", "alle 2 ragazzi"],
    ["ru", "в 2 раза"],
    ["es", "a las 2 niñas"],
  ];
  for (const [lang, text] of cases) {
    assert.equal(extractWhenByRules(text, lang, NOW), null, text);
  }
});

test("the part of day after a time sets which half of the day", () => {
  const now = "2026-12-16T10:00:00+01:00";
  const fr = "hier à 3 heures de l'après-midi";
  assert.equal(iso(fr, "fr", now), "2026-12-15T15:00:00+01:00");
  assert.equal(iso("ieri alle 8 di sera", "it", now), "2026-12-15T20:00:00+01:00");
  assert.equal(iso("gestern um 8 Uhr abends", "de", now), "2026-12-15T20:00:00+01:00");
});

test("a range of times keeps only the day", () => {
  const now = "2026-12-16T10:00:00+01:00";
  assert.equal(iso("gestern von 14 bis 16 Uhr", "de", now), "2026-12-15");
});

test("German glues the part of day to the weekday", () => {
  const now = "2026-12-16T10:00:00+01:00";
  assert.equal(iso("am Montagabend", "de", now), "2026-12-14T18:00:00+01:00");
});

test("the verb may is not the month", () => {
  assert.equal(extractWhenByRules("I may 3 times have asked", "en", NOW), null);
});

test("an English slash date that reads two ways gives no date", () => {
  const now = "2027-01-16T10:00:00+01:00";
  assert.equal(iso("on 12/03/2026", "en", now), undefined);
  assert.equal(iso("on 25/03/2026", "en", now), "2026-03-25");
  assert.equal(iso("le 12/03/2026", "fr", now), "2026-03-12");
});
