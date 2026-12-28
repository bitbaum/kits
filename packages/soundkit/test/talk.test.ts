import assert from "node:assert/strict";
import { test } from "node:test";
import { asksDj, isQuestion, isYes, plainlyPut, whoMixes } from "../dist/index.js";

test("who is to mix, in five languages", () => {
  const said = [
    ["you mix", "en", "auto"],
    ["Mix it for me, please", "en", "auto"],
    ["let me mix", "en", "hand"],
    ["I'll do it myself", "en", "hand"],
    ["let's mix together", "en", "together"],
    ["semi-auto", "en", "together"],
    ["Misch du!", "de", "auto"],
    ["Lass mich selbst mischen", "de", "hand"],
    ["gemeinsam", "de", "together"],
    ["laissez-moi mixer", "fr", "hand"],
    ["mixez pour moi", "fr", "auto"],
    ["mezcla tú", "es", "auto"],
    ["déjame mezclar", "es", "hand"],
    ["você mixa", "pt", "auto"],
    ["me ajude a mixar", "pt", "together"],
  ] as const;
  for (const [s, lang, who] of said) assert.equal(whoMixes(s, lang), who, s);
  for (const s of [
    "mix it with something calm",
    "automatic landing zone",
    "a set for two, together",
  ])
    assert.equal(whoMixes(s, "en"), null, s);
});

test("a question is told from a polite wish", () => {
  for (const [s, lang] of [
    ["What is a bar?", "en"],
    ["why this one", "en"],
    ["Wie mache ich es lauter?", "de"],
    ["Pourquoi ce morceau ?", "fr"],
    ["¿Qué es un compás?", "es"],
    ["O que é um compasso?", "pt"],
  ] as const)
    assert.ok(isQuestion(s, lang), s);
  for (const [s, lang] of [
    ["Can you play something calm?", "en"],
    ["Kannst du mir etwas Ruhiges spielen?", "de"],
    ["Pouvez-vous jouer Satie ?", "fr"],
    ["something calm", "en"],
    ["jazz?", "en"],
  ] as const)
    assert.ok(!isQuestion(s, lang), s);
});

test("the courtesy goes, the names stay", () => {
  assert.equal(plainlyPut("Could you please play Für Elise?", "en"), "play Für Elise");
  assert.equal(plainlyPut("play Für Elise, please", "en"), "play Für Elise");
  assert.equal(plainlyPut("Kannst du mir bitte Satie spielen?", "de"), "Satie spielen");
  assert.equal(plainlyPut("something calm", "en"), "something calm");
  assert.equal(plainlyPut("please", "en"), "please");
});

test("yes is yes only where it is all that is said", () => {
  for (const [s, lang] of [
    ["Yes!", "en"],
    ["mach das", "de"],
    ["vas-y", "fr"],
    ["sí", "es"],
    ["pode ser", "pt"],
  ] as const)
    assert.ok(isYes(s, lang), s);
  assert.ok(!isYes("yes, but calmer", "en"));
});

test("a question about the DJ's own work is known as one, in five languages, and nothing else is", () => {
  const asked = [
    ["Why?", "en", "why"],
    ["why this one?", "en", "why"],
    ["What was that?", "en", "did"],
    ["what are you doing", "en", "did"],
    ["What's next?", "en", "next"],
    ["Warum das?", "de", "why"],
    ["Was machst du da?", "de", "did"],
    ["Was kommt als Nächstes?", "de", "next"],
    ["Pourquoi ?", "fr", "why"],
    ["C'était quoi ?", "fr", "did"],
    ["Et après ?", "fr", "next"],
    ["¿Por qué?", "es", "why"],
    ["¿Qué fue eso?", "es", "did"],
    ["¿Qué viene ahora?", "es", "next"],
    ["Por quê?", "pt-BR", "why"],
    ["O que foi isso?", "pt-BR", "did"],
    ["O que vem a seguir?", "pt-BR", "next"],
    ["what was that", "de", "did"],
  ] as const;
  for (const [s, lang, what] of asked) assert.equal(asksDj(s, lang), what, s);
  for (const s of [
    "Why is a bar four beats?",
    "what is a bar?",
    "play something calm",
    "why not Chopin",
  ])
    assert.equal(asksDj(s, "en"), null, s);
});
