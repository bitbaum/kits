# Agents

<!-- fleet:rules:begin — generated from bitbaum/fleet templates/agent-rules.md; edit it there, not here -->

## Org rules

Read `bitbaum/fleet` `AGENTS.md`, `SHARED.md` and the registers it names before
inventing a host, a name, a page or a shared behaviour. Do not copy their facts
into this file.

- **Packages first.** If a `@bitbaum/*` package (or `bip-kit`, `limitkit`,
  `threadkit`, `ai-forms`) already does it, use it and fix a defect in the
  package, not in this app. Every chat is `@bitbaum/chatkit`, every search box
  `@bitbaum/searchkit`, every chart `@bitbaum/chartkit`, accounts
  `@bitbaum/accountkit`, model calls `@bitbaum/ai-kit`. Review this product's
  `package-plan.json` before building anything. When a second product needs
  what one product built (a map, a globe, a calculator), extract it into a
  package before writing the second copy.
- **The experience belongs to the package.** Anywhere a person types words
  there is a microphone (`@bitbaum/chatkit`: `Composer`, `DictationField`);
  articles are `@bitbaum/writingkit/react`, comments are chatkit's
  `CommentThread`, header, menu, tab bar and footer are `@bitbaum/sitekit`.
  Apps own brand, words and backend, not the behaviour or the layout. If a
  component cannot do what the product needs, extend the package in the same
  session (fleet `AGENTS.md`, "The experience belongs to the package").
- **A gap is a task, not an answer.** Never end the work, or a reply, at "not
  supported" or "not available". When a source cannot be read or a case does
  not fit the model, find another way (another format or publisher, the
  official tool measured, the model extended) and do it. What truly cannot be
  done yet is tracked with its plan, never presented as a limit of the product.
- **Every page leads to an action.** What a reader learns, they can act on
  from the same screen: file, pay, apply, compare, ask, contact.
- **One shape per kind.** Things of the same kind look the same and sit in the
  same place (fleet `AGENTS.md`, "One shape per kind").
- **Finished work ships by itself.** Open a non-draft pull request; the fleet
  auto-merge sweep is the only merge path. Never merge by hand, through the
  merge API, with `--auto` or with an admin bypass, and never force-push a
  shared branch.
- **Nothing made up.** A fact on a page or in a doc needs a source that was
  opened; where there is none, the line is removed or softened. A gap is
  filled with sourced data, never with a guess.
- **Bitcoin orange is for Bitcoin and top-of-funnel actions only.**
- **No model identifier** in anything pushed to a repository.
- Before you finish, run `node <fleet>/scripts/ci/docs-truth-audit.mjs --dir .`:
  the same check the sweep runs on every pull request.

<!-- fleet:rules:end -->

Read `bitbaum/fleet` `AGENTS.md`, section "The back office": it is the contract
this package implements. The five screens, their order and their names are
decided there, not here.

# What this package must never do

- **Touch a database, mail or auth.** The product passes data and functions.
  A screen that needs something new takes a new prop.
- **Export a server action.** Next compiles `"use server"` reliably only in
  the app. Screens take functions (`reply`, `invite`, …) and render
  `<form action={…}>`; the names of the fields are `FIELDS`.
- **Show a notice.** An item on the Overview carries the thing to press
  (`act` is required by the type; `test/types/consumer.tsx` proves a missing
  one does not compile).
- **Use a builder's word in a visible string**, or `ß`, or «Sie»
  (`test/words.test.js`). German and English have the same lines with the
  same placeholders; add a line to both.

# Layout facts are measured, not read

Heidi's back office overflowed on a phone with every test green. So
`styles.css` is checked in a browser (`pnpm run test:browser`, with
`CHROMIUM_PATH` where the Chromium is pre-installed): 320 and 390px, German
and English, every element inside the screen, everything pressable 44px, the
navigation one row. Change the CSS, open `demo/index.html?lang=de`, run it.

- `.adk-user` (`overflow-wrap: anywhere`) is for text nobody on this side
  wrote: names, addresses, links, messages. Never on interface words.
- A grid is `minmax(0, 1fr)`; a flex row that holds text wraps.
- One primary button (`.adk-primary`) per screen.

Read `package.json` for the verification command (`pnpm run verify`) and run
it before publishing changes.
