/**
 * Whoever says "too sad" wants it happier: what somebody minds goes the other
 * way, in five languages, on a record, in the studio and for somebody who only
 * listens. None of this needs what the ear has learned.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compose,
  defineCatalogue,
  degreeIn,
  LANGS,
  plainly,
  projectFrom,
  readBrief,
  type PlainOptions,
} from "@bitbaum/soundkit";

const cat = defineCatalogue({
  tracks: [
    ["Oiseaux tristes", "Maurice Ravel", "Melancholic"],
    ["The Long Dark", "Maren Holt", "Dark"],
    ["Paper Kites", "Oda Lind", "Playful"],
  ].map(([title, composer, mood], i) => ({
    id: `p${i}`,
    file: `p${i}.mp3`,
    title,
    composer,
    performer: "Somebody",
    licence: { id: "CC0 1.0" },
    seconds: 200,
    source: "https://example.org/",
    mood,
    region: "Europe",
    era: "Contemporary",
    vocals: false,
    genres: ["Piano"],
  })),
  moods: ["Melancholic", "Dark", "Playful"],
  genres: ["Piano"],
  regions: ["Europe"],
  eras: ["Contemporary"],
} as unknown as Parameters<typeof defineCatalogue>[0]);

/** What is wanted, and how somebody says so: English, German, French, Spanish, Portuguese. */
const MINDED = `
  happier | it's too sad | das ist mir viel zu traurig | c'est trop triste | es demasiado triste | tá muito triste
  happier | less sad | weniger traurig | un peu moins triste | menos triste por favor | menos triste
  happier | not so gloomy | nicht so deprimierend | pas si déprimant | no tan deprimente | não tão deprimente
  happier | not happy enough | nicht fröhlich genug | pas assez joyeux | no es bastante alegre | não é alegre o bastante
  sadder | too cheerful for me | zu fröhlich für mich | trop gai pour moi | demasiado alegre para mí | alegre demais pra mim
  calmer | too aggressive | zu aggressiv | trop agressif | demasiado agresivo | agressivo demais
  calmer | a bit less hectic | etwas weniger hektisch | un peu moins agité | un poco menos agitado | um pouco menos agitado
  calmer | it's stressful | das ist stressig | c'est stressant | es estresante | é estressante
  wilder | too calm | zu ruhig | trop calme | demasiado tranquilo | calmo demais
  wilder | this is boring | das ist langweilig | c'est ennuyeux | es aburrido | é chato
  brighter | too dark | zu dunkel | trop sombre | demasiado oscuro | escuro demais
  brighter | it sounds muffled | das klingt dumpf | ça sonne étouffé | suena apagado | soa abafado
  darker | it's a bit shrill | das ist etwas schrill | c'est un peu strident | es un poco estridente | é um pouco estridente
  faster | way too slow | viel zu langsam | beaucoup trop lent | demasiado lento | lento demais
  faster | it's a bit slow | es ist etwas langsam | c'est un peu lent | es un poco lento | é meio lento
  slower | not slow enough | nicht langsam genug | pas assez lent | no es bastante lento | não é lento o bastante
  louder | it's very quiet | das ist sehr leise | pas assez fort | no suena bastante fuerte | não tá alto o suficiente
  quieter | too loud | zu laut | trop fort | demasiado alto | alto demais
  more bass | not enough bass | zu wenig Bass | pas assez de basse | poco bajo | pouco grave
  less bass | too much bass | zu viel Bass | trop de basse | menos bajo | menos baixo
  as it was | too weird | zu schräg | trop bizarre | demasiado raro | estranho demais`
  .trim()
  .split("\n")
  .map((row) => row.split("|").map((x) => x.trim()));

for (const [means, ...said] of MINDED)
  test(`minds it, and wants it ${means}`, () => {
    said.forEach((words, i) => {
      const d = degreeIn(words, LANGS[i] as string);
      assert.equal(d?.means, means, words);
      assert.equal(d?.minds, true, words);
    });
  });

