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

test("player: as loud as it is told to be, now and with the next piece", async () => {
  const audio = fakeAudio();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (t) => `audio/${t.id}.mp3`,
    frame: instant,
    clock: () => 0,
  });
  let changes = 0;
  p.subscribe((e) => void (changes += Number(e === "change")));
  p.setVolume(0.4);
  assert.equal(p.volume(), 0.4);
  assert.equal(changes, 1);
  // nothing plays: nothing is heard of it yet
  assert.equal(audio.volume, 1);
  await p.play();
  assert.equal(audio.volume, 0.4);
  p.setVolume(3);
  assert.equal(audio.volume, 1);
  p.setVolume(0.5);
  p.next();
  await Promise.resolve();
  assert.equal(audio.volume, 0.5);
  // a pause stays silent, whatever is turned meanwhile
  p.pause();
  p.setVolume(0.8);
  assert.equal(audio.volume, 0);
});

test("player: it ends after this piece, or fades out slowly", async () => {
  const audio = fakeAudio();
  let now = 0;
  const due: ((n: number) => void)[] = [];
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (t) => `audio/${t.id}.mp3`,
    frame: (cb) => due.push(cb),
    clock: () => now,
  });
  const to = (t: number) => {
    now = t;
    for (const cb of due.splice(0)) cb(t);
  };
  await p.play();
  to(2000);
  assert.equal(audio.volume, 0.7);
  p.stopAfter(true);
  assert.equal(p.stopsAfter(), true);
  const first = p.track().id;
  audio.fire("ended");
  assert.notEqual(p.track().id, first);
  assert.equal(p.playing(), false);
  // said once, done once; and another piece takes it back
  assert.equal(p.stopsAfter(), false);
  await p.play();
  to(4000);
  p.stopAfter(true);
  p.next();
  assert.equal(p.stopsAfter(), false);
  await Promise.resolve();
  to(6000);
  p.pause(20000);
  to(16000);
  assert.ok(Math.abs(audio.volume - 0.35) < 1e-9);
  assert.equal(audio.paused, false);
  to(26000);
  assert.equal(audio.paused, true);
});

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

/** Frames that wait until the test says what time it is. */
function hands() {
  let t = 0;
  let due: ((n: number) => void)[] = [];
  return {
    clock: () => t,
    frame: (cb: (n: number) => void) => void due.push(cb),
    at(ms: number) {
      t = ms;
      const now = due;
      due = [];
      now.forEach((f) => f(t));
    },
  };
}
const soon = () => new Promise<void>((r) => setTimeout(r, 0));
const named = (name: string) => Object.assign(new Error(name), { name });

test("player: a jump asked for before the file is there is made when it is", async () => {
  const audio = fakeAudio();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (t) => `audio/${t.id}.mp3`,
    session: memory(),
    local: memory(),
    frame: instant,
  });
  await p.play();
  audio.readyState = 4;
  audio.fire("loadedmetadata");
  assert.equal(audio.currentTime, 0, "nothing was asked for: it begins at its beginning");

  // another piece is chosen, and in the same breath a place in it (a chapter's button does that)
  const other = tracks.find((t) => t.id !== p.track().id && t.seconds > 60) as Track;
  audio.readyState = 0; // as a browser has it the moment it is given another file
  p.pick(other.id);
  p.seek(40);
  assert.equal(p.track().id, other.id);
  assert.equal(p.position(), 40, "until the file is there, it is where it will be");
  audio.readyState = 1;
  audio.fire("loadedmetadata");
  assert.equal(audio.currentTime, 40);
  audio.currentTime = 55;
  audio.fire("loadedmetadata");
  assert.equal(audio.currentTime, 55, "and only once");

  // the last of several counts, and none of them reaches past the end
  audio.readyState = 0;
  p.next();
  p.seek(10);
  p.seek(1e6);
  audio.readyState = 1;
  audio.fire("loadedmetadata");
  assert.equal(audio.currentTime, p.track().seconds - 0.5);
});

