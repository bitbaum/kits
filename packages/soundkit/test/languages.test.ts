/**
 * The same wish does the same in every language. What each sentence does is
 * held in `making.test.ts` and `fit.test.ts`; here the other four are held to
 * the English one, so that a word that is added to one language and forgotten
 * in the next is found.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bare,
  changeByWords,
  compose,
  hasWords,
  langOf,
  projectFrom,
  readSay,
  readWish,
  saidIn,
  writtenBy,
  type Catalogue,
} from "@bitbaum/soundkit";

const LANGUAGES = ["en", "de", "fr", "es", "pt-BR"];
/** Each row: English | German | French | Spanish | Portuguese, more than one way with a slash between. */
const rowsOf = (table: string) =>
  table
    .trim()
    .split("\n")
    .map((row) => row.split("|").map((c) => c.split("/").map((w) => w.trim())));

const TRACK = `
no drums | ohne Schlagzeug / kein Schlagzeug | sans batterie / pas de batterie | sin batería | sem bateria
less bass | weniger Bass | moins de basse | menos bajo | menos baixo
more bass | mehr Bass | plus de basse | más graves / más bajos | mais graves / mais baixos
too much bass | zu viel Bass | trop de basse | demasiado bajo | baixo demais
only the drums | nur das Schlagzeug | seulement la batterie | solo la batería | só a bateria
louder drums | lauteres Schlagzeug / lautere Trommeln / Schlagzeug lauter | batterie plus forte / tambours plus forts | batería más fuerte / tambores más fuertes | bateria mais alta / a bateria mais alto
quieter drums | leiseres Schlagzeug | batterie moins forte / batterie plus douce | batería más suave | a bateria mais baixo
louder bass | lauterer Bass | basse plus forte | bajo más fuerte | baixo mais alto
darker | dunkler | plus sombre | más oscuro | mais escuro
warmer | wärmer | plus chaud / plus chaleureux | más cálido | mais quente
brighter | heller | plus clair / plus brillant | más claro / más brillante | mais claro / mais brilhante
darker piano | dunkleres Klavier | piano plus sombre | piano más oscuro | piano mais escuro
brighter chords | hellere Akkorde | accords plus clairs | acordes más claros | acordes mais claros
distort it | verzerr es | sature-le | distorsiónalo | distorce
distorted bass | verzerrter Bass | basse saturée | bajo distorsionado | baixo distorcido
under water | unter Wasser | sous l’eau | bajo el agua | debaixo d’água
the piano under water | das Klavier unter Wasser | le piano sous l'eau | el piano bajo el agua | o piano debaixo d'água
from the next room | aus dem Nebenzimmer | de la pièce d'à côté | desde la habitación de al lado | do quarto ao lado
darker like in a cave | dunkler wie in einer Höhle | plus sombre comme dans une grotte | más oscuro como en una cueva | mais escuro como numa caverna
more echo | mehr Echo | plus d’écho | más eco | mais eco
no echo | kein Echo / ohne Echo | sans écho / pas d'écho | sin eco | sem eco
echo on the bass | Echo auf dem Bass | de l'écho sur la basse | eco en el bajo | eco no baixo
more echo on the drums | mehr Echo auf dem Schlagzeug | plus d'écho sur la batterie | más eco en la batería | mais eco na bateria
less echo on the piano | weniger Echo auf dem Klavier | moins d'écho sur le piano | menos eco en el piano | menos eco no piano
reverb on the melody | Hall auf der Melodie | réverbe sur la mélodie | reverb en la melodía | reverb na melodia
drums like jungle | Schlagzeug wie Jungle | batterie comme jungle | batería como jungle | bateria como jungle
another version | eine andere Fassung | une autre version | otra versión | outra versão
something else | etwas anderes | autre chose | otra cosa / algo distinto | outra coisa
three semitones down | drei Halbtöne tiefer | trois demi-tons plus bas | tres semitonos más abajo | três semitons abaixo
two semitones up | zwei Halbtöne höher | deux demi-tons plus haut | dos semitonos más arriba | dois semitons acima
fuller | voller | plus riche | más lleno | mais cheio
simpler | einfacher | plus simple | más sencillo | mais simples
like an old tape | wie ein altes Tonband / wie eine alte Kassette | comme une vieille cassette | como una cinta vieja | como uma fita velha
as it was | wie es war | comme c'était | como estaba | como era
mute everything but the drums | alles stumm außer dem Schlagzeug / schalte alles aus außer dem Schlagzeug | coupe tout sauf la batterie | silencia todo menos la batería | silencia tudo menos a bateria
no drums, slower and darker | ohne Schlagzeug, langsamer und dunkler | sans batterie, plus lent et plus sombre | sin batería, más lento y más oscuro | sem bateria, mais lento e mais escuro
`;

