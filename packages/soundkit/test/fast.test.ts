import assert from "node:assert/strict";
import { test } from "node:test";
import { defineCatalogue, earFrom, LANGS, plainly } from "../dist/index.js";
import { EAR } from "../dist/ear-numbers.js";

/** Eight hundred pieces with names nobody has heard of: how long a search takes hangs on the words there are. */
function many() {
  let x = 7;
  const roll = (n: number) =>
    Math.floor(((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648) * n);
  const word = () =>
    Array.from({ length: 2 + roll(3) }, () => "bdfgklmnprstvz"[roll(14)]! + "aeiou"[roll(5)]!).join(
      "",
    );
  return defineCatalogue({
    moods: ["Night"],
    vibes: ["Serene"],
    genres: ["Piano"],
    regions: ["Europe"],
    eras: ["Contemporary"],
    tracks: Array.from({ length: 800 }, (_, i) => ({
      id: `piece-${i}`,
      title: `${word()} ${word()} ${word()}`,
      work: word(),
      composer: `${word()} ${word()}`,
      performer: `${word()} ${word()}`,
      genres: ["Piano"],
      vibes: ["Serene"],
      mood: "Night",
      region: "Europe",
      era: "Contemporary",
      seconds: 200,
      file: `${i}.mp3`,
      licence: { id: "CC0" as const },
      source: "https://example.org",
    })),
  });
}

// what took seconds to read: words that no list knows, so a title was looked for, time and again
const SAID: Record<(typeof LANGS)[number], string[]> = {
  en: ["take it from the very first second", "never mind the timer, stay on"],
  de: ["Könntest du bitte eine Minute zurückgehen?", "das soll hängenbleiben und ruckeln"],
  fr: ["Tu peux avancer d'une minute, s'il te plaît ?", "trop courte la loop, mets-en plus"],
  es: ["¿Puedes hacer el loop un poco más largo, porfa?", "de oreja a oreja, porfa"],
  pt: ["Pode tocar esse disco de trás para frente, por favor?", "solta o grave, é agora"],
};

test("a sentence is read at once, however many pieces there are", () => {
  const cat = many();
  const ear = earFrom(EAR);
  const read = () => {
    const from = performance.now();
    for (const lang of LANGS)
      for (const said of SAID[lang]) plainly(said, cat, { ear, lang, loaded: true });
    return (performance.now() - from) / 10;
  };
  read();
  const ms = read();
  // it is about 20 ms on a laptop, and was 2,000
  assert.ok(ms < 300, `${ms.toFixed(0)} ms for one sentence`);
});
