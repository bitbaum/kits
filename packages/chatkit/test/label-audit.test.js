import { test } from "node:test";

const without = (labels, ...keys) =>
  Object.fromEntries(Object.entries(labels).filter(([key]) => !keys.includes(key)));
import assert from "node:assert/strict";
import {
  CHAT_LABEL_DEFAULTS,
  DEFAULT_COMPOSER_LABELS,
  DEFAULT_THREAD_LABELS,
  untranslatedLabels,
} from "../dist/react/index.js";

test("label audit: a product that gives every label has no finding", () => {
  const all = untranslatedLabels({
    thread: { ...DEFAULT_THREAD_LABELS },
    composer: { ...DEFAULT_COMPOSER_LABELS },
  });
  assert.deepEqual(all, { missing: {}, stale: {} });
});

test("label audit: a label left out is named, by part", () => {
  const composer = without(DEFAULT_COMPOSER_LABELS, "queue");
  const thread = without(DEFAULT_THREAD_LABELS, "working", "stillWorking");
  const { missing, stale } = untranslatedLabels({ composer, thread });
  assert.deepEqual(missing, { composer: ["queue"], thread: ["working", "stillWorking"] });
  assert.deepEqual(stale, {});
  // An empty string is not a word.
  assert.deepEqual(untranslatedLabels({ composer: { ...composer, queue: "" } }).missing, {
    composer: ["queue"],
  });
});

test("label audit: what is never shown is listed, and the list stays true", () => {
  const composer = without(DEFAULT_COMPOSER_LABELS, "queue");
  assert.deepEqual(untranslatedLabels({ composer }, { composer: ["queue"] }), {
    missing: {},
    stale: {},
  });
  // Given after all, or gone from the package, or for a part not given: said.
  assert.deepEqual(
    untranslatedLabels(
      { composer: { ...DEFAULT_COMPOSER_LABELS } },
      { composer: ["queue", "noSuchLabel"], thread: ["thought"] },
    ).stale,
    { composer: ["queue", "noSuchLabel"], thread: ["thought"] },
  );
});

test("label audit: every part with words is covered, and each has words", () => {
  for (const [part, defaults] of Object.entries(CHAT_LABEL_DEFAULTS))
    assert.ok(Object.keys(defaults).length > 0, `${part} has labels`);
  // The slow waiting line is a label like any other: a translated product is told to give it.
  assert.ok("stillWorking" in CHAT_LABEL_DEFAULTS.thread);
  assert.ok("queue" in CHAT_LABEL_DEFAULTS.composer);
});
