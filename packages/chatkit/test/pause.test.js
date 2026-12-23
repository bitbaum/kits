// When a take may end by itself: after speech and a clear pause, and never in
// a way that cuts somebody off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { finishedSpeaking, hearLevel, levelOf, PAUSE_START } from "../dist/index.js";

/** [level, ms] stretches, heard every 50 ms. Returns when it ended, or null. */
function endsAt(stretches, pause = 1500) {
  let s = PAUSE_START;
  let t = 0;
  for (const [level, ms] of stretches)
    for (const end = t + ms; t < end; t += 50) {
      s = hearLevel(s, typeof level === "function" ? level(t) : level, t);
      if (finishedSpeaking(s, pause)) return t;
    }
  return null;
}
/** Speech: loud syllables with short gaps between them. */
const speech = (t) => (t % 400 < 300 ? 0.08 : 0.004);

test("speech, then a pause: it ends, and not before the pause is over", () => {
  const at = endsAt([
    [0.003, 1000],
    [speech, 2000],
    [0.003, 5000],
  ]);
  assert.ok(at >= 4300 && at <= 4700, `ended at ${at}`);
});

test("nobody spoke yet: it waits, however long", () => {
  assert.equal(endsAt([[0.003, 60000]]), null);
});

test("a knock is not speech, and does not hold a pause open", () => {
  assert.equal(
    endsAt([
      [0.003, 1000],
      [0.3, 100],
      [0.003, 20000],
    ]),
    null,
  );
  const at = endsAt([
    [speech, 2000],
    [0.003, 1000],
    [0.3, 100],
    [0.003, 3000],
  ]);
  assert.ok(at < 4000, `ended at ${at}`);
});

test("a breath between two sentences does not end it", () => {
  const at = endsAt([
    [speech, 2000],
    [0.003, 1200],
    [speech, 2000],
    [0.003, 5000],
  ]);
  assert.ok(at > 6500, `ended at ${at}`);
});

test("speaking from the first moment, and speaking softly, both count", () => {
  assert.ok(
    endsAt([
      [speech, 1500],
      [0.003, 4000],
    ]),
  );
  assert.ok(
    endsAt([
      [(t) => speech(t) / 4, 1500],
      [0.002, 4000],
    ]),
  );
});

test("a room with a fan: the pause is still heard", () => {
  assert.ok(
    endsAt([
      [0.011, 2000],
      [speech, 2000],
      [0.011, 5000],
    ]),
  );
});

test("a room too loud to tell leaves the take to the person", () => {
  assert.equal(
    endsAt([
      [speech, 1000],
      [0.2, 30000],
    ]),
    null,
  );
});

test("loudness", () => {
  assert.equal(levelOf([]), 0);
  assert.equal(levelOf([0.5, -0.5]), 0.5);
});
