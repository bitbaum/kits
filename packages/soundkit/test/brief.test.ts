import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aimOf,
  type Aim,
  byHand,
  FEELINGS,
  mannerAfter,
  readBrief,
  readIdea,
  readVersion,
  remix,
  STYLES,
  STYLE_NAMES,
  type Brief,
  type Catalogue,
  type Heard,
  type Track,
} from "@bitbaum/soundkit";

const t = (
  id: string,
  title: string,
  composer: string,
  instruments: string[],
  genres: string[],
  work = title,
) =>
  ({
    id,
    title,
    composer,
    work,
    performer: id.startsWith("air") ? "Army Strings" : "Somebody",
    instruments,
    genres,
    vibes: [],
    licence: { id: "CC0" },
    source: "https://example.org",
    seconds: 200,
  }) as unknown as Track;
const tracks = [
  t(
    "moonlight",
    "Moonlight Sonata: first movement",
    "Ludwig van Beethoven",
    ["piano"],
    ["Piano"],
    "Piano Sonata No. 14",
  ),
  t("elise", "Für Elise", "Ludwig van Beethoven", ["piano"], ["Piano"]),
  t(
    "fifth",
    'Symphony No. 5: first movement ("Fate")',
    "Ludwig van Beethoven",
    ["orchestra"],
    ["Classical"],
  ),
  t(
    "ode",
    "Ode to Joy (Anthem of Europe)",
    "Ludwig van Beethoven",
    ["orchestra"],
    ["Classical"],
    "Symphony No. 9",
  ),
  t("gymnopedie", "Gymnopédie No. 1", "Erik Satie", ["piano"], ["Piano"]),
  t("nocturne", "Nocturne in E-flat major, Op. 9 No. 2", "Frédéric Chopin", ["piano"], ["Piano"]),
  t("clair", "Clair de lune", "Claude Debussy", ["piano"], ["Piano"]),
  t("swan", "The Swan", "Camille Saint-Saëns", ["cello", "piano"], ["Classical"]),
  t(
    "winter",
    "The Four Seasons, Winter: first movement",
    "Antonio Vivaldi",
    ["violin"],
    ["Baroque"],
  ),
  t("king", "In the Hall of the Mountain King", "Edvard Grieg", ["orchestra"], ["Classical"]),
  t("air", "Orchestral Suite No. 3: Air", "J. S. Bach", ["string orchestra"], ["Baroque"]),
  t("toccata", "Toccata in D minor (organ)", "J. S. Bach", ["organ"], ["Baroque"]),
  t("moro", "Moro, lasso, al mio duolo", "Carlo Gesualdo", ["choir"], ["Choral"]),
  t("kora", "Solo kora", "Ronan Malléjac", ["kora"], ["World"]),
  t("dark", "The Long Dark", "Scott Buckley", ["synthesizer"], ["Ambient"]),
  t("petrichor", "Petrichor", "Scott Buckley", ["synthesizer"], ["Ambient"]),
  t("space", "Space Anthem nr.42", "Photophob", ["synthesizer"], ["IDM"]),
];
const cat = {
  tracks,
  genres: ["Piano", "Classical", "Baroque", "Choral", "World", "Ambient", "IDM"],
  regions: [],
  eras: [],
  moods: [],
  vibes: [...FEELINGS],
} as unknown as Catalogue;

const n = 160;
const chroma = Array.from({ length: n }, (_, i) =>
  Array.from({ length: 12 }, (_, k) => ([0, 4, 7].includes((k + 5 * (i >> 2)) % 12) ? 1 : 0.1)),
);
const heard: Heard = {
  seconds: 120,
  bpm: 80,
  steady: 0.8,
  metre: 4,
  downs: Array.from({ length: 40 }, (_, i) => i * 4),
  beats: Array.from({ length: n }, (_, i) => i * 0.75),
  chroma,
  low: chroma.map((c) => c.indexOf(1)),
  loud: chroma.map(() => 0.7),
  bass: chroma.map(() => 0.2),
  tonal: 0.9,
  punch: 0.4,
  key: { root: 0, minor: false },
  phrases: [0, 5, 11].map((b) => ({ from: b * 4, beats: 16, score: 1 })),
};
const SOURCE = { id: "moonlight", title: "Moonlight", credits: ["X"] };
const open = remix({ heard, style: "faded tape", seed: 1, source: SOURCE });

