# Changelog

## 0.20.0 — 2026-12-31

For every page that prints a product's roadmap or changelog. On 2026-12-31 a
public profile printed `{#room-words}` and 204 more id marks: the mark that
links a roadmap step to the change that delivered it travelled inside the text,
every place that printed the text had to take it out, and one did not.

- **Changed: an id mark is data, never text.** `parseRoadmapMarkdown` answers a
  goal's and a milestone's `id` beside a title without the mark;
  `parseChangelogMarkdown` answers `refs` on each item and, for each line of
  `done`, on the entry. `readDevelopment`, `developmentFromMarkdown` and
  `developmentProfileFromMap` pass them on, so `profile.roadmap[n].title` and
  `profile.changelog[n].done` can be printed as they come. If you read the
  marks out of these strings yourself (`readRefs(goal.title)`), read `goal.id`
  and `entry.refs` instead: the strings no longer hold them.
- **Added: `refsAsData({ roadmap, changelog })`**, for whoever hands records on
  to other readers (a map, an API): every mark out of the text and beside it,
  every other field as it was, and nothing changed the second time.
- **A map either way.** `developmentProfileFromMap` reads a map that carries
  the ids as data (`id`, `refs`) and one that still has the marks in its
  strings, and answers the same profile for both. `linkDevelopment` still
  takes a mark out of any string that has no id beside it, so a profile built
  by hand draws as before.
- **Fixed: a mark written as code stays.** A changelog line that explains the
  convention (`` `{#id}` `` in backticks) keeps those words and cites nothing;
  it used to lose them and to count as a reference to a step named "id".
- A mark on a goal's one line or beside an entry's date is taken out as well.

The pages (`DevelopmentPage`, `RoadmapTrail`, `ChangeAdvances`) draw what they
drew before.

## 0.19.0 — 2026-12-31

For every product that shows a text about something whose facts are kept
somewhere else. OrangeCat wrote this for its project pages ("Update from
source"); it is moved here with its tests, so a second product does not write
it again.

- **`@bitbaum/bip-kit/source`**: a text and its source. Three calls:
  `read(source)` answers the facts and their fingerprint, `changed(fingerprint,
  facts)` says whether the source moved on, and `propose({ fields, facts, ask })`
  answers what in the text no longer matches, field by field, each with where
  in the source it comes from and which sentences of the current text it
  drops.
- **A source** is a public GitHub repository (what it says of itself and its
  README), a website, or an entry of a register that answers as data. A second
  place can be read with the first, and the two together are the facts.
- **What a model's answer is held to, in code**: nothing is offered that
  brings nothing from the source; a text that loses much more than it brings
  is left out by name; numbers, web and e-mail addresses and program-style
  names that neither the source nor the text holds are dropped; nothing a
  model says about its own work reaches a reader.
- **No model provider is chosen here.** `ask` is the app's own call
  (`@bitbaum/ai-kit`). No website is fetched here either: a page is read by
  the reader the app hands in (`readPage` of `@bitbaum/ai-kit/web`). By
  itself the package asks api.github.com only (`githubReader`).
- **Two entries.** `@bitbaum/bip-kit/source` also runs in a browser.
  `@bitbaum/bip-kit/source/server` has what needs Node: `read`, `changed`,
  `fingerprint`, `githubReader`. A test holds the first to importing nothing
  of Node.

Nothing else changes: the other entries are as in 0.18.0.

## 0.18.0 — 2026-12-28

For Heidi, the second product to put the claims check into its `verify`: one
bug, and what it still had to hold in a test of its own.

- **Fixed: a listed number is found only as a whole figure.** `= 500` was
  found in `= 5000`, so a figure that gained a digit was not caught. A phrase
  whose end is a digit no longer runs on into another digit, nor into a point
  or comma and a digit. A figure listed with the mark that ends it (`= 500;`)
  is read as before. The same holds for `notMeasured`.
- **A roadmap id that a claim names is on the roadmap, whatever the state.**
  A `preview` claim that pointed at no item was passed over.
- **An entry of `pages` that matches no file is a finding.** When one of
  several matched nothing, the rest were read and nothing was said.
- **A proof may be several files**: `proof.test` and `proof.path` take a
  string or a list, and each file must be there.
- **A finding about the list itself names the list's file and line**: a
  claim, a fact, a number, an exception, a pattern. `checkClaims` takes
  `registerFile` and `registerText` for it; `bip-claims check` passes them.
- **`measuredAlso`**: a product's own patterns beside the defaults.
  `measured` still replaces them.
- **`promiseWords`** (and `notPromises`): "coming soon" may stand only in the
  sentence of a planned or idea claim, or on a label that links to a roadmap
  item. The finding is `promise-unlisted`. Looked for only when the list has
  the field.
- **`maxAgeDays` on a number**: past that many days the check says how old
  the figure is (`number-old`). `today` on `checkClaims` and `runClaimsCheck`
  sets the day it is aged against.

A 0.17.0 `claims.json` is read as before: checked on the live lists of the
Tlonix site and of Heidi, which both still pass. New exports:
`wholeOccurrences`, `placeInRegister`. The README lists what the check cannot
hold yet ("Not yet").

## 0.17.0 — 2026-12-26

For the Tlonix site, the first product to put the claims check into its
`verify`: four things it still had to hold in a test of its own.

- **A label wears the exact state of its claim.** The check only told shipped
  from not shipped, so "preview" could point at a planned item and "planned"
  at an idea. A label is now held to the state of the claims that name its
  roadmap item, or else to the item's own `state` (one of the four words, or a
  label kind such as `today`), or to the claim it names itself (`labels.claim`,
  `<StatusLabel claim>`). The finding is `label-state-differs`. A roadmap word
  that is a label kind for "works" (`hand`) now counts as shipped.
