import test from "node:test";
import assert from "node:assert/strict";
import { asGift, giftIn, type Wish } from "@bitbaum/soundkit";

const wish = (more: Partial<Wish> = {}): Wish => ({
  must: {},
  feel: {},
  not: [],
  like: [],
  unknown: [],
  ...more,
});

test("a playlist for a person is known by what the person is to whoever writes", () => {
  assert.deepEqual(
    giftIn("a playlist for my friend Anna, she wrote me a heartfelt New Year message"),
    { to: "Anna", words: "a playlist , she wrote me a heartfelt message" },
  );
  assert.equal(giftIn("something tender for my dear old friend")?.to, "");
  assert.equal(giftIn("For my mother, Maria Luisa, calm piano")?.to, "Maria Luisa");
  assert.equal(giftIn("music for her, she loves the sea")?.words, "music , she loves the sea");
  assert.equal(giftIn("for somebody I love")?.to, "");
});

test("in the other languages of the page too", () => {
  assert.equal(
    giftIn("eine Playlist für meine beste Freundin Lena, sie hat Geburtstag")?.to,
    "Lena",
  );
  // after a German noun stands another noun as often as a name
  assert.equal(giftIn("für meine Mutter Klaviermusik am Abend")?.to, "");
  assert.equal(giftIn("pour mon amie Claire, quelque chose de doux")?.to, "Claire");
  assert.equal(giftIn("para mi hermano Luis, algo alegre")?.to, "Luis");
  assert.equal(giftIn("para a minha mãe, algo calmo")?.to, "");
  assert.equal(giftIn("para minha amiga Ana, com carinho")?.to, "Ana");
  assert.equal(giftIn("für sie, etwas Ruhiges")?.to, "");
});

test("the occasion says why, not how it should sound", () => {
  for (const said of [
    "for my friend, happy new year",
    "für meinen Freund zum Geburtstag",
    "pour ma mère, joyeux noël",
    "para mi amiga, feliz cumpleaños",
    "para o meu pai, feliz natal",
  ])
    assert.doesNotMatch(
      giftIn(said)?.words ?? "x new year",
      /new year|geburtstag|noël|cumpleaños|natal/i,
      said,
    );
});

test("what is not surely a present is none", () => {
  for (const said of [
    "something for Berghain",
    "Für Elise",
    "music for airports",
    "for a rainy night",
    "for the gym",
    "happy new year",
    "a friend of mine plays the cello",
    "para bailar",
    "pour la route",
  ])
    assert.equal(giftIn(said), null, said);
});

test("a present is warm where no mood is named, and tender where warmth is said", () => {
  assert.deepEqual(asGift(wish(), "for my friend").feel, { Tender: 1, Serene: 0.6 });
  // what was asked for stays what it is
  assert.deepEqual(asGift(wish({ feel: { Playful: 1 } }), "for my brother, something funny").feel, {
    Playful: 1,
  });
  assert.deepEqual(
    asGift(wish({ feel: { Playful: 1 } }), "for my brother, something funny, to say thank you")
      .feel,
    { Playful: 1, Tender: 1 },
  );
});

test("words about the letter are not reported as not understood, others still are", () => {
  const w = asGift(
    wish({ unknown: ["wrote", "heartfelt", "message", "zydeco"] }),
    "for my friend who wrote me a heartfelt message, zydeco",
  );
  assert.deepEqual(w.unknown, ["zydeco"]);
});