/** What was understood, in one line. */
function told(b: Brief): string {
  switch (b.do) {
    case "piece":
      return [
        b.sure ? "" : "perhaps",
        b.over ? "over it" : "",
        b.piece.id,
        b.second && `+ ${b.second.id}`,
        b.style && `as ${b.style}`,
      ]
        .filter(Boolean)
        .join(" ");
    case "new":
      return [
        `new ${b.feeling} as ${b.style}`,
        b.after && `after ${b.after.map((x) => x.id).join("+")}`,
      ]
        .filter(Boolean)
        .join(", ");
    case "any":
      return [
        b.surprise ? "anything, a surprise" : "anything",
        b.also && `(${b.also})`,
        b.unknown && `about ${b.unknown.join("+")}`,
      ]
        .filter(Boolean)
        .join(" ");
    case "manner":
      return `as ${b.style}${b.also ? ` (${b.also})` : ""}`;
    case "change":
      return b.changed.did
        .map((d) => [d.what, d.parts?.join("+"), d.style].filter(Boolean).join(" "))
        .join(", ");
    default:
      return "nothing";
  }
}
type Row = readonly [lang: string, sentence: string, is: string];
const check = (rows: readonly Row[], project: typeof open | null) => {
  for (const [lang, sentence, is] of rows)
    assert.equal(told(readBrief(sentence, cat, { lang, project })), is, `${lang}: ${sentence}`);
};

test("a composer is a piece, until somebody says “like”", () => {
  check(
    [
      ["en", "Chopin", "nocturne"],
      ["en", "something by Satie", "gymnopedie"],
      ["en", "Satie as deep house", "gymnopedie as deep house"],
      ["en", "Für Elise like Satie", "elise as slow waltz"],
      ["en", "Für Elise as if Chopin had written it", "elise as night piano"],
      ["en", "play Satie like Bach", "gymnopedie as running lines"],
      ["en", "Moonlight like Gesualdo", "moonlight as dark choir"],
      ["en", "the Swan on a church organ", "swan as church organ"],
      ["en", "Moonlight, no strings", "moonlight"],
      ["en", "Moonlight as deep house, slower and darker", "moonlight as deep house"],
      ["en", "the Swan with strings", "swan"],
      ["en", "Moonlight with rain", "moonlight"],
      ["en", "the Swan with the kora as dub techno", "swan + kora as dub techno"],
      ["de", "Mondscheinsonate als Tango", "moonlight as tango"],
      ["de", "Für Elise, als hätte Bach sie geschrieben", "elise as running lines"],
      ["de", "In der Halle des Bergkönigs als Ragtime", "king as ragtime"],
      ["fr", "L'hiver à la manière de Chopin", "winter as night piano"],
      ["fr", "Hymne à la joie en jazz", "ode as jazz trio"],
      ["fr", "Sonate au clair de lune en deep house", "moonlight as deep house"],
      ["es", "Para Elisa como Satie", "elise as slow waltz"],
      ["es", "Claro de luna en tango", "clair as tango"],
      ["pt", "Para Elisa no violão", "elise as evening guitar"],
      ["pt", "O cisne com cordas", "swan"],
    ],
    null,
  );
});

test("“like Satie”, “for strings”: the open piece stays, and is played so", () => {
  const all: Row[] = [
    ["en", "make it sound like Satie", "slow waltz"],
    ["en", "as if it was written by Bach", "running lines"],
    ["en", "what if Vivaldi had written this", "storm of strings"],
    ["en", "in Debussy's style", "water and light"],
    ["en", "a Chopin version", "night piano"],
    ["en", "like a Chopin nocturne", "night piano"],
    ["en", "turn it into Gesualdo", "dark choir"],
    ["en", "make a tango out of it", "tango"],
    ["en", "make it jazzy", "jazz trio"],
    ["en", "for string quartet", "evening strings"],
    ["en", "play it on the guitar", "evening guitar"],
    ["en", "play it with a guitar", "evening guitar"],
    ["en", "on a church organ", "church organ"],
    ["en", "sung by a choir", "still choir"],
    ["en", "as a lullaby", "music box"],
    ["en", "like Philip Glass", "circles"],
    ["en", "like Aphex Twin", "broken machines"],
    // nobody has written these two down: it is what most of their music is
    ["en", "like Scott Buckley", "ambient drift"],
    ["en", "like Photophob", "broken machines"],
    // nor is there any of theirs: the nearest there is
    ["en", "like Johnny Cash", "evening guitar"],
    ["de", "lass es wie Satie klingen", "slow waltz"],
    ["de", "als hätte es Bach geschrieben", "running lines"],
    ["de", "wenn Mozart das geschrieben hätte", "sonatina"],
    ["de", "in Chopins Stil", "night piano"],
    ["de", "mach einen Walzer daraus", "slow waltz"],
    ["de", "auf der Gitarre gespielt", "evening guitar"],
    ["de", "von einem Chor gesungen", "still choir"],
    ["fr", "comme si Bach l'avait écrit", "running lines"],
    ["fr", "comme un nocturne de Chopin", "night piano"],
    ["fr", "fais-en une valse", "slow waltz"],
    ["fr", "joue-le à la guitare", "evening guitar"],
    ["fr", "à l'orgue", "church organ"],
    ["es", "como si lo hubiera escrito Bach", "running lines"],
    ["es", "hazlo un vals", "slow waltz"],
    ["es", "tocado con guitarra", "evening guitar"],
    ["pt", "como se Bach tivesse escrito", "running lines"],
    ["pt", "faz uma valsa disso", "slow waltz"],
    ["pt", "tocado no violão", "evening guitar"],
  ];
  check(
    all.map(([l, s, style]) => [l, s, `style ${style}`]),
    open,
  );
});

