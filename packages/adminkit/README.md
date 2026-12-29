# @bitbaum/adminkit

The back office every product installs: one place where the people who run a
product see what needs them and act on it. A frame, five screens in one order
(Overview, Inbox, People, Health, Money), then the product's own.

It shows work that is **prepared**, not notices: the reply already written,
the post already worded, the page to open named. The person approves, edits
or skips.

The package never touches a database, mail or auth. The product passes data
and functions.

```bash
pnpm add @bitbaum/adminkit
```

| Entry                             | What is in it                                                                                                                                                                                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@bitbaum/adminkit`               | Types and pure functions: the contract for prepared work, the screen list, the words                                                                                                                                                                                                                              |
| `@bitbaum/adminkit/react`         | `BackOfficeFrame`, `Overview`, `Inbox`, `People`, `Health`, `Money`, `SpendSafety`, `InvitationLanding`                                                                                                                                                                                                           |
| `@bitbaum/adminkit/metrics`       | The figures an owner, lender and investor ask for, computed from the product's facts: pure functions, no React ([METRICS.md](METRICS.md))                                                                                                                                                                         |
| `@bitbaum/adminkit/spend`         | Can anything cost the owner money today? Each way the product can run up a bill gets a verdict from its settings (names, never values), the budget paying customers fund, and the alarm as prepared work for the Inbox. Pure functions, no React                                                                  |
| `@bitbaum/adminkit/metrics/react` | The metrics screens over that engine, server-rendered: the board with its lenses, the KPI tiles, MRR movements, cohorts, the P&L, the lender and investor pack, definitions and plan against actual. Inline styles on `--mk-*` variables, each with a fallback, so a product themes them by setting the variables |
| `@bitbaum/adminkit/numbers` | Who signs up, who uses the product, what for, who comes back: `usageReport` over people and what they did per day. Pure functions, no React, no tracking |
| `@bitbaum/adminkit/numbers/react` | `Numbers`, the screen over it. Needs `@bitbaum/chartkit` and its stylesheet |
| `@bitbaum/adminkit/products` | Several products on one page: `answerMetrics` is the route a product answers with, `readProducts` asks them all. No React |
| `@bitbaum/adminkit/products/react` | `Products`, the screen over it |
| `@bitbaum/adminkit/growth` | Who to write to and who to call today and what came of it: prospects, a short sequence of drafts a person sends, the funnel; a phone guide and its check (`guideProblems`); a conversation with a demo, its check (`interviewProblems`) and what everybody said, question by question (`whatTheySaid`). Pure functions, no React |
| `@bitbaum/adminkit/growth/react` | `CallGuide`: what to say, step by step, while somebody is on the line, and what came of the call. `InterviewGuide`: the same for a conversation at a table, with a note per part and the button that opens the demo. `WhatTheySaid`: the answers side by side. `CustomerPath`: every mail and page a customer sees, in order |
| `@bitbaum/adminkit/styles.css` | The look: classes `adk-*`, variables `--adk-*` |

## The money policy

One rule in every product (the owner, 2026-12-23): somebody's own key pays for
itself, a subscriber's models are paid out of what they paid, and everybody
else gets free models and an offer. A loss is possible only when the owner
sets one, with a ceiling and a last day.

```ts
import { aiRoute, policyFromForm, readPolicy, writePolicy } from '@bitbaum/adminkit/spend';

const policy = readPolicy(await setting('AI_MONEY_POLICY')); // NO_LOSS when unset or damaged
const { route, roomMicro, offer } = aiRoute(policy, {
  ownKey,
  signedIn,
  paidMicro,
  spentMicro,
  lossSpentMicro,
});
```

- Hold the most a call can cost before making it, and only if it fits in
  `roomMicro`: a check without a hold lets two calls take the same room.
- What cannot be counted is not billed: with no ledger or no payment data,
  serve `free`.
- `AiMoney` is the screen where the owner sets it. Only an admin may save.

## Prepared work

```ts
import { prepared, type Provider } from '@bitbaum/adminkit';

const requests: Provider = async () =>
  (await openRequests()).map((r) => ({
    id: `request:${r.id}`,
    area: 'customers',
    urgency: 'now',
    title: `${r.organisation} asked for a pilot.`,
    detail: 'The reply is written. Read it through and send it.',
    draft: { kind: 'mail', to: r.email, body: replyFor(r) },
    act: { label: 'See the reply and send it', href: `inbox#r-${r.id}` },
    since: r.createdAt,
  }));

