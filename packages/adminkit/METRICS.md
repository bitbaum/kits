# Metrics: `@bitbaum/adminkit/metrics`

The numbers an owner, a finance lead, a lender and an investor ask a software
product for, computed from what actually happened. Pure functions: no
database, no network, no React. The product writes one adapter from its own
tables to `Facts` and passes the result to its screens, its own or the
server-rendered ones in `@bitbaum/adminkit/metrics/react`.

First used by Heidi (its adapter is `lib/domain/owner/metrics-source.ts` in
bitbaum/heidi, tested against the real migrations); moved here so every
product's back office computes the same figures the same way.

## How an app uses it

```ts
import { computeReport, readout } from '@bitbaum/adminkit/metrics';

const facts = await myAppFacts(); // the app's adapter: its rows → Facts
const report = computeReport(facts, new Date(), 12);
const figures = readout(facts, new Date()); // the catalog, each with its status
```

An app writes **one adapter** that turns its own tables into `Facts`
(`types.ts`):

| Fact | What it is | Heidi's source |
|---|---|---|
| `payments` | money in, minor units, with the period it pays for; `recurring` makes MRR | `revenue_ledger`, `pay_checkouts`, `pass_codes` |
| `costs` | money out, by category (`cogs.*` cost of revenue, `opex.*` running the company) | `spend_ledger` (model calls) and `cost_entries` (what the owner entered) |
| `signups` | when a person started | the day the account was made, or the first saved message when that is earlier |
| `activity` | a sign of use; one per person per day is enough | `conversation_messages` |
| `cash` | the bank balance on a date | `cost_entries`, the latest balance entered |

Heidi's adapter is `lib/domain/owner/metrics-source.ts`, with a test against
the real migrations.

## What it computes

| Group | Figures |
|---|---|
| Revenue and growth | MRR, ARR, MRR growth, paying customers, revenue per paying customer, non-recurring revenue |
| Margin and burn | revenue, cost of revenue, gross margin, operating costs, net burn, runway |
| Retention | customer churn, gross and net revenue retention, SaaS quick ratio |
| Unit economics | CAC, LTV, LTV to CAC, CAC payback, Rule of 40 |
| Use | sign-ups, sign-up to paying within 30 days, DAU, WAU, MAU, stickiness |

Plus the MRR movements month by month (new, expansion, returning,
contraction, churn), a profit and loss by month, and activity cohorts.

## The rules it keeps

- **Every figure says how it was reached**: `basis` (measured, derived,
  assumed), `n` (the cases it rests on) and `formula` in words.
- **It refuses rather than guesses.** Churn needs three complete months, each
  starting with at least ten paying customers; LTV needs churn; CAC needs
  recorded marketing cost; runway needs a cash balance; the Rule of 40 needs a
  year of recurring revenue. A refused figure is `value: null` with `why`.
- **States at the moment, flows over the last complete month.** MRR is on the
  day; revenue and costs are for the last whole month, so the first of a
  month never looks like a collapse.
- **Money is accrued.** A year paid at once counts a twelfth a month. A
  billing period near a whole number of calendar months counts as that many,
  so a monthly plan is the same MRR in February and March.
- **One currency per report, in minor units.** The kit never converts; the
  adapter does, once.
- **No tracking is added for it.** It reads what the app already keeps.



## Costs an owner enters (`costs.ts`)

An owner knows "the server is 20 a month since March", not a ledger line per
month. `CostLine` says it once, `expandCosts` makes one cost per period (a
yearly plan counts a twelfth a month; a stopped one counts only its part),
`COST_PRESETS` name costs in plain words and carry the accounting category,
`parseAmount` reads amounts as people type them (20, 20,50, 1'200, CHF 6.90,
12.–), and `missingCosts` says what to enter next and which figures it makes
true. Heidi's page is `/manage/money/costs`; its store is
`lib/domain/owner/costs.ts`.

## Usage economics by plan (`plan-economics.ts`)

`planEconomics(people, costs)` takes one row per person for one window
(`plan`, `revenue`, `modelCost`, minor units) and gives, per plan, the median
model cost per person and the heavy end (p90, p99, nearest rank), and the
contribution after variable costs. Each figure carries the readout's status:
the median is `few` under 20 people, p90 is `refused` under 10 and p99 under
100, and the contribution is `not-connected` when payment fees are not
supplied (`undefined`, never zero). Support cost is taken off only when
supplied; otherwise `why` says it was not. Heidi's adapter is
`lib/domain/owner/plan-economics.ts`, shown on `/manage/money`.

## The catalog, lenses and readout (`catalog.ts`, `lenses.ts`, `readout.ts`)

`computeReport` is the core. On top of it sits a **catalog of 71 figures** in
twelve domains: revenue and growth, margin and burn, retention, unit
economics, marketing and funnel, sales pipeline, engagement, AI economics,
reliability and engineering, support and satisfaction, team, cash and debt.
Each `Definition` has a tier (1 is read first, 2 and 3 fold away), which way
is good, the fact streams it `needs`, a formula in words and why a reader
looks at it.

`readout(facts, asOf)` computes every one and gives each a status:

| Status | Means |
|---|---|
| `measured` | a value on enough cases |
| `few` | a rate on fewer than 20 cases: shown, marked |
| `refused` | the data is there, the figure cannot be computed yet; `why` says what is missing |
| `not-connected` | a stream it needs is not supplied (`undefined`); never shown as zero |