test("a part is a part, and what else is said is done as well", () => {
  check(
    [
      ["en", "add a guitar", "with chords"],
      ["en", "I would like a guitar", "with chords"],
      ["en", "with a choir", "with chords"],
      ["en", "add a walking bass", "with bass"],
      ["en", "more echo for the guitar", "echo original"],
      ["en", "jazz drums", "like drums jazz trio"],
      ["en", "the bass like Chopin", "like bass night piano"],
      ["en", "a new bass", "another bass"],
      ["en", "like Satie but slower", "style slow waltz, slower"],
      ["en", "like Satie, but with a cello", "style slow waltz, with bass"],
      ["en", "no drums", "without drums"],
      ["de", "füge eine Gitarre hinzu", "with chords"],
      ["de", "mit Streichern", "with chords"],
      ["fr", "avec des cordes", "with chords"],
      ["es", "con cuerdas", "with chords"],
      ["pt", "adiciona um violão", "with chords"],
    ],
    open,
  );
});

test("who plays a part is told in the person's own word", () => {
  const strings = remix({ heard, style: "evening strings", seed: 1, source: SOURCE });
  const words = (s: string, lang: string, project = open) => {
    const b = readBrief(s, cat, { lang, project });
    return b.do === "change" ? b.changed.did.map((d) => `${d.what} ${d.words}`) : [];
  };
  assert.deepEqual(words("add a guitar", "en"), ["with guitar"]);
  assert.deepEqual(words("mit Streichern", "de"), ["with Streichern"]);
  assert.deepEqual(words("adiciona um violão", "pt"), ["with violão"]);
  assert.deepEqual(words("ohne Streicher", "de", strings), ["without Streicher"]);
});

test("another piece, another version, new music, or nothing at all", () => {
  check(
    [
      ["en", "play Für Elise", "elise"],
      ["en", "add the Swan", "over it swan"],
      ["en", "mix it with the Swan", "over it swan"],
      ["en", "another version", "other"],
      ["en", "something else", "else"],
      ["en", "something dark", "new Dark as dub techno"],
      ["en", "something like Chopin", "new Tender as night piano, after nocturne"],
      ["en", "compose a sad waltz", "new Melancholic as slow waltz"],
      ["en", "asdf qwer", "nothing"],
      ["en", "hello", "nothing"],
      ["de", "etwas Trauriges", "new Melancholic as faded tape"],
      ["de", "etwas langsamer", "slower"],
      ["es", "algo triste", "new Melancholic as faded tape"],
      ["es", "algo más lento", "slower"],
    ],
    open,
  );
  check(
    [
      ["en", "something dark", "new Dark as dub techno"],
      ["en", "a dark tango", "new Dark as tango"],
      ["en", "orchestral dubstep", "as dubstep"],
      ["en", "techno", "as dub techno"],
      ["en", "asdf qwer", "nothing"],
    ],
    null,
  );
});

