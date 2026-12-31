import assert from "node:assert/strict";
import { test } from "node:test";
import {
  catchUp,
  cleanRoom,
  clockApart,
  roomOf,
  ROOM_PIECES,
  whereabouts,
  type Room,
} from "../src/together.ts";

const LONG: Record<string, number> = { a: 100, b: 200, c: 50 };
const seconds = (id: string) => LONG[id] ?? 0;
const room = (over: Partial<Room> = {}): Room => ({
  ids: ["a", "b", "c"],
  at: 0,
  from: 10,
  since: 1_000_000,
  playing: true,
  ...over,
});

test("every listener works out the same place from the room and the clock", () => {
  assert.deepEqual(whereabouts(room(), seconds, 1_000_000), {
    at: 0,
    id: "a",
    position: 10,
    playing: true,
    over: false,
    left: 90,
    before: null,
    next: "b",
    beforeSeconds: 0,
  });
  assert.equal(whereabouts(room(), seconds, 1_030_000)?.position, 40);
  // a piece has ended: nobody had to say so
  const next = whereabouts(room(), seconds, 1_000_000 + 95_000);
  assert.deepEqual([next?.id, next?.position], ["b", 5]);
  const last = whereabouts(room(), seconds, 1_000_000 + (90 + 200 + 20) * 1000);
  assert.deepEqual([last?.id, last?.position, last?.over], ["c", 20, false]);
});

test("a room that stands still stays where it stood, however long", () => {
  const where = whereabouts(room({ playing: false }), seconds, 9_000_000);
  assert.deepEqual([where?.id, where?.position, where?.playing], ["a", 10, false]);
});

test("after its last piece a room is over, and quiet", () => {
  const where = whereabouts(room(), seconds, 1_000_000 + 400_000);
  assert.deepEqual(
    [where?.id, where?.position, where?.playing, where?.over, where?.left, where?.before],
    ["c", 50, false, true, 0, "b"],
  );
});

test("a piece a listener does not have takes no time", () => {
  const where = whereabouts(room({ ids: ["a", "x", "c"] }), seconds, 1_000_000 + 95_000);
  assert.deepEqual([where?.id, where?.position], ["c", 5]);
  assert.equal(whereabouts(room({ ids: ["x", "y"] }), seconds, 1_000_000)?.over, true);
});

test("a room without pieces is nowhere, and a clock that runs behind does not go back", () => {
  assert.equal(whereabouts(room({ ids: [] }), seconds, 1_000_000), null);
  assert.equal(whereabouts(room(), seconds, 999_000)?.position, 10);
  assert.equal(whereabouts(room({ at: 9 }), seconds, 1_000_000)?.id, "c");
});

test("who is where the room is has nothing to do", () => {
  const where = whereabouts(room(), seconds, 1_030_000)!;
  assert.equal(catchUp(where, { id: "a", position: 40.4, playing: true }), null);
  assert.deepEqual(catchUp(where, { id: "a", position: 43, playing: true }), { seek: 40 });
  assert.deepEqual(catchUp(where, { id: "a", position: 40, playing: false }), { play: true });
  assert.deepEqual(catchUp(where, { id: "b", position: 40, playing: true }), {
    pick: "a",
    seek: 40,
    play: true,
  });
});

test("where one piece ends and the next begins, a moment ahead or behind is there", () => {
  // the room is in the last second of a; this listener's recording was a little shorter
  const ending = whereabouts(room(), seconds, 1_000_000 + 89_000)!;
  assert.equal(catchUp(ending, { id: "b", position: 0.2, playing: true }), null);
  // the room has just begun b; this listener's a runs a moment longer
  const begun = whereabouts(room(), seconds, 1_000_000 + 91_000)!;
  assert.equal(catchUp(begun, { id: "a", position: 99.8, playing: true }), null);
  // but in the middle of a piece, another piece is another piece
  const middle = whereabouts(room(), seconds, 1_000_000 + 30_000)!;
  assert.equal(catchUp(middle, { id: "b", position: 0, playing: true })?.pick, "a");
  // and whoever stands still at the seam is brought along
  assert.equal(catchUp(begun, { id: "a", position: 99.8, playing: false })?.pick, "b");
});

test("somebody skipped a piece: who is in the middle of it goes along at once", () => {
  // a was at 0:40 when somebody pressed next: the room is half a second into b
  const skipped = whereabouts(room({ at: 1, from: 0 }), seconds, 1_000_500)!;
  assert.equal(skipped.beforeSeconds, 100);
  assert.deepEqual(catchUp(skipped, { id: "a", position: 40, playing: true }), {
    pick: "b",
    seek: 0.5,
    play: true,
  });
  // and somebody went back: who is well into the next piece goes back with them
  const back = whereabouts(room({ at: 0, from: 99 }), seconds, 1_000_000)!;
  assert.equal(catchUp(back, { id: "b", position: 60, playing: true })?.pick, "a");
});

test("standing still, both show the same place exactly", () => {
  const where = whereabouts(room({ playing: false }), seconds, 0)!;
  assert.deepEqual(catchUp(where, { id: "a", position: 10.4, playing: false }), { seek: 10 });
  assert.deepEqual(catchUp(where, { id: "a", position: 10, playing: true }), { play: false });
});

test("what one listener does is what the room agrees on from then", () => {
  const now = roomOf(["a", "b", "c"], { id: "b", position: 12, playing: true }, 5_000);
  assert.deepEqual(now, { ids: ["a", "b", "c"], at: 1, from: 12, since: 5_000, playing: true });
  assert.equal(whereabouts(now, seconds, 8_000)?.position, 15);
});

test("a piece that was not in the room is put in after the one that played", () => {
  const now = roomOf(["a", "b", "c"], { id: "z", position: 0, playing: true }, 5_000, 1);
  assert.deepEqual([now.ids, now.at], [["a", "b", "z", "c"], 2]);
  assert.deepEqual(roomOf(["a"], { id: "z", position: 0, playing: true }, 0).ids, ["z", "a"]);
  assert.deepEqual(roomOf([], { id: "z", position: 0, playing: true }, 0, 7).ids, ["z"]);
});

test("the listener's clock is set by the answer, half the way taken for the way back", () => {
  assert.equal(clockApart(1_000, 51_100, 1_200), 50_000);
  assert.equal(clockApart(1_000, 1_100, 1_200), 0);
});

test("the keeper of rooms takes only what is a room", () => {
  const ok = { ids: ["satie-gymnopedie-1", "b"], at: 1, from: 3.5, playing: true };
  assert.deepEqual(cleanRoom({ ...ok, since: 4, more: "x" }), ok);
  for (const bad of [
    null,
    "a room",
    { ...ok, ids: [] },
    { ...ok, ids: ["own:file"] },
    { ...ok, ids: ["A B"] },
    { ...ok, ids: Array.from({ length: ROOM_PIECES + 1 }, () => "a") },
    { ...ok, at: 2 },
    { ...ok, at: 0.5 },
    { ...ok, from: -1 },
    { ...ok, from: Infinity },
    { ...ok, playing: "yes" },
  ])
    assert.equal(cleanRoom(bad), null);
});
