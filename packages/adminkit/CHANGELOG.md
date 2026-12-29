# Changelog

## 0.12.0 — 2026-12-29

- **Conversations with a demo** (`InterviewGuide`, `WhatTheySaid`, `@bitbaum/adminkit/growth/react`), for the people who will use the product and whom the owner can simply ask. One part at a time with what to ask and a note under it, every part one press away, a button that opens the demo, and at the end whether it would help and what was agreed. What is typed survives a reload. `interviewProblems` refuses a guide that shows the product before asking about their work. `whatTheySaid` turns five conversations into one list by question.
- **Meetings have a time**: a `meeting` event may carry `data.on`; `state.meetingOn` is there until the conversation took place (`interviewed`), and `growthProvider` puts it on the Overview the day before (`words.meet`).
- **Organisations are made of people**: `byOrganisation` puts the people of one place together, each with their own log, and says where the place stands: one no does not close it while somebody else said yes.
- **Somebody you know is not a cold contact**: `contact.known` asks once and reminds once (`KNOWN_CADENCE`) instead of four mails. Asked for by the owner in aoz-begleitung.

## 0.11.0 — 2026-12-28

- **Selling by phone** (`@bitbaum/adminkit/growth`, `@bitbaum/adminkit/growth/react`), for whoever builds the product and has to bring it to people. `CallGuide` is followed while somebody is on the line: one thing to say at a time, what they may answer as buttons with the reply under it, the objections and the voicemail one press away, and at the end what came of the call, already chosen when an answer ended it. The product writes the guide; `guideProblems` is for its test (an open slot, a step longer than somebody listens, an answer that leads nowhere).
- **Who to call today**: `callList` (promised call-backs, tries again, a mail without an answer, a first call), `callProposal` (what an outcome does to the log) and `callWeek`. Moved here from Heidi, unchanged in behaviour.
- **What the customer sees**: `CustomerPath` lists every mail as it is sent and every page they open, in order, with who acts. Before, the person selling had to find out by being a customer.

## 0.10.1 — 2026-12-28

- **Inbox**: an item's own button (`act`) no longer touches "Send the reply" above it (found in Skif). The browser check measures the space between buttons.

## 0.10.0 — 2026-12-26

- **All products on one page** (`@bitbaum/adminkit/products`, `@bitbaum/adminkit/products/react`), for somebody who runs more than one. Each product answers `GET /api/admin/metrics` with `answerMetrics`: accounts, new, active, paying and income per month from its own `usageReport`, counts only, in the schema Loki already answers (`bitbaum.admin-metrics/v1`, with `users.total` added). Without the product's token the answer is "not found" and nothing is read. `readProducts` asks every product at once, and its health check; one that is down or slow is a row that says so. `Products` shows what is wrong first, the sums, then a row per product that opens its own back office. A figure nobody recorded is "not recorded", never zero, and in no sum. Before, how many people use our products could only be answered by signing in to each of them.

## 0.9.1 — 2026-12-24

- **`Pack` on a phone**: a table wider than the screen scrolls inside its own section. The lender's pack made the whole page 70 pixels wider than a 390-pixel phone (found in Heidi). Print is unchanged.

## 0.9.0 — 2026-12-24

- **Growth** (`@bitbaum/adminkit/growth`): finding the next customer, one organisation and one message at a time. `stateOf` folds a log of what happened (mail sent, called, replied, meeting, pilot, customer) into where a prospect stands; `nextStep` says what is due (four touches at most, any answer stops them); `gradeOf` orders by public signals that tie to the problem; `problemsOf` refuses a draft that is long, has an open slot, markup or more than one link; `results` counts, every rate beside its count; `growthToday` puts it together and `growthProvider` hands the drafts due today to the Overview. Moved here from Heidi, unchanged in behaviour, for the second product that needs it. The product keeps the log, the words and the sending; there is no way to write to many at once.

## 0.8.0 — 2026-12-23