test("who does not know what they want gets something", () => {
  const nothing: Row[] = [
    ["en", "surprise me", "anything, a surprise"],
    ["en", "I don't know", "anything"],
    ["en", "make something new", "anything"],
    ["en", "write me a song", "anything"],
    ["en", "another one", "anything"],
    ["de", "\u00fcberrasch mich", "anything, a surprise"],
    ["de", "schreib mir ein Lied", "anything"],
    ["de", "keine Ahnung", "anything"],
    ["fr", "n'importe quoi", "anything, a surprise"],
    ["fr", "\u00e9cris-moi quelque chose", "anything"],
    ["es", "lo que sea", "anything, a surprise"],
    ["es", "sorpr\u00e9ndeme", "anything, a surprise"],
    ["pt-BR", "tanto faz", "anything, a surprise"],
    ["pt-BR", "faz uma m\u00fasica", "anything"],
    ["en", "make a techno track", "new Dark as dub techno"],
    ["de", "mach ein Techno-St\u00fcck", "new Dark as dub techno"],
    ["en", "make me a beat", "new Tender as lo-fi beats"],
  ];
  check(nothing, null);
  check(
    [
      ["en", "make something", "anything"],
      ["en", "write a piece", "anything"],
      // of the one that is open
      ["en", "make it nice", "nothing"],
      ["en", "surprise me", "anything, a surprise"],
      ["fr", "surprends-moi", "anything, a surprise"],
      ["de", "etwas anderes", "else"],
      ["en", "another piece", "else"],
      ["en", "a new song", "else"],
      ["en", "a new piece", "else"],
      ["de", "ein neues St\u00fcck", "else"],
      ["en", "another bass", "another bass"],
    ],
    open,
  );
});

test("the first thing that comes to mind is something, and says the same while a piece is open", () => {
  const rows: Row[] = [
    ["en", "a slow song", "anything (slow)"],
    ["de", "ein langsames Lied", "anything (langsames)"],
    ["fr", "une chanson lente", "anything (lente)"],
    ["es", "una canci\u00f3n lenta", "anything (lenta)"],
    ["pt-BR", "uma m\u00fasica lenta", "anything (lenta)"],
    // it stands in many a title, "Valse lente", and names none of them
    ["fr", "quelque chose de lent", "anything (lent)"],
    ["es", "algo r\u00e1pido", "anything (rapido)"],
    ["en", "a sad piano piece", "new Melancholic as night piano"],
    ["de", "ein trauriges Klavierst\u00fcck", "new Melancholic as faded tape"],
    ["fr", "une chanson joyeuse", "new Playful as melodic electronica"],
    ["pt-BR", "uma m\u00fasica alegre", "new Playful as melodic electronica"],
  ];
  check(rows, null);
  check(rows, open);
  check(
    [
      ["en", "a slow tango", "as tango (slow)"],
      ["fr", "un tango lent", "as tango (lent)"],
      ["es", "un tango lento", "as tango (lento)"],
      ["en", "a slow waltz", "as slow waltz"],
      ["en", "a beat", "new Tender as lo-fi beats"],
      ["de", "eine Melodie", "anything"],
      ["fr", "une boucle", "anything"],
    ],
    null,
  );
  check(
    [
      ["en", "a slow tango", "style tango, slower"],
      ["de", "ein langsamer Tango", "style tango, slower"],
      ["fr", "un tango sombre", "style tango, darker"],
      ["en", "a slow waltz", "style slow waltz"],
      ["es", "ambient oscuro", "style ambient drift, darker"],
      ["en", "like an old tape", "picture"],
      ["en", "a beat", "with drums"],
      ["de", "ein St\u00fcck langsamer", "slower"],
      ["pt-BR", "a m\u00fasica mais triste", "picture, slower"],
      ["en", "back to normal speed", "nothing"],
    ],
    open,
  );
});

test("new music is like whoever is named, and like what is open", () => {
  const beethoven = "moonlight+elise+fifth+ode";
  const rows: Row[] = [
    ["en", "something like Beethoven", `new Dark as slow triplets, after ${beethoven}`],
    ["en", "write a new Beethoven", `new Dark as slow triplets, after ${beethoven}`],
    ["en", "a new piece like F\u00fcr Elise", "new Dark as slow triplets, after elise"],
    ["en", "something like F\u00fcr Elise as a tango", "new Passionate as tango, after elise"],
    ["de", "schreib etwas wie Beethoven", `new Dark as slow triplets, after ${beethoven}`],
    [
      "fr",
      "\u00e9cris quelque chose comme Beethoven",
      `new Dark as slow triplets, after ${beethoven}`,
    ],
    ["es", "algo nuevo como Beethoven", `new Dark as slow triplets, after ${beethoven}`],
    ["en", "write something after F\u00fcr Elise", "new Dark as slow triplets, after elise"],
    ["de", "schreib etwas nach Beethoven", `new Dark as slow triplets, after ${beethoven}`],
    [
      "fr",
      "\u00e9cris quelque chose d'apr\u00e8s F\u00fcr Elise",
      "new Dark as slow triplets, after elise",
    ],
    ["pt-BR", "comp\u00f5e algo como Beethoven", `new Dark as slow triplets, after ${beethoven}`],
  ];
  check(rows, null);
  check(rows, open);
  check(
    [
      ["en", "something similar", "new Melancholic as faded tape, after moonlight"],
      ["en", "more like this", "new Melancholic as faded tape, after moonlight"],
      ["de", "etwas \u00c4hnliches", "new Melancholic as faded tape, after moonlight"],
      ["fr", "quelque chose de similaire", "new Melancholic as faded tape, after moonlight"],
      ["es", "algo parecido", "new Melancholic as faded tape, after moonlight"],
      ["pt-BR", "algo parecido", "new Melancholic as faded tape, after moonlight"],
    ],
    open,
  );
  // new music has no recording it was made from: what it was written after counts again
  const written = { ...open, from: null, feeling: "Dark", after: ["elise"] };
  check([["en", "something similar", "new Dark as faded tape, after elise"]], written);
});

