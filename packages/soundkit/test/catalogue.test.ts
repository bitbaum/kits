// Imported BY NAME, not from dist/: a broken exports map otherwise stays green here.
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseLicence,
  hostable,
  needsAttribution,
  checkCatalogue,
  defineCatalogue,
  creditsText,
  creditBlock,
  selectTracks,
  findTracks,
  selectionCounts,
  cleanSelection,
  toggle,
  usedValues,
  type Catalogue,
  type Track,
} from "@bitbaum/soundkit";

const track = (id: string, more: Partial<Track> = {}): Track => ({
  id,
  title: id,
  composer: "Composer",
  licence: { id: "CC BY 4.0" },
  source: "https://example.org/" + id,
  seconds: 200,
  mood: "Night",
  genres: ["Piano"],
  region: "Europe",
  era: "Romantic",
  vocals: false,
  ...more,
});

export const cat: Catalogue = {
  moods: ["Night", "Morning", "Rain", "Deep"],
  genres: ["Piano", "World", "Ambient"],
  regions: ["Europe", "East Asia", "Anywhere"],
  eras: ["Romantic", "Traditional", "Contemporary"],
  tracks: [
    track("chopin", { licence: { id: "public domain", basis: "Musopen, PD-author" } }),
    track("shakuhachi", {
      mood: "Deep",
      genres: ["World"],
      region: "East Asia",
      era: "Traditional",
      licence: { id: "CC-BY-SA-4.0" },
    }),
    track("koto", {
      mood: "Morning",
      genres: ["World"],
      region: "East Asia",
      era: "Traditional",
      licence: { id: "https://creativecommons.org/publicdomain/zero/1.0/" },
    }),
    track("drone", { mood: "Deep", genres: ["Ambient"], region: "Anywhere", era: "Contemporary" }),
    track("choir", {
      mood: "Night",
      genres: ["World"],
      region: "Europe",
      era: "Romantic",
      vocals: true,
    }),
  ],
};

test("licences: every common spelling of the four hostable families", () => {
  assert.equal(parseLicence("CC BY 4.0").family, "by");
  assert.equal(parseLicence("CC BY 4.0").url, "https://creativecommons.org/licenses/by/4.0/");
  assert.equal(parseLicence("cc-by-sa-3.0").label, "CC BY-SA 3.0");
  assert.equal(parseLicence("https://creativecommons.org/licenses/by-sa/4.0/").family, "by-sa");
  assert.equal(parseLicence("Attribution-ShareAlike 4.0 International").family, "by-sa");
  assert.equal(parseLicence("CC0").family, "cc0");
  assert.equal(parseLicence("CC0 1.0").url, "https://creativecommons.org/publicdomain/zero/1.0/");
  assert.equal(parseLicence("Public domain").family, "pd");
  assert.equal(parseLicence("https://creativecommons.org/publicdomain/mark/1.0/").family, "pd");
});

test("licences: NonCommercial, NoDerivatives and the unnamed are refused, with a reason", () => {
  for (const id of [
    "CC BY-NC 4.0",
    "cc-by-nc-sa-3.0",
    "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    "Attribution-NonCommercial 3.0",
  ]) {
    const h = hostable({ id });
    assert.equal(h.ok, false, id);
    assert.match((h as { reason: string }).reason, /NonCommercial/);
  }
  const nd = hostable({ id: "CC BY-ND 4.0" });
  assert.equal(nd.ok, false);
  assert.match((nd as { reason: string }).reason, /NoDerivatives/);
  for (const id of ["royalty free", "no copyright", "free for personal use"])
    assert.equal(hostable({ id }).ok, false, id);
});

test("licences: public domain must say why; CC needs a version or a URL", () => {
  assert.equal(hostable({ id: "public domain" }).ok, false);
  assert.equal(hostable({ id: "public domain", basis: "US government work" }).ok, true);
  assert.equal(hostable({ id: "CC BY" }).ok, false);
  assert.equal(
    hostable({ id: "CC BY", url: "https://creativecommons.org/licenses/by/3.0/" }).ok,
    true,
  );
  assert.equal(needsAttribution({ id: "CC BY-SA 4.0" }), true);
  assert.equal(needsAttribution({ id: "CC0" }), false);
});

test("catalogue: a good one passes; every problem is named at once", () => {
  assert.deepEqual(checkCatalogue(cat), []);
  const bad: Catalogue = {
    ...cat,
    tracks: [
      ...cat.tracks,
      track("chopin"),
      track("Bad Id", {
        mood: "Dusk",
        genres: ["Jazz"],
        region: "Mars",
        era: "Future",
        source: "http://x",
        seconds: 0,
        licence: { id: "CC BY-NC 4.0" },
      }),
    ],
  };
  const problems = checkCatalogue(bad);
  const fields = problems.map((p) => `${p.id}:${p.field}`).sort();
  assert.deepEqual(fields, [
    "Bad Id:era",
    "Bad Id:genres",
    "Bad Id:id",
    "Bad Id:licence",
    "Bad Id:mood",
    "Bad Id:region",
    "Bad Id:seconds",
    "Bad Id:source",
    "chopin:id",
  ]);
  assert.throws(() => defineCatalogue(bad), /9 problem\(s\)/);
});

