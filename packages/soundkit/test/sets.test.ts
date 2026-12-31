import test from "node:test";
import assert from "node:assert/strict";
import {
  LEXICON,
  readWish,
  answerWish,
  isEmptyWish,
  makeSet,
  createPlayer,
  orderSet,
  playlistStore,
  moveItem,
  setToParams,
  setFromParams,
  dedicationToHash,
  dedicationFromHash,
  artistsOf,
  withSound,
  soundDistance,
  energyOf,
  similarTracks,
  waveOf,
  type Catalogue,
  type Sound,
  type Track,
} from "@bitbaum/soundkit";

const track = (id: string, more: Partial<Track> = {}): Track => ({
  id,
  title: id,
  composer: id,
  licence: { id: "CC BY 4.0" },
  source: "https://example.org/" + id,
  seconds: 300,
  mood: "Night",
  genres: ["Classical"],
  region: "Europe",
  era: "Romantic",
  vocals: false,
  ...more,
});
const base: Catalogue = {
  moods: ["Night", "Rain", "Morning", "Deep"],
  vibes: ["Passionate", "Psychedelic", "Melancholic", "Serene", "Tender", "Dark"],
  genres: ["Classical", "Piano", "Early music", "World"],
  regions: ["Europe", "East Asia", "South Asia"],
  eras: ["Renaissance", "Classical", "Romantic", "Traditional"],
  tracks: [
    track("moro", {
      composer: "Carlo Gesualdo",
      performer: "MIT Chamber Chorus",
      vibes: ["Passionate", "Psychedelic"],
      genres: ["Early music"],
      era: "Renaissance",
      vocals: true,
      instruments: ["choir"],
    }),
    track("nocturne", {
      composer: "Frédéric Chopin",
      vibes: ["Melancholic", "Tender"],
      genres: ["Piano", "Classical"],
      instruments: ["piano"],
      mood: "Rain",
    }),
    track("aria", {
      composer: "J. S. Bach",
      vibes: ["Serene"],
      genres: ["Piano", "Classical"],
      instruments: ["piano"],
      mood: "Morning",
    }),
    track("quartet", {
      composer: "Haydn",
      vibes: ["Serene"],
      instruments: ["string quartet"],
      mood: "Morning",
    }),
    track("qin", {
      composer: "Traditional (Chinese)",
      performer: "Charlie Huang",
      vibes: ["Melancholic"],
      genres: ["World"],
      region: "East Asia",
      era: "Traditional",
      instruments: ["guqin"],
      mood: "Rain",
    }),
    track("dirge", {
      composer: "Haydn",
      vibes: ["Dark", "Melancholic"],
      instruments: ["orchestra"],
      mood: "Deep",
    }),
  ],
};
const wish = (s: string) => readWish(s, base);

test("ask: a feeling in another form of the word is the same feeling", () => {
  const lex = {
    ...LEXICON,
    feel: { ...LEXICON.feel, vertraumt: { Dreamlike: 1 }, oscuro: { Dark: 1 } },
  };
  assert.deepEqual(readWish("etwas Verträumtes", base, lex).feel, { Dreamlike: 1 });
  assert.deepEqual(readWish("algo oscura", base, lex).feel, { Dark: 1 });
  // near is not the same
  assert.deepEqual(readWish("vertraumung, oscurantismo", base, lex).feel, {});
});
const answer = (s: string) => answerWish(base, wish(s)).tracks.map((t) => t.id);

test("ask: feelings, demands, refusals and time out of plain words", () => {
  const w = wish("Something melancholic for a rainy night, piano, no singing, an hour");
  // rain is gentle as well, and it is no storm
  assert.deepEqual(w.feel, { Melancholic: 1, Rain: 1, Dreamlike: 0.4, Tender: 0.3, Night: 1 });
  assert.equal(w.energy, 0.3);
  assert.deepEqual(w.must, { instrument: ["piano"], instrumental: ["1"] });
  assert.equal(w.minutes, 60);
  assert.deepEqual(w.unknown, []);
  assert.deepEqual(wish("classical piano").must, { genre: ["Classical"], instrument: ["piano"] });
  assert.deepEqual(wish("passionate, but not dark or serene").not, ["Dark", "Serene"]);
  assert.deepEqual(wish("no piano but strings and passion").feel, { Passionate: 1 });
  assert.equal(wish("half an hour of calm").minutes, 30);
  assert.equal(wish("90 minutes").minutes, 90);
  assert.equal(wish("wake me up slowly").arc, "rise");
  assert.equal(wish("help me wind down").arc, "fall");
  assert.deepEqual(wish("some Gesualdo").like, ["gesualdo"]);
  assert.deepEqual(wish("flibbertigibbet").unknown, ["flibbertigibbet"]);
  assert.equal(isEmptyWish(wish("play me some music")), true);
  assert.equal(isEmptyWish(wish("no piano")), false);
});

