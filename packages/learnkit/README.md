# @bitbaum/learnkit

The learning engines of Heidi, free of any one language and of any one
product's question types. Pure functions: no markup, no storage, no model
call.

**Not on npm yet.** The package is `private` until its name is agreed. Then:
remove `"private": true`, and the owner runs `scripts/trust-github.sh learnkit`
at the root of this repository (one sign-in with the security key), which
publishes 0.1.0 and lets the GitHub workflow publish every version after it.

## What is in 0.1.0

| Module | What it answers |
|---|---|
| `distance` | How far is a word of the taught variety from the language the learner already has: `same`, `close`, `rule` (free once one sound rule is known), `far`, or a `trap`. `knowing()` adds the other languages a learner knows: a word they have from one of them is level 1, one that language misleads on is level 3. |
| `memory` | When does a question come back: FSRS-5 scheduling on a plain card (`scheduleAnswer`, `stateOf`, `urgency`, `dueCount`, `comingBack`). |

```ts
import { closenessOf, levelOf, knowing, scheduleAnswer, stateOf } from "@bitbaum/learnkit";

const by = { rules: [{ rule: "k → ch" }], locale: "de-CH" };
closenessOf({ target: "Chind", bridge: "Kind" }, by); // "rule"
knowing(3, { fr: { word: "vélo" } }, ["fr"]); // { level: 1, like: { language: "fr", word: "vélo" } }

let memory = scheduleAnswer({}, { id: "q1" }, "right", new Date());
stateOf(memory.q1).s; // stability in days
```

Nothing here names a language. The sound rules, the locale and the kin words
are the caller's data.

## What is not here yet, and why

The rest of Heidi's engines (the learner model, difficulty, the sitting
composer, the profile's decision tree, the review rules, the inventory) are
still written against Heidi's own question types. They move here in slices,
each keeping Heidi's own checks green, once the practice engine's current
rework has landed there.
