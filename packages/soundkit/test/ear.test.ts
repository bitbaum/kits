/**
 * The ear: how good it is on sentences it never learned from, that everything
 * it can hear is something the rest of the package does, and what is taken from
 * the words around it. Only the first two need what it has learned, so that
 * teaching it anew breaks no other test.
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  anotherGroove,
  commandIn,
  defineCatalogue,
  earFrom,
  endingIn,
  GROOVES,
  LANGS,
  langOf,
  plainly,
  readSay,
  saidIn,
  stepsIn,
  type Ear,
  type Lang,
  type Plain,
} from "@bitbaum/soundkit";
import { EAR } from "@bitbaum/soundkit/ear";

const PIECES = [
  ["Gymnopédie No. 1", "Erik Satie", "Melancholic", "Piano"],
  ["Nocturne in E-flat", "Frédéric Chopin", "Night", "Piano"],
  ["Clair de lune", "Claude Debussy", "Dreamlike", "Piano"],
  ["Air on the G String", "Johann Sebastian Bach", "Serene", "Baroque"],
  ["Basement Light", "Maren Holt", "Dark", "Techno"],
  ["Paper Kites", "Oda Lind", "Playful", "Ambient"],
] as const;
const cat = defineCatalogue({
  tracks: PIECES.map(([title, composer, mood, genre], i) => ({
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
  moods: [...new Set(PIECES.map((p) => p[2]))],
  genres: [...new Set(PIECES.map((p) => p[3]))],
  regions: ["Europe"],
  eras: ["Contemporary"],
} as unknown as Parameters<typeof defineCatalogue>[0]);

const heard = earFrom(EAR);
/** None of these is an order: they ask for music, or for nothing. */
const OPEN = new Set(["a wish", "talk", "write a new song", "in another style"]);
/** What there is to say to an open piece in the studio; `changeByWords` and the app do those. */
const STUDIO = new Set(
  "another melody, make it longer, make it shorter, fuller, emptier, write another one".split(", "),
);

/** What is done for it, without how much of it. */
function done(all: readonly Plain[]): string {
  return all
    .flatMap(({ words, lang }) => {
      const button = commandIn(words, lang);
      if (button) return [button];
      const ending = endingIn(words, lang);
      if (ending !== null) return [`end ${typeof ending}`];
      return stepsIn(words, lang).map((step) => {
        if (step.move) return step.move.do;
        const own = langOf(step.words, lang);
        const r = readSay(step.words, cat, { ...saidIn(own), loaded: true });
        if (r.find) return r.find.where ? `find ${r.find.where}` : "find";
        const { effects, pads, ...rest } = r.change ?? {};
        const all = Object.entries({ ...rest, ...effects, ...pads });
        const names = all.map(([k, v]) => {
          const n = typeof v === "number" ? v - (k === "rate" ? 1 : 0) : v ? 1 : 0;
          return `${k}${n > 0 ? "+" : n < 0 ? "-" : "0"}`;
        });
        return names.sort().join(" ") || "nothing";
      });
    })
    .join(" ; ");
}
/** An ear that has heard this, and is as sure as that. */
const hears =
  (means: string, sure = 0.95): Ear =>
  () => [{ means, sure }];

/** "## what is meant", and below it other ways to say it. */
const unseen = LANGS.flatMap((lang) => {
  const file = new URL(`../scripts/ear/unseen-${lang}.txt`, import.meta.url);
  let means = "";
  return readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => {
      if (line.startsWith("## ")) means = line.slice(3);
      return line && !line.startsWith("## ") ? [{ lang, means, said: line }] : [];
    });
});

test("ear: sentences it never saw", () => {
  const orders = unseen.filter((u) => !OPEN.has(u.means));
  assert.ok(orders.length > 1500);
  const share = (list: typeof orders, is: (u: (typeof orders)[number]) => boolean) =>
    list.filter(is).length / list.length;
  const best = new Map(unseen.map((u) => [u, heard(u.said)[0]!]));
  const right = (u: (typeof orders)[number]) => best.get(u)!.means === u.means;
  const sure = (u: (typeof orders)[number]) => best.get(u)!.sure >= 0.5;
  assert.ok(share(orders, right) > 0.86, `right: ${share(orders, right)}`);
  assert.ok(share(orders, (u) => sure(u) && right(u)) > 0.8);
  assert.ok(share(orders, (u) => sure(u) && !right(u)) < 0.08);
  for (const l of LANGS) {
    const own = share(
      orders.filter((u) => u.lang === l),
      right,
    );
    assert.ok(own > 0.82, `${l}: ${own}`);
  }
});