- **A fact may have several right values**: `values`, with a `reason` when
  there is more than one. A page may state any of them, and what a program
  counts must be one of them. `value` stays as it was.
- **A file can be left out, with its reason.** `notPages` (glob or file name →
  reason) for the whole check, and `notIn` on a fact for that one fact. An
  entry without a reason, or that leaves out nothing, is a finding; the
  command says how many files were left out, and leaving out all of them is
  "could not look".
- **A roadmap on an HTML page is held to the roadmap in the list**
  (`roadmapPage`: `file`, `ids`, and optionally `title` and `line`): every
  item has an element with its id on that page, every such id is in the list,
  a title reads word for word when the list carries one, and a line without
  an id is found. The finding is `roadmap-page-differs`.

A 0.16.0 `claims.json` is read as before, and what the check found it finds in
the same words. New here: `withoutExcluded` (`@bitbaum/bip-kit/node`),
`globToRegExp` from the main entry too, the `RoadmapPage` type, and
`excluded` in the result of `runClaimsCheck`.

## 0.16.0 — 2026-12-26

For every product, after an inspection of six of them found 63 sentences that
were no longer true: "planned" for things long built, counts typed by hand and
gone stale, and about a hundred "planned" labels of which one linked to the
roadmap.

- **A claims register and its check.** One `claims.json` per product: facts
  (and how a program counts them), claims that work (with a proof) or are
  planned (with their roadmap id), and measured numbers (with where and when).
  `checkClaims` returns what a page, the roadmap or the repository says
  differently, each as one sentence with its file and line.
- **`bip-claims check`**, for a product's `verify`: exit 0 clean, 1 findings,
  2 could not look. No network without `--live`.
- **`StatusLabel`**: "planned" and "idea" are a link to the roadmap item by
  construction; the type does not build without its id.
- **A roadmap item with an id has an anchor.** `RoadmapDocument` took the id
  and drew no address for it; it is now `step-<id>`, as in the linked records
  (`roadmapItemAnchor`).

Nothing changes for an app that adds no `claims.json`.

## 0.15.0 — 2026-12-25

For Klangy, whose "What is new" page printed sixty changes as sixty equal
paragraphs, half in the reader's language and half in English.

- **A change keeps the bold words it opens with, and its heading.** They were
  parsed and then dropped. `DevelopmentPage` draws a product's own
  `CHANGELOG.md` with them; `linkDevelopment` gives each line its `lead` and
  `heading`, and `DevelopmentProfile.changelog` carries `sections`.
- **Every word around the records can be translated**: `linkLabels`,
  `statusLabels`, `headingLabels` and `formatDate`. An empty label is not
  drawn.

For the apps already on bip-kit: a page fed by the fleet map renders exactly
as before.

## 0.14.0 — 2026-12-23

For a product whose repository is private, first Libhaven, whose public
roadmap page showed goals a machine had guessed: the fleet map can only read
the files of a public repository.

- **`readDevelopment(folder, { slug, name })`** (`@bitbaum/bip-kit/node`): the
  product's own `ROADMAP.md` and `CHANGELOG.md` as the profile
  `DevelopmentPage` draws.
- **`parseRoadmapMarkdown`, `parseChangelogMarkdown`,
  `developmentFromMarkdown`**: the parser behind it, moved here from Loki.
- **`DevelopmentPage` without `profileHref` shows no profile link**, instead
  of one that leads nowhere.

## 0.13.0 — 2026-12-19

