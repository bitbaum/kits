/**
 * Nothing that is said does its opposite: "I hate the echo" never puts one on,
 * and "the bass is too weak" never takes it out. Every way of wanting a thing
 * or not, for every thing, in five languages: said to a record that lies on a
 * deck, and said where music is found while something plays.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aimOf,
  commandIn,
  defineCatalogue,
  earFrom,
  LANGS,
  langOf,
  onwardIn,
  plainly,
  readSay,
  saidIn,
  stepsIn,
  type Lang,
  type Touch,
} from "@bitbaum/soundkit";
import { EAR } from "@bitbaum/soundkit/ear";

const cat = defineCatalogue({
  tracks: (
    [
      ["Gymnopédie No. 1", "Erik Satie", "Melancholic", "Piano"],
      ["Basement Light", "Maren Holt", "Dark", "Techno"],
    ] as const
  ).map(([title, composer, mood, genre], i) => ({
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
    genres: [genre],
  })),
  genres: ["Piano", "Techno"],
  regions: ["Europe"],
  eras: ["Contemporary"],
  moods: ["Melancholic", "Dark"],
} as unknown as Parameters<typeof defineCatalogue>[0]);

/** Each thing as it stands in a sentence: "der Bass", "den Bass", "Bass". */
const THINGS: Record<string, Record<Lang, string>> = {
  echo: {
    en: "the echo|the echo|echo",
    de: "das Echo|das Echo|Echo",
    fr: "l'écho|l'écho|écho",
    es: "el eco|el eco|eco",
    pt: "o eco|o eco|eco",
  },
  reverb: {
    en: "the reverb|the reverb|reverb",
    de: "der Hall|den Hall|Hall",
    fr: "la réverbe|la réverbe|réverbe",
    es: "la reverb|la reverb|reverb",
    pt: "o reverb|o reverb|reverb",
  },
  drums: {
    en: "the beat|the beat|drums",
    de: "das Schlagzeug|das Schlagzeug|Schlagzeug",
    fr: "la batterie|la batterie|batterie",
    es: "la batería|la batería|batería",
    pt: "a bateria|a bateria|bateria",
  },
  bass: {
    en: "the bass|the bass|bass",
    de: "der Bass|den Bass|Bass",
    fr: "la basse|la basse|basse",
    es: "el bajo|el bajo|bajo",
    pt: "o baixo|o baixo|baixo",
  },
  distortion: {
    en: "the distortion|the distortion|distortion",
    de: "die Verzerrung|die Verzerrung|Verzerrung",
    fr: "la distorsion|la distorsion|distorsion",
    es: "la distorsión|la distorsión|distorsión",
    pt: "a distorção|a distorção|distorção",
  },
  phaser: {
    en: "the phaser|the phaser|phaser",
    de: "der Phaser|den Phaser|Phaser",
    fr: "le phaser|le phaser|phaser",
    es: "el phaser|el phaser|phaser",
    pt: "o phaser|o phaser|phaser",
  },
};
/** N is the thing, A the same after a verb, B without its article. */
const REFUSED: Record<Lang, string> = {
  en:
    "N is annoying|N bothers me|I don't want A|I don't like A|get rid of A|take A out|kill A|no more B|lose A|turn A off|" +
    "N has to go|without A|stop A|enough of A|N is too much|too much B|N is too loud|less B|turn A down|can we lose A?|" +
    "I could do without A|please remove A|I hate A|A out|nobody needs A|N is too strong|cut A",
  de:
    "N nervt|N stört mich|ich will kein B|ich mag A nicht|weg mit dem B|nimm A raus|mach A weg|kein B mehr|schmeiß A raus|" +
    "schalte A aus|N muss weg|ohne B|hör auf mit dem B|genug B|N ist zu viel|zu viel B|N ist zu laut|weniger B|dreh A runter|" +
    "können wir A weglassen?|ich brauche kein B|bitte A entfernen|ich hasse A|A raus|niemand braucht A|N ist zu stark|A weg",
  fr:
    "N m'énerve|N me dérange|je ne veux pas de B|je n'aime pas A|vire A|enlève A|supprime A|plus aucun B|retire A|coupe A|" +
    "N doit partir|sans A|arrête A|assez de B|N c'est trop|trop de B|N est trop fort|moins de B|baisse A|on peut enlever A ?|" +
    "on peut se passer de A|je déteste A|A dehors|personne n'a besoin de A|N est trop présent|pas de B",
  es:
    "N me molesta|N molesta|no quiero B|no me gusta A|fuera A|quita A|mata A|no más B|saca A|apaga A|N sobra|sin B|para A|" +
    "basta de B|N es demasiado|N está muy fuerte|menos B|baja A|¿podemos quitar A?|puedo vivir sin A|por favor quita A|" +
    "odio A|A fuera|nadie necesita A|N es demasiado fuerte|corta A",
  pt:
    "N incomoda|N me incomoda|não quero B|não gosto de B|tira A|tire A|remove A|chega de B|corta A|desliga A|N tem que sair|" +
    "sem B|para A|basta de B|B demais|N está muito alto|menos B|abaixa A|dá pra tirar A?|posso viver sem A|por favor tira A|" +
    "odeio A|A fora|ninguém precisa de B|N está forte demais|elimina A",
};
const WANTED: Record<Lang, string> = {
  en:
    "add B|more B|with B|I want more B|bring A back|put B on it|turn A up|N is too quiet|I can't hear A|give me B|I miss A|" +
    "let's have some B|I'd like some B|I love A|B please|can you add B?|A louder|N should be stronger|not enough B|it needs B|" +
    "N is too weak|A on",
  de:
    "füg B hinzu|mehr B|mit B|ich will mehr B|bring A zurück|leg B drauf|dreh A auf|N ist zu leise|ich höre A nicht|gib mir B|" +
    "mir fehlt A|ein bisschen B bitte|ich hätte gern B|ich liebe A|B bitte|kannst du B dazutun?|A lauter|N soll stärker sein|" +
    "nicht genug B|da fehlt B|N ist zu schwach|A an",
  fr:
    "ajoute B|plus de B|avec B|je veux plus de B|remets A|mets B dessus|monte A|N est trop faible|je n'entends pas A|" +
    "donne-moi B|N me manque|un peu de B|je voudrais B|j'adore A|B s'il te plaît|tu peux ajouter B ?|A plus fort|" +
    "N devrait être plus fort|pas assez de B|il manque B|N est trop discret|active A",
  es:
    "añade B|con B|trae A de vuelta|ponle B|sube A|N está muy bajo|no oigo A|dame B|echo de menos A|un poco de B|quisiera B|" +
    "me encanta A|B por favor|¿puedes añadir B?|A más fuerte|N debería ser más fuerte|falta B|le falta B|N es muy débil|activa A",
  pt:
    "adiciona B|com B|traz A de volta|põe B|aumenta A|N está muito baixo|não ouço A|me dá B|sinto falta de B|um pouco de B|" +
    "eu queria B|adoro A|B por favor|pode colocar B?|A mais alto|N devia ser mais forte|falta B|N está fraco demais|liga A",
};

