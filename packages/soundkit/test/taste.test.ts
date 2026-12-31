import test from "node:test";
import assert from "node:assert/strict";
import {
  bestOrder,
  leftBy,
  makeSet,
  opinions,
  placeFor,
  playlistStore,
  recommender,
  restDays,
  tasteStore,
  type Track,
} from "@bitbaum/soundkit";

const box = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};
// three families of twelve: they share their feeling, their instrument and their colour
const FAMILIES = [
  { vibes: ["Dark"], instruments: ["organ"], genres: ["Sacred"] },
  { vibes: ["Tender"], instruments: ["piano"], genres: ["Piano"] },
  { vibes: ["Playful"], instruments: ["guitar"], genres: ["World"] },
];
const tracks: Track[] = FAMILIES.flatMap((f, k) =>
  Array.from({ length: 12 }, (_, i) => ({
    id: `${k}-${i}`,
    title: `${k}-${i}`,
    composer: `c${k}-${i % 6}`,
    licence: { id: "CC0" },
    source: "https://example.org/",
    seconds: 200,
    mood: "Night",
    region: "Europe",
    era: "Romantic",
    vocals: false,
    ...f,
    sound: {
      motion: (k * 12 + i) / 36,
      bright: k / 3 + i / 60,
      range: 0.5,
      timbre: [k * 1.2 + i * 0.03, -k + i * 0.02],
      from: 0,
      to: 200,
    },
  })),
);
const family = (id: string) => id[0];
const share = (l: { track: Track }[], f: string) =>
  l.filter((x) => family(x.track.id) === f).length / l.length;

test("what is heard to the end, left early and kept becomes an opinion", () => {
  const s = tasteStore(box());
  s.played("a", { heard: 190, of: 200, day: 1 });
  s.played("b", { heard: 12, of: 200, day: 1 });
  s.played("c", { heard: 2, of: 200, day: 1 }); // only skipped past
  s.keep(["d"]);
  const o = opinions(s.all(), { liked: ["e"], hidden: ["a"] });
  assert.ok((o.get("b") as number) < 0);
  assert.equal(o.has("c"), false);
  assert.ok((o.get("d") as number) > 0);
  assert.equal(o.get("e"), 1);
  assert.equal(o.get("a"), -1, "what is said counts more than what was played");
  s.keep([]);
  assert.equal(s.all().d, undefined);
  s.forget();
  assert.deepEqual(s.all(), {});
});

test("a leaving counts by when it happened", () => {
  assert.equal(leftBy(3, 200), 0, "skipped past");
  assert.equal(leftBy(12, 200), 0.3, "in the first half minute: not this, not now");
  assert.equal(leftBy(70, 200), 1, "after a real listen");
  assert.equal(leftBy(120, 200), 0.5, "more than half of it was heard");
  assert.equal(leftBy(190, 200), 0, "heard out");
  assert.equal(leftBy(40, 0), 1, "a length that is not known");
  const s = tasteStore(box());
  s.played("soon", { heard: 12, of: 200, day: 1 });
  s.played("late", { heard: 70, of: 200, day: 1 });
  const o = opinions(s.all());
  assert.ok((o.get("late") as number) < (o.get("soon") as number));
  assert.ok((o.get("soon") as number) < 0);
  // three times at once is less than once after a listen
  const t = tasteStore(box());
  for (let i = 0; i < 3; i++) t.played("x", { heard: 10, of: 200, day: 1 });
  assert.equal(t.all().x?.left, 0.9);
});

test("what ran beside sleep is not remembered", () => {
  const s = tasteStore(box());
  s.played("a", { heard: 200, of: 200, day: 1, aside: true });
  s.played("b", { heard: 40, of: 200, day: 1, aside: true, chosen: true });
  assert.deepEqual(s.all(), {});
});

test("a piece heard a dozen times rests longer than one that is new to somebody", () => {
  assert.ok(restDays(2) < restDays(8) && restDays(8) < restDays(12));
  const r = recommender(tracks);
  const heard = (n: number) => ({ n, through: n, left: 0, chosen: 0, day: 10 });
  const place = (n: number, day: number) =>
    r
      .offers({ taste: { "1-0": heard(n) }, adventure: 0, limit: 36, day })
      .findIndex((x) => x.track.id === "1-0");
  // five days on, the one heard three times is back near the top and the worn one is not
  assert.ok(place(3, 15) <= 2, `${place(3, 15)}`);
  assert.ok(place(12, 15) > place(3, 15), `${place(12, 15)} ${place(3, 15)}`);
  // and after its three weeks it is offered again
  assert.ok(place(12, 31) < place(12, 15), `${place(12, 31)} ${place(12, 15)}`);
});

test("a broken memory is an empty one", () => {
  const st = box();
  st.setItem("soundkit:taste", '{"a":{"n":"x","day":-3},"b":7}');
  assert.deepEqual(tasteStore(st).all(), { a: { n: 0, through: 0, left: 0, chosen: 0, day: 0 } });
  st.setItem("soundkit:taste", "[[");
  assert.deepEqual(tasteStore(st).all(), {});
});