For a product site that is static HTML, first the Tlonix site, whose log
page and feed were written by hand because bip-kit had no feed and no
status.

- **`atomFeed`**: a valid Atom 1.0 feed as a string, zero dependencies,
  escaping done once in the writer. It refuses a feed a reader would choke
  on (two entries with one id, a date that is not one, an entry with neither
  a body nor a link, no author). Laid out like the Tlonix site's own
  `log.xml`, which `test/feed.test.js` regenerates byte for byte.
- **`changelogFeed`**: the feed of a `ChangelogEntry[]` in one call, with
  each entry's status and tag as `<category>`s.
- **A status per changelog entry**: `ChangelogEntry.status` (a key:
  shipped, in-progress, planned, idea, or the app's own) and `statusLabel`
  (the entry's own word). `ChangelogDocument` shows it as a word beside the
  date (`.bp-changelog-status`, `data-status`), with `statusLabels` for the
  words; `statusLabel()` gives the same word anywhere else.
- **The static render is documented and tested**: `ChangelogDocument` to an
  HTML string at build time with `renderToStaticMarkup`, no React in the
  browser (README, "A static page").

For the apps already on bip-kit: nothing to change. Every addition is
optional; an entry without `status` renders exactly as before (no new
element), and no existing type lost or changed a field.

## 0.12.1 — 2026-12-08

The same code as 0.12.0, which npm refused (no trusted publisher for
GitLab yet) and so never reached npm.

## 0.12.0 — 2026-12-07

Includes the phone-readable charts below, which were bumped as 0.11.0 and
never reached npm.

- **A chart fence keeps the text it was written in** (`source` on the
  `chart` block), and **`components.chart`** hands every chart to an app's
  own renderer: pass writingkit's `ArticleChartBlock` and every chart is
  drawn by chartkit, with what bip-kit's spec does not know (a source, a
  unit, highlights, a race). Before, writingkit's own chart spelling (a CSV
  table, `unit:`, `source:`, `kind: ranking`), which its Chart tool
  inserts, made `parseContentBlocks` throw, so a page with such a chart
  could not be rendered.
- **`parseContentBlocks(body, { charts: "lenient" })`** for text people
  write on a site: a chart bip-kit cannot read keeps its text and the
  problem (`spec: null`, `problem`) and the rest of the article renders.
  `strict` stays the default, so a repo-authored post with a broken chart
  still fails its build.
- Changed type: the `chart` block's `spec` may be `null` (lenient parsing
  only), and the block carries `source` and, when unread, `problem`.


- **Charts are readable on a phone.** A chart was one SVG drawn 640 units
  wide, and an SVG scales its text with it: in a ~330px phone column the 12px
  labels came out at ~6px (measured on orangecat.ch). The chart now has a
  compact form for columns under 480px, chosen by a CSS container query on
  `.bp-chart-frame` (no JavaScript; server-rendered as before): bar charts
  become HTML rows (label, bar, value, real text at the page's size), and line
  and area charts get an SVG drawn at 340 units, so a 320px column still shows
  labels at ~11px. Long x labels are thinned so they never overlap
  (`labelStepFor`). Wide columns are unchanged.
- Consumers: nothing to change; import `styles.css` as before. A host that
  styled `.bp-chart-svg` should know a chart now renders two forms, one hidden.

## Renamed — `bip-kit` is now `@bitbaum/bip-kit`

Same code, same version, same repository; the package now lives under the
`@bitbaum` npm organization like the rest of the fleet's packages. Install
`@bitbaum/bip-kit` and import from it (`bip-kit` stays installable and is deprecated
once no adopter uses it). No API changed.

## 0.10.0 — 2026-11-15

- `ShareRow` is a grid of equal tiles — an icon over the service's short name —
  instead of one line of text pills that scrolls sideways. On orangecat.ch at
  390px the strip showed two and a half pills, cut off at both edges ("Shar",
  "n"), and X, Bluesky, Hacker News, WhatsApp, Telegram and Email were found
  only by scrolling sideways. Now every target is in view: four tiles to a row
  on a phone, more on a wide column, each at least 44px and the same height as
  its row. The cross-post is the first tile and stays the one primary (inverted)
  action. Each service tile shows its name ("X", "Hacker News") and keeps the
  verb ("Share on X") as its accessible name and tooltip. Glyphs are drawn in
  `currentColor`; no brand colour, no new dependency.
- `text` (on `ShareRow` and `shareLinks`): the words a post carries beside the
  link on X, Bluesky, WhatsApp and Telegram, as a person would write them
  (e.g. a title and one line). Defaults to `title`; Hacker News and the email
  subject keep `title`. The device share sheet gets it too.
- `ShareLink.name` and `defaultShareLinkNames`: each service's short name.
  Translate with `linkNames` on `ShareRow` (or `names` on `shareLinks`).
- `crossPost.icon` replaces the cross-post tile's glyph (a repost arrow by default).
- Consumers: nothing to change. A host that styled `.bp-share-action` as a
  one-line pill (`white-space: nowrap`, a fixed height) should drop that; the
  tile's height comes from its icon and label.

## 0.9.1 — 2026-11-13

- Exported components declare `JSX.Element` (async: `Promise<JSX.Element>`),
  resolved against the app's own React, instead of `ReactNode`. Since 0.7.1
  an app on React 18 types could not build: `'ArticleBody' cannot be used as a
  JSX component`, because React 19's `ReactNode` includes `bigint`, which
  React 18's `AwaitedReactNode` does not. Measured on kivvi (React 18.3,
  @types/react 18.3.27): 0.9.0 fails its type check, 0.9.1 passes, and Solon
  (React 19) passes both. A test holds every component's published type to
  `JSX.Element`.

