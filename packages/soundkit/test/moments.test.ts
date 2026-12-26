import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerFind,
  answerWish,
  bare,
  defineCatalogue,
  langOf,
  lexiconFor,
  makeSet,
  readSay,
  readWish,
  saidIn,
  STYLES,
  styleFor,
  tracksCalled,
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
    piece("quartet", "Quartet No. 2: Lento", "Anna Holm", ["Classical"], "Deep", ["Tender"], {
      instruments: ["string quartet"],
    }),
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
    const twice = words.filter((w, i) => words.indexOf(w) !== i);
    assert.deepEqual(twice, [], `${lang}: a word twice`);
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
cooking with friends | ich koche mit Freunden | en cuisinant avec des amis | cocinando con amigos | cozinhando com amigos
running | ich laufe | en courant | corriendo | correndo
reading a book | ich lese ein Buch | je lis un livre | leyendo un libro | lendo um livro
driving at night | ich fahre nachts Auto | en conduisant la nuit | conduciendo de noche | dirigindo à noite
dancing | wir tanzen | on danse | bailando | dançando
working | ich arbeite | je travaille | trabajando | trabalhando
waking up | beim Aufwachen | en me réveillant | despertándome | acordando
washing the dishes | Geschirr spülen | en faisant la vaisselle | lavando los platos | lavando a louça
playing chess | Schach spielen | jouer aux échecs | jugando al ajedrez | jogando xadrez
in the bathtub | in der Badewanne | dans mon bain | en la bañera | na banheira
I need courage | ich brauche Mut | j'ai besoin de courage | necesito valor | preciso de coragem
in love | verliebt | amoureux | enamorado | apaixonado
something beautiful | etwas Schönes | quelque chose de beau | algo hermoso | algo lindo
an underground club | ein Underground-Club | un club underground | un club underground | um clube underground
old music | alte Musik | musique ancienne | música antigua | música antiga
wake me up | weck mich auf | réveille-moi | despiértame | me acorde
euphoric | euphorisch | euphorique | eufórico | eufórico
music to disappear in | Musik zum Verschwinden | musique pour disparaître | música para desaparecer | música para sumir
only strings | nur Streicher | seulement des cordes | solo cuerdas | só cordas
the end of the day | das Ende des Tages | la fin de la journée | el final del día | o fim do dia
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

test("moments: where music is from is said in five languages", () => {
  const rows: Record<string, string> = {
    "East Asia": "Japanese | japanische | japonaise | japonesa | japonesa",
    "South Asia": "from India | aus Indien | de l'Inde | de la India | da Índia",
    "Sub-Saharan Africa": "from Africa | aus Afrika | d'Afrique | de África | da África",
    "Eastern Europe": "Russian | russische | russe | rusa | russa",
    "Middle East": "Persian | persische | persane | persa | persa",
    "Southeast Asia": "from Bali | aus Bali | de Bali | de Bali | de Bali",
  };
  const [t] = cat.tracks;
  const all = Object.keys(rows).map((region) => ({ ...t!, id: region, region }));
  const world = { ...cat, regions: Object.keys(rows), tracks: all } as Catalogue;
  for (const [region, row] of Object.entries(rows))
    row.split("|").forEach((words, i) => {
      const lang = MOMENT_LANGS[i]!;
      const w = readWish(bare(words.trim(), lang), world, saidIn(lang).lexicon);
      assert.deepEqual([w.must.region, w.unknown], [[region], []], words);
    });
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
  // a word that means something is a title only by itself, and one that says how fast is none
  assert.deepEqual(wish("sleep").titles, ["sleep"]);
  assert.deepEqual(wish("music for sleep").titles, undefined);
  assert.deepEqual(wish("something for a long winter").titles, undefined);
  assert.deepEqual(wish("algo largo y lento", "es").titles, undefined);
  assert.ok((wish("algo largo y lento", "es").energy as number) <= 0.2);
  const set = makeSet(cat, "Clair de lune", { minutes: 12 });
  assert.equal(set.tracks[0]?.id, "clair");
  assert.equal(set.own, 1);
  assert.ok(set.tracks.length > 2);
  // by somebody: theirs first, then the nearest
  const his = makeSet(cat, "Beethoven", { minutes: 20 });
  assert.deepEqual(new Set(his.tracks.slice(0, his.own).map((t) => t.id)), new Set(["moonlight", "fifth"])); // prettier-ignore
  assert.ok(his.tracks.length > his.own);
});

test("while one types, a name is told from a sentence about the sound", () => {
  const called = (words: string) => tracksCalled(cat, words).map((t) => t.id);
  assert.deepEqual(called("clair de l"), ["clair"]);
  assert.deepEqual(new Set(called("beeth")), new Set(["moonlight", "fifth"]));
  assert.deepEqual(called("vivaldi win"), ["winter"]);
  assert.deepEqual(called("dark and slow"), []);
  assert.deepEqual(called("a night like this"), []);
  assert.deepEqual(called("de"), []);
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

test("what is made anew has the manner of what was named, else of its kind, else of its feeling", () => {
  const manner = (words: string) => styleFor(wish(words));
  assert.equal(manner("jazz"), "jazz trio");
  assert.equal(manner("lo-fi hip hop"), "lo-fi beats");
  assert.equal(manner("something like Burial"), "night garage");
  assert.equal(manner("for the gym"), "liquid drum and bass");
  assert.equal(manner("a party"), "deep house");
  assert.equal(manner("something sad"), "faded tape");
  assert.equal(manner("hello there"), "faded tape");
  // every manner a name brings with it is one there is
  for (const m of Object.values(saidIn("en").lexicon.means ?? {}))
    if (m.manner) assert.ok(STYLES[m.manner], m.manner);
});

test("the names of a catalogue are understood as the page calls them", () => {
  const page: Record<string, string> = {
    "string quartet": "Streichquartett",
    Baroque: "Barockzeit",
    Tender: "Zärtlich",
    Rain: "Regen",
  };
  const lex = lexiconFor(cat, "de", (name) => page[name] ?? name);
  const read = (words: string) => readWish(bare(words, "de"), cat, lex);
  assert.deepEqual(read("ein Streichquartett").must, { instrument: ["string quartet"] });
  assert.deepEqual(read("ohne Streichquartett").not, ["string quartet"]);
  assert.deepEqual(read("etwas aus der Barockzeit").must, { era: ["Baroque"] });
  assert.deepEqual(read("Zärtliches").feel, { Tender: 1 });
  // rain is more than the mood that is called so
  assert.deepEqual(read("Regen"), readWish("regen", cat, saidIn("de").lexicon));
  // and the lists everybody shares are as they were
  assert.equal(saidIn("de").lexicon.must["streichquartett"], undefined);
});

test("a beat that is asked for on a deck is one to move to", () => {
  const { find } = readSay("something with a beat", cat, { loaded: false });
  assert.equal(find?.beat, true);
  // the same pieces that a set with a beat is made of, and not the chord that swells in time
  const has = answerFind(find!, cat).map((t) => t.id);
  assert.ok(has.includes("club") && !has.includes("sleep"));
  const none = readSay("something without a beat", cat, { loaded: false }).find!;
  assert.ok(answerFind(none, cat).some((t) => t.id === "sleep"));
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