test("a track: the same wish does the same in five languages", () => {
  const p = projectFrom(compose("Dark", { seed: 5, seconds: 120 }), "faded tape", "Dark", {});
  const does = (words: string, page: string) => {
    const c = changeByWords(p, words, page);
    assert.deepEqual(c.unknown, [], words);
    // the words of a picture are the person's own
    return c.did.map(({ what, parts, by, style }) => ({ what, parts, by, style }));
  };
  for (const [english, ...others] of rowsOf(TRACK)) {
    const want = does(english![0]!, "en");
    assert.ok(want.length, english![0]);
    others.forEach((ways, i) => {
      for (const words of ways) assert.deepEqual(does(words, LANGUAGES[i + 1]!), want, words);
    });
  }
});

const DECK = `
something darker | etwas Dunkleres | quelque chose de plus sombre | algo más oscuro | algo mais escuro
a little darker | etwas dunkler / ein wenig dunkler | un peu plus sombre | un poco más oscuro | um pouco mais escuro
something slower | etwas Langsameres | quelque chose de plus lent | algo más lento | algo mais lento
something calmer | etwas Ruhigeres | quelque chose de plus calme | algo más tranquilo | algo mais calmo
something for sleeping | etwas zum Einschlafen | quelque chose pour dormir | algo para dormir | algo para dormir
something to dance to | etwas zum Tanzen | quelque chose pour danser | algo para bailar | algo para dançar
something at 120 bpm | etwas mit 120 bpm | quelque chose à 120 bpm | algo a 120 bpm | algo a 120 bpm
something without drums | etwas ohne Schlagzeug | quelque chose sans batterie | algo sin batería | algo sem bateria
night music | Nachtmusik | musique de nuit | música nocturna | música noturna
another one | noch eins / ein anderes | un autre | otra | outra
something else | etwas anderes | autre chose | otra cosa / algo distinto | outra coisa
what fits? | was passt dazu? | qu'est-ce qui va avec ? | ¿qué queda bien? | o que combina?
drums off | Schlagzeug aus / Schlagzeug weg | enlève la batterie | quita la batería | tira a bateria
the whole record again / whole record / the full track | die ganze Platte / wieder die ganze Platte / das ganze Stück | tout le disque / tout le disque à nouveau / le morceau entier | todo el disco / todo el disco otra vez / el tema entero | o disco inteiro / o disco inteiro de novo / a faixa inteira
from the next room | aus dem Nebenzimmer | de la pièce d'à côté | desde la habitación de al lado | do quarto ao lado
sadder | trauriger | plus triste | más triste | mais triste
too fast | zu schnell | trop vite / trop rapide | demasiado rápido | rápido demais
too slow | zu langsam | trop lent | demasiado lento | lento demais
too loud | zu laut | trop fort | demasiado fuerte / demasiado alto | alto demais
too dark | zu dunkel | trop sombre | demasiado oscuro | escuro demais
too bright | zu hell | trop clair | demasiado claro | claro demais
too much echo | zu viel Echo | trop d'écho | demasiado eco | eco demais
too much bass | zu viel Bass | trop de basse | demasiado bajo | baixo demais
distort it | verzerr es | sature-le | distorsiónalo | distorce
louder | lauter | plus fort | más fuerte | mais alto
quieter | leiser | moins fort | menos fuerte | mais baixo
even louder | noch lauter | encore plus fort | todavía más fuerte | ainda mais alto
a bit quieter | etwas leiser | un peu moins fort | un poco más bajo | um pouco mais baixo
less echo | weniger Echo | moins d'écho | menos eco | menos eco
a bit less echo | etwas weniger Echo | un peu moins d'écho | un poco menos de eco | um pouco menos de eco
much less echo | viel weniger Echo | beaucoup moins d'écho | mucho menos eco | muito menos eco
turn the echo down | dreh das Echo runter | baisse l'écho | baja el eco | abaixa o eco
turn the reverb down a bit | dreh den Hall ein bisschen runter | baisse un peu la réverbe | baja un poco la reverb | abaixa um pouco o reverb
reduce the reverb | reduzier den Hall | réduis la réverbe | reduce la reverb | reduz o reverb
turn the bass down | dreh den Bass runter | baisse la basse | baja el bajo | abaixa o baixo
slow it down | mach es langsamer | ralentis | baja la velocidad | desacelera
the echo is too loud | das Echo ist zu laut | l'écho est trop fort | el eco está muy fuerte | o eco está muito alto
with echo and louder | mit Echo und lauter | avec écho et plus fort | con eco y más fuerte | com eco e mais alto
a little echo | ein bisschen Echo | un peu d'écho | un poco de eco | um pouco de eco
a little more echo | ein bisschen mehr Echo | un peu plus d'écho | un poco más de eco | um pouco mais de eco
echo at 30% | Echo auf 30 % | écho à 30 % | eco al 30 % | eco em 30%
no more echo | kein Echo mehr | plus du tout d'écho | ya no más eco | chega de eco
I hate the echo | ich hasse das Echo | je déteste l'écho | odio el eco | odeio o eco
I'm sick of the drums | das Schlagzeug nervt | marre de la batterie | estoy harto de la batería | não aguento mais a bateria
less phaser | weniger Phaser | moins de phaser | menos phaser | menos phaser
make it pump | lass es pumpen | fais pomper le son | haz que bombee | faz bombar
less pumping | weniger pumpen | moins de pompage | menos bombeo | menos sidechain
low cut | Lowcut | coupe-bas | corte de graves | corte de graves
high pass filter | Hochpass | filtre passe-haut | filtro pasa altos | filtro passa-alta
low pass filter | Tiefpass | filtre passe-bas | filtro pasa bajos | filtro passa-baixa
`;
/** What somebody types to get a set. The small words matter most: "ohne Klavier" once gave nothing but piano. */
const SET = `
a rainy night, no singing | eine Regennacht, ohne Gesang / eine Regennacht ohne Stimmen | une nuit de pluie, sans chant / une nuit de pluie, pas de voix | una noche de lluvia, sin canto / una noche de lluvia sin voces | uma noite de chuva, sem canto / uma noite de chuva sem vozes
no piano | ohne Klavier / kein Klavier | sans piano / pas de piano | sin piano | sem piano
no piano or organ | kein Klavier oder Orgel / ohne Klavier und ohne Orgel | ni piano ni orgue / sans piano ou orgue | sin piano u órgano / sin piano ni órgano | sem piano ou órgão / sem piano nem órgão
no piano but organ | ohne Klavier aber Orgel | sans piano mais orgue | sin piano pero órgano | sem piano mas órgão
the organ | die Orgel | l'orgue | el órgano | o órgão
not sad | nicht traurig | pas triste | no triste | não triste
wide and calm, for thinking | weit und ruhig, zum Nachdenken | vaste et calme, pour réfléchir | amplio y tranquilo, para pensar | amplo e calmo, para pensar
dark techno, faster and faster | dunkler Techno, immer schneller | techno sombre, de plus en plus vite | techno oscuro, cada vez más rápido | techno escuro, cada vez mais rápido
calmer and calmer | immer ruhiger | de plus en plus calme | cada vez más tranquilo | cada vez mais calmo
an hour to fall asleep | eine Stunde zum Einschlafen | une heure pour m'endormir / une heure pour s'endormir | una hora para dormirme | uma hora para adormecer
half an hour for sleeping | eine halbe Stunde zum Schlafen | une demi-heure pour dormir | media hora para dormir | meia hora para dormir
an hour and a half of piano | anderthalb Stunden Klavier | une heure et demie de piano | una hora y media de piano | uma hora e meia de piano
two hours of organ | zwei Stunden Orgel | deux heures d'orgue | dos horas de órgano | duas horas de órgão
20 minutes of drum and bass | 20 Minuten Drum and Bass | 20 minutes de drum and bass | 20 minutos de drum and bass | 20 minutos de drum and bass
like Satie, but stranger | wie Satie, aber seltsamer | comme Satie, mais plus étrange | como Satie, pero más extraño | como Satie, mas mais estranho
`;
/** How long a piece should be, and what is long itself: a drive, a night, the music as a whole. */
const LONG = `
short | something short | etwas Kurzes | quelque chose de court | algo corto | algo curto
short | short piano pieces | kurze Klavierstücke / ein kurzes Klavierstück | des morceaux courts de piano | piezas cortas de piano | peças curtas de piano
short | a short, sad song | ein kurzes, trauriges Lied | une chanson courte et triste | una canción corta y triste | uma canção curta e triste
short | nothing too long | nichts zu Langes | rien de trop long | nada muy largo | nada muito longo
short | sad, under three minutes | traurig, unter drei Minuten | triste, moins de trois minutes | triste, menos de tres minutos | triste, menos de três minutos
short, medium | nothing longer than five minutes | nichts länger als fünf Minuten | rien de plus de cinq minutes | nada de más de cinco minutos | nada mais longo que cinco minutos
long | something longer | etwas Längeres | quelque chose de plus long | algo más largo | algo mais longo
long | long pieces | lange Stücke / ein langes ruhiges Klavierstück | de longs morceaux | piezas largas | peças longas
long | pieces over six minutes | Stücke über sechs Minuten | des morceaux de plus de six minutes | piezas de más de seis minutos | peças de mais de seis minutos
- | music for a long night | Musik für eine lange Nacht | musique pour une longue nuit | música para una noche larga | música para uma noite longa
- | twenty minutes of calm | zwanzig Minuten Ruhe | vingt minutes de calme | veinte minutos de calma | vinte minutos de calma
`;
const SHELF = {
  tracks: [
    {
      title: "Gymnopédie No. 1",
      composer: "Erik Satie",
      instruments: ["piano", "organ"],
      vibes: [],
    },
  ],
  genres: ["Techno", "Drum & Bass"],
  regions: [],
  eras: [],
  moods: ["Night", "Rain", "Morning", "Deep"],
  vibes: ["Dark", "Dreamlike", "Melancholic", "Psychedelic", "Serene", "Vast"],
} as unknown as Catalogue;