test("new music is written, whatever old music has the word in its title", () => {
  const rows: Row[] = [
    // the forms, each in its own manner; there is a nocturne, a toccata, a symphony and an anthem
    ["en", "write a lullaby", "new Tender as music box"],
    ["en", "compose a waltz", "new Melancholic as slow waltz"],
    ["en", "write a nocturne", "new Tender as night piano"],
    ["en", "write a toccata", "new Sacred as church organ"],
    ["en", "write a symphony", "new Tender as evening strings"],
    ["en", "write an anthem", "new Vast as night drive cinema"],
    ["en", "write a hymn", "new Sacred as still choir"],
    ["de", "komponiere einen Walzer", "new Melancholic as slow waltz"],
    ["fr", "\u00e9cris-moi une valse", "new Melancholic as slow waltz"],
    ["es", "escribe un vals", "new Melancholic as slow waltz"],
    ["pt-BR", "componha uma valsa", "new Melancholic as slow waltz"],
    // whom it is for and what it is about
    ["en", "write a song for my mother", "new Tender as lo-fi beats"],
    ["en", "write a song about loneliness", "new Melancholic as faded tape"],
    ["en", "write me a song about the end of the world", "new Dark as night drive cinema"],
    ["de", "schreib ein Lied \u00fcber Einsamkeit", "new Melancholic as faded tape"],
    ["fr", "\u00e9cris une chanson pour ma m\u00e8re", "new Tender as lo-fi beats"],
    ["es", "escribe una canci\u00f3n sobre la soledad", "new Melancholic as faded tape"],
    ["pt-BR", "escreve uma m\u00fasica para minha m\u00e3e", "new Tender as lo-fi beats"],
    // somebody's nocturne is written after theirs, unless it is that one
    ["en", "write a Chopin nocturne", "new Tender as night piano, after nocturne"],
    ["en", "write another Moonlight", "new Dark as slow triplets, after moonlight"],
    ["en", "write variations on F\u00fcr Elise", "new Dark as slow triplets, after elise"],
    ["en", "write F\u00fcr Elise for strings", "elise as evening strings"],
    // nobody said what: anything, with what was said beside it, and what was not understood
    ["en", "write a melody", "anything"],
    ["en", "write me a hit", "anything"],
    ["en", "write something nobody has ever heard before", "anything"],
    ["en", "write a slow song", "anything (slow)"],
    ["en", "write a song in C minor", "anything (a song in c minor)"],
    ["en", "write a song for my uncle Bob", "anything about uncle+bob"],
  ];
  check(rows, null);
  check(rows, open);
  // theirs is how it moves, the strings are what it is for
  assert.equal(
    told(readBrief("write a sad song in the style of Chopin for strings", cat)),
    "new Melancholic as evening strings, after nocturne",
  );
  // minor or major, with its key or without one
  for (const [text, minor] of [
    ["write a song in C minor", true],
    ["write a waltz in a major key", false],
    ["schreib ein Lied in Moll", true],
    ["\u00e9cris une valse en r\u00e9 majeur", false],
    ["escribe algo triste en la menor", true],
    ["componha uma valsa em modo menor", true],
    ["write a waltz", undefined],
  ] as const) {
    const wish = readBrief(text, cat);
    assert.equal("minor" in wish ? wish.minor : undefined, minor, text);
  }
  // a search stays one
  check(
    [
      ["en", "a nocturne", "nocturne"],
      ["en", "play a toccata", "toccata"],
      ["en", "the anthem of Europe", "ode"],
    ],
    null,
  );
});