- **The Numbers screen** (`@bitbaum/adminkit/numbers`, `@bitbaum/adminkit/numbers/react`): who signs up, who uses the product and what for, from rows the product keeps anyway. `usageReport` takes people and what they did per day and gives accounts, new ones, people active today, in 7 and in 30 days (each against the period before), how many got started, how many came back, the days and weeks for the charts, what people do, how they came, and the newest people. The owner and the team are left out (`team`). `Numbers` draws it with `@bitbaum/chartkit` (an optional peer: only this entry needs it, with its stylesheet); `who={false}` leaves the list of people out, for a product whose privacy text says so. `numbersScreen(product)` adds it to the navigation, for admins only. Before, five products showed two weekly counts each.

## 0.7.1 — 2026-12-23

- **`AiMoney`**: the four numbers come right after the first sentence, not under everything else. A refused form keeps what was typed (`policyQuery` in the action, `typedPolicy` on the page, `typed` on the screen), and the form and its fields have anchors (`#adk-policy`, `#adk-person`) to come back to, clear of a sticky header. 0.7.0 emptied the fields, and its answer could be off the screen.
- **`NavScroll`** is exported, for a product that still has its own frame: `data-nav-scroll` on the row that scrolls.

## 0.7.0 — 2026-12-23

- **The money policy** (`@bitbaum/adminkit/spend`): who pays for the models and how much the owner may lose, in four numbers. `keepPercent` of every payment is kept, so a subscriber never costs money (never under `FLOOR_PERCENT`); `lossMicro` is the most that may be lost on people who do not pay in thirty days, `perPersonMicro` per person, `until` a date after which it is 0 again. `NO_LOSS` until somebody sets it, and whenever a stored policy cannot be read. `aiRoute` says which models answer a person (`own-key`, `paid`, `subsidised`, `free`) and what they are offered (`account`, `subscribe`, `own-key`); `paidBudget` and `lossBudget` are the two limits a meter holds against.
- **`AiMoney`** (`@bitbaum/adminkit/react`): the screen for it. The most that can be lost in one sentence, the last thirty days, who gets what, what it means per plan, and the form (`policyFromForm` checks it). German and English.

## 0.6.0 — 2026-12-23

- **`backOfficePage`** (`@bitbaum/adminkit/react`): the whole back office from one catch-all route. The product hands over who is looking and a function per screen; the package checks who may open what, loads only the screen asked for and puts it in the frame. `null` means "answer 404". Before, every product wrote the same eight files, which is why two had one.
- **`invitationPage`**: the page an invitation opens, in its three states, from `peek` and the signed-in account.
- **`accessForms`** (`@bitbaum/adminkit`): reads the People screen's forms and calls accountkit's `invite`, `revoke` and `remove` with the role checked, so the product's server actions are one line each.
- **`screenOf`**: a catch-all route's segments to a screen id.
- `Inbox` works without `reply` for a product that cannot answer from it: items can then only be closed.

## 0.5.0 — 2026-12-18

- **`SpendSafety`** (`@bitbaum/adminkit/react`): the screen for `@bitbaum/adminkit/spend`. The answer first in one sentence (danger when a path can cost money), then every path with its verdict and its switches (names, never values), and, when given, the daily caps, what paying customers fund, and what costs nothing. Words in German and English (`spend` in the catalogue); amounts come written by the product. Money tiles there are one a row on a phone (`adk-tiles-money`), three from 40rem. In the demo and the browser checks at 320 and 390px.

## 0.4.0 — 2026-12-18

- **`@bitbaum/adminkit/metrics/react`**: the metrics screens over `@bitbaum/adminkit/metrics`, so a product gets the whole metrics area by installing the package. `MetricsBoard`, `KpiTile`, `KpiRow`, `MrrMovements`, `CohortGrid`, `PnlTable` (with `ENGLISH`, `GROUPS`, `Words`), `Board` (the lenses), `Pack` and `Definitions` (the lender and investor pack), `PlanTable`. Server-rendered, no client code; inline styles on `--mk-*` variables, each with a fallback, so they need no stylesheet and a product themes them by setting the variables. Moved from Heidi's `lib/kits/metrics`; `test/metrics/react.test.js` renders each from the engine's output.

