import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aimOf,
  answerFind,
  ofMine,
  readSay,
  saidIn,
  type Catalogue,
  type Lang,
  type Track,
} from "@bitbaum/soundkit";

const sound = (motion: number, timbre: number, o: object = {}) => ({
  motion,
  bright: motion,
  range: 0.4,
  timbre: Array(12).fill(timbre),
  from: 0,
  to: 170,
  steady: 0.2,
  notes: [99, 0, 0, 0, 99, 0, 0, 99, 0, 0, 0, 0],
  punch: 0.3,
  low: 0.05,
  ...o,
});
const track = (id: string, title: string, composer: string, o: Partial<Track>): Track =>
  ({
    id,
    title,
    composer,
    licence: { id: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
    source: "https://example.org/",
    seconds: 180,
    mood: "Night",
    genres: [],
    era: "Contemporary",
    vocals: false,
    ...o,
  }) as Track;
const beat = { steady: 0.95, bpm: 126, punch: 1 };
const CAT: Catalogue = {
  moods: ["Night"],
  vibes: ["Serene", "Dark"],
  genres: ["Ambient", "Techno"],
  regions: ["Europe"],
  eras: ["Contemporary"],
  tracks: [
    track("lake", "Lake", "Fanu", {
      vibes: ["Serene"],
      genres: ["Ambient"],
      sound: sound(0.05, -1),
    }),
    track("cellar", "Cellar", "Boktor", {
      vibes: ["Dark"],
      genres: ["Techno"],
      sound: sound(0.9, 1, beat),
    }),
  ],
};
// somebody's own: nobody has said what they are like
const OWN = [
  track("own:1", "Roygbiv", "Boards of Canada", { sound: sound(0.8, 0.9, beat) }),
  track("own:2", "Garden", "", { sound: sound(0.1, -0.9) }),
  track("own:3", "Not listened to yet", "", {}),
];

const say = (words: string, lang: Lang = "en", loaded = false) =>
  readSay(words, { ...CAT, tracks: [...CAT.tracks, ...OWN] }, { ...saidIn(lang), loaded });
const best = (words: string, lang: Lang = "en", loaded = false) => {
  const { find } = say(words, lang, loaded);
  return find && answerFind(find, CAT, { own: OWN }).map((t) => t.id);
};

test("somebody's own music is asked for in every language, in the ways one says it", () => {
  const asks: Record<Lang, string[]> = {
    en: [
      "my music",
      "where is my music?",
      "let me hear one of my records",
      "something of mine",
      "play something from my own collection",
      "my own",
      "one of my songs",
    ],
    de: [
      "meine Musik",
      "zeig mir meine Musik",
      "etwas von mir",
      "was Eigenes",
      "etwas aus meiner Sammlung",
      "leg was von meinen Platten auf",
    ],
    fr: [
      "ma musique",
      "où est ma musique ?",
      "un morceau à moi",
      "quelque chose de ma collection",
      "joue mes morceaux",
      "un des miens",
    ],
    es: [
      "mi música",
      "¿dónde está mi música?",
      "algo mío",
      "algo de mi colección",
      "pon una de mis canciones",
      "una de las mías",
    ],
    pt: [
      "minha música",
      "mostra a minha música",
      "algo meu",
      "algo da minha coleção",
      "toca uma das minhas músicas",
      "uma das minhas",
    ],
  };
  for (const [lang, all] of Object.entries(asks) as [Lang, string[]][])
    for (const words of all)
      for (const loaded of [false, true]) {
        const { find } = say(words, lang, loaded);
        assert.ok(find?.mine && find.any, `${words}: ${JSON.stringify(find)}`);
        assert.equal(best(words, lang, loaded)?.length, 3, words);
      }
});

test("what else is said of it holds: a feeling, a beat, a name", () => {
  assert.equal(best("something calm from my music")?.[0], "own:2");
  assert.equal(best("etwas Ruhiges aus meiner Musik", "de")?.[0], "own:2");
  assert.equal(best("quelque chose de sombre parmi mes morceaux", "fr")?.[0], "own:1");
  assert.equal(best("algo de mi música con ritmo", "es")?.[0], "own:1");
  assert.deepEqual(best("algo sem batida da minha coleção", "pt"), ["own:2", "own:3"]);
  assert.equal(best("techno from my records")?.[0], "own:1");
  assert.equal(best("Roygbiv from my music")?.[0], "own:1");
  assert.equal(best("the garden one from my files")?.[0], "own:2");
  assert.equal(say("mix it with something of mine", "en", true).find?.where, "beside");
});

test("what plays is not somebody's collection, though it may be theirs", () => {
  for (const [words, lang] of [
    ["turn up the bass in my music", "en"],
    ["make my song slower", "en"],
    ["mein Stück langsamer", "de"],
    ["von mir aus langsamer", "de"],
    ["mi canción más lenta", "es"],
    ["mach meine Musik leiser", "de"],
  ] as [string, Lang][]) {
    const { find, change } = say(words, lang, true);
    assert.ok(change && !find, `${words}: ${JSON.stringify(find)}`);
  }
  for (const words of ["something calm", "my heart is heavy", "music for my morning", "miniature"])
    assert.equal(ofMine(words), null, words);
  // to make some is not to look for it
  for (const [words, lang] of [
    ["I want to make my own music", "en"],
    ["ich will meine eigene Musik machen", "de"],
    ["ein eigenes, düsteres Stück", "de"],
    ["je veux créer ma propre musique", "fr"],
    ["quiero hacer mi propia música", "es"],
    ["quero fazer minha própria música", "pt"],
  ] as [string, Lang][]) {
    assert.equal(ofMine(words, lang), null, words);
    assert.equal(aimOf(words, CAT, { lang }), "make", words);
  }
  assert.ok(ofMine("make me a set from my music")?.sure);
  assert.equal(aimOf("make me a set from my own music", CAT), "find");
  assert.ok(!say("something calm").find?.mine);
  // a name that nothing is called by, and nobody with music of their own: there is nothing to answer with
  assert.deepEqual(best("Zorblax from my music"), []);
  assert.deepEqual(answerFind(say("my music").find as never, CAT), []);
});