const actions = await prepared([requests, people, health]);
```

- `act` is required: an action without something to press does not compile.
- `prepared` puts the urgent (`now`) first, then the oldest waiting (`since`);
  shows the same `id` once; and skips a provider that throws, so one broken
  area does not blank the Overview.
- `act.href` is a path inside the back office (`inbox`, `people`). Anything
  that starts with `/`, `#`, `?` or a scheme is used as written.

## The screens

```ts
import { defineBackOffice, mayOpen } from '@bitbaum/adminkit';

export const office = defineBackOffice({
  product: 'Heidi',
  screens: [{ id: 'quality', title: { de: 'Qualität', en: 'Quality' } }],
});
// office.screens: overview, inbox, people, health, money, quality
// people and money are adminOnly; a screen of the product's can be too.
```

`mayOpen(office, 'people', role)` is the gate's question; the product answers
a "no" with 404. `BackOfficeFrame` is not a gate.

## In a Next.js app

The package exports no server action: Next compiles `"use server"` reliably
only in the app. A screen takes the app's functions and renders
`<form action={…}>`; `FIELDS` names the inputs it posts.

```tsx
// app/[locale]/manage/inbox/page.tsx
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FIELDS, backOfficeLang, mayOpen } from '@bitbaum/adminkit';
import { BackOfficeFrame, Inbox } from '@bitbaum/adminkit/react';
import '@bitbaum/adminkit/styles.css';
import { office } from '@/lib/office';

export default async function Page({ params, searchParams }: PageProps<'/[locale]/manage/inbox'>) {
  const { locale } = await params;
  const { sent, failed } = await searchParams;
  const who = await caller(); // the product's own: who is signed in, and their role
  if (!who || !mayOpen(office, 'inbox', who.role)) notFound();
  const base = `/${locale}/manage`;
  const lang = backOfficeLang(locale);

  async function reply(form: FormData) {
    'use server';
    const me = await caller();
    if (!me || !mayOpen(office, 'inbox', me.role)) return; // every action checks again
    const id = String(form.get(FIELDS.id));
    const ok = await sendReply(id, String(form.get(FIELDS.body) ?? '')); // sends, records, closes
    redirect(`${base}/inbox?${ok ? 'sent' : 'failed'}=${encodeURIComponent(id)}`);
  }
  async function setDone(form: FormData) {
    'use server';
    if (!(await caller())) return;
    await markDone(String(form.get(FIELDS.id)), form.get(FIELDS.done) === '1');
  }

  return (
    <BackOfficeFrame
      office={office}
      current="inbox"
      role={who.role}
      base={base}
      lang={lang}
      Link={Link}
    >
      <Inbox
        product={office.product}
        lang={lang}
        items={await inboxItems(who)} // InboxItem[], each with its `draft`
        reply={reply}
        setDone={setDone}
        notice={sent ? 'sent' : failed ? 'failed' : undefined}
      />
    </BackOfficeFrame>
  );
}
```

## The short way: one route

`backOfficePage` puts all of it together: who may open what, the one screen
asked for, the frame. A product writes its data and three one-line actions.

```tsx
// app/manage/[[...screen]]/page.tsx
export default async function Manage({ params }: PageProps<'/manage/[[...screen]]'>) {
  const page = await backOfficePage({
    office,
    screen: screenOf((await params).screen),
    who: await caller(), // accountkit's managerOf(session.user)
    base: '/manage',
    Link,
    overview: async () => ({ actions: await prepared([mail, requests]) }),
    inbox: async () => ({ items: await requestsReceived() }),
    people: async () => ({
      managers: await managers(),
      pending: await pendingInvites(),
      events: await recentEvents(),
      invite,
      revoke,
      remove,
    }),
    health: async () => ({ checks: await checks() }),
    money: async () => ({ figures: null }),
  });
  return page ?? notFound(); // null is every kind of "no"
}

// app/manage/actions.ts, with "use server": each reads the caller again
export async function remove(form: FormData) {
  await accessForms(managersApi, await caller()).remove(form);
  revalidatePath('/manage/people');
}
```

Only the screen asked for is loaded, and nothing is loaded before the answer
to "may they?" is yes. The page an invitation opens is `invitationPage`; give
it its own route (`/manage/join`), outside the gate. The first admin is
accountkit's `isNamedOwner`. `BackOfficeFrame` and the single screens below
stay for a product that wants a route per screen.

## The Numbers screen

Every product with accounts has it. The adapter is two queries over tables the
product has: its accounts, and one row per person, day and kind of act.

