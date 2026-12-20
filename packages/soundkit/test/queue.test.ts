import test from "node:test";
import assert from "node:assert/strict";
import {
  seeded,
  drawSeed,
  dayNumber,
  weightedIndex,
  dailyOrder,
  initialQueue,
  draw,
  next,
  pick,
  hide,
  like,
  begin,
  createPlayer,
  type Catalogue,
  type Track,
  type AudioLike,
  type StorageLike,
} from "@bitbaum/soundkit";

const track = (id: string, mood: string, genres: string[]): Track => ({
  id,
  title: id,
  composer: "C",
  licence: { id: "CC0" },
  source: "https://example.org/" + id,
  seconds: 120,
  mood,
  genres,
  region: "Europe",
  era: "Romantic",
  vocals: false,
});
const MOODS = ["Night", "Rain", "Morning", "Deep"];
const tracks: Track[] = Array.from({ length: 12 }, (_, i) =>
  track(`t${i}`, MOODS[i % 4] as string, i % 3 ? ["Piano"] : ["Ambient"]),
);
const cat: Catalogue = {
  moods: MOODS,
  genres: ["Piano", "Ambient"],
  regions: ["Europe"],
  eras: ["Romantic"],
  tracks,
};

// The site's draw before the move (lokios-site js/music.js, 2026-12-20), verbatim in its arithmetic,
// so the move is proven not to change which piece anyone hears on a given day.
function legacyChoose(
  T: Track[],
  cur: number,
  played: string[],
  step: number,
  day: number,
  inGenres: (t: Track) => boolean,
  weigh: (t: Track) => number,
) {
  const seededL = (a: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let z = Math.imul(a ^ (a >>> 15), 1 | a);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  let pool = T.map((tk, i) => i).filter((i) => inGenres(T[i] as Track) && i !== cur);
  if (!pool.length) pool = T.map((tk, i) => i).filter((i) => i !== cur);
  let unheard = pool.filter((i) => !played.includes((T[i] as Track).id));
  if (!unheard.length) {
    played = played.filter((f) => !pool.some((i) => (T[i] as Track).id === f));
    unheard = pool;
  }
  const w = unheard.map((i) => weigh(T[i] as Track));
  const sum = w.reduce((a, b) => a + b, 0);
  const r = seededL((Math.imul(day + 1, 2654435761) ^ Math.imul(step + 1, 40503)) >>> 0) * sum;
  let k = 0;
  for (let acc = w[0] as number; acc < r && k < w.length - 1; acc += w[++k] as number);
  const chosen = unheard[k] as number;
  if (!played.includes((T[chosen] as Track).id)) played = [...played, (T[chosen] as Track).id];
  return { cur: chosen, played, step: step + 1 };
}

test("order: seeded is in [0,1) and stable; the day starts at local midnight", () => {
  for (let i = 0; i < 1000; i++) {
    const r = seeded(drawSeed(20000 + i, i));
    assert.ok(r >= 0 && r < 1);
  }
  assert.equal(seeded(12345), seeded(12345));
  assert.equal(
    dayNumber(new Date(Date.UTC(1970, 0, 2, 12) + new Date(0).getTimezoneOffset() * 60000)),
    1,
  );
  assert.equal(weightedIndex([0, 0, 5], 0.01), 2);
  assert.equal(weightedIndex([1, 1, 1, 1], 0.99), 3);
  assert.equal(weightedIndex([], 0.5), 0);
});

test("order: dailyOrder is a permutation, the same all day, different tomorrow", () => {
  const ids = tracks.map((t) => t.id);
  const a = dailyOrder(ids, 20442);
  assert.deepEqual([...a].sort(), [...ids].sort());
  assert.deepEqual(dailyOrder(ids, 20442), a);
  assert.notDeepEqual(dailyOrder(ids, 20443), a);
});

test("queue: draws exactly what the site drew before the move, for 200 steps over 30 days", () => {
  const weigh = (t: Track) =>
    (t.mood === "Night" ? 2.6 : t.mood === "Deep" ? 2 : 1) *
    (t.genres.includes("Ambient") ? 2.5 : 1);
  for (let day = 20400; day < 20430; day++) {
    const allow = day % 2 ? (t: Track) => t.genres.includes("Piano") : () => true;
    let legacy = { cur: 0, played: [] as string[], step: 0 };
    let q = { ...initialQueue(tracks), fresh: false };
    for (let s = 0; s < 200; s++) {
      legacy = legacyChoose(tracks, legacy.cur, legacy.played, legacy.step, day, allow, weigh);
      q = draw(q, tracks, { day, allow, weight: weigh });
      assert.equal(q.current, (tracks[legacy.cur] as Track).id, `day ${day} step ${s}`);
    }
  }
});

test("queue: nothing repeats until the pool has played; hidden pieces never come; liked come more", () => {
  let q = { ...initialQueue(tracks), fresh: false };
  const seen: string[] = [];
  for (let i = 0; i < tracks.length - 1; i++) {
    q = draw(q, tracks, { day: 1 });
    seen.push(q.current);
  }
  assert.equal(new Set(seen).size, tracks.length - 1, "a full cycle without a repeat");
  q = hide(q, "t5");
  for (let i = 0; i < 100; i++) {
    q = draw(q, tracks, { day: 2 });
    assert.notEqual(q.current, "t5");
  }
  let a = { ...initialQueue(tracks), fresh: false };
  let b = like(a, "t7");
  let plain = 0;
  let loved = 0;
  for (let d = 0; d < 400; d++) {
    if (draw({ ...a, step: 0 }, tracks, { day: d }).current === "t7") plain++;
    if (draw({ ...b, step: 0 }, tracks, { day: d }).current === "t7") loved++;
  }
  assert.ok(loved > plain * 1.4, `liked drawn more often (${loved} vs ${plain})`);
  a = hide(b, "t7");
  assert.deepEqual([a.liked, a.hidden], [[], ["t7"]], "hiding a favourite unlikes it");
  b = like(a, "t7");
  assert.deepEqual([b.liked, b.hidden], [["t7"], []], "liking a hidden piece brings it back");
});

test("queue: a hand-picked piece sticks and next follows the shown order within the filter", () => {
  let q = pick(initialQueue(tracks), "t2");
  assert.equal(q.manual, true);
  const order = ["t9", "t2", "t4", "t3", "t1"];
  q = next(q, tracks, { day: 1, order, allow: (t) => t.id !== "t4" });
  assert.equal(q.current, "t3");
  q = next(q, tracks, { day: 1, order });
  assert.equal(q.current, "t1");
  q = next(q, tracks, { day: 1, order });
  assert.equal(q.current, "t9", "wraps around");
});

test("queue: a fresh visit draws on the first press; a saved one resumes", () => {
  const fresh = initialQueue(tracks);
  assert.equal(fresh.fresh, true);
  assert.equal(begin(fresh, tracks, { day: 3 }).step, 1);
  const saved = initialQueue(tracks, {
    current: "t4",
    step: 7,
    played: ["t4", "gone"],
    hidden: ["gone", "t1"],
  });
  assert.equal(saved.fresh, false);
  assert.deepEqual(saved.played, ["t4"]);
  assert.deepEqual(saved.hidden, ["t1"]);
  assert.equal(begin(saved, tracks, { day: 3 }).current, "t4");
  assert.equal(initialQueue(tracks, { current: "removed-from-catalogue" }).fresh, true);
});

// ---- the player, on a fake audio element and fake storage
function fakeAudio() {
  const handlers: Record<string, (() => void)[]> = {};
  const a = {
    src: "",
    currentTime: 0,
    duration: NaN,
    paused: true,
    readyState: 0,
    volume: 1,
    preload: "",
    plays: 0,
    play() {
      a.paused = false;
      a.plays++;
      a.fire("play");
      return Promise.resolve();
    },
    pause() {
      a.paused = true;
      a.fire("pause");
    },
    addEventListener(type: string, fn: () => void) {
      (handlers[type] ??= []).push(fn);
    },
    fire(type: string) {
      for (const fn of handlers[type] ?? []) fn();
    },
  };
  return a;
}
const memory = (): StorageLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const instant = (cb: (n: number) => void) => cb(1e9);

test("player: play draws for the moment, fades in, ends into the next, remembers the visit", async () => {
  const audio = fakeAudio();
  const session = memory();
  const local = memory();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (t) => `audio/${t.id}.mp3`,
    session,
    local,
    now: () => new Date(2026, 11, 20, 22),
    frame: instant,
    clock: () => 0,
  });
  const events: string[] = [];
  p.subscribe((e) => events.push(e));
  await p.play();
  const first = p.track().id;
  assert.equal(audio.src, `audio/${first}.mp3`);
  assert.equal(audio.volume, 0.7);
  assert.ok(events.includes("change"));
  assert.equal(p.started(), true);
  audio.fire("ended");
  await Promise.resolve();
  assert.notEqual(p.track().id, first);
  assert.equal(audio.plays, 2);
  const visit = JSON.parse(session.data.get("soundkit:visit") as string);
  assert.equal(visit.current, p.track().id);
  assert.equal(visit.playing, true);

  // a hard load: the same piece, the second reached, and "it was playing"
  audio.readyState = 1;
  audio.currentTime = 42;
  p.save();
  const again = fakeAudio();
  const p2 = createPlayer({
    catalogue: cat,
    audio: again as AudioLike,
    src: (t) => `audio/${t.id}.mp3`,
    session,
    local,
    frame: instant,
  });
  assert.equal(p2.track().id, p.track().id);
  assert.equal(p2.position(), 42);
  assert.equal(p2.wasPlaying(), true);
  await p2.play();
  assert.equal(again.src, `audio/${p.track().id}.mp3`, "a resumed visit does not draw again");
  again.fire("loadedmetadata");
  assert.equal(again.currentTime, 42);
});

test("player: a narrowing keeps the piece if it belongs, draws another if not, and is remembered", async () => {
  const audio = fakeAudio();
  const local = memory();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (t) => t.id,
    local,
    frame: instant,
  });
  p.pick("t0"); // Night, Ambient
  await Promise.resolve();
  p.setSelection({ mood: ["Night"] });
  assert.equal(p.track().id, "t0");
  p.setSelection({ mood: ["Rain"] });
  assert.equal(p.track().mood, "Rain");
  assert.deepEqual(JSON.parse(local.data.get("soundkit:prefs") as string).selection, {
    mood: ["Rain"],
  });
  for (let i = 0; i < 6; i++) {
    p.next();
    assert.equal(p.track().mood, "Rain");
  }
  const cur = p.track().id;
  p.hide();
  assert.notEqual(p.track().id, cur, "hiding the piece on now moves on");
  assert.deepEqual(p.queue().hidden, [cur]);
  p.seek(1e6);
  assert.equal(p.position(), 120 - 0.5);
});
