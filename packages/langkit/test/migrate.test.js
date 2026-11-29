import { test } from "node:test";
import assert from "node:assert/strict";

import { createMessages, defineLanguages } from "@bitbaum/langkit";
import { escapeIcu, toIcu } from "@bitbaum/langkit/migrate";

test("a function that only places its arguments becomes a message with placeholders", () => {
  const table = {
    title: "Rewrite studio",
    by: {
      ask: (name) => `Write AI ${name}’s answer`,
      wrote: (author, voice) => `Asked for by ${author}. Written by AI in the voice of ${voice}.`,
    },
    facts: (kept, total) => `${kept} of ${total} facts kept.`,
    lone: (name) => `Open ${name}`,
  };
  assert.deepEqual(toIcu(table), {
    messages: {
      title: "Rewrite studio",
      by: {
        ask: "Write AI {name}’s answer",
        wrote: "Asked for by {author}. Written by AI in the voice of {voice}.",
      },
      facts: "{kept} of {total} facts kept.",
      lone: "Open {name}",
    },
    manual: [],
  });
});

test("a function that decides something is left for a person, by key", () => {
  const table = {
    evidence: (count) => `Cites ${count} finding${count === 1 ? "" : "s"}.`,
    list: (names) => names.join(", "),
    nested: { both: (a, b) => (a || b ? "x" : "y") },
    count: 3,
  };
  const draft = toIcu(table);
  assert.deepEqual(draft.messages, { nested: {} });
  assert.deepEqual(draft.manual, ["evidence", "list", "nested.both", "count"]);
});

test("text that ICU would read as syntax is quoted, and reads back unchanged", () => {
  const table = {
    braces: "Use {name} literally, and <b> too.",
    apostrophe: "It's 5 o'clock; l'été",
    mixed: (name) => `{${name}} isn't <ok>`,
  };
  const { messages } = toIcu(table);
  const languages = defineLanguages({ locales: ["en"], defaultLocale: "en" });
  const t = createMessages({
    languages,
    tables: { en: messages },
    onError: (error) => {
      throw error;
    },
  }).translator("en");
  assert.equal(t("braces"), table.braces);
  assert.equal(t("apostrophe"), table.apostrophe);
  assert.equal(t("mixed", { name: "x" }), table.mixed("x"));
  assert.equal(escapeIcu("plain"), "plain");
});