```tsx
import { numbersScreen, usageReport } from '@bitbaum/adminkit/numbers';
import { Numbers } from '@bitbaum/adminkit/numbers/react';
import '@bitbaum/chartkit/styles.css';

const office = defineBackOffice({ product: 'Heidi', screens: [numbersScreen('Heidi')] });

// in backOfficePage({ … })
own: {
  numbers: async () => {
    const facts = await usageFacts().catch(() => null); // { people, use, team }
    return <Numbers report={facts && usageReport(facts, new Date())} base="/manage" Link={Link} />;
  },
},
```

- On accountkit's tables, `people` and `team` are its `accountUsage(run)`
  (`@bitbaum/accountkit/auth/usage`); the product adds only `use`, from its own
  tables. With no `use`, the screen says who was signed in lately, from
  `lastSeen`, and compares nothing with earlier weeks: sessions do not keep them.
- `team`: the ids of the owner and everybody on the People screen. Left out
  everywhere, or their own testing is the busiest customer.
- `who={false}` when the product's privacy text says the people who run it see
  how many there are and not who. Then the query leaves names out too.
- An act without an account is `{ actor: null }`: it counts as an act, not as a
  person. Nothing is tracked for this screen; what is not kept is not shown.

## All products on one page

For somebody who runs several products. Each product answers one address with
counts, never a name:

```ts
// app/api/admin/metrics/route.ts
import { answerMetrics, productMetrics } from '@bitbaum/adminkit/products';

export const dynamic = 'force-dynamic';
export const GET = (request: Request) =>
  answerMetrics(request, process.env.ADMIN_METRICS_TOKEN, async () =>
    productMetrics({ app: 'heidi', report: usageReport(await usageFacts(), new Date()) }),
  );
```

The product where the page lives reads them:

```tsx
const rows = await readProducts([
  { id: 'heidi', name: 'Heidi', url: 'https://fragheidi.ch', office: '/manage', token },
]);
return <Products rows={rows} lang={lang} />;
```

- One token per product, so one that leaks opens one product's counts.
- While a product has no token, its address is "not found" for everybody.
- Leave out `customersByPlan` and `mrrChf` when they are not known. Missing is
  shown as missing and is in no sum.
- `users.total` counts accounts: somebody with an account in two products is
  counted in both, and the screen says so.

## What each screen takes

Every screen takes `product`, `lang` (`'de' | 'en'`, default `en`) and
`labels` (any of the words, replaced). Screens that link take `base` (the back
office's path) and `Link` (default: a plain anchor); screens that show a date
take `formatDate` (default: `formatDay`, in `Europe/Zurich`).

| Screen              | Data                                                                                                                      | Functions                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `BackOfficeFrame`   | `office`, `current`, `role`, `base`, `lead?`, `children`                                                                  |                                                                       |
| `Overview`          | `actions`, `trends?`, `all?`, `allHref?`, `welcome?`, `emptyAction?`                                                      |                                                                       |
| `Inbox`             | `items: InboxItem[]`, `notice?: 'sent' \| 'failed'`, `emptyAction?`                                                       | `reply` (`id`, `body`), `setDone` (`id`, `done`), `renderReplyField?` |
| `People`            | `managers`, `pending`, `events`, `actor`, `fresh?`                                                                        | `invite` (`role`), `revoke` (`id`), `remove` (`user`), `mayRemove?`   |
| `Health`            | `checks: HealthCheck[] \| null`, `notes?`, `support?`                                                                     |                                                                       |
| `Money`             | `figures: MoneyFigure[] \| null`, `ways?`, `links?`                                                                       |                                                                       |
| `SpendSafety`       | `safety` (from `spendSafety`), `paths` (names by id), `caps?`, `capsNote?`, `funded?` (`null`: unreadable), `free?`       |                                                                       |
| `AiMoney`           | `policy` (from `readPolicy`), `money`, `currency`, `month` (`null`: unreadable), `plans?`, `problem?`, `typed?`, `saved?` | `save`                                                                |
| `InvitationLanding` | `state: 'dead' \| 'signed-out' \| 'signed-in'` with `homeHref` / `role`, `signInHref` / `role`, `account`                 | `accept`                                                              |

- **Overview** shows five actions and «See all»; the first one has the
  screen's primary button. With none it says so and offers one button
  (default: a look at Health; `emptyAction` replaces it).
- **Inbox**: the reply is in the field already (`item.draft`); sending closes
  the item. `renderReplyField({ name, defaultValue, label })` puts the
  product's own field there, with its microphone; the default is a textarea
  with 16px text. An item without `replyTo` can only be closed.
- **People**: `fresh` is the whole address of an invitation that was just
  made, shown once with a copy button. The data shapes are the ones
  `@bitbaum/accountkit/auth/managers` returns (`managers()`,
  `pendingInvites()`, `recentEvents()`). Which rows get «Remove» is decided
  by `mayRemove`, the same rules as accountkit's (compared in the tests); the
  package does not import accountkit, because that module holds the
  statements and `node:crypto`. The `remove` action must enforce the rules
  again.
- **Health**: one sentence first, then rows. `site`, `data`, `mail` and
  `chat` have words in the catalogue (`{ id: 'mail', ok: false }`); a check
  of the product's own brings `name` and `status`. A row that is not working
  can carry `act`. `support` (version, recent errors, links) is folded.
- **Money**: `figures` in the product's words, `null` when they could not be
  read; `ways` to pay, each on or with what is `missing` and where to fix it.
- **AiMoney**: the owner's four numbers (`@bitbaum/adminkit/spend`, «The money
  policy»). `save` reads the form with `policyFromForm`, stores
  `writePolicy(policy)` and comes back to `?saved=1#adk-policy`, or, refused,
  to `?${policyQuery(form, field)}#adk-${field}`; the page reads that with
  `typedPolicy(searchParams)` and passes `problem` and `typed`.
