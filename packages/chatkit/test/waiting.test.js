import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DEFAULT_WAITING_LABELS,
  STILL_WORKING_AFTER_MS,
  isSlowTurn,
  waitingLabel,
} from "../dist/index.js";
import { ChatThread } from "../dist/react/index.js";

test("waiting: the line changes once, after the turn has been quiet long enough", () => {
  assert.equal(waitingLabel(0), DEFAULT_WAITING_LABELS.working);
  assert.equal(waitingLabel(STILL_WORKING_AFTER_MS - 1), DEFAULT_WAITING_LABELS.working);
  assert.equal(waitingLabel(STILL_WORKING_AFTER_MS), DEFAULT_WAITING_LABELS.stillWorking);
  assert.equal(waitingLabel(60_000), DEFAULT_WAITING_LABELS.stillWorking);
  assert.equal(isSlowTurn(Number.NaN), false);
});

test("waiting: what the app knows about the turn wins over both lines", () => {
  assert.equal(waitingLabel(0, {}, "Reading the catalogue"), "Reading the catalogue");
  assert.equal(waitingLabel(60_000, {}, "Reading the catalogue"), "Reading the catalogue");
  // An empty status says nothing: ours stands.
  assert.equal(waitingLabel(60_000, {}, "  "), DEFAULT_WAITING_LABELS.stillWorking);
});

test("waiting: an app translates the lines, and a translated chat never gets our English one", () => {
  assert.equal(waitingLabel(0, { working: "Einen Moment" }), "Einen Moment");
  // Translated, with no slow line yet: its own line stays, never our English one.
  assert.equal(waitingLabel(9_000, { working: "Einen Moment" }), "Einen Moment");
  assert.equal(
    waitingLabel(9_000, { working: DEFAULT_WAITING_LABELS.working }),
    DEFAULT_WAITING_LABELS.stillWorking,
  );
  assert.equal(waitingLabel(9_000, { stillWorking: "Dauert noch" }), "Dauert noch");
  assert.equal(waitingLabel(3_000, {}, null, 2_000), DEFAULT_WAITING_LABELS.stillWorking);
});

test("waiting: a thread with no word yet shows the dots and the first line, as a status", () => {
  const html = renderToStaticMarkup(h(ChatThread, { messages: [], live: {} }));
  assert.match(html, /<p class="ck-live" role="status" aria-live="polite" data-ck-waiting="new">/);
  assert.ok(html.includes(DEFAULT_WAITING_LABELS.working));
  assert.ok(!html.includes(DEFAULT_WAITING_LABELS.stillWorking));
  const told = renderToStaticMarkup(
    h(ChatThread, { messages: [], live: { status: "Reading the catalogue" } }),
  );
  assert.ok(told.includes("Reading the catalogue"));
  // Once words arrive there is no waiting line at all.
  const streaming = renderToStaticMarkup(h(ChatThread, { messages: [], live: { text: "Grüezi" } }));
  assert.ok(!streaming.includes("data-ck-waiting"));
});
