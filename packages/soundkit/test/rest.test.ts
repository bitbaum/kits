import assert from "node:assert/strict";
import { test } from "node:test";
import { isForSleep, makeSet, readWish, restOf, suddenOf, type Catalogue } from "../dist/index.js";

const RATE = 11025;
/** A hum of `seconds`, as loud as `loud(t)` says. */
const hum = (seconds: number, loud: (t: number) => number) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => {
    const t = i / RATE;
    return loud(t) * Math.sin(2 * Math.PI * 440 * t);
  });

test("what hums on is not sudden, and neither is what swells slowly", () => {
  const [, still] = suddenOf(
    hum(60, () => 0.1),
    RATE,
  );
  assert.ok(still < 12, `a hum: ${still}`); // it begins once
  const [minute] = suddenOf(
    hum(120, (t) => 0.05 * (2 + Math.sin(t / 5))),
    RATE,
  );
  assert.ok(minute < 8, `a swell: ${minute}`);
});

test("the same step is worse the faster it comes", () => {
  const step = (over: number) =>
    suddenOf(
      hum(60, (t) => 0.03 * 10 ** ((12 * Math.min(1, Math.max(0, (t - 30) / over))) / 20)),
      RATE,
    )[1];
  const [quick, slow] = [step(0.05), step(8)];
  assert.ok(quick > slow + 6, `${quick} against ${slow}`);
});

test("a note that is struck out of the quiet is worse than one among others", () => {
  const notes = (gap: number) =>
    suddenOf(
      hum(120, (t) => 0.3 * Math.exp(-3 * (t % gap))),
      RATE,
    )[0];
  assert.ok(notes(6) > notes(0.4) + 8, `${notes(6)} against ${notes(0.4)}`);
});

test("how loud it was recorded does not matter", () => {
  const of = (k: number) =>
    suddenOf(
      hum(60, (t) => k * Math.exp(-2 * (t % 3))),
      RATE,
    )[0];
  assert.ok(Math.abs(of(0.5) - of(0.05)) < 0.5);
});

test("a beat, a voice and glare take rest away; nothing is said where nothing was measured", () => {
  const sound = { motion: 0, bright: 0.3, range: 0, timbre: [], from: 0, to: 60 };
  const calm = { ...sound, sudden: [9, 13] as [number, number] };
  const rest = (more: object, vocals = false) =>
    restOf({ vocals, sound: { ...calm, ...more } }) ?? -1;
  assert.ok(rest({}) > 0.85);
  assert.ok(rest({ steady: 0.9, hard: 18 }) < 0.5);
  // drums that are struck softly are a pulse all the same: soft drum and bass is no lullaby
  assert.ok(rest({ steady: 0.9, hard: 8, drums: 0.4 }) < 0.5);
  // a machine that hums in time without drums stays what it was, and so does a drum nobody counts to
  assert.ok(rest({ steady: 0.9, hard: 8, drums: 0.05 }) > 0.7);
  assert.equal(rest({ steady: 0.2, drums: 0.4 }), rest({}));
  assert.ok(rest({}, true) < rest({}));
  assert.ok(rest({ bright: 1 }) < rest({}));
  assert.ok(rest({ sudden: [30, 35] }) === 0);
  assert.equal(restOf({ vocals: false, sound }), null);
});

test("a wish for sleep leaves out what wakes and ends with the stillest", () => {
  const piece = (id: string, sudden: [number, number], composer = "Somebody") => ({
    id,
    title: id,
    composer,
    licence: { id: "CC0", url: "" },
    source: "",
    checked: "",
    seconds: 600,
    mood: "Night",
    vibes: ["Serene"],
    genres: ["Ambient"],
    era: "Contemporary",
    vocals: false,
    sound: { motion: 0.2, bright: 0.3, range: 0.2, timbre: [], sudden, from: 0, to: 600 },
  });
  const cat = {
    moods: ["Night"],
    vibes: ["Serene"],
    genres: ["Ambient"],
    regions: [],
    eras: ["Contemporary"],
    tracks: [
      piece("startles", [31, 36], "Sarod"),
      piece("still", [8, 11]),
      piece("moves", [13, 16]),
      piece("hums", [10, 13]),
    ],
  } as unknown as Catalogue;
  assert.ok(isForSleep(readWish("music to fall asleep", cat)));
  assert.ok(!isForSleep(readWish("music for a party", cat)));
  const ids = (words: string) => makeSet(cat, words, { minutes: 60 }).tracks.map((t) => t.id);
  assert.deepEqual(ids("music to fall asleep"), ["moves", "hums", "still"]);
  assert.equal(ids("fall asleep to Sarod")[0], "startles", "who names somebody gets them");
});