test("ask: the answer keeps what must be so, and says what it had to drop", () => {
  assert.deepEqual(answer("psychedelic and passionate"), ["moro"]);
  assert.deepEqual(answer("melancholic piano"), ["nocturne"]);
  assert.deepEqual(answer("chinese"), ["qin"]);
  assert.deepEqual(answer("sad, without piano").sort(), ["dirge", "qin"]);
  assert.deepEqual(answer("chopin"), ["nocturne"]);
  const none = answerWish(base, wish("indian piano, serene"));
  assert.deepEqual(none.relaxed, ["South Asia"], "used by nobody here");
  assert.deepEqual(
    none.tracks.map((t) => t.id),
    ["aria"],
  );
});

const sound = (motion: number, more: Partial<Sound> = {}): Sound => ({
  motion,
  bright: motion,
  range: motion,
  timbre: [motion * 2 - 1, 0],
  from: 0,
  to: 295,
  ...more,
});
const cat = withSound(base, {
  moro: sound(0.7),
  nocturne: sound(0.4),
  aria: sound(0.2),
  quartet: sound(0.5),
  qin: sound(0.1),
  dirge: sound(1),
});

test("sound: what a music model heard decides what is alike, when both pieces have it", () => {
  const ear = (track: Track, ...e: number[]): Track => ({
    ...track,
    sound: { ...(track.sound as Sound), ear: e },
  });
  const [a, b, c] = cat.tracks as [Track, Track, Track];
  assert.ok(
    (soundDistance(b, c) as number) < (soundDistance(a, c) as number),
    "by our own numbers",
  );
  const [x, y, z] = [ear(a, 90, 10), ear(b, -80, 40), ear(c, 85, 0)];
  assert.ok((soundDistance(x, z) as number) < (soundDistance(y, z) as number), "by ear");
  assert.equal(soundDistance(x, x), 0);
  assert.equal(soundDistance(ear(a, 127, 127, 127, 127), ear(b, -127, -127, -127, -127)), 1);
  assert.equal(soundDistance(x, b), soundDistance(a, b), "one of them unheard: our own numbers");
  assert.equal(
    soundDistance(x, ear(b, 1, 2, 3)),
    soundDistance(a, b),
    "other axes: not comparable",
  );
});

test("sound: joined to the catalogue, and heard in what is alike", () => {
  const [a, b, c] = cat.tracks as [Track, Track, Track];
  assert.equal(base.tracks[0]?.sound, undefined, "the catalogue given is not changed");
  assert.equal(soundDistance(a, a), 0);
  assert.equal(soundDistance(base.tracks[0] as Track, b), null);
  assert.ok((soundDistance(b, c) as number) < (soundDistance(a, c) as number));
  assert.ok(energyOf(a) > energyOf(c));
  assert.equal(similarTracks(cat.tracks, b)[0]?.id, "aria");
  assert.deepEqual(waveOf({ wave: "az" }), [0, 1]);
});

test("sets: an arc is followed, nothing twice, the same words give the same set", () => {
  const rise = orderSet(cat.tracks, { arc: "rise" });
  assert.equal(new Set(rise).size, 6);
  const e = rise.map(energyOf);
  assert.ok((e[0] as number) < (e[5] as number) && (e[0] as number) < 0.3, String(e));
  const fall = orderSet(cat.tracks, { arc: "fall" }).map(energyOf);
  assert.ok((fall[0] as number) > (fall[5] as number), String(fall));
  assert.deepEqual(orderSet([], {}), []);
  const one = makeSet(cat, "calm, ten minutes", { day: 3 });
  assert.ok(one.tracks.length >= 1);
  assert.deepEqual(one, makeSet(cat, "calm, ten minutes", { day: 3 }));
  assert.equal(makeSet(cat, "serene, 10 minutes").tracks.length, 2);
  assert.ok(!makeSet(cat, "serene", { hidden: ["aria"] }).tracks.some((t) => t.id === "aria"));
});