test("what was said beside the names is kept", () => {
  const also = (s: string) => {
    const b = readBrief(s, cat);
    return "also" in b ? b.also : null;
  };
  assert.equal(also("Moonlight as deep house, no drums"), "no drums");
  assert.equal(also("Symphony no 5 as techno, no drums"), "no drums");
  assert.equal(also("the Swan with strings"), "with strings");
  assert.equal(also("Moonlight at 120 bpm"), "at 120 bpm");
});

test("beside a record: the same piece in another manner, or something else", () => {
  const got = (lang: string, text: string, loaded = true) => {
    const v = readVersion(text, cat, { lang, loaded });
    return v ? [v.piece?.id, v.style].filter(Boolean).join(" as ") : null;
  };
  for (const [lang, text, want] of [
    ["en", "make it sound like Satie", "slow waltz"],
    ["en", "as a tango", "tango"],
    ["en", "make it techno", "dub techno"],
    ["en", "a drum and bass version", "liquid drum and bass"],
    ["en", "as if Bach had written it", "running lines"],
    ["en", "Für Elise as drum and bass", "elise as liquid drum and bass"],
    ["de", "mach daraus Drum and Bass", "liquid drum and bass"],
    ["de", "eine Techno-Version", "dub techno"],
    ["fr", "une version techno", "dub techno"],
    ["es", "hazlo techno", "dub techno"],
    ["pt", "uma versão techno", "dub techno"],
    // another piece, a beat on this one, or how it sounds
    ["en", "something like Satie", null],
    ["en", "Satie", null],
    ["en", "tango", null],
    ["en", "a tango", null],
    ["en", "with a techno beat", null],
    ["en", "add a house beat", null],
    ["en", "as if under water", null],
    ["en", "darker", null],
    ["de", "etwas wie Satie", null],
    ["fr", "ajoute un beat house", null],
  ] as const)
    assert.equal(got(lang, text), want, `${lang}: ${text}`);
  // on an empty side nothing is there to be changed, but a piece can be named
  assert.equal(got("en", "like Satie", false), null);
  assert.equal(got("en", "Für Elise like Satie", false), "elise as slow waltz");
  assert.equal(
    readVersion("make it like Satie, slower", cat, { loaded: true })?.also,
    "make it slower",
  );
  // in whatever order it is said
  for (const text of ["slower, add a beat, as a tango", "as a tango, slower, add a beat"]) {
    const v = readVersion(text, cat, { loaded: true });
    assert.deepEqual([v?.style, v?.also], ["tango", "slower, add a beat"], text);
  }
  assert.equal(readVersion("add a house beat, darker", cat, { loaded: true }), null);
});

test("whose music the new one comes after also says how it is made", () => {
  const by = (composer: string, instruments: string[], vibes: string[], genres: string[] = []) => ({
    ...t(`${composer}-${vibes}`, "A piece", composer, instruments, genres),
    vibes: vibes as Track["vibes"],
  });
  const chopin = [
    by("Fr\u00e9d\u00e9ric Chopin", ["piano"], ["Tender", "Melancholic"]),
    by("Fr\u00e9d\u00e9ric Chopin", ["cello"], ["Melancholic"]),
  ];
  assert.deepEqual(mannerAfter(chopin), { feeling: "Melancholic", style: "night piano" });
  // whom nobody has written down here: what most of it is
  assert.deepEqual(mannerAfter([by("Ann Other", ["synthesizer"], ["Dark"], ["Techno"])]), {
    feeling: "Dark",
    style: "dub techno",
  });
  // of several people nobody is the one it is like
  assert.equal(
    mannerAfter([...chopin, by("Ann Other", ["choir"], ["Sacred"])]).style,
    "faded tape",
  );
  assert.ok(FEELINGS.includes(mannerAfter([]).feeling));

  // a name of two words is one person, two names are two
  const scotts = [
    by("Scott Buckley", ["synthesizer"], ["Vast"], ["Ambient"]),
    by("Derek Scott", ["synthesizer"], ["Dark"], ["Techno"]),
  ];
  const more = { ...cat, tracks: [...tracks, ...scotts, ...chopin] } as Catalogue;
  const after = (words: string) => {
    const b = readBrief(words, more);
    return b.do === "new" ? [...new Set(b.after?.map((x) => x.composer))].sort() : b.do;
  };
  assert.deepEqual(after("something like Scott Buckley"), ["Scott Buckley"]);
  assert.deepEqual(after("something like Scott"), ["Derek Scott", "Scott Buckley"]);
  assert.deepEqual(after("something like Chopin and Derek"), [
    "Derek Scott",
    "Fr\u00e9d\u00e9ric Chopin",
  ]);
});

