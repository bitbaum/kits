/** Why a turn got no answer: from the server's error to the words in the failed bubble. */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_TURN_FAILURE_LABELS,
  parseTurnFailure,
  readTurnFailure,
  turnFailureMessage,
  turnFailureResponse,
  turnFailureRetries,
  turnFailureWire,
} from "@bitbaum/chatkit";
import { ChatTurnError, chatTurnFailure, turnFailureError } from "@bitbaum/chatkit/react";

const NOW = 1_800_000_000_000;
const thrown = (reason, retryAt = null) =>
  Object.assign(new Error("All 3 link(s) failed — groq/x: 429 secret detail"), {
    name: "TurnUnanswered",
    reason,
    retryAt,
    failures: [{ message: "429 secret detail" }],
  });

test("only a turn's own error is read, and only its reason and time leave the server", () => {
  assert.deepEqual(turnFailureWire(thrown("crowded", NOW + 9000)), {
    kind: "crowded",
    retryAt: NOW + 9000,
  });
  assert.deepEqual(turnFailureWire(thrown("failed")), { kind: "failed" });
  assert.equal(turnFailureWire(new Error("boom")), null);
  assert.equal(turnFailureWire(thrown("something-new")), null);
  assert.equal(turnFailureWire(null), null);
});

test("the route's answer says the kind, how long to wait, and nothing a model said", async () => {
  const res = turnFailureResponse(thrown("crowded", NOW + 9000), NOW);
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("retry-after"), "9");
  const body = await res.clone().text();
  assert.equal(body.includes("secret"), false);
  assert.deepEqual(await readTurnFailure(res), { kind: "crowded", retryAt: NOW + 9000 });
  assert.equal(turnFailureResponse(thrown("gone")).status, 409);
  assert.equal(turnFailureResponse(new Error("boom")), null);
});

test("a response that says nothing about the turn reads as null, and stays readable", async () => {
  const other = new Response(JSON.stringify({ error: "nope" }), { status: 500 });
  assert.equal(await readTurnFailure(other), null);
  assert.deepEqual(await other.json(), { error: "nope" });
  assert.equal(await readTurnFailure(new Response("<html>", { status: 502 })), null);
  assert.equal(await readTurnFailure(new Response("{}", { status: 200 })), null);
  assert.equal(parseTurnFailure({ turnFailure: { kind: "made-up" } }), null);
});

test("a short wait is said in seconds, a longer one in minutes, a very long one not as a number", () => {
  const say = (ms) => turnFailureMessage({ kind: "crowded", retryAt: NOW + ms }, {}, NOW);
  assert.equal(say(9_000), "Many people are asking right now. Try again in 9 seconds.");
  assert.equal(say(150_000), "Many people are asking right now. Try again in about 3 minutes.");
  assert.equal(say(10 * 3600_000), DEFAULT_TURN_FAILURE_LABELS.crowded);
  assert.equal(say(-5_000), DEFAULT_TURN_FAILURE_LABELS.crowded);
  assert.equal(turnFailureMessage({ kind: "deferred" }), DEFAULT_TURN_FAILURE_LABELS.crowded);
  assert.equal(turnFailureMessage({ kind: "failed" }), DEFAULT_TURN_FAILURE_LABELS.failed);
});

test("a product's own words replace ours, sentence by sentence", () => {
  const de = {
    crowdedSeconds: "Gerade fragen viele. Versuch es in {seconds} Sekunden nochmals.",
    gone: "Dieses Modell gibt es nicht mehr.",
  };
  assert.equal(
    turnFailureMessage({ kind: "crowded", retryAt: NOW + 4000 }, de, NOW),
    "Gerade fragen viele. Versuch es in 4 Sekunden nochmals.",
  );
  assert.equal(turnFailureMessage({ kind: "failed" }, de), DEFAULT_TURN_FAILURE_LABELS.failed);
});

test("the failed bubble gets the words and the kind, and no Retry where it cannot help", () => {
  const crowded = turnFailureError({ kind: "crowded", retryAt: NOW + 4000 }, {}, { now: NOW });
  assert.ok(crowded instanceof ChatTurnError);
  assert.deepEqual(chatTurnFailure(crowded), {
    message: "Many people are asking right now. Try again in 4 seconds.",
    kind: "crowded",
  });
  assert.equal(turnFailureRetries({ kind: "gone" }), false);
  assert.deepEqual(chatTurnFailure(turnFailureError({ kind: "gone" })), {
    message: DEFAULT_TURN_FAILURE_LABELS.gone,
    kind: "gone",
    retry: false,
  });
});
