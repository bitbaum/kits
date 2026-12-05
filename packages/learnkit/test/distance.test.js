import test from "node:test";
import assert from "node:assert/strict";
import {
  closenessOf,
  levelOf,
  sentenceLevel,
  ruleBehind,
  knowing,
  distance,
  parseRule,
} from "@bitbaum/learnkit";

const by = { rules: [{ rule: "k → ch" }, { rule: "au → uu" }], locale: "de-CH" };
const c = (target, bridge, mistakenFor) => closenessOf({ target, bridge, mistakenFor }, by);

test("same, close, by a rule, far, and the trap", () => {
  assert.equal(c("Hund", "Hund"), "same");
  assert.equal(c("schlafe", "schlafen"), "close");
  assert.equal(c("au", "auch"), "close", "the ending dropped, not a different word");
  assert.equal(c("Chind", "Kind"), "rule");
  assert.equal(c("nöd", "nicht"), "far");
  assert.equal(c("Estrich", "Dachboden", "Fussbodenbelag"), "trap");
  assert.deepEqual(["same", "close", "rule", "far", "trap"].map(levelOf), [1, 1, 2, 3, 3]);
});

test("a sentence's level is the share of its words the sibling does not give away", () => {
  assert.equal(sentenceLevel("De Hund schlaft.", "Der Hund schläft.", by), 1);
  assert.equal(sentenceLevel("Ich ha öppis gseh.", "Ich habe etwas gesehen.", by), 3);
});

test("the rule behind a word is named with its example", () => {
  assert.deepEqual(
    ruleBehind(
      { target: "Chind", bridge: "Kind" },
      [{ rule: "k → ch", bridge: "Kind", target: "Chind" }],
      "de-CH",
    ),
    {
      rule: "k → ch",
      example: "Kind → Chind",
    },
  );
  assert.equal(
    ruleBehind({ target: "nöd", bridge: "nicht" }, [{ rule: "k → ch" }], "de-CH"),
    undefined,
  );
});

test("a known language gives a word away or leads the wrong way; none known changes nothing", () => {
  const velo = { fr: { word: "vélo" } };
  const perron = { fr: { word: "perron", misleads: "steps before a door" } };
  assert.deepEqual(knowing(3, velo, ["fr"]), { level: 1, like: { language: "fr", word: "vélo" } });
  assert.deepEqual(knowing(1, perron, ["fr"]), {
    level: 3,
    unlike: { language: "fr", word: "perron" },
  });
  assert.deepEqual(knowing(3, velo, []), { level: 3 });
  assert.deepEqual(knowing(3, velo, ["it"]), { level: 3 });
  assert.equal(knowing(3, velo, ["fr"], true).level, 3, "the sibling's own trap stays a trap");
});

test("the string helpers", () => {
  assert.equal(distance("kitten", "sitting"), 3);
  assert.deepEqual(parseRule("k → ch"), { from: "k", to: "ch" });
  assert.equal(parseRule("nothing"), null);
});