test("offers follow the taste, say why, and never what was sent away", () => {
  const r = recommender(tracks);
  const s = tasteStore(box());
  for (const id of ["1-0", "1-1", "1-2"])
    s.played(id, { heard: 200, of: 200, chosen: true, day: 1 });
  // listened to for a good minute, and then left
  for (const id of ["0-0", "0-1"]) s.played(id, { heard: 70, of: 200, day: 1 });
  const o = r.offers({ taste: s.all(), hidden: ["1-5"], adventure: 0, limit: 6, day: 2 });
  assert.equal(o.length, 6);
  assert.ok(
    share(o, "1") >= 0.6, // a third by chance
    o.map((x) => x.track.id).join(" "),
  );
  assert.equal(share(o, "0"), 0);
  assert.ok(o.every((x) => x.track.id !== "1-5"));
  const why = o.find((x) => x.because === "like");
  assert.equal(family(why?.of?.id ?? ""), "1");
  const wild = r.offers({ taste: s.all(), adventure: 1, limit: 12, day: 2 });
  assert.ok(share(wild, "1") < share(o, "1"), "an adventurous listener gets more of the rest");
  assert.deepEqual(
    r.offers({ taste: s.all(), day: 2 }).map((x) => x.track.id),
    r.offers({ taste: s.all(), day: 2 }).map((x) => x.track.id),
  );
});

test("nobody known yet: still a varied list, and even odds", () => {
  const r = recommender(tracks);
  const o = r.offers({ taste: {}, limit: 9, adventure: 0.5 });
  assert.equal(new Set(o.map((x) => family(x.track.id))).size, 3);
  assert.ok(o.every((x) => x.because === "new"));
  assert.equal(r.odds({})(tracks[0] as Track), 1);
});

test("odds rise near what is loved and fall near what was sent away", () => {
  const odds = recommender(tracks).odds({}, { liked: ["1-0", "1-3"], hidden: ["0-0", "0-3"] });
  const mean = (f: string) =>
    tracks.filter((t) => family(t.id) === f).reduce((s, t) => s + odds(t), 0) / 12;
  assert.ok(mean("1") > 1.2 && mean("0") < 0.85, `${mean("1")} ${mean("0")}`);
  assert.ok(tracks.every((t) => odds(t) > 0.25 && odds(t) < 3.4));
});

test("offers for a playlist belong to it and are not in it yet", () => {
  const list = ["2-0", "2-4", "2-8"].map((id) => tracks.find((t) => t.id === id) as Track);
  const o = recommender(tracks).offers({ taste: {}, with: list, limit: 4, adventure: 0.1 });
  assert.ok(share(o, "2") >= 0.75);
  assert.ok(o.every((x) => !list.includes(x.track)));
  assert.equal(o[0]?.because, "fits");
});

test("a piece finds its place, and the best order is never worse", () => {
  const cost = (a: Track, b: Track) => Math.abs((a.sound?.motion ?? 0) - (b.sound?.motion ?? 0));
  const by = (ids: string[]) => ids.map((id) => tracks.find((t) => t.id === id) as Track);
  assert.equal(placeFor(by(["0-0", "0-3", "0-9"]), by(["0-5"])[0] as Track, cost), 2);
  assert.equal(placeFor([], tracks[0] as Track, cost), 0);
  const mixed = by(["0-0", "2-1", "0-5", "1-7", "0-2", "2-9"]);
  const total = (l: Track[]) => l.reduce((s, t, i) => s + (i ? cost(l[i - 1] as Track, t) : 0), 0);
  const better = bestOrder(mixed, cost);
  assert.ok(total(better) < total(mixed));
  assert.equal(better[0], mixed[0]);
  assert.equal(new Set(better).size, mixed.length);
  assert.deepEqual(bestOrder([], cost), []);
});

test("playlists: rename, add, copy, move, and everything can be taken back", () => {
  const st = box();
  const s = playlistStore(st);
  const at = new Date("2026-12-23T12:00:00Z");
  const a = s.save({ name: "Evening", ids: ["a", "b"] }, at);
  const b = s.save({ name: "Morning", ids: [] }, at);
  assert.notEqual(a.id, b.id);
  s.add(b.id, ["x", "y"]);
  s.add(b.id, ["z", "x"], 1);
  assert.deepEqual(s.get(b.id)?.ids, ["x", "z", "y"]);
  s.rename(a.id, "  Late  ");
  assert.equal(s.get(a.id)?.name, "Late");
  const c = s.copy(a.id, "Late 2", at);
  assert.deepEqual(c?.ids, ["a", "b"]);
  assert.equal(new Set(s.all().map((p) => p.id)).size, 3);
  s.move(0, 2);
  assert.equal(s.all()[2]?.name, "Late 2");
  s.remove(a.id);
  assert.equal(playlistStore(st).all().length, 2);
  assert.ok(s.undo());
  assert.equal(s.get(a.id)?.name, "Late");
  assert.equal(playlistStore(st).all().length, 3);
  while (s.undo());
  assert.equal(s.all().length, 0);
});

test("another take of a set brings other pieces, and taste moves them up", () => {
  const cat = {
    moods: ["Night"],
    vibes: ["Dark", "Tender", "Playful"],
    genres: ["Sacred", "Piano", "World"],
    regions: ["Europe"],
    eras: ["Romantic"],
    tracks,
  };
  const ids = (take: number, odds?: (t: Track) => number) =>
    makeSet(cat, "dark", { minutes: 10, take, day: 3, ...(odds ? { odds } : {}) })
      .tracks.map((t) => t.id)
      .sort();
  assert.deepEqual(ids(0), ids(0));
  assert.ok(new Set([0, 1, 2, 3].map((n) => ids(n).join())).size >= 3);
  assert.ok(
    ids(1).every((id) => family(id) === "0"),
    "still what was asked for",
  );
  const last = tracks.filter((t) => family(t.id) === "0").at(-1) as Track;
  const often = (o?: (t: Track) => number) =>
    [0, 1, 2, 3, 4, 5, 6, 7].filter((n) => ids(n, o).includes(last.id)).length;
  assert.ok(often((t) => (t === last ? 3.3 : 0.5)) > often(), `${often()}`);
});
