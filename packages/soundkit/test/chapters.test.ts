import test from "node:test";
import assert from "node:assert/strict";
import { chapterAt, chaptersOf, dropsOf, type Heard } from "@bitbaum/soundkit";

const BEAT = 0.5; // 120 beats a minute: a bar is two seconds

/** A record built of stretches of bars, each as loud and as bassy as it says. */
function record(parts: [bars: number, loud: number, bass?: number][], steady = 0.95) {
  const loud: number[] = [];
  const bass: number[] = [];
  for (const [bars, l, b = l] of parts)
    for (let i = 0; i < bars * 4; i++) {
      // a little unevenness, as a real one has
      loud.push(l * (1 + 0.05 * Math.sin(i)));
      bass.push(b * (1 + 0.05 * Math.cos(i)));
    }
  const beats = loud.map((_, i) => i * BEAT);
  return {
    beats,
    downs: beats.flatMap((_, i) => (i % 4 ? [] : [i])),
    metre: 4,
    loud,
    bass,
    seconds: beats.length * BEAT,
    steady,
  } satisfies Pick<Heard, "beats" | "downs" | "metre" | "loud" | "bass" | "seconds" | "steady">;
}

const CLUB = record([
  [16, 0.2, 0.05],
  [32, 0.8],
  [8, 0.25, 0.05],
  [32, 0.85],
  [16, 0.2, 0.1],
]);

test("a record is read as a DJ reads it: in, full, a break, full again, out", () => {
  const c = chaptersOf(CLUB);
  assert.deepEqual(
    c.map((x) => [x.kind, x.bars, x.from]),
    [
      ["intro", 16, 0],
      ["full", 32, 32],
      ["break", 8, 96],
      ["full", 32, 112],
      ["outro", 16, 176],
    ],
  );
  assert.equal(c[c.length - 1]!.to, CLUB.seconds, "without a gap, to the end");
  assert.ok(c[1]!.level > 0.9 && c[2]!.level < 0.4);
});

test("where it breaks loose is known, and nowhere else is called so", () => {
  const c = chaptersOf(CLUB);
  assert.deepEqual(
    c.map((x) => x.drop),
    [false, true, false, true, false],
  );
  assert.deepEqual(dropsOf(c), [32, 112]);
});

test("a full part that gets much fuller in the middle begins anew there, and only there it breaks loose", () => {
  const c = chaptersOf(
    record([
      [8, 0.1],
      [16, 0.9],
      [8, 0.2],
      [16, 0.58],
      [32, 0.9],
      [8, 0.1],
    ]),
  );
  assert.deepEqual(
    c.map((x) => [x.kind, x.bars, x.drop]),
    [
      ["intro", 8, false],
      ["full", 16, true],
      ["break", 8, false],
      // half of it comes back: the way up
      ["full", 16, false],
      ["full", 32, true],
      ["outro", 8, false],
    ],
  );
});

test("one that plays full from its first bar to its last is one chapter", () => {
  const c = chaptersOf(record([[64, 0.8]]));
  assert.deepEqual(
    c.map((x) => [x.kind, x.bars, x.drop]),
    [["full", 64, false]],
  );
});

test("what plays at a second of it", () => {
  const c = chaptersOf(CLUB);
  assert.equal(chapterAt(c, 0)?.kind, "intro");
  assert.equal(chapterAt(c, 100)?.kind, "break");
  assert.equal(chapterAt(c, 9999)?.kind, "outro");
  assert.equal(chapterAt([], 10), null);
});

test("nothing is said of music without a steady beat, or of too little of it", () => {
  assert.deepEqual(
    chaptersOf(
      record(
        [
          [16, 0.2],
          [32, 0.8],
        ],
        0.3,
      ),
    ),
    [],
  );
  assert.deepEqual(chaptersOf(record([[16, 0.8]])), []);
});

test("bars before the first counted one belong to the first chapter", () => {
  const r = record([
    [16, 0.2, 0.05],
    [32, 0.8],
    [16, 0.2, 0.05],
  ]);
  // the count begins two beats late
  const late = { ...r, downs: r.downs.map((d) => d + 2).filter((d) => d < r.beats.length) };
  const c = chaptersOf(late);
  assert.equal(c[0]!.from, 0);
  assert.equal(c[0]!.kind, "intro");
  assert.equal(c[1]!.kind, "full");
});