test("a set: short pieces and long ones", () => {
  const wrong = LONG.trim()
    .split("\n")
    .map((row) => row.split(" | "))
    .flatMap(([want, ...said]) =>
      said.flatMap((ways, i) =>
        ways.split(" / ").flatMap((words) => {
          const lang = langOf(words, LANGUAGES[i] as string);
          const { must } = readWish(bare(words, lang), SHELF, saidIn(lang).lexicon);
          const got = must.length?.join(", ") ?? "-";
          return got === want ? [] : [`${words}: ${got}, not ${want}`];
        }),
      ),
    );
  assert.deepEqual(wrong, []);
});

test("a set: the same words ask for the same in five languages", () => {
  const wish = (words: string, page: string) => {
    const lang = langOf(words, page);
    const w = readWish(bare(words, lang), SHELF, saidIn(lang).lexicon);
    // a word may say a second feeling a little in one language and not in the next
    const feel = Object.keys(w.feel).filter((f) => w.feel[f]! > 0.6);
    return { ...w, feel: feel.filter((f) => f !== "Deep").sort(), energy: undefined };
  };
  for (const [english, ...others] of rowsOf(SET)) {
    const want = wish(english![0]!, "en");
    assert.deepEqual(want.unknown, [], english![0]);
    others.forEach((ways, i) => {
      for (const words of ways) assert.deepEqual(wish(words, LANGUAGES[i + 1]!), want, words);
    });
  }
  // and it does ask for something
  assert.deepEqual(wish("ohne Klavier", "de").not, ["piano"]);
  assert.deepEqual(wish("sans chant", "fr").must, { instrumental: ["1"] });
  assert.equal(wish("uma hora e meia de piano", "pt-BR").minutes, 90);
});

