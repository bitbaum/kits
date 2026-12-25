import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerFind,
  answerWish,
  bare,
  defineCatalogue,
  langOf,
  makeSet,
  readSay,
  readWish,
  saidIn,
  wishScore,
  type Catalogue,
  type Track,
} from "../dist/index.js";
import { MOMENT_LANGS, momentWords, NAMED } from "../dist/moments.js";

const piece = (
  id: string,
  title: string,
  composer: string,
  genres: string[],
  mood: string,
  vibes: string[],
  more: Partial<Track> = {},
) => ({
  id,
  title,
  composer,
  genres,
  mood,
  vibes,
  work: title,
  performer: "Somebody Else",
  era: "Contemporary",
  region: "Europe",
  seconds: 240,
  file: `${id}.mp3`,
  licence: { id: "CC BY 4.0" },
  source: "https://example.org",
  ...more,
});
const heard = (bpm: number, punch: number, motion: number, steady = 0.9) => ({
  sound: { bpm, steady, punch, motion, bright: 0.5, range: 0.5, timbre: [0, 0], from: 0, to: 230 },
});
const cat = defineCatalogue({
  moods: ["Night", "Rain", "Morning", "Deep"],
  vibes: [
    "Passionate",
    "Psychedelic",
    "Dreamlike",
    "Melancholic",
    "Tender",
    "Serene",
    "Sacred",
    "Vast",
    "Dark",
    "Playful",
  ],
  genres: ["Classical", "Piano", "Choral", "Ambient", "Electronic", "Techno", "House", "Dubstep"],
  regions: ["Europe"],
  eras: ["Baroque", "Classical", "Romantic", "Contemporary"],
  tracks: [
    piece("clair", "Clair de lune", "Claude Debussy", ["Piano"], "Night", ["Dreamlike", "Tender"], {
      instruments: ["piano"],
      era: "Romantic",
    }),
    piece(
      "moonlight",
      "Moonlight Sonata: first movement",
      "Ludwig van Beethoven",
      ["Piano", "Classical"],
      "Night",
      ["Melancholic", "Dark"],
      { instruments: ["piano"], era: "Classical" },
    ),
    piece(
      "fifth",
      'Symphony No. 5: first movement ("Fate")',
      "Ludwig van Beethoven",
      ["Classical"],
      "Deep",
      ["Passionate", "Dark", "Vast"],
      { instruments: ["orchestra"], era: "Classical" },
    ),
    piece(
      "winter",
      "The Four Seasons, Winter: first movement",
      "Antonio Vivaldi",
      ["Classical"],
      "Rain",
      ["Passionate", "Dark"],
      { instruments: ["string orchestra", "violin"], era: "Baroque" },
    ),
    piece(
      "lament",
      "Lament for Good Friday",
      "Carlo Gesualdo",
      ["Choral"],
      "Rain",
      ["Passionate", "Sacred", "Dark", "Melancholic"],
      { instruments: ["choir"], vocals: true },
    ),
    piece("joy", "Joy of the Morning", "Johann Bach", ["Choral"], "Morning", ["Sacred", "Tender"], {
      instruments: ["choir"],
      vocals: true,
      era: "Baroque",
    }),
    piece("sleep", "Sleep", "Ann Hill", ["Ambient"], "Night", ["Serene"], heard(120, 0.2, 0.1)),
    piece("drift", "Drift", "Ann Hill", ["Ambient"], "Deep", ["Serene"], heard(90, 0.5, 0.3)),
    piece("club", "Club", "Bob Reed", ["House"], "Night", ["Playful"], heard(124, 1, 0.9)),
    piece("lab", "Lab", "Bob Reed", ["Techno"], "Night", ["Dark"], heard(130, 1, 1)),
    piece("wobble", "Wobble", "Kim Moss", ["Dubstep"], "Night", ["Dark"], heard(140, 0.9, 0.8)),
  ],
} as unknown as Parameters<typeof defineCatalogue>[0]) as Catalogue;

const wish = (words: string, page = "en") => {
  const lang = langOf(words, page);
  return readWish(bare(words, lang), cat, saidIn(lang).lexicon);
};
const first = (words: string, page = "en") => {
  const w = wish(words, page);
  return makeSet(cat, words, { wish: w, minutes: 30, day: 3 }).tracks[0]?.id;
};
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/œ/g, "oe");

test("moments: no word is in two rows, or already means something else", () => {
  for (const lang of MOMENT_LANGS) {
    const { lexicon } = saidIn(lang);
    const words = momentWords(lang);
    assert.equal(new Set(words).size, words.length, `${lang}: a word twice`);
    for (const w of words.map(plain)) {
      assert.ok(!lexicon.feel[w], `${lang}: "${w}" is a feeling`);
      assert.ok(!lexicon.must[w], `${lang}: "${w}" is asked for by name`);
      assert.ok(!lexicon.skip.includes(w), `${lang}: "${w}" says nothing`);
      assert.ok(!NAMED.has(w), `${lang}: "${w}" is a name`);
    }
  }
});