## 0.9.0 — 2026-11-13

- `ShareRow`'s cross-post can act in place: `crossPost: { label, onClick }`
  renders a button (a repost sheet on the same site), and a link cross-post
  can stay in the tab with `newTab: false`. Exported as the `CrossPost` type.
- `audience: "restricted"` for content that is not public: the row keeps the
  cross-post and "Copy link", drops the outside services and the share sheet
  (they would only spread a dead link), and says who can open it
  (`labels.restrictedNote`).

## 0.8.2 — 2026-11-13

- Mermaid labels were unreadable on a phone. A wide diagram was scaled to fit
  the column, and its labels with it: on orangecat.ch at 390px they measured
  4.1–9.4px against 17px body text (8.7px at 1440px). `MermaidBlock` now sets
  the label size from `--bp-diagram-text` (default 0.875em of the body) for
  flowcharts and sequence diagrams alike, lets a wide diagram shrink only until
  its labels reach `--bp-diagram-min-text` (default `max(12px, 0.75em)`), and
  past that the box scrolls sideways and takes keyboard focus. `.bp-mermaid` is
  no longer a centred flex row, which pushed an overflowing diagram's left side
  out of scroll reach.
- Mermaid boxes cut their labels short ("Smal", "$1–5k / mont"): Mermaid
  measured text with `fontFamily: "inherit"` and drew it in the article's face.
  It now measures in the face it draws in.