test("player: the first piece can be named before the press, and is the one that plays", async () => {
  const audio = fakeAudio();
  const session = memory();
  const o = {
    catalogue: cat,
    audio: audio as AudioLike,
    src: (t: Track) => t.id,
    session,
    now: () => new Date(2026, 11, 20, 22),
    frame: instant,
    clock: () => 0,
  };
  const drawn = createPlayer({ ...o, audio: fakeAudio() as AudioLike, session: null });
  await drawn.play();
  const p = createPlayer(o);
  let told = 0;
  p.subscribe(() => told++);
  p.cue();
  const named = p.track().id;
  assert.equal(named, drawn.track().id);
  assert.notEqual(named, cat.tracks[0]!.id); // the first of the list is nobody's choice
  assert.deepEqual([told, audio.src, p.started(), session.data.size], [1, "", false, 0]);
  p.cue(); // named once
  assert.equal(told, 1);
  await p.play();
  assert.equal(audio.src, named);
  // one that was left in the middle stays
  const later = createPlayer({ ...o, audio: fakeAudio() as AudioLike });
  later.cue();
  assert.equal(later.track().id, named);
});

test("player: somebody's own files are picked, liked and set in a row, and never drawn", async () => {
  const [session, local] = [memory(), memory()];
  const own = ["a", "b"].map((n) => ({ ...(cat.tracks[0] as Track), id: `own:${n}`, seconds: 99 }));
  const fresh = (audio = fakeAudio()) => ({
    audio,
    p: createPlayer({
      catalogue: cat,
      audio: audio as AudioLike,
      src: (x) => x.id,
      session,
      local,
      frame: instant,
      clock: () => 0,
    }),
  });
  const { p, audio } = fresh();
  p.pick("own:a");
  assert.equal(p.queue().fresh, true, "nobody knows it yet");
  p.also(own);
  p.pick("own:a");
  await soon();
  assert.equal(audio.src, "own:a");
  assert.equal(p.duration(), 99);
  p.like();
  assert.ok(!p.pool().some((x) => x.id.startsWith("own:")));
  // it stands in no order, so what follows is drawn; and that is never one of these
  for (let i = 0; i < 3 * cat.tracks.length; i++) {
    p.next();
    assert.ok(!p.track().id.startsWith("own:"));
  }
  p.setList(["own:b", "t1", "own:a"]);
  assert.deepEqual([p.track().id, p.list().length], ["own:b", 3]);
  p.next();
  p.next();
  assert.equal(p.track().id, "own:a");
  audio.readyState = 4;
  audio.currentTime = 42;
  p.save();

  // the next visit: they come a moment later, and it goes on where it was
  const later = fresh();
  later.p.cue();
  assert.notEqual(later.p.track().id, "own:a");
  later.p.save();
  assert.deepEqual(later.p.queue().liked, []);
  const again = fresh();
  assert.equal(again.p.track().id, later.p.track().id, "what was saved meanwhile counts");
  again.p.also(own);
  assert.deepEqual(again.p.queue().liked, ["own:a"], "what was said of them is not lost");

  const back = fresh();
  back.p.also(own);
  back.p.setList(["own:b", "own:a"]);
  back.audio.readyState = 4;
  back.audio.currentTime = 17;
  back.p.save();
  const third = fresh();
  assert.equal(third.p.wasPlaying(), false);
  third.p.cue();
  third.p.also(own);
  assert.deepEqual(
    [third.p.track().id, third.p.position(), third.p.wasPlaying(), third.p.list()],
    ["own:b", 17, true, ["own:b", "own:a"]],
  );
  // somebody was quicker: what they pressed stays
  const quick = fresh();
  quick.p.pick("t2");
  quick.p.also(own);
  assert.equal(quick.p.track().id, "t2");
  // and one that is taken away while it plays makes room
  quick.p.pick("own:b");
  quick.p.also([own[0] as Track]);
  assert.ok(!quick.p.track().id.startsWith("own:"));
  assert.deepEqual(quick.p.list(), []);
});

test("player: a pause counts from the press, and play takes it back while it fades", async () => {
  const audio = fakeAudio();
  const time = hands();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (x) => x.id,
    fadeMs: 1000,
    ...time,
  });
  await p.play();
  time.at(1000);
  assert.equal(audio.volume, 0.7);
  let changes = 0;
  p.subscribe((e) => (changes += e === "change" ? 1 : 0));
  p.toggle();
  assert.equal(p.playing(), false, "the button changes with the press");
  assert.equal(changes, 1);
  assert.equal(audio.paused, false, "the sound still fades");
  time.at(1500);
  assert.ok(audio.volume < 0.4);
  p.toggle();
  assert.equal(p.playing(), true);
  time.at(1500);
  time.at(2600);
  assert.equal(audio.paused, false, "the pause before no longer comes");
  assert.equal(audio.volume, 0.7);
  assert.equal(audio.plays, 1);
  p.pause();
  time.at(3700);
  assert.equal(audio.paused, true);
  // paused and then "next": the next piece waits too
  await p.play();
  time.at(5000);
  p.pause();
  p.next();
  assert.equal(p.playing(), false);
});