const EMPTY: Catalogue = {
  tracks: [],
  genres: [],
  regions: [],
  eras: [],
  moods: ["Night"],
  vibes: [],
} as unknown as Catalogue;

test("a deck: the same words ask for the same, or do the same, in five languages", () => {
  const does = (words: string, page: string) => {
    const r = readSay(words, EMPTY, { ...saidIn(langOf(words, page)), loaded: true });
    if (!r.find) return { change: r.change, unknown: r.unknown };
    const { beat, bpm, than, where, any, wish } = r.find;
    // how strongly a word says a feeling may differ from language to language
    return {
      beat,
      bpm,
      than,
      where,
      any,
      feel: Object.keys(wish.feel)
        .filter((f) => f !== "Morning")
        .sort(),
    };
  };
  for (const [english, ...others] of rowsOf(DECK)) {
    const want = does(english![0]!, "en");
    assert.ok(!("unknown" in want) || want.change, english![0]);
    others.forEach((ways, i) => {
      for (const words of ways) assert.deepEqual(does(words, LANGUAGES[i + 1]!), want, words);
    });
  }
});

test("languages: a page without word lists has what it offers read as it was written", () => {
  assert.deepEqual(["en", "de-CH", "pt-BR", "ru", "ja", "zh-Hans"].map(hasWords), [
    true,
    true,
    true,
    false,
    false,
    false,
  ]);
  const source = writtenBy({
    "a rainy night": "дождливая ночь",
    Calmer: "Спокойнее",
    calmer: "спокойнее",
    "no drums": "ドラムなし",
    "Take {title} out": "Убрать {title}",
  });
  assert.equal(source("дождливая ночь"), "a rainy night");
  assert.equal(source("  Дождливая ночь. "), "a rainy night", "as somebody types it");
  assert.equal(source("ドラムなし。"), "no drums");
  // a heading and a thing to say that became the same words: the thing to say
  assert.equal(source("спокойнее"), "calmer");
  assert.equal(source("Спокойнее"), "calmer");
  // what the page did not write is left for a model
  assert.equal(source("что-нибудь для бега"), "что-нибудь для бега");
  assert.equal(source("a rainy night"), "a rainy night");
  // and what comes back is read like any English sentence
  assert.equal(langOf(source("дождливая ночь"), "ru"), "en");
});
