import test from "node:test";
import assert from "node:assert/strict";
import {
  scheduleAnswer,
  stateOf,
  urgency,
  dueCount,
  comingBack,
  intervalDays,
  retrievability,
  DESIRED_RETENTION,
  MAX_INTERVAL_DAYS,
} from "@bitbaum/learnkit";

const DAY = 86_400_000;
const START = new Date("2026-12-03T08:00:00Z");
const q = { id: "q1" };

test("a first right answer comes back in about three days; a typed one later; a skip is not an answer", () => {
  const chosen = scheduleAnswer({}, q, "right", START);
  assert.ok(stateOf(chosen.q1).s > 3 && stateOf(chosen.q1).s < 3.5);
  const typed = scheduleAnswer({}, q, "right", START, { typed: true });
  assert.ok(stateOf(typed.q1).s > stateOf(chosen.q1).s);
  assert.deepEqual(scheduleAnswer({}, q, "skipped", START), {});
});

test("answered right again on its day, the interval grows; a miss shrinks it and is counted", () => {
  let memory = scheduleAnswer({}, q, "right", START);
  const first = stateOf(memory.q1).s;
  memory = scheduleAnswer(memory, q, "right", new Date(memory.q1.due));
  assert.ok(stateOf(memory.q1).s > first);
  const grown = stateOf(memory.q1).s;
  memory = scheduleAnswer(memory, q, "wrong", new Date(memory.q1.due));
  assert.ok(stateOf(memory.q1).s < grown);
  assert.equal(memory.q1.lapses, 1);
});

test("due, new and resting", () => {
  const memory = scheduleAnswer({}, q, "right", START);
  assert.equal(urgency(memory, "never", START), 1);
  assert.equal(urgency(memory, "q1", START), 2);
  assert.equal(urgency(memory, "q1", new Date(memory.q1.due)), 0);
  assert.equal(dueCount(memory, new Date(memory.q1.due)), 1);
  assert.equal(comingBack(memory, new Date(memory.q1.due - DAY / 2), 1), 1);
});

test("the interval aims at the desired retention and is capped", () => {
  assert.ok(Math.abs(retrievability(10, 10) - DESIRED_RETENTION) < 0.001);
  assert.equal(intervalDays(100_000), MAX_INTERVAL_DAYS);
});