test("filters: listkit facets — union within a facet, intersection across, instrumental flag", () => {
  const ids = (sel: Parameters<typeof selectTracks>[1]) => selectTracks(cat, sel).map((t) => t.id);
  assert.deepEqual(ids({}), ["chopin", "shakuhachi", "koto", "drone", "choir"]);
  assert.deepEqual(ids({ mood: ["Deep", "Morning"] }), ["shakuhachi", "koto", "drone"]);
  assert.deepEqual(ids({ mood: ["Deep"], region: ["East Asia"] }), ["shakuhachi"]);
  assert.deepEqual(ids({ genre: ["World"] }), ["shakuhachi", "koto", "choir"]);
  assert.deepEqual(ids({ genre: ["World"], instrumental: ["1"] }), ["shakuhachi", "koto"]);
  assert.deepEqual(
    selectTracks(cat, {}, "shaku").map((t) => t.id),
    ["shakuhachi"],
  );
  const counts = selectionCounts(cat, { region: ["East Asia"] });
  assert.equal(counts.region?.["Europe"], 2, "a facet's own selection is lifted for its counts");
  assert.equal(counts.mood?.["Deep"], 1);
});

test("filters: stored selections are cleaned against the catalogue; toggling", () => {
  assert.deepEqual(
    cleanSelection(cat, { mood: ["Night", "Dusk"], genre: ["Jazz"], nonsense: ["x"] } as never),
    { mood: ["Night"] },
  );
  assert.deepEqual(cleanSelection(cat, null), {});
  let s = toggle({}, "mood", "Night");
  s = toggle(s, "mood", "Rain");
  assert.deepEqual(s, { mood: ["Night", "Rain"] });
  assert.deepEqual(toggle(toggle(s, "mood", "Night"), "mood", "Rain"), {});
  assert.deepEqual(toggle({}, "instrumental", "1"), { instrumental: ["1"] });
  assert.deepEqual(usedValues(cat).moods, ["Night", "Morning", "Deep"]);
});

test("credits: generated from the catalogue, hand-worded notes take the place of generated lines", () => {
  const text = creditsText(cat, { heading: "Music", intro: "{n} recordings." });
  assert.match(text, /^Music\n=====\n\n5 recordings\./);
  assert.match(text, /The one CC BY-SA recording is distributed here under its own licence/);
  assert.match(
    text,
    /chopin\.mp3\n {2}Composer, chopin\n {2}Licence: Public domain \(Musopen, PD-author\)\n {2}https:\/\/creativecommons\.org\/publicdomain\/mark\/1\.0\/\n {2}Source: https:\/\/example\.org\/chopin/,
  );
  const b = creditBlock(
    track("x", {
      work: "Suite: x",
      performer: "P",
      recorded: 2010,
      notes: ["Licence: CC BY 4.0 (performance); composition public domain", "From the album Y"],
    }),
  );
  assert.equal(
    b,
    [
      "x.mp3",
      "  Composer, Suite: x",
      "  Performed by P, 2010",
      "  Licence: CC BY 4.0 (performance); composition public domain",
      "  https://creativecommons.org/licenses/by/4.0/",
      "  Source: https://example.org/x",
      "  From the album Y",
    ].join("\n"),
  );
});

test("search: finds what was meant, the best first, and only among what the filters allow", () => {
  const found: Catalogue = {
    ...cat,
    tracks: [
      track("gymnopedie-1", { title: "Gymnopédie No. 1", composer: "Erik Satie" }),
      track("nocturne-2", { title: "Nocturne in E-flat major", composer: "Frédéric Chopin" }),
      track("satie-homage", {
        title: "Homage",
        composer: "Somebody",
        performer: "The Satie Players",
        mood: "Deep",
      }),
      track("kora", {
        title: "Solo kora",
        composer: "Traditional",
        instruments: ["Kora"],
        genres: ["World"],
      }),
    ],
  };
  const ids = (text: string, sel = {}) => findTracks(found, text, sel).map((t) => t.id);
  assert.deepEqual(ids("gymnopedie"), ["gymnopedie-1"], "without the accent");
  assert.deepEqual(ids("gymnopdie"), ["gymnopedie-1"], "with a slip of the finger");
  assert.deepEqual(ids("noct"), ["nocturne-2"], "while it is still being typed");
  assert.deepEqual(
    ids("satie"),
    ["gymnopedie-1", "satie-homage"],
    "the composer before a player of that name",
  );
  assert.deepEqual(ids("kora"), ["kora"]);
  assert.deepEqual(ids("satie", { mood: ["Deep"] }), ["satie-homage"]);
  assert.deepEqual(ids("  "), ["gymnopedie-1", "nocturne-2", "satie-homage", "kora"]);
  assert.deepEqual(ids("zzzz"), []);
});