test("ear: everything it can hear is something that is done", () => {
  for (const means of EAR.means) {
    const all = plainly("xyzzy", cat, { ear: hears(means), lang: "en" });
    if (OPEN.has(means) || STUDIO.has(means)) {
      assert.equal(all[0]!.words, "xyzzy", means);
      continue;
    }
    assert.equal(all.length, 1, means);
    assert.ok(all[0]!.means === means || all[0]!.words === means, means);
    const did = done(all);
    assert.ok(did !== "nothing" && did !== "find", `${means} → ${all[0]!.words} → ${did}`);
  }
});

test("ear: from the sentence to what is done", () => {
  // every fourth of those it never saw: the lists, the ear and what is made of it, all together
  const some = unseen.filter((u, i) => i % 4 === 0 && !OPEN.has(u.means) && !STUDIO.has(u.means));
  const wanted = new Map<string, string>();
  const good = some.filter(({ lang, means, said }) => {
    if (!wanted.has(means))
      wanted.set(means, done(plainly("xyzzy", cat, { ear: hears(means), lang: "en" })));
    return done(plainly(said, cat, { ear: heard, lang })) === wanted.get(means);
  });
  assert.ok(good.length / some.length > 0.75, `${good.length} of ${some.length}`);
});

/** What was said, in which language, what the ear hears in it, and the words that come out. */
const words = (said: string, lang: Lang, ear: Ear, o: { loaded?: boolean } = {}) =>
  plainly(said, cat, { ear, lang, ...o })
    .map((p) => p.words)
    .join(" + ");

test("plainly: what the word lists understand stays as it was said", () => {
  for (const [lang, said] of [
    ["en", "loop four bars"],
    ["en", "slower, with a little echo"],
    ["en", "stop in 20 minutes"],
    ["en", "undo that, please"],
    ["de", "mit etwas mehr Hall und langsamer"],
    ["fr", "quelque chose de calme"],
    ["es", "música para dormir"],
    ["pt", "sem bateria"],
  ] as const)
    assert.equal(words(said, lang, hears("scratch", 0.8)), said);
  // where all of it was understood, the ear has to be very sure
  assert.equal(words("mit viel mehr Echo", "de", hears("echo out", 0.8)), "mit viel mehr Echo");
  assert.equal(words("mit viel mehr Echo", "de", hears("echo out", 0.9)), "echo out");
});

test("plainly: how long, how much, when, which one", () => {
  for (const [lang, said, means, want] of [
    ["en", "gimme those 4 bars all over", "loop this", "loop 4 bars"],
    ["de", "nochmal die letzten zwei Takte da", "loop the last bar", "loop the last 2 bars"],
    ["fr", "refais-moi un peu ça", "loop this", "loop this"],
    ["es", "sáltate unos diez segundos", "jump ahead", "jump ahead 10 seconds"],
    ["en", "gently away over half a minute", "fade out", "fade out in 30 seconds"],
    ["de", "das rennt mir ein bisschen davon", "slower", "make it a little slower"],
    ["de", "das rennt mir viel zu sehr davon", "slower", "make it much slower"],
    ["en", "knock 10% off the pace", "slower", "make it 10% slower"],
    ["de", "in einer Stunde will ich im Bett liegen", "stop in a while", "stop in 60 minutes"],
    ["fr", "il est tard, pense à la fermer", "stop in a while", "sleep timer"],
    ["pt", "mete um boom bap aí", "add a beat", "add a hip hop beat"],
    ["de", "hol links den Refrain her", "the best part", "the best part on the left one"],
    ["en", "crank the right one's tension", "build it up", "build it up on the right one"],
    ["en", "crank both", "make them fit", "make them fit"],
  ] as const)
    assert.equal(words(said, lang, hears(means)), want, said);
});

test("plainly: a wish stays a wish", () => {
  // "only the voice" may be done to this record; "something without a beat" is another one
  for (const [said, means] of [
    ["something without drums", "no beat"],
    ["only strings", "only the voice"],
    ["something calmer by Satie", "calmer"],
    ["Clair de lune", "darker"],
  ] as const)
    assert.equal(words(said, "en", hears(means, 0.84)), said);
  // … but "too sad" minds what plays
  assert.equal(words("viel zu traurig", "de", hears("happier", 0.7)), "make it happier");
  // and what is a wish to the ear is left alone, however it sounds
  assert.equal(words("Regen aufs Blechdach", "de", hears("a wish")), "Regen aufs Blechdach");
});