test("a record can be had in every manner, by every name it has", () => {
  for (const style of STYLE_NAMES)
    for (const name of [style, ...STYLES[style]!.called])
      for (const text of [`make it ${name}`, `as ${name}, slower`, `a ${name} version`]) {
        const v = readVersion(text, cat, { loaded: true });
        assert.deepEqual([v?.style, v?.piece], [style, null], text);
      }
});

test("the words of a title are the title's, whatever they mean elsewhere", () => {
  const tape = t("tape", "Music for Piano, Koto and Tape", "Luke Gilliam", ["koto"], ["World"]);
  const edm = t("edm", "EDM Detection Mode", "Kevin MacLeod", ["synthesizer"], ["Electronic"]);
  const more = { ...cat, tracks: [...tracks, tape, edm] } as Catalogue;
  for (const x of more.tracks) {
    if (!x.title.includes(" ")) continue;
    const idea = readIdea(x.title, more.tracks);
    assert.deepEqual([idea.tracks[0]?.id, idea.style], [x.id, null], x.title);
    assert.equal(readVersion(x.title, more), null, x.title);
    assert.equal(readVersion(`${x.title} as a tango`, more)?.piece?.id, x.id, x.title);
    // to be like it is to be the way it is written: it is not the piece that is changed
    const like = readVersion(`make it like ${x.title}`, more, { loaded: true });
    assert.equal(like?.piece ?? null, null, x.title);
  }
  assert.equal(readVersion("like Gymnopédie No. 1", cat, { loaded: true })?.style, "slow waltz");
  assert.equal(readVersion("I'm in a techno mood", cat, { loaded: false }), null);
});

test("every manner has a feeling of its own, and no two answer to the same name", () => {
  const seen = new Map<string, string>();
  for (const style of STYLE_NAMES) {
    assert.ok(FEELINGS.includes(STYLES[style]!.mood), style);
    for (const name of [style, ...STYLES[style]!.called, ...(STYLES[style]!.like ?? [])]) {
      assert.equal(name, name.toLowerCase(), name);
      assert.ok(
        !seen.has(name) || seen.get(name) === style,
        `${name}: ${seen.get(name)}, ${style}`,
      );
      seen.set(name, style);
    }
    if (byHand(style)) assert.equal(readIdea(`like ${style}`, []).style, style);
  }
});