test("what is no complaint stays what it is", () => {
  for (const [lang, ...said] of [
    // praise, wishes for music, what is done to a sound, and names
    ["en", "too good", "me too", "I love this one too", "music for when I am too tired to think"],
    [
      "en",
      "make it muffled",
      "something sad",
      "sad",
      "it's beautiful",
      "no more echo",
      "slow it down",
    ],
    [
      "en",
      "the saddest music",
      "more",
      "enough",
      "too sad, isn't it",
      "Too Sad to Say Goodbye by Someone",
    ],
    [
      "de",
      "zu Hause",
      "Musik zu Weihnachten",
      "zu zweit",
      "etwas Trauriges",
      "das ist wunderschön",
    ],
    ["de", "mach es dumpf", "die traurigste Musik", "ich auch", "das ist so ruhig und schön"],
    [
      "fr",
      "trop bien",
      "trop beau",
      "la musique la plus triste",
      "plus d'écho",
      "c'est magnifique",
    ],
    [
      "es",
      "la música más triste",
      "que suene apagado",
      "algo muy triste",
      "un poco triste",
      "qué bonito",
    ],
    ["pt", "bom demais", "lindo demais", "a música mais triste", "algo muito triste", "que lindo"],
  ] as const)
    for (const words of said) assert.equal(degreeIn(words, lang), null, `${lang}: ${words}`);
});

test("more of it is no complaint, and only asked for where the lists do not know it", () => {
  assert.deepEqual(degreeIn("more hectic", "en"), { means: "wilder", minds: false });
  assert.deepEqual(degreeIn("plus agité", "fr"), { means: "wilder", minds: false });
  assert.deepEqual(degreeIn("noch hektischer", "de"), { means: "wilder", minds: false });
});

const words = (text: string, lang: string, o: Partial<PlainOptions> = {}) =>
  plainly(text, cat, { lang, ...o }).map((x) => x.words);

test("it is said again in plain words, with how much of it", () => {
  assert.deepEqual(words("das ist mir viel zu schnell", "de"), ["make it much slower"]);
  assert.deepEqual(words("c'est un peu trop sombre", "fr"), ["make it a little brighter"]);
  assert.deepEqual(words("too sad, and not loud enough", "en"), [
    "make it happier",
    "not loud enough",
  ]);
  assert.deepEqual(words("zu traurig und zu langsam", "de"), ["make it happier", "zu langsam"]);
  // where nothing lies there is nothing to mind
  assert.deepEqual(words("too sad", "en", { loaded: false }), ["too sad"]);
});

test("whoever only listens would rather hear other music", () => {
  assert.deepEqual(words("too sad", "en", { listening: true }), ["something happier"]);
  assert.deepEqual(words("zu langweilig", "de", { listening: true }), ["something livelier"]);
  // but not because of how loud it is
  assert.deepEqual(words("trop fort", "fr", { listening: true }), ["trop fort"]);
});

test("something less sad is something happier, whatever plays", () => {
  for (const loaded of [true, false])
    for (const [text, lang] of [
      ["something less sad", "en"],
      ["ich hätte gern was weniger Trauriges", "de"],
      ["je voudrais quelque chose de moins triste", "fr"],
      ["algo menos triste", "es"],
      ["quero algo menos triste", "pt"],
    ] as const)
      assert.deepEqual(words(text, lang, { loaded }), ["something happier"], text);
});

test("in the studio it can be too long and too empty as well", () => {
  const project = projectFrom(compose("Melancholic", { seed: 4 }), "deep house", "New");
  const did = (text: string, lang: string) => {
    const b = readBrief(text, cat, { project, lang });
    return b.do === "change" ? b.changed.did.map((d) => d.what) : [b.do];
  };
  assert.deepEqual(did("too long", "en"), ["shorter"]);
  assert.deepEqual(did("zu kurz", "de"), ["longer"]);
  assert.deepEqual(did("trop vide", "fr"), ["with"]);
  assert.deepEqual(did("demasiado cargado", "es"), ["without"]);
  assert.ok(did("triste demais", "pt").includes("faster"));
  // "the drums are too loud" is about the drums
  assert.deepEqual(did("the drums are too loud", "en"), ["less"]);
});