test("playlists: kept, changed, removed; a broken store is an empty one; a link and back", () => {
  const mem = new Map<string, string>();
  const st = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const p = playlistStore(st).save({
    name: " Rain ",
    ids: ["qin", "qin", "nocturne"],
    ask: "rain",
  });
  assert.deepEqual(playlistStore(st).all()[0], { ...p, name: "Rain", ids: ["qin", "nocturne"] });
  playlistStore(st).save({ id: p.id, name: "Rain 2", ids: ["qin"] });
  assert.equal(playlistStore(st).all().length, 1);
  assert.equal(playlistStore(st).get(p.id)?.made, p.made);
  playlistStore(st).remove(p.id);
  assert.deepEqual(playlistStore(st).all(), []);
  mem.set("soundkit:playlists", '[{"id":1},null,"x"]');
  assert.deepEqual(playlistStore(st).all(), []);
  mem.set("soundkit:playlists", "{");
  assert.deepEqual(playlistStore(st).all(), []);
  assert.doesNotThrow(() => playlistStore(null).save({ name: "x", ids: [] }));
  const q = setToParams({ name: "Für die Nacht", ids: ["qin", "moro"] });
  assert.deepEqual(setFromParams(new URLSearchParams(q.toString()), base), {
    name: "Für die Nacht",
    ids: ["qin", "moro"],
  });
  assert.equal(setFromParams(new URLSearchParams("set=gone"), base), null);
  assert.deepEqual(moveItem(["a", "b", "c"], 0, 2), ["b", "c", "a"]);
});

test("artists: writers and players, not traditions", () => {
  const all = artistsOf(base);
  assert.ok(all.some((a) => a.id === "frederic-chopin" && a.wrote.length === 1));
  assert.deepEqual(
    all.find((a) => a.id === "charlie-huang")?.plays.map((t) => t.id),
    ["qin"],
  );
  assert.equal(all.find((a) => a.id === "haydn")?.wrote.length, 2);
  assert.ok(!all.some((a) => a.name.startsWith("Traditional")));
});

test("player: a set plays in its order, survives a page load, and gives way", async () => {
  const mem = new Map<string, string>();
  const session = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
  };
  const make = () => {
    const on: Record<string, (() => void)[]> = {};
    const audio = {
      src: "",
      currentTime: 0,
      duration: 300,
      paused: true,
      readyState: 4,
      volume: 1,
      play() {
        this.paused = false;
      },
      pause() {
        this.paused = true;
      },
      addEventListener: (e: string, f: () => void) => void (on[e] ??= []).push(f),
    };
    const p = createPlayer({
      catalogue: base,
      audio,
      src: (t) => t.id,
      session,
      frame: () => 0,
      clock: () => 0,
    });
    return { p, audio, end: () => on["ended"]?.forEach((f) => f()) };
  };
  const { p, audio, end } = make();
  p.setList(["qin", "moro", "gone", "dirge"]);
  assert.deepEqual(p.list(), ["qin", "moro", "dirge"]);
  assert.equal(p.track().id, "qin");
  assert.equal(p.playing(), true);
  end();
  assert.equal(p.track().id, "moro");
  p.previous();
  assert.equal(p.track().id, "qin");
  audio.currentTime = 60;
  p.previous();
  assert.deepEqual([p.track().id, audio.currentTime], ["qin", 0], "first back to its own start");
  p.save();
  const again = make().p;
  assert.deepEqual([again.track().id, again.list().length], ["qin", 3]);
  p.hide("moro");
  p.next();
  assert.equal(p.track().id, "dirge", "a piece sent away is passed over");
  p.next();
  assert.deepEqual(p.list(), [], "at its end the set is over and the day goes on");
  p.setList(["qin", "dirge"]);
  p.pick("aria");
  assert.deepEqual(p.list(), []);
  p.setList(["qin", "dirge"], false);
  p.surprise();
  assert.deepEqual(p.list(), []);
});

test("a few words go with a playlist that is given to somebody, in the part of a link no server sees", () => {
  const hash = dedicationToHash({
    to: "Anna",
    from: "  Cato ",
    note: "Thank you for what you wrote.\nHappy New Year & more!",
  });
  assert.ok(hash.startsWith("#gift&"));
  assert.deepEqual(dedicationFromHash(hash), {
    to: "Anna",
    from: "Cato",
    note: "Thank you for what you wrote. Happy New Year & more!",
  });
  // as a browser gives it back
  const there = new URL(`https://example.org/?set=a.b${hash}`);
  assert.equal(there.search, "?set=a.b");
  assert.equal(dedicationFromHash(there.hash)?.to, "Anna");
});

test("nothing said is no words, another mark is not a gift, and too much is cut", () => {
  assert.equal(dedicationToHash({ to: "  ", note: "" }), "");
  assert.equal(dedicationFromHash(""), null);
  assert.equal(dedicationFromHash("#all"), null);
  assert.equal(dedicationFromHash("#gifted&to=Anna"), null);
  assert.equal(dedicationFromHash("#gift"), null);
  const long = dedicationFromHash(`#gift&to=${"a".repeat(90)}&note=${"b".repeat(900)}`);
  assert.equal(long?.to.length, 40);
  assert.equal(long?.note.length, 280);
  // what a stranger puts into a link stays plain text, for the page to escape
  assert.equal(dedicationFromHash("#gift&from=%3Cb%3Ex%3C%2Fb%3E%00%0A")?.from, "<b>x</b>");
});