test("plainly: with nothing there, hardly anything is an order", () => {
  const empty = { loaded: false };
  assert.equal(words("leg los jetzt", "de", hears("play", 0.9), empty), "play");
  assert.equal(words("leg los jetzt", "de", hears("play", 0.7), empty), "leg los jetzt");
  assert.equal(words("quetsch das mal", "de", hears("distorted"), empty), "quetsch das mal");
  assert.equal(words("+15 s", "de", hears("talk"), empty), "+15 s");
});

test("plainly: two things in one breath", () => {
  /** Knows these by heart, and in a whole sentence whatever comes first. */
  const ear: Ear = (text) => {
    const all = Object.entries({
      refrain: "the best part",
      kippen: "backwards",
      hauch: "with reverb",
      zapfenstreich: "stop in a while",
      ausmachen: "stop",
      kreis: "loop this",
    }).filter(([w]) => text.toLowerCase().includes(w));
    return all.length
      ? all.map(([, means], i) => ({ means, sure: i ? 0.1 : 1 - 0.1 * all.length }))
      : [{ means: "talk", sure: 0.3 }];
  };
  const two = (s: string) => words(s, "de", ear);
  assert.equal(two("hol den Refrain und dann alles kippen"), "the best part + backwards");
  assert.equal(two("hol den Refrain, alles kippen"), "the best part + backwards");
  assert.equal(
    two("hol den Refrain, im Kreis und dann alles kippen"),
    "the best part + loop this + backwards",
  );
  // the second half says nothing by itself, or says the same again
  assert.equal(two("hol den Refrain, du weisst schon"), "the best part");
  assert.equal(two("hol den Refrain, den Refrain mein ich"), "the best part");
  // "in an hour, then off" is one thing
  assert.equal(two("in einer Stunde Zapfenstreich, dann ausmachen"), "stop in 60 minutes");
  assert.equal(words("drum and bass", "en", hears("distorted", 0.6)), "drum and bass");
});

test("plainly: in the studio there is more to change", () => {
  const ear = hears("another melody");
  assert.equal(words("die Tonfolge nervt", "de", ear), "die Tonfolge nervt");
  const [open] = plainly("die Tonfolge nervt", cat, { ear, lang: "de", studio: true });
  assert.equal(open!.words, "another melody");
});

test("plainly: figures", () => {
  for (const [said, want] of Object.entries({
    "+15 s": "jump ahead 15 seconds",
    "-10 sec": "jump back 10 seconds",
    "+3 dB": "make it a little louder",
    "-6 dB": "make it quieter",
    "-12dB": "make it much quieter",
    "2x": "double speed",
    x2: "double speed",
    "play it at 0.5x": "half speed",
    "1x": "normal speed",
    "1.25x speed": "make it 25% faster",
    "80 % speed": "make it 20% slower",
    "loop 2x": "loop 2x",
    "50 % reverb": "50 % reverb",
    "120": "120",
  }))
    assert.equal(words(said, "en", hears("talk")), want, said);
  assert.equal(words("1,5-fach", "de", hears("talk")), "make it 50% faster");
  assert.equal(words("vitesse 0,5x", "fr", hears("talk")), "half speed");
  assert.equal(words("-30 segundos", "es", hears("talk")), "jump back 30 seconds");
});

test("plainly: slips of the finger", () => {
  const none = hears("talk", 0.2);
  assert.equal(words("mach es lautr", "de", none), "mach es lauter");
  assert.equal(words("srcatch it", "en", none), "scratch it");
  assert.equal(words("rewnid thirty secnods", "en", none), "rewind thirty seconds");
  // a name nobody here has is no slip, and neither is one that is here
  for (const s of ["Stingg", "something by Hollis", "Debussy", "Maren Holt"])
    assert.equal(words(s, "en", none), s);
});

test("another beat: round and round, and never the same twice", () => {
  const piece = cat.tracks[0]!;
  const first = anotherGroove(null, piece);
  assert.ok(first in GROOVES);
  const seen = new Set<string>();
  for (let now = first, i = 0; i < 40; i++) {
    const next = anotherGroove(now, piece);
    assert.notEqual(next, now);
    seen.add((now = next));
  }
  assert.ok(seen.size > 3);
});

test("plainly: French says more and no more with the same words", () => {
  const cases: [string, string][] = [
    ["plus d'écho", "plus d'écho"],
    ["je veux plus d’écho", "je veux plus d’écho"],
    ["plus de résonance", "with reverb"],
    ["plus de mids", "more mids"],
    ["je ne veux plus d'écho", "no echo"],
    ["j'en ai ras le bol, plus jamais d'écho", "no echo"],
  ];
  const ear = earFrom(EAR);
  assert.deepEqual(
    cases.map(([s]) => [s, words(s, "fr", ear)]),
    cases,
  );
});