/** Is there more of it, or less? Undefined where nothing is said of it. */
function wayOf(t: Touch | null | undefined, thing: string): number | undefined {
  if (!t) return undefined;
  const some = (v: boolean | string | undefined) => (v === undefined ? undefined : v ? 1 : -1);
  const share = (v: number | undefined) => (v === undefined ? undefined : v > 0 ? 1 : -1);
  if (thing === "drums") return some(t.beat) ?? share(t.drums);
  // the bass that comes back is neither louder nor a new one
  if (thing === "bass") return t.bass && t.low === 0 ? 1 : (share(t.low) ?? some(t.bass));
  if (thing === "phaser") return share(t.swirl);
  return share(t.effects?.[thing === "echo" ? "echo" : thing === "reverb" ? "space" : "drive"]);
}

/** What a sentence does to the sound of what plays, whatever way it goes there. */
function changesOf(words: string, page: Lang, listening: boolean): (Touch | null)[] {
  return plainly(words, cat, { ear, lang: page, loaded: true, listening }).flatMap((p) => {
    if (commandIn(p.words, p.lang) || onwardIn(p.words, p.lang) !== null) return [];
    const lang = langOf(p.words, p.lang);
    const steps = stepsIn(p.words, p.lang).filter((s) => !s.move);
    if (listening && aimOf(p.words, cat, { lang, loaded: true }) !== "add") return [];
    return steps.map(
      (s) =>
        readSay(s.words, cat, { ...saidIn(langOf(s.words, p.lang)), lang, loaded: true }).change,
    );
  });
}
const ear = earFrom(EAR);

