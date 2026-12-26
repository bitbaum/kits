// A spoken turn over a chat: which words of the thread are the answer, and
// when the call may stop waiting. The chat keeps a thread and a busy flag,
// not a promise per turn, so these rules are what makes voice mode work on
// any chat without the product writing a line.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spokenAnswer } from "../dist/index.js";

const u = (id, content) => ({ id, role: "user", content });
const a = (id, content, failed) => ({ id, role: "assistant", content, failed });
const before = [u("1", "hello"), a("2", "Hi.")];
const known = new Set(["1", "2"]);

test("it waits until the spoken message is in the thread", () => {
  assert.equal(spokenAnswer(before, known, false, false), undefined);
  assert.equal(spokenAnswer(before, known, true, true), undefined);
});

test("it waits while the chat is answering, also with half an answer", () => {
  const t = [...before, u("3", "what is next")];
  assert.equal(spokenAnswer(t, known, true, true), undefined);
  assert.equal(spokenAnswer([...t, a("4", "The rep")], known, true, true), undefined);
});

test("the answer is what was said after the spoken message, not before", () => {
  const t = [...before, u("3", "what is next"), a("4", "The report, at five.")];
  assert.equal(spokenAnswer(t, known, false, true), "The report, at five.");
});

test("an answer in two messages is read whole", () => {
  const t = [...before, u("3", "do it"), a("4", "Done."), a("5", "Anything else?")];
  assert.equal(spokenAnswer(t, known, false, true), "Done.\n\nAnything else?");
});

test("a failed or empty answer is no answer", () => {
  const t = [...before, u("3", "what is next")];
  assert.equal(
    spokenAnswer([...t, a("4", "That did not go through.", true)], known, false, true),
    null,
  );
  assert.equal(spokenAnswer([...t, a("4", "  ")], known, false, true), null);
  assert.equal(spokenAnswer(t, known, false, true), null);
});

test("sent but not seen working yet is not the end", () => {
  const t = [...before, u("3", "what is next")];
  assert.equal(spokenAnswer(t, known, false, false), undefined);
});

test("in a new chat nothing was known, and the first turn still counts", () => {
  const t = [u("9", "hello"), a("10", "Hi.")];
  assert.equal(spokenAnswer(t, new Set(), false, true), "Hi.");
});