The optional streams (`visits`, `service`, `incidents`, `deploys`,
`headcount`, `loans`, `deals`, `tickets`, `surveys`, and marketing costs) are
what turn "not connected" into figures. `undefined` is not connected; `[]` is
connected with nothing in it.

A **lens** is who reads: `operate` (the founder's week), `seed`, `seriesA`,
`growth`, `lender` (venture debt and banks: cash, runway, burn, steady MRR,
debt, covenant headroom), `grantor` (foundations: reach, lasting use, cost per
person, self-funding) and `everything`. Each picks six headline figures and
the order of the domains. The choices are the kit's reading of what each
reader decides on. The kit prints no "good" or "bad" of its own; what
others call good comes from `benchmarks.ts`, always with its source.

## The board (`board-words.ts`; the React board is `Board` in `@bitbaum/adminkit/metrics/react`)

`Board` shows a readout through a lens, in layers: the lens bar, six headline
figures, the lens's domains (tier 1 shown, the rest under "N more"; every row
opens to its formula, cases and why), then **Not measured yet**, grouped by
the connection that would measure it, the one that unlocks most first, then
the statements (MRR movements, P&L, cohorts). Server-rendered, `<details>`
for every fold, no client code. Words: `BoardWords`, English in
`board-words.ts`; Heidi's German is `lib/i18n/dictionaries/metrics-board.ts`.

## The feed (`feed.ts`)

`toFeed(readout, { company, lens })` is the readout as versioned JSON
(`metricskit.feed/1`) for outside readers: every figure with its status,
basis, cases, formula and why, the statements, and the method in words. Heidi
serves it at `GET /api/metrics/v1` to holders of a read-only key
(`Authorization: Bearer mk_…`), made and revoked on `/manage/money/sharing`
(`lib/domain/owner/shares.ts`): only the key's SHA-256 is stored, the key
decides the lens, an end date is optional, every read is counted, one read
per key every ten seconds.

## Benchmarks (`benchmarks.ts`)

68 published figures for what is good, for 37 of the catalog's
figures: SaaS Capital's surveys of over 1,000 private SaaS companies,
Bessemer, David Sacks, Scale, CRV, Y Combinator, DORA, Google's SRE
guidance, Freshworks, Survicate, venture lenders (First Citizens, Mercury,
RBCx, Lighter Capital, Lendity, UBS) and, for foundations, SwissFoundations,
Innosuisse and Candid. Every entry was read from the page or PDF it links
(December 2026) and carries the figure as stated, a verbatim quote where a
short line states it, the date, the sample, and `via` when it was read in
someone else's summary.

`fit` says how comparable it is: `same`, `close` (shown with the
difference) or `differs` (a yearly retention against our monthly one, six
months against 30 days, a contract level): context only, never placed
against. `marks` are the source's thresholds in the figure's unit, never
converted by us and never in money (sources state dollars or francs).
`placeOf` names the strictest mark a measured figure meets and the next,
in the source's words. Where sources disagree (lenders on covenants), all
are listed. On the board they open under each figure ("What published
sources call good"), this reader's first; the feed carries them per figure.

Not found in any source we could open: incidents per month, support
requests per active person, AI cost per active person, a Swiss figure for
cost per person served or typical foundation grant size.

## The pack, ties, covenants and definitions (`ties.ts`, `covenants.ts`; the React pack is `Pack` and `Definitions` in `@bitbaum/adminkit/metrics/react`)

Built from what lenders and investors said they hate
(`docs/product/executive-portal-research-2026-12-14.md`):

- `ties(readout)` recomputes every figure that is stated twice, or that one
  statement implies from another, from the statements: ARR against MRR,
  each month's MRR bridge and its carry to the next month, headline revenue,
  burn and margin against the P&L, P&L cost lines against their totals,
  runway against cash and burn. A failure names both sides and where.
- `covenantTests` (via `covenantTestsFor(facts, report, asOf)`) tests every
  covenant entered with the loans and shows the working: the figure, its
  inputs and where each came from, the threshold, the headroom, the
  definition used. One that cannot be tested is listed with why. The
  headline covenant headroom reads the same tests.
- `DEPARTURES` in `catalog.ts` says where a figure departs from common
  usage (ARR as run rate, one-month NRR and GRR, magic number on marketing
  only…); `DEFINITIONS_VERSION` and `DEFINITION_CHANGES` date every change.
- `Pack` prints one reader's pack: ties, headline figures with basis and
  cases, covenants (lender), statements, definitions. `Definitions` alone is
  the definition sheet. The feed carries `departs`, `definitions`, `ties`
  and, for a lender, `covenants`.

## Asking a question (`ask.ts`)

`askMetric(question, report, ask?)` finds the figure a question is about. It
matches words against each figure's label and id first; only when that fails
does it call `ask`, the product's own model call, with nothing but the list of
ids and labels, and accepts the answer only if it is one of those ids
exactly. The number shown is always the report's own, never a model's.
Without a match it returns up to six suggestions. Heidi passes a free model
chain.

`planEconomics` returns `EconomicsFigure` (named `PlanFigure` in Heidi, which
collided with the plan's own `PlanFigure`).

## Not yet built

- Plan against actual, the one-step monthly update, Excel export, the
  foundation report, revenue identity across payment methods, a deadline
  calendar: the rest of the research doc's build list.
- Benchmarks keyed by company size (ARR band) so the board picks the right
  band itself; today each band is its own entry and the reader picks.
- Heidi does not yet supply web analytics, service health, incidents,
  releases, a sales pipeline, support requests or surveys: those figures read
  "not connected" on its board.
- Payment-provider fees read from the provider itself, instead of entered.