- The long-form gutter is measured to the screen edge: `--bp-gutter` (default
  `clamp(1rem, 4vw, 1.5rem)`) minus however far a centred host column already
  sits from it. A host column with its own padding no longer gets a second
  16px on a phone (OrangeCat's text sat 16px inside its own title), and a host
  with none keeps the gutter from 720px up to the measure, where it used to drop
  to zero and the text touched the edge. `.bp-article` is `content-box`, so a
  border-box reset no longer narrows the measure.

## 0.8.1 — 2026-11-13

- The share row's primary action ("Post on …") lost its label on hosts that set
  `--bp-bg: transparent` to let their own page show through (Solon does): the
  ink was `--bp-bg`. It is now `--bp-on-fg`, a new variable with light and
  dark defaults that a host can override. A style test keeps any `--bp-fg`
  fill from taking its ink from `--bp-bg` again.

## 0.8.0 — 2026-11-13

- Add `shareLinks({ url, title, summary?, labels? })`: the ordered
  `{ id, label, href }[]` for X, LinkedIn, Bluesky, Hacker News, WhatsApp,
  Telegram and email, each built from the service's documented share or intent
  URL (cited in `src/share.ts`). Labels are verbs and can be replaced.
- Add `ShareRow` to `@bitbaum/bip-kit/react`: the app's cross-post action first
  (the one primary action), "Share…" where the browser has a share sheet,
  "Copy link", then the `shareLinks` services, in one line that scrolls sideways
  with 44px targets, inside a "Share this post" landmark. Styled by new
  `bp-share*` rules in `styles.css` using the existing `--bp-*` variables.

## 0.7.1 — 2026-11-13

- Every exported React component now states its return type (`ReactNode`, or
  `Promise<ReactNode>` for the async ones). Building the package from its Git
  release with a newer `@types/react` failed with TS2883 ("the inferred type
  cannot be named"), which blocked consumers installing it from Git.

## 0.7.0 — 2026-11-10

- Add cross-posting: `sharedArticle(entry, canonical)` turns a post into the
  JSON another fleet product imports (`{ article: { title, body, excerpt,
  canonical, author } }`, root-relative links made absolute against the
  canonical URL), and `crossPostUrl(composerUrl, articleUrl, project?)` builds
  the link that opens that product's composer filled in, optionally naming the
  project whose wall the post should also go on. OrangeCat's article composer
  reads this shape. The package stores no host; the app passes both URLs.

## 0.6.1 — 2026-10-26

- Add `RoadmapDocument` and `ChangelogDocument` to `bip-kit/react` for rendering
  locally authored `RoadmapDoc` and `ChangelogEntry` records with the same
  responsive semantic structure across products. The components keep product
  copy and date formatting caller-owned, accept localized category labels,
  expose token-based styles, preserve stable item IDs, and reject unsafe essay
  links. Roadmap rendering can defer its title to an existing page header.

## 0.6.0 — 2026-10-07

The roadmap and the changelog, read as one record.

- A `{#id}` token on a roadmap milestone (or goal) and on a changelog line
  links them. `DevelopmentPage` shows, under each milestone, the dated
  changelog entries that delivered it, and under each changelog line, the
  milestone it advanced — both as anchored links (`#step-<id>`,
  `#goal-<id>`, `#change-<date>`). Tokens are stripped from what is shown.
- The roadmap is drawn as a trail per goal: one mark per milestone, filled
  where done. Done marks keep `aria-label="Done"`.
- `linkDevelopment(profile)` exposes the model for custom pages (goals with
  `deliveredIn` and first/last dates, changes with `advances`, the journey
  shipped/now/next/later, `danglingRefs`, `unrecordedSteps`); `readRefs`,
  `phaseOf`, `changeAnchor` alongside. `RoadmapTrail`, `ChangeAdvances` and
  `linkedText` from `bip-kit/react`.
- Nothing upstream changes: the token rides inside the milestone titles and
  changelog lines the fleet map already carries.

## 0.5.2 — 2026-09-30

- `normalizeMarkdown` (and so `readCollection` and `parseFaq`) joins a wrapped
  list item's indented lines into the item, the way prettier and most
  changelogs wrap long bullets. Before, the rest of the sentence rendered as a
  paragraph of its own. Indented numbered items are flattened like `- ` ones.

## 0.5.1 — 2026-09-30

- `parseFrontmatter` (and so `readCollection`) reads a `[…]` list that wraps
  over several lines, the form prettier gives long tag lists, and keeps commas
  inside quoted items. Before, a wrapped list silently came back empty.

## 0.5.0 — 2026-09-30

The parts every product was still writing for itself.

- `bip-kit/node`: `readCollection(dir)` / `readEntry(dir, slug)` read a folder
  of markdown files as a list of entries, newest first. Accepts `title:` or a
  body `# h1`; `date:`, `publishedAt:` or a `YYYY-MM-DD-` file name; `summary:`,
  `excerpt:`, `description:` or the first paragraph; `draft: true` /
  `published: false`. A malformed date fails the build, naming the file.
  Replaces five per-product readers.
- `normalizeMarkdown`: the lenient step in front of the strict parser (bullets,
  nested items, body h1, single-quoted captions, CRLF). Replaces four copies.
- `parseFaq` + `<Faq>` (`bip-kit/react`): questions and answers from one
  markdown file, rendered as native `<details>` with linkable ids and
  schema.org `FAQPage` data. `faqJsonLd`, `blocksToText` exported. Styles in
  `styles.css` (`bp-faq-*`), tokens only.

## 0.4.0 — 2026-09-25

Roadmaps and changelogs people can answer.

- `createFeedbackHandler` — Web-standard `GET`/`POST` for votes ("needed" /
  "not needed"), comments and suggestions; a Next.js route re-exports it.
- `FeedbackStore` — the persistence contract a product implements over its own
  database; `memoryStore()` is the reference.
- Shared rules: `screenText` (length, links, floods), a honeypot, one stance
  per voter per item, `findSimilar` duplicate detection for suggestions (word
  stems, no model, any script), `wilson` ranking.
- `bip-kit/react`: `FeedbackProvider`, `StanceButtons`, `CommentThread`,
  `SuggestBox`; every word is a prop (`FeedbackLabels`). Styles in
  `styles.css`, tokens only.
- `RoadmapItem.id` and `ChangelogEntry.id` (optional): give them to a
  translated roadmap so every language shares one tally.

## 0.3.1 — 2026-09-23

- Fix `loadDevelopmentProfile` for Loki fleet-map roadmap milestones, preserving
  completion state and source links while continuing to accept legacy strings.
- Render checked milestones and provenance links in `DevelopmentPage`.