- **InvitationLanding**: opening the page changes nothing; a button accepts.
  The token stays with the product (bound into `accept`).

A form action is a function passed from the app's server component to the
package's: it never crosses to the client as anything but a form's action.
`renderReplyField` and `mayRemove` are plain functions called while the
server renders, so the screen that takes them must be rendered from a server
component (or, in a client tree, be given client functions).

## Words

German (informal, Swiss spelling) and English for every string. `{product}`
is filled with the product's name. Replace any line:

```tsx
<Inbox labels={{ inbox: { none: 'No feedback yet.' } }} … />
<BackOfficeFrame labels={{ screens: { inbox: 'Feedback' } }} … />
```

`backOfficeWords(lang, product, overrides)` returns the catalogue a screen
uses; `BACK_OFFICE_WORDS` is the two catalogues as written; `backOfficeLang`
maps a locale to `de` (German and its varieties) or `en`. The sentences of a
product's own actions, trends, figures and checks are the product's.

## Styling

Import `@bitbaum/adminkit/styles.css` once. Every colour, radius and face is
a variable; by default they read `@bitbaum/design-tokens`.

| Variable                                              | For                                                                                          | Default                                     |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `--adk-bg`                                            | The page behind the screens; the text on the current tab and the primary button              | `--surface-page`                            |
| `--adk-raised`                                        | A quoted text, a hovered button                                                              | `--surface-raised`                          |
| `--adk-fg`, `--adk-fg-2`, `--adk-fg-3`                | Text: primary, secondary, small print                                                        | `--text-primary`, `-secondary`, `-tertiary` |
| `--adk-line`, `--adk-line-strong`                     | Borders: quiet, and of things to press                                                       | `--border-subtle`, `--border-interactive`   |
| `--adk-action`, `--adk-on-action`                     | The one primary button                                                                       | `--adk-fg`, `--adk-bg`                      |
| `--adk-link`                                          | Text links                                                                                   | `--adk-fg`                                  |
| `--adk-danger`                                        | What is not working                                                                          | `--status-negative`                         |
| `--adk-focus`                                         | The focus ring                                                                               | `--accent-primary`                          |
| `--adk-radius`                                        | Corners                                                                                      | `--radius-control`                          |
| `--adk-font`, `--adk-font-heading`, `--adk-font-mono` | Faces                                                                                        | `--font-sans`, `--adk-font`, `--font-mono`  |
| `--adk-measure`                                       | The width of a screen's column                                                               | `42rem`                                     |
| `--adk-gutter`                                        | Side padding when the frame is not inside a padded shell; the navigation row runs through it | `0px`                                       |
| `--adk-target`                                        | The least height of anything pressable                                                       | `2.75rem`                                   |

Not configurable: nothing scrolls sideways at 320px, the navigation is one
row that scrolls, and there is one primary button per screen.

## Checks

```bash
pnpm run verify        # format, lint, types, build, unit tests, browser test
CHROMIUM_PATH=/path/to/chrome pnpm run test:browser   # where Chromium is pre-installed
pnpm run demo          # then open demo/index.html?lang=de
```