const SAME = `
for a party | für eine Party | pour une fête | para una fiesta | para uma festa
for the gym | fürs Fitnessstudio | pour la salle de sport | para el gimnasio | para a academia
music for cooking | Musik zum Kochen | musique pour cuisiner | música para cocinar | música para cozinhar
insomnia | ich kann nicht schlafen | je n'arrive pas à dormir | no puedo dormir | não consigo dormir
studying | Lernen | étudier | estudiar | estudar
a storm | ein Gewitter | un orage | una tormenta | uma tempestade
snow | Schnee | la neige | la nieve | a neve
a rainy night | eine Regennacht | une nuit de pluie | una noche de lluvia | uma noite de chuva
Christmas | Weihnachten | Noël | Navidad | Natal
a wedding | eine Hochzeit | un mariage | una boda | um casamento
heartbroken | Liebeskummer | cœur brisé | corazón roto | coração partido
I am angry | ich bin wütend | je suis en colère | estoy enfadado | estou com raiva
like Aphex Twin | wie Aphex Twin | comme Aphex Twin | como Aphex Twin | como Aphex Twin
the four seasons | die vier Jahreszeiten | les quatre saisons | las cuatro estaciones | as quatro estações
strings | Streicher | des cordes | cuerdas | cordas
something French | etwas Französisches | quelque chose de français | algo francés | algo francês
`;
test("moments: the same moment asks for the same in five languages", () => {
  for (const line of SAME.trim().split("\n")) {
    const [english, ...others] = line.split("|").map((x) => x.trim());
    const want = wish(english!);
    assert.deepEqual(want.unknown, [], english);
    others.forEach((words, i) =>
      assert.deepEqual(wish(words, MOMENT_LANGS[i + 1]), want, `${words}, as ${english}`),
    );
  }
});

test("moments: each finds what one would put on", () => {
  assert.equal(first("something for a party"), "club");
  assert.ok(["wobble", "fifth"].includes(first("I am angry")!)); // hard, or by a whole orchestra
  assert.equal(first("a storm"), "winter"); // not the lament, though it is as dark
  assert.equal(first("Christmas"), "joy"); // nor on this day
  assert.equal(first("I can't sleep"), "sleep");
  // a chord that swells in time is no beat one could nod to
  assert.equal(first("beats to relax"), "drift");
  assert.equal(first("130 bpm"), "lab");
  assert.equal(wish("130 bpm").bpm, 130);
  assert.equal(wish("no beat").beat, false);
  // "house" is a kind of music and a building
  assert.deepEqual(wish("house").must.genre, ["House"]);
  assert.equal(wish("to clean the house").must.genre, undefined);
  // what is for reading has no words in it, but nobody asked for that
  const reading = answerWish(cat, wish("for reading"));
  assert.ok(reading.tracks.every((t) => !t.vocals) && !reading.relaxed.length);
});

test("moments: what is not here is named, and what comes nearest is played", () => {
  const burial = wish("something like Burial");
  assert.deepEqual(burial.absent, ["Burial"]);
  assert.deepEqual(burial.unknown, []);
  assert.equal(first("something like Burial"), "wobble");
  assert.deepEqual(wish("lofi").absent, ["lo-fi"]);
  assert.deepEqual(wish("hip-hop beats").absent, ["hip hop"]);
  assert.deepEqual(wish("nothing I have heard of").absent, undefined);
});

test("titles: a name is found inside a sentence, and what sounds like it follows", () => {
  assert.deepEqual(wish("Clair de lune").titles, ["clair"]);
  assert.deepEqual(wish("play me the moonlight sonata").titles, ["moonlight"]);
  assert.deepEqual(wish("Mondscheinsonate", "de").titles, ["moonlight"]);
  assert.deepEqual(wish("beethoven's fifth").titles, ["fifth"]);
  assert.deepEqual(wish("winter").titles, ["winter"]);
  assert.deepEqual(wish("ich bin müde", "de").titles, undefined);
  const set = makeSet(cat, "Clair de lune", { minutes: 12 });
  assert.equal(set.tracks[0]?.id, "clair");
  assert.equal(set.own, 1);
  assert.ok(set.tracks.length > 2);
  // by somebody: theirs first, then the nearest
  const his = makeSet(cat, "Beethoven", { minutes: 20 });
  assert.deepEqual(new Set(his.tracks.slice(0, his.own).map((t) => t.id)), new Set(["moonlight", "fifth"])); // prettier-ignore
  assert.ok(his.tracks.length > his.own);
});

test("a wish: what would spoil it counts against it, and one good kind is enough", () => {
  const by = (id: string) => cat.tracks.find((t) => t.id === id) as Track;
  const wedding = wish("a wedding");
  assert.ok(wishScore(wedding, by("joy")) > wishScore(wedding, by("lament")) + 0.2);
  const party = wish("a party");
  assert.ok(wishScore(party, by("club")) > wishScore(party, by("sleep")));
  // asked for both, a piece with both is better than one with either
  const both = wish("violin and string orchestra");
  assert.ok(wishScore(both, by("winter")) > wishScore({ ...both, must: {} }, by("winter")));
});

test("on a record that plays, a moment is no command, and a command is no moment", () => {
  const say = (words: string) => readSay(words, cat, { loaded: true, ...saidIn(langOf(words)) });
  assert.deepEqual(say("more drive").change, { effects: { drive: 0.6 } });
  assert.equal(say("groovy").change?.beat, true);
  assert.ok(say("jazz").find);
  assert.equal(say("make it sound like jazz").change, null);
  assert.equal(say("make it sound like jazz").find, null);
  assert.equal(say("mix it with something for the gym").find?.where, "beside");
  const found = answerFind(say("play clair de lune").find!, cat);
  assert.equal(found[0]?.id, "clair");
});