## 0.3.0 — 2026-12-18

- **`@bitbaum/adminkit/spend`**: can anything cost the owner money today? The product declares the ways it can run up a bill (`paid`, `paid-key`, `account`, `account-pattern`, `payments`, `never`) and passes the paid gate as `@bitbaum/ai-kit` reads it; `spendSafety` gives a verdict per way (`blocked`, `capped`, `account`, `fees`, `never`) from setting names, never values, and `safe` when nothing can be billed inside the caps. `fundedBudget` sums what paying customers fund for AI ("spend customers' money, never the owner's"), `spendAlarm` gives the open paths and the amount past that, and `spendActions` turns the alarm into prepared work for the Inbox. Moved from Heidi's `lib/domain/admin/spend-safety.ts`, made product-neutral.

## 0.2.2 — 2026-12-18

- `@bitbaum/adminkit/metrics` no longer re-exports its own index. Node accepted that; Next's Turbopack build refused it ("circular re-export"), so 0.2.1's metrics could not be built into a Next app. A test now guards it.

## 0.2.1 — 2026-12-18

- Publishes 0.2.0, which did not reach npm: GitLab was not yet trusted to
  publish this package (0.1.0 was published by hand). No change to the
  package itself.

## 0.2.0 — 2026-12-17

- **`@bitbaum/adminkit/metrics`**: the figures an owner, a lender and an investor ask for (MRR, margin, burn, runway, retention, unit economics, use; a catalog of 71 with lenses, a readout that refuses rather than guesses, sourced benchmarks, ties, covenants, plan against actual, usage economics by plan, the investor update, CSV and XLSX sheets) and `askMetric`, which finds the figure a question is about and never lets a model supply the number. Pure functions, no React, no database. Moved from Heidi's `lib/kits/metrics`, with its tests (`test/metrics`). See `METRICS.md`.
- `planEconomics` returns `EconomicsFigure` (Heidi's `PlanFigure` there collided with the plan's own).

## 0.1.0 — 2026-11-30

First version: the back office every product installs (fleet `AGENTS.md`, "The back office"), moved out of heidi's `/manage`, its first implementation.

- **The contract for prepared work** (`@bitbaum/adminkit`): `PreparedAction` (what happened, the work already done as a `Draft`, and the one thing to press: `act` is required, so a notice does not compile), `Provider`, and `prepared(providers)`: the urgent first, then the oldest waiting, the same id once, a failing provider skipped. `Trend` and `trendWord` for the Overview's numbers.
- **The screens in one order**: `defineBackOffice({ product, screens })` gives Overview, Inbox, People, Health, Money, then the product's own; People and Money are for admins. `screensFor(office, role)` and `mayOpen(office, id, role)` for the navigation and the gate.
- **The frame and the screens** (`@bitbaum/adminkit/react`): `BackOfficeFrame`, `Overview`, `Inbox`, `People`, `Health`, `Money`, `InvitationLanding`. They render on the server, take data as props and the product's own functions as form actions (field names in `FIELDS`); the package reads no database, sends no mail and exports no server action. The reply field can be the product's own (`renderReplyField`), so it has the microphone its other fields have. Every list has an empty state.
- **Words** in German (informal, Swiss spelling) and English for everything the frame, the five screens and the invitation page say, with the product's name filled in; `labels` replaces any of them. No line uses a builder's word (checked).
- **`styles.css`**: classes `adk-*` on `--adk-*` variables that read `@bitbaum/design-tokens` by default. Checked in a browser at 320 and 390px in both languages (`test/browser.mjs`): nothing reaches past the screen, everything pressable is at least 44px tall, the navigation is one row that scrolls, one primary button per screen, typed text is 16px.
- `mayRemove` gives the same answers as `@bitbaum/accountkit/auth/managers` (compared case by case in `test/people.test.js`) without importing it, and accountkit's `Manager`, `PendingInvite` and `AdminEvent` go straight into `People` (compiled in `test/types`).