test("said where music is found: whether it is there, has to be made, or may be anything", () => {
  const aims: Record<string, string[]> = {
    make: [
      "write me a song",
      "Write something dark",
      "can you compose a waltz",
      "I want you to write a sad song",
      "make me a slow techno track",
      "create a beat",
      "Für Elise as a tango",
      "schreib mir ein Lied",
      "mach mir ein trauriges Stück",
      "komponiere etwas Wildes",
      "écris-moi une chanson",
      "fais-moi un morceau triste",
      "escríbeme una canción",
      "écris-moi quelque chose de sombre",
      "compónme algo tranquilo",
      "hazme una canción alegre",
      "escreve uma música triste",
      "faz uma música para mim",
    ],
    any: [
      "surprise me",
      "play something",
      "I don't know",
      "überrasch mich",
      "irgendwas",
      "surprends-moi",
      "sorpréndeme",
      "me surpreenda",
    ],
    find: [
      "a rainy night",
      "music to write to",
      "music while I write",
      "Musik, während ich schreibe",
      "a song to make me cry",
      "make me a playlist for dinner",
      "something by Beethoven",
      "Beethoven for strings",
      "as a tango",
    ],
  };
  for (const [aim, sentences] of Object.entries(aims))
    for (const x of sentences) assert.equal(aimOf(x, cat), aim, x);
  // with something on, a style is said of it; a name is only where it says so
  for (const x of ["as a tango", "make it a tango", "make it sound like Satie", "als Tango"])
    assert.equal(aimOf(x, cat, { loaded: true }), "remake", x);
  for (const x of ["like Satie", "a rainy night", "something like Satie"])
    assert.equal(aimOf(x, cat, { loaded: true }), "find", x);
  // a kind of music is music to be found; only what is to be added goes over what plays
  const during: [Aim, string][] = [
    ["find", "techno | Techno | techno | techno | techno"],
    ["find", "with a beat | mit Beat | avec du rythme | con ritmo | com ritmo"],
    ["find", "I want to dance | ich will tanzen | en dansant | quiero bailar | quero dan\u00e7ar"],
    ["find", "put on some techno | leg Techno auf"],
    [
      "add",
      "add a beat | leg einen Beat drunter | ajoute un beat | a\u00f1ade un ritmo | adicione uma batida",
    ],
    ["add", "add house beats | House-Beats dazu | ajoute des beats house"],
    ["add", "give it a beat | gib ihm einen Beat | donne-lui un beat | dale un ritmo"],
    [
      "add",
      "put drums under it | | mets une batterie dessous | ponle bater\u00eda | p\u00f5e bateria embaixo",
    ],
    ["add", "add some echo | | ajoute de l'\u00e9cho"],
    // how it sounds is said of what plays, wherever no music is called so
    ["add", "slowed and reverb | langsamer mit Hall | ralenti avec de la réverbération"],
    ["add", "more echo | mehr Echo | plus d'écho | más eco | mais eco"],
    ["add", "make it slower | mach es langsamer | rends-le plus lent | hazlo más lento"],
    ["add", "speed it up | mach das schneller | accélère-la | acelérala | acelera essa"],
    ["add", "like through a wall | wie durch eine Wand | comme à travers un mur"],
    ["add", "like an old radio | wie ein altes Radio | comme une vieille radio"],
    ["add", "turn up the bass | dreh den Bass auf | monte les basses | sube los graves"],
    ["add", "make it sound sad | | | que suene bajo el agua"],
    // of a part of what plays
    [
      "add",
      "the bass is too loud | der Bass ist zu laut | la basse est trop forte | el bajo está muy fuerte | o baixo está muito alto",
    ],
    [
      "add",
      "I can't hear the bass | ich höre den Bass nicht | je n'entends pas la basse | no oigo el bajo | não ouço o baixo",
    ],
    [
      "add",
      "the drums are annoying | das Schlagzeug nervt | la batterie m'énerve | la batería me molesta | a bateria me irrita",
    ],
    [
      "add",
      "take the bass out | nimm den Bass raus | enlève la basse | quita el bajo | tira o baixo",
    ],
    ["add", "more bass | mehr Bass | plus de basse | más graves | mais graves"],
    ["add", "less drums | weniger Schlagzeug | moins de batterie | menos batería | menos bateria"],
    [
      "find",
      "a song without the drums | Musik mit mehr Bass | quelque chose avec plus de basse | música con más bajo | uma música com mais graves",
    ],
    ["find", "without drums | ohne Schlagzeug | sans batterie | sin batería | sem bateria"],
    ["find", "for the gym | für das Fitnessstudio | pour la salle de sport | para el gimnasio"],
    ["add", "an octave lower | eine Oktave tiefer | une octave plus bas"],
    ["add", "nightcore | dreh auf"],
    // another record beside it, which is not what goes with wine
    ["add", "mix it with Satie | mix es mit Satie | mélange-le avec Satie | mézclalo con Satie"],
    ["add", "what goes with this? | was passt dazu? | qu'est-ce qui va avec ? | qué pega con esto"],
    ["add", "what would fit? | was würde passen? | qu'est-ce qui irait bien ?"],
    ["add", "a second record | | mets Chopin à côté | pon a Chopin al lado | mistura com Satie"],
    ["find", "what goes with wine? | was passt zu Wein? | quelque chose qui va avec la pluie"],
    ["find", "a mix for dancing | ein Mix zum Tanzen | un mélange de jazz et de classique"],
    ["find", "something that fits this weather | was passt zu diesem Wetter?"],
    // a word that is a kind of music as well is a wish for that music
    ["find", "slower | langsamer | plus lent | más lento | mais lento"],
    ["find", "under water | unter Wasser | sous l'eau | bajo el agua | debaixo d'água"],
    ["find", "the fastest | das Schnellste | le plus rapide | la más rápida"],
    ["find", "make it darker | mach es ruhiger | plus sombre"],
  ];
  for (const [aim, row] of during)
    for (const [i, x] of row
      .split("|")
      .map((w) => w.trim())
      .entries()) {
      const lang = ["en", "de", "fr", "es", "pt"][i];
      if (!x) continue;
      assert.equal(aimOf(x, cat, { lang, loaded: true }), aim, x);
      // with nothing on there is nothing to add it to
      if (aim === "add") assert.notEqual(aimOf(x, cat, { lang }), "add", x);
    }
  assert.equal(aimOf("something beautiful", cat), "find");
});
