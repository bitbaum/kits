import test from "node:test";
import assert from "node:assert/strict";
import {
  atlasOf,
  energyOf,
  FEELING_RING,
  listenInAt,
  seeded,
  VIBES,
  type Catalogue,
  type Place,
  type Sound,
  type Track,
} from "@bitbaum/soundkit";

const sound = (motion: number, more: Partial<Sound> = {}): Sound => ({
  motion,
  bright: motion,
  range: motion,
  timbre: [motion, 1 - motion],
  from: 0,
  to: 200,
  ...more,
});
/** 150 pieces with one to three feelings, some far more frequent than others. */
const tracks: Track[] = Array.from({ length: 150 }, (_, i) => {
  const roll = (k: number) => seeded(i * 7919 + k * 104729);
  const feel = (k: number) => VIBES[Math.floor(roll(k) ** 1.6 * VIBES.length)] as string;
  return {
    id: `t${String(i).padStart(3, "0")}`,
    title: `Piece ${i}`,
    composer: `Somebody ${i % 40}`,
    licence: { id: "CC0" },
    source: "https://example.org/",
    seconds: 200 + (i % 7) * 20,
    mood: "Night",
    vibes: [...new Set([feel(1), feel(2), ...(i % 3 ? [] : [feel(3)])])],
    genres: ["Piano"],
    region: "Europe",
    era: "Modern",
    vocals: false,
    sound: sound(roll(4)),
  };
});
const cat: Catalogue = { tracks, moods: ["Night"], genres: ["Piano"], regions: ["Europe"] };
const atlas = atlasOf(cat);
const radius = (p: Place) => Math.hypot(p.x, p.y);
const turnOf = (p: Place) => (((Math.atan2(p.x, -p.y) / (2 * Math.PI)) % 1) + 1) % 1;

test("the ring holds every feeling once, and the parts of it meet", () => {
  assert.deepEqual([...FEELING_RING].sort(), [...VIBES].sort());
  assert.equal(atlas.sectors[0]?.from, 0);
  assert.ok(Math.abs((atlas.sectors.at(-1)?.to ?? 0) - 1) < 1e-9);
  atlas.sectors.slice(1).forEach((s, i) => assert.equal(s.from, atlas.sectors[i]?.to));
  // a feeling with hardly any music can still be read and touched
  assert.ok(Math.min(...atlas.sectors.map((s) => s.to - s.from)) > 0.03);
});

test("every piece lies in its first feeling, inside the field, with room around it", () => {
  assert.equal(atlas.places.length, tracks.length);
  for (const p of atlas.places) {
    assert.equal(p.feel, p.track.vibes?.[0]);
    const s = atlas.sectors.find((x) => x.feel === p.feel);
    assert.ok(s && turnOf(p) >= s.from - 1e-3 && turnOf(p) <= s.to + 1e-3, p.track.id);
    assert.ok(radius(p) >= atlas.inner - 1e-3 && radius(p) <= atlas.outer + 1e-3);
  }
  // on a record as wide as a phone (170 px from the middle to the edge) that is 13 px and more
  for (const p of atlas.places) {
    const next = atlas.near(p.x, p.y, 2)[1] as Place;
    assert.ok(Math.hypot(p.x - next.x, p.y - next.y) > 0.076, `${p.track.id} ${next.track.id}`);
  }
});

test("calm lies inside, lively outside", () => {
  for (const s of atlas.sectors) {
    const own = atlas.places
      .filter((p) => p.feel === s.feel)
      .sort((a, b) => energyOf(a.track) - energyOf(b.track));
    if (own.length < 6) continue;
    const third = Math.floor(own.length / 3);
    const mean = (l: Place[]) => l.reduce((sum, p) => sum + radius(p), 0) / l.length;
    assert.ok(mean(own.slice(0, third)) + 0.1 < mean(own.slice(-third)), s.feel);
  }
});

test("a second feeling draws a piece to its side", () => {
  const piece = (id: string, vibes: string[]): Track => ({ ...(tracks[0] as Track), id, vibes });
  const two = atlasOf({
    ...cat,
    tracks: [piece("a", ["Tender", "Passionate"]), piece("b", ["Tender", "Sacred"])],
  });
  assert.ok(turnOf(two.at("a") as Place) < turnOf(two.at("b") as Place));
});

test("the map is the same whatever order the catalogue is in", () => {
  assert.deepEqual(atlasOf({ ...cat, tracks: [...tracks].reverse() }).places, atlas.places);
});

test("a piece nobody has described lies with what it sounds like", () => {
  const like = tracks.find((t) => t.vibes?.[0] === "Dark") as Track;
  const plain: Track = { ...like, id: "new", vibes: [] };
  assert.equal(atlasOf({ ...cat, tracks: [...tracks, plain] }).at("new")?.feel, "Dark");
  // nothing known at all: it has a place all the same
  const bare = atlasOf({ ...cat, tracks: [{ ...plain, sound: undefined }] });
  assert.equal(bare.places.length, 1);
  assert.equal(atlasOf({ ...cat, tracks: [] }).places.length, 0);
});

test("a set from one place begins there and stays near", () => {
  const start = atlas.places[40] as Place;
  const set = atlas.around(start.track.id, { minutes: 40, hidden: [tracks[3]?.id as string] });
  assert.equal(set[0], start.track);
  assert.equal(new Set(set).size, set.length);
  assert.ok(!set.includes(tracks[3] as Track));
  const minutes = set.reduce((s, t) => s + t.seconds, 0) / 60;
  assert.ok(minutes >= 40 && minutes < 50, `${minutes} minutes`);
  const far = (t: Track) => {
    const p = atlas.at(t.id) as Place;
    return Math.hypot(p.x - start.x, p.y - start.y);
  };
  assert.ok(Math.max(...set.map(far)) < 0.5);
  const other = atlas.around(start.track.id, { minutes: 40, take: 1 });
  assert.equal(other[0], start.track);
  assert.notDeepEqual(
    other.map((t) => t.id),
    set.map((t) => t.id),
  );
  assert.ok(Math.max(...other.map(far)) < 0.8);
  assert.deepEqual(atlas.around("nobody"), []);
});

test("one listens in where a piece is nearly as full as it gets", () => {
  const t = (wave: string, from = 0): Track => ({
    ...(tracks[0] as Track),
    seconds: 200,
    sound: sound(0.5, { wave, from }),
  });
  assert.equal(listenInAt(t("aaaaazzzaa")), 99); // half way, a second before
  assert.equal(listenInAt(t("zaaaazzzaa", 30)), 99); // not the noise before the music
  assert.equal(listenInAt(t("aaaaaaaaaz")), 179); // never so late that nothing follows
  assert.equal(listenInAt({ ...t("a"), sound: undefined }), 60);
  assert.equal(listenInAt({ ...t("z"), seconds: 12 }), 0);
});