for (const listening of [false, true])
  test(`nothing said ${listening ? "where music is found" : "to a deck"} does its opposite`, () => {
    const wrong: string[] = [];
    let right = 0;
    let all = 0;
    for (const lang of LANGS)
      for (const [way, table] of [
        [-1, REFUSED],
        [1, WANTED],
      ] as const)
        for (const row of table[lang].split("|"))
          for (const [thing, forms] of Object.entries(THINGS)) {
            const [is, as, bare] = forms[lang].split("|") as [string, string, string];
            const words = row
              .replace(/(?<!\p{L})N(?!\p{L})/u, is)
              .replace(/(?<!\p{L})A(?!\p{L})/u, as)
              .replace(/(?<!\p{L})B(?!\p{L})/u, bare)
              .replace(/(?<!\p{L})de (?=é)/u, "d'");
            const does = changesOf(words, lang, listening)
              .map((t) => wayOf(t, thing))
              .find((v) => v !== undefined);
            all += 1;
            if (does === way) right += 1;
            else if (does !== undefined) wrong.push(`${lang}: ${words}`);
          }
    assert.deepEqual(wrong, []);
    // "with drums" may be music that is wished for, where music is found
    const least = listening ? 0.9 : 0.99;
    assert.ok(right / all >= least, `${right} of ${all}`);
  });

test("what is there is changed, and what is not is made", () => {
  // where music is found, while something plays: this song, and not a new one
  const during: [string, string][] = [
    [
      "add",
      "make the drums louder | mach das Schlagzeug lauter | mets la batterie plus fort | haz la batería más fuerte | deixa a bateria mais alta",
    ],
    [
      "add",
      "make the song slower | mach das Lied langsamer | rends la chanson plus lente | haz la canción más lenta | deixa a música mais lenta",
    ],
    [
      "add",
      "make this track darker | mach diesen Track dunkler | rends ce morceau plus sombre | haz este tema más oscuro | deixa essa faixa mais escura",
    ],
    [
      "add",
      "make the bass deeper | mach den Bass tiefer | rends la basse plus profonde | haz el bajo más profundo | deixa o baixo mais profundo",
    ],
    [
      "make",
      "make a slow song | mach ein langsames Lied | fais une chanson lente | haz una canción lenta | faz uma música lenta",
    ],
    [
      "make",
      "write me a song | schreib mir ein Lied | écris-moi une chanson | escríbeme una canción | escreve uma música triste",
    ],
  ];
  for (const [aim, row] of during)
    row.split(" | ").forEach((words, i) => {
      const lang = LANGS[i] as Lang;
      assert.equal(aimOf(words, cat, { lang, loaded: true }), aim, words);
    });
  // a deeper bass is more of it: no beat comes in, and the music keeps its key
  for (const [
    i,
    words,
  ] of "make the bass deeper|mach den Bass tiefer|rends la basse plus profonde|haz el bajo más profundo|deixa o baixo mais profundo"
    .split("|")
    .entries()) {
    const [change] = changesOf(words, LANGS[i] as Lang, false);
    assert.ok((change?.low ?? 0) > 0, words);
    assert.equal(change?.bass, undefined, words);
    assert.equal(change?.semitones, undefined, words);
  }
});