test("player: a fade-out never stops the piece picked meanwhile", async () => {
  const audio = fakeAudio();
  const time = hands();
  const p = createPlayer({ catalogue: cat, audio: audio as AudioLike, src: (x) => x.id, ...time });
  p.pick("t0");
  await soon();
  time.at(1200);
  p.pause();
  let come!: () => void;
  audio.play = () => {
    audio.paused = false;
    return new Promise<void>((r) => (come = r));
  };
  p.pick("t1"); // slow to come: longer than the fade of the piece before
  time.at(9000);
  assert.equal(audio.paused, false);
  assert.equal(p.playing(), true);
  come();
  await soon();
  time.at(9000);
  time.at(11000);
  assert.equal(audio.volume, 0.7);
});

test("player: a file that does not come is said once, and play asks for it again", async () => {
  const audio = fakeAudio();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (x) => x.id,
    frame: instant,
  });
  const said: string[] = [];
  p.subscribe((e) => said.push(e));
  const play = audio.play;
  audio.play = () => {
    audio.paused = false;
    return Promise.reject(named("NotSupportedError"));
  };
  p.pick("t2");
  audio.fire("error");
  await soon();
  assert.equal(said.filter((e) => e === "error").length, 1);
  assert.equal(p.failed(), true);
  assert.equal(p.playing(), false, "nothing is heard, so it does not say it plays");
  audio.play = play;
  audio.src = "";
  await p.play();
  assert.equal(audio.src, "t2", "asked for again");
  assert.equal(p.failed(), false);
  assert.equal(p.playing(), true);
});

test("player: a set goes on over a hole in it, and stops when nothing comes at all", async () => {
  const audio = fakeAudio();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (x) => x.id,
    frame: instant,
  });
  const gone = new Set(["t1", "t2"]);
  audio.play = () => {
    audio.paused = false;
    if (gone.has(audio.src)) {
      queueMicrotask(() => audio.fire("error"));
      return soon().then(() => Promise.reject(named("NotSupportedError")));
    }
    audio.fire("playing");
    return Promise.resolve();
  };
  let errors = 0;
  p.subscribe((e) => (errors += e === "error" ? 1 : 0));
  p.setList(["t0", "t1", "t2", "t3"]);
  await soon();
  audio.fire("ended");
  for (let i = 0; i < 6; i++) await soon();
  assert.equal(p.track().id, "t3", "the two that do not come are passed over");
  assert.equal(p.playing(), true);
  assert.equal(errors, 0);
  for (const x of cat.tracks) gone.add(x.id);
  audio.fire("ended");
  for (let i = 0; i < 20; i++) await soon();
  assert.equal(p.failed(), true, "no network at all: it stops and says so");
  assert.equal(errors, 1);
  gone.clear();
  gone.add("t1");
  p.pick("t1");
  for (let i = 0; i < 4; i++) await soon();
  assert.equal(p.track().id, "t1", "one chosen by hand is not passed over");
  assert.equal(p.failed(), true);
});

test("player: a load broken off, and a browser that wants a press first, are no failure", async () => {
  for (const name of ["AbortError", "NotAllowedError"]) {
    const audio = fakeAudio();
    const p = createPlayer({
      catalogue: cat,
      audio: audio as AudioLike,
      src: (x) => x.id,
      frame: instant,
    });
    const said: string[] = [];
    p.subscribe((e) => said.push(e));
    audio.play = () => Promise.reject(named(name));
    await p.play();
    assert.equal(said.includes("error"), false, name);
    assert.equal(p.failed(), false, name);
    assert.equal(p.playing(), false, name);
  }
});

test("player: it says when the file is still on its way", async () => {
  const audio = fakeAudio();
  const p = createPlayer({
    catalogue: cat,
    audio: audio as AudioLike,
    src: (x) => x.id,
    frame: instant,
  });
  await p.play();
  assert.equal(p.waiting(), false);
  audio.fire("waiting");
  assert.equal(p.waiting(), true);
  audio.fire("playing");
  assert.equal(p.waiting(), false);
  audio.fire("waiting");
  p.pause();
  assert.equal(p.waiting(), false, "nothing is waited for once it is paused");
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
