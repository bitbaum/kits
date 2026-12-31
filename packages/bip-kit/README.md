# @bitbaum/bip-kit — Building in Public

Release notes are tracked in [CHANGELOG.md](./CHANGELOG.md).

## Canonical development records

`loadDevelopmentProfile(mapUrl, slug)` reads the selected public profile from a
remote `{ projects: [...] }` map. `DevelopmentPage` from `@bitbaum/bip-kit/react` renders
its roadmap or changelog with the same responsive layout, source links and
failure states on every product. Import `@bitbaum/bip-kit/styles.css` and override its
CSS variables to match the host product. No product names or service hosts are
stored in this package.

```tsx
import { loadDevelopmentProfile } from "@bitbaum/bip-kit";
import { DevelopmentPage } from "@bitbaum/bip-kit/react";
import "@bitbaum/bip-kit/styles.css";

const profile = await loadDevelopmentProfile(publicMapUrl, projectSlug);
return <DevelopmentPage profile={profile} section="roadmap" profileHref={publicProfileUrl} />;
```

The producer is fetched with an eight-second timeout and no stored fallback.
Unavailable data says unavailable; an empty history says empty. Private fields
are excluded from the projection. Labels and navigation URLs are overridable
for localisation; operator-authored canonical record text is left unchanged.

### A private repository

The map reads `ROADMAP.md` and `CHANGELOG.md` from public repositories only. A
product whose repository is private reads the files it ships with:

```tsx
import { readDevelopment } from "bip-kit/node";

const profile = readDevelopment(process.cwd(), { slug: "acme", name: "Acme" });
return <DevelopmentPage profile={profile} section="roadmap" />;
```

In Next.js add both files to `outputFileTracingIncludes`. Changelog entries
need a date in their heading (`## 2026-12-23`); one without is not published.
What a bullet opens with in bold stays bold, and `###` groups keep their
heading.

### In the reader's language

The records stay in the words they were written in. Everything around them is
the product's to say:

```tsx
<DevelopmentPage
  profile={profile}
  section="changelog"
  labels={{ changelog: "Was neu ist", beta: "" }} // an empty word is not drawn
  linkLabels={{ advances: "Bringt voran", deliveredIn: "Gekommen am" }}
  statusLabels={{ "in progress": "in Arbeit" }}
  headingLabels={{ Added: "Neu", Fixed: "Behoben" }}
  formatDate={(date) => new Date(date).toLocaleDateString("de-CH", { dateStyle: "long" })}
/>
```

### Linking the roadmap and the changelog

Put the same `{#id}` on a roadmap milestone and on the changelog line that
delivered it:

```md
<!-- ROADMAP.md -->

### Events, end to end {#events}

- [x] Pay the crew from the event {#crew-pay}

<!-- CHANGELOG.md -->

## 2026-10-07

- Organizers pay each crew member in one click {#crew-pay}
```

`DevelopmentPage` then links both ways: each milestone shows the dated
changelog entries that delivered it (`/changelog#change-2026-10-07`), and each
changelog line names the milestone it advanced (`/roadmap#step-crew-pay`).
A goal's milestones are drawn as a trail, filled where done. Ids are lowercase
kebab-case starting with a letter, so `(#1240)` pull-request references are
left alone; a line may cite a goal's id too.

The token is the author's mark and no reader's, so it is data, never text.
`parseRoadmapMarkdown`, `parseChangelogMarkdown`, `readDevelopment` and
`developmentProfileFromMap` answer every title and line without it, and the id
beside it: `id` on a goal and on a milestone, `refs` on a changelog entry (one
list for each line of `done`) and on each item of its sections. A page that
prints `goal.title` or `entry.done` as it comes prints what a person wrote. A
token written as code (`` `{#id}` ``) is a sentence about the convention and
stays in the text.

Whoever hands records on to somebody else (a map other sites read, an API)
does the same with one call, so no reader downstream has to know about the
token:

```ts
import { refsAsData } from "@bitbaum/bip-kit";

const { roadmap, changelog } = refsAsData({ roadmap: project.roadmap, changelog: project.changelog });
// "Pay the crew {#crew-pay}"  →  { title: "Pay the crew", done: true, id: "crew-pay" }
// done: "One click {#crew-pay}\nA fix"  →  done: "One click\nA fix", refs: [["crew-pay"], []]
```

Every other field is passed on as it is, and records that already carry their
ids as data come back unchanged. A source that still sends the token inside
its strings (a map from before 0.20.0, a profile built by hand) is read as
before: `linkDevelopment` takes the token out of any string that has no id
beside it.

For a custom page, `linkDevelopment(profile)` returns the same model:
`goals` (steps, `deliveredIn`, first/last dates, percent, next step), `changes`
(lines with what each `advances`), the `journey` (shipped / now / next / later),
and two honesty checks — `danglingRefs` (ids the changelog cites that nothing
declares) and `unrecordedSteps` (milestones ticked done that no changelog line
cites). `RoadmapTrail` and `ChangeAdvances` from `@bitbaum/bip-kit/react` render the two
halves inside any layout.

### Locally authored typed records

When content lives in an app's typed `RoadmapDoc` / `ChangelogEntry` modules
rather than the fleet's remote public map, render the shared structure without
moving or flattening product-owned copy:

```tsx
import { RoadmapDocument, ChangelogDocument } from "@bitbaum/bip-kit/react";
import "@bitbaum/bip-kit/styles.css";

<RoadmapDocument doc={roadmap} lang="de" headingLevel={2} />
<ChangelogDocument
  entries={changes}
  lang="de"
  formatDate={(iso) => new Intl.DateTimeFormat("de-CH", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`))}
  tagLabels={{ feature: "Neu", improvement: "Verbessert", fix: "Behoben", platform: "Plattform", breaking: "Änderung" }}
/>
```

An entry may say where it stands: `status: "shipped"` (or `"in-progress"`,
`"planned"`, `"idea"`, or the app's own key) shows as a word beside the date,
`statusLabels` gives the words (`{ "works-today": "works today" }`), and an
entry's own `statusLabel` says more where it needs to ("works today, on
NixOS"). It is never a colour alone; the key is on the element as
`data-status` for the app's styles.

### A static page: render at build time, no React in the browser

`RoadmapDocument` and `ChangelogDocument` hold no state and no handlers, so a
static site (or any build step) renders them to a string once and serves
plain HTML. React runs on the build machine only:

```js
// tools/build-log.mjs — node tools/build-log.mjs > log/entries.html
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChangelogDocument } from "@bitbaum/bip-kit/react";
import { changes } from "./changes.mjs";

process.stdout.write(
  renderToStaticMarkup(
    createElement(ChangelogDocument, {
      entries: changes,
      lang: "en",
      statusLabels: { "works-today": "works today", planned: "planned" },
    }),
  ),
);
```

Put the string into the page (a placeholder the build replaces, or a page
template), link `@bitbaum/bip-kit/styles.css`, and the page needs no script.
`test/feed.test.js` checks that the output carries no script, no handler and
no hydration marker.

### A feed

```js
import { changelogFeed, atomFeed } from "@bitbaum/bip-kit";

// From the changelog you already have:
const xml = changelogFeed({
  id: "https://example.org/changelog",
  title: "Example: what changed",
  alternateUrl: "https://example.org/changelog",
  selfUrl: "https://example.org/changelog.xml",
  author: { name: "Example", uri: "https://example.org/" },
  entries: changes,
  entryUrl: (entry) => `https://example.org/changelog#${entry.id}`,
});

// Or any entries, with their bodies as HTML:
atomFeed({ id, title, author, entries: [{ id, url, title, updated: "2026-12-19", html }] });
```

Valid Atom 1.0, zero dependencies, escaped once in the writer. A day
(`2026-12-19`) is written as noon UTC, the same day in every time zone; the
feed's `updated` is its newest entry's. It refuses what a feed reader would
choke on: two entries with one `id`, a date that is not one, an entry with
neither a body nor a link, no author. Give every entry an `id` that never
changes (its anchor, not its position): it is how a reader knows it has seen
the entry. `changelogFeed` carries each entry's status and tag as
`<category>`s with their words. Serve the string with
`Content-Type: application/atom+xml`, or write it to a file at build time.

The Tlonix site's hand-written feed is the reference: `test/feed.test.js`
regenerates its `log.xml` byte for byte.

The roadmap can set `showHeader={false}` when the page already renders its
title and lede. `essayHref` resolves product-local paths, and `essayLink` lets
the host use its router while the renderer still rejects unsafe schemes. The
changelog retains an ISO `dateTime` when `formatDate` supplies localized text.
Both components use `bp-*` CSS variables and accept `className`, so a host can
map its semantic tokens without copying the markup.

**Blog · Roadmap · Changelog · Q&A** for product sites — one content contract, one reference renderer, instead of five blog stacks.

You want to build in public. What you don't want is a CMS, a markdown pipeline, three renderers, and a security review every time a product site needs a blog. bip-kit is the small, sharp core of that stack:

- **`@bitbaum/bip-kit`** — a zero-dependency parser that turns repo-authored markdown into **typed blocks** (plus the types for a roadmap and a user-facing changelog).
- **`@bitbaum/bip-kit/react`** — a reference renderer: RSC-first server components, tiny client islands, semantic `bp-*` classes, every color a CSS variable.
- **`@bitbaum/bip-kit/source`** — a text and the place its facts are kept: read a GitHub repository, a website or a register entry, and show what in a profile or page no longer matches ([Source](#source-a-text-stays-true-to-the-place-its-facts-are-kept)).
- **`@bitbaum/bip-kit/styles.css`** — a complete neutral theme (measured ~70ch line length, real vertical rhythm, dark mode, mobile-first, print-safe) that you retheme var-by-var.

Same vocabulary everywhere, your design tokens on top.

```bash
npm i @bitbaum/bip-kit
# optional, only if your content uses them:
npm i shiki    # syntax highlighting
npm i katex    # math
npm i mermaid  # diagrams (client-side)
```

Core parser: zero dependencies. Renderer: `react >= 18` as the only required peer; shiki/katex/mermaid are **optional** peers — everything degrades gracefully without them.

## Quick start (Next.js App Router)

```tsx
// app/blog/[slug]/page.tsx — a server component; ArticleBody is async (RSC)
import { readFileSync } from "node:fs";
import { parseFrontmatter, parseContentBlocks, extractToc, readingTime } from "@bitbaum/bip-kit";
import { ArticleBody, Toc, ReadingProgress } from "@bitbaum/bip-kit/react";
import "@bitbaum/bip-kit/styles.css";

export default async function Post({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const raw = readFileSync(`content/blog/${slug}.md`, "utf8");
  const { meta, body } = parseFrontmatter(raw);
  const blocks = parseContentBlocks(body);
  const toc = extractToc(blocks);
  const { minutes } = readingTime(blocks);

  return (
    <>
      <ReadingProgress />
      <h1>{meta.title}</h1>
      <p>{minutes} min read</p>
      <Toc items={toc} />
      <ArticleBody blocks={blocks} />
    </>
  );
}
```

Diagrams? Mermaid is client-side and heavyweight, so it lives on its **own subpath** — it never enters your bundle unless you ask:

```tsx
import { MermaidBlock } from "@bitbaum/bip-kit/react/mermaid"; // requires the mermaid peer

<ArticleBody blocks={blocks} components={{ mermaid: MermaidBlock }} />;
```

Without the override, mermaid blocks render their source in a styled `<pre>` — honest degradation, never a broken build.

`MermaidBlock` follows your theme however you switch it: an explicit `data-theme="light|dark"` on `<html>` wins, then a `light`/`dark` class (next-themes with `attribute="class"`, Tailwind's `.dark`), then the OS preference — and it re-renders live on any of them changing. Diagram colors resolve from your `--bp-*` tokens and are normalized to a form mermaid's color parser accepts, so tokens authored in `oklch()`/`lab()` (Tailwind v4 palettes) render correctly instead of blanking the diagram (fixed in 0.2.1). Labels are sized from `--bp-diagram-text` and measured in the article's own face; a diagram wider than the column shrinks only until its labels reach `--bp-diagram-min-text`, then scrolls sideways (and takes keyboard focus) instead of shrinking further (0.8.2).

## The block vocabulary

One syntax example per block. Everything the v0.1 parser understood still parses identically; v0.2 adds the rest of what long-form writing needs.

### Headings — `h2` / `h3` / `h4`

```md
## Section → { type: "h2", text, id: "section", spans }

### Subsection → h3

#### Detail → h4
```

Headings carry a slugified, de-duplicated `id` (`## Über uns` → `ueber-uns`) — anchors and TOC for free. Which slug you get is a [policy you choose](#slug-policy).

### Paragraphs & inline markup — `p`

```md
Body text with **bold**, _emphasis_, `code`, [links](https://example.com) and footnote refs[^1].
```

Every text-bearing block keeps its raw `text` AND carries `spans: Inline[]` — a parsed tree of `text | strong | em | code | link | footnoteRef` nodes. Consumers stop re-parsing `**bold**` themselves.

Emphasis follows **CommonMark's flanking-delimiter rules** (since v0.2.2), so what authors type is what every other markdown reader would show them:

| Markdown            | Result                    | Why                                                   |
| ------------------- | ------------------------- | ----------------------------------------------------- |
| `\*not emphasis\*`  | literal `*not emphasis*`  | backslash escapes the full ASCII punctuation set      |
| `` `a\*b` ``        | code `a\*b`               | code spans take no escapes — the backslash is content |
| `foo*bar*baz`       | `foo`·_bar_·`baz`         | `*` may open and close intraword                      |
| `snake_case_name`   | literal `snake_case_name` | `_` may **not** — identifiers survive untouched       |
| `***bold italic***` | em wrapping strong        | also `___x___`, `**_x_**`, `_**x**_`                  |

Anything that does not resolve — a dangling `**`, an unmatched `_` — stays literal text, exactly as before. There is still no raw HTML and no markdown dependency: this is a hand-rolled scanner over one line.

### Lists — `ul` / `ol`

```md
- unordered item

1. ordered item
```

Items come with parallel `itemSpans` for inline markup.

### Quotes — `blockquote`, `pullquote`

```md
> An ordinary quote.

> > A big centered pull quote for the one sentence that matters.
> > — Attribution
```

The trailing `— Name` line (on a multi-line pull quote) becomes `cite`.

### Callouts — `callout` (GitHub syntax, nestable)

```md
> [!TIP] Optional custom title
> Callout body — full blocks, callouts can nest.
```

Kinds: `[!NOTE]` `[!TIP]` `[!WARN]`/`[!WARNING]` `[!CAUTION]`/`[!DANGER]` → `note | tip | warn | danger`.

### Images — `image`, `figure`, `gallery`

```md
![alt](/img/a.png) → image (v0.1, unchanged)
![alt](/img/a.png "A caption") → figure (caption supports inline markup)
![one](/img/1.png)
![two](/img/2.png) → adjacent image lines merge into a gallery
```

A blank line between images keeps them separate.

### Code — `code`

````md
```ts src/example.ts
const x: number = 1;
```
````

The first word of the fence info is the language; the rest becomes a filename label. With the `shiki` peer, blocks are highlighted **server-side once** with both themes emitted as CSS variables (`--shiki-light`/`--shiki-dark`) — dark mode is pure CSS, zero client JS. Without shiki: clean mono fallback. Copy button included either way.

The filename label and the copy button share a toolbar row (`.bp-codeblock-toolbar`) **above** the code, in normal flow — since 0.2.7. Earlier versions overlaid the button on the `<pre>` and reserved a fixed band for it, which broke the moment a consumer's own CSS made buttons taller (a `min-height: 2.75rem` touch-target rule on coarse pointers, say). In flow, the button can be any height your stylesheet gives it and never covers code. On hover-capable pointers the button rests faded and reveals on hover/focus; on touch it is always visible.

**Deploying with `output: "standalone"`?** Because shiki is an _optional_ peer, bip-kit's zero-config load goes through an import that bundlers (and Next.js output file tracing) cannot see — a standalone deploy would silently ship without shiki and lose highlighting. Register the loader once, at module scope (e.g. in your root layout), so the literal specifier lives in _your_ code where the bundler and tracer can follow it:

```ts
import { setHighlighterLoader } from "@bitbaum/bip-kit/react";
setHighlighterLoader(() => import("shiki")); // one line; traceable; only if you use shiki
```

Or pass a loaded module per render: `<ArticleBody blocks={blocks} highlighter={shiki} />` (with `import * as shiki from "shiki"`). Consumers without shiki write neither line — nothing to resolve, builds stay green.

### Diagrams — `mermaid`

````md
```mermaid
graph TD; A-->B
```
````

First-class block since v0.2 (v0.1 parsed these as `code` with lang `mermaid` — update your switch if you special-cased that).

### Charts — `chart`

````md
```chart
kind: bar
title: Weekly signups
ylabel: signups
series Organic: Jan=12, Feb=30, Mar=41
series Paid: Jan=4, Feb=9
```
````

Or strict JSON: `{ "kind": "line", "series": [{ "name": "A", "points": [["W1", 10]] }] }`. Kinds: `bar | line | area`. The renderer draws an inline, theme-aware SVG — axis, gridlines, legend, categorical palette from CSS vars, no chart library. In a column under 480px (a container query, no JavaScript) it switches to a compact form whose text stays at reading size: HTML rows for bar charts, a 340-unit SVG for line and area charts. **A malformed spec throws at parse time** with the reason — committed content is the trust boundary, and a broken chart should fail the build like a broken import, never vanish silently.

**Charts people write on a site** (articles, posts) are drawn better by chartkit, through writingkit, which reads more (a source, a unit, highlights, ranked bars, races through time). Parse leniently, so one broken chart never takes a page down, and hand every chart to it:

```tsx
import { ArticleChartBlock } from "@bitbaum/writingkit/react/chart";
import "@bitbaum/chartkit/styles.css";

const blocks = parseContentBlocks(body, { charts: "lenient" });
<ArticleBody blocks={blocks} components={{ chart: ArticleChartBlock }} />;
```

Every chart block keeps its text as written (`block.source`); in lenient parsing a chart bip-kit cannot read has `spec: null` and a `problem`.

### Math — `math`

```md
$$e = mc^2$$

$$
\sum_{i=1}^n i = \frac{n(n+1)}{2}
$$
```

With the `katex` peer: server-rendered (import KaTeX's stylesheet in your app: `import "katex/dist/katex.min.css"`). Without it: the TeX source in a styled block with `data-math` — no crash.

### Footnotes — `footnote`

```md
A claim[^src] in running text.

[^src]:
    The definition, with **inline markup**.
    Continuation lines are indented.
```

Refs render as superscript links; definitions collect into a footnotes section at the end with backlinks.

### Stats — `stats`

````md
```stats
68 | essays shipped
99.9% | uptime
```
````

A row of value/label tiles.

### The rest

```md
--- → hr
| A | B | → table (GFM, separator row required)
|---|---|
https://youtu.be/VIDEO_ID → embed (lone URL on its own line, allowlisted)
```

Video embeds are **allowlisted, never arbitrary**: only YouTube/Vimeo URLs become `embed` blocks, rendered via `youtube-nocookie.com` / `player.vimeo.com`. Everything else stays a paragraph.

## Frontmatter

```md
---
title: My post
tags: [bitcoin, "build in public"]
authors:
  - Mao
  - George
---
```

**`parseFrontmatter` is a `key: value` scanner, not a YAML parser.** It is dependency-free on purpose and handles exactly three shapes: scalar `key: value`, `key: [a, b]` lists (also wrapped over several lines, the way prettier formats long ones, with commas allowed inside quoted items), and block `- item` lists. Every value comes back as a `string` or `string[]` — nothing else. The key ends at the first colon, so `title: Bitcoin: a peer-to-peer system` keeps its colon.

It will get real YAML wrong, quietly:

```md
draft: true → "true" ← the string, not a boolean
order: 3 → "3" ← the string, not a number
author: ← nesting is not supported
name: Mao
```

If your frontmatter needs booleans, numbers, dates, or nesting, use a real YAML parser — [`gray-matter`](https://www.npmjs.com/package/gray-matter) is what kivvi keeps in front of bip-kit for exactly this — and hand the `body` it returns to `parseContentBlocks`:

```ts
import matter from "gray-matter";
const { data: meta, content: body } = matter(raw);
const blocks = parseContentBlocks(body);
```

bip-kit will not grow a YAML parser; one already exists.

## A folder of posts — `@bitbaum/bip-kit/node`

Every product was writing the same fifty lines: list `content/blog/*.md`, read
the frontmatter, sort newest first, 404 a bad slug. `readCollection` is that
reader, and it accepts every shape those products used:

```ts
import { readCollection, readEntry } from "@bitbaum/bip-kit/node";

const posts = readCollection(join(process.cwd(), "content", "blog"));
const post = readEntry(join(process.cwd(), "content", "blog"), slug); // undefined → notFound()
// each: { slug, title, date, summary, tags, author, meta, body, blocks, toc, readingMinutes, file }
```

- Slug from the file name; a `2026-09-30-` prefix is the date and leaves the slug.
- `title:` or the body's first `# Heading`; `date:` or `publishedAt:` or the
  file name's date (YYYY-MM-DD, or the build fails naming the file);
  `summary:` / `excerpt:` / `description:` or the first paragraph.
- `draft: true` or `published: false` stays out unless `{ includeDrafts: true }`.
- `README.md` and `_*.md` are ignored; `readEntry` only looks up plain slugs.

It lives on its own subpath because it reads the filesystem; the main entry
stays isomorphic.

## Author-flavoured markdown — `normalizeMarkdown`

The parser is strict on purpose. `normalizeMarkdown` is the one lenient step
in front of it: `*`/`+` bullets become `-`, nested items flatten, a body `# h1`
becomes `##`, single-quoted image captions become double-quoted, CRLF becomes
LF, and code fences are left alone. `readCollection` and `parseFaq` apply it for
you; call it yourself before `parseContentBlocks` for markdown from elsewhere
(a database, a form).

## Questions and answers — `parseFaq` + `<Faq>`

```md
## Do I need an account?

No. Reading is open to anyone.

# Voting

## Who can vote?

Members. Safety decisions: people only, not AI agents.
```

```tsx
import { parseFaq } from "@bitbaum/bip-kit";
import { Faq } from "@bitbaum/bip-kit/react";

const sections = parseFaq(readFileSync("content/faq.md", "utf8"));
return <Faq sections={sections} />;
```

`# Heading` starts a section (optional), `## Question` starts a question, and
everything until the next heading is its answer, in the full block vocabulary.
`<Faq>` renders native `<details>` (no client JavaScript, keyboard- and
screen-reader-friendly, found by the browser's search), gives every question a
linkable id, and adds schema.org `FAQPage` data (`structuredData={false}` to
leave it out). `faqJsonLd(sections)` and `blocksToText(blocks)` are exported
for your own markup.

## Helpers

```ts
extractToc(blocks); // → { id, text, level }[]   (h2/h3/h4)
readingTime(blocks); // → { words, minutes }      (200 wpm, min 1)
parseInline(text); // → Inline[]                (the inline parser, standalone)
slugify("Über uns"); // → "ueber-uns"
```

## Slug policy

A slug policy is your site's **anchor contract**. `## Das Geschäftsmodell` becomes `<h2 id="…">`, and that id is the `#anchor` in every link anyone has ever shared to that section.

> [!WARNING]
> **Changing the policy on a published site renames every anchor.** Inbound links, bookmarks, and cross-post references to `#…` break silently — nothing 404s, readers just land at the top of the page. Choose a policy once, before you publish; treat a later change as a URL migration needing redirects.

Because of that, bip-kit's default never moves. Two policies ship:

| Policy                  | `Geschäftsmodell` → | `日本語` → | For                                                |
| ----------------------- | ------------------- | ---------- | -------------------------------------------------- |
| `slugify` **(default)** | `geschaeftsmodell`  | `section`  | ASCII anchors; German transliteration (ä→ae, ß→ss) |
| `unicodeSlugify`        | `geschäftsmodell`   | `日本語`   | Multilingual sites keeping non-Latin anchors       |

Non-Latin headings have no ASCII spelling, so under the default they strip to nothing and fall back to `section`, `section-2`, … That is the reason `unicodeSlugify` exists.

Pass a policy through the `slugify` option — **to both calls**, since an id and the TOC link pointing at it are the same anchor:

```ts
import { parseContentBlocks, extractToc, unicodeSlugify } from "@bitbaum/bip-kit";

const options = { slugify: unicodeSlugify };
const blocks = parseContentBlocks(body, options);
const toc = extractToc(blocks, options); // same policy, or the two drift apart
```

Any `SlugFn` (`(text: string) => string`) works, so you can compose rather than reimplement — de-duplication (`slug`, `slug-2`, …) and the `section` fallback for empty results are applied on top of whatever you return:

```ts
import { slugify, type SlugFn } from "@bitbaum/bip-kit";

const prefixed: SlugFn = (text) => `sec-${slugify(text)}`;
```

## The renderer — `@bitbaum/bip-kit/react`

Server components (RSC-first): `ArticleBody` (the one you usually need — an **async** server component that pre-awaits shiki/katex and emits a fully synchronous tree), plus `Figure`, `Gallery`, `Callout`, `PullQuote`, `Stats`, `Footnotes`, `CodeBlock`, `Chart`, `TableBlock`, `VideoEmbed`.

Client islands (each tiny, dependency-free): `Toc` (sticky scroll-spy; hides itself under 3 headings), `ReadingProgress` (top-of-page hairline), `Lightbox` (figure/gallery zoom, Escape to close), `CopyButton`. And `MermaidBlock` on `@bitbaum/bip-kit/react/mermaid` (theme colors resolved from your CSS vars at render time).

`ArticleBody` props: `blocks`, `components` (`{ mermaid }` override), `highlighter` (a loaded shiki module — see the code-block section), `lightbox` (default `true`), `className`.

## Theming contract

`@bitbaum/bip-kit/styles.css` is a complete neutral theme; every visual decision is a CSS custom property you may override — light, and dark via `@media (prefers-color-scheme)` plus an explicit `data-theme="dark" | "light"` attribute on `<html>` that always wins.

| Variable                                      | Role                                                                                                                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--bp-font-sans` / `--bp-font-mono`           | Type stacks                                                                                                                                                |
| `--bp-size`                                   | Base font size (17px mobile / 18px ≥720px)                                                                                                                 |
| `--bp-leading`                                | Body line-height (1.7)                                                                                                                                     |
| `--bp-measure`                                | Line length (70ch)                                                                                                                                         |
| `--bp-flow`                                   | Vertical rhythm unit (1.5rem)                                                                                                                              |
| `--bp-gutter`                                 | Least space between the text and the screen edge (`clamp(1rem, 4vw, 1.5rem)`); a centred host column that already pads itself by this much gets none added |
| `--bp-diagram-text` / `--bp-diagram-min-text` | Mermaid label size (0.875em of the body) and the smallest a wide diagram may shrink it to (`max(12px, 0.75em)`) before it scrolls sideways                 |
| `--bp-radius` / `--bp-radius-sm`              | Corner radii                                                                                                                                               |
| `--bp-bg` / `--bp-surface`                    | Page & raised-surface backgrounds                                                                                                                          |
| `--bp-fg` / `--bp-fg-muted` / `--bp-fg-faint` | Text hierarchy                                                                                                                                             |
| `--bp-border`                                 | Hairlines & frames                                                                                                                                         |
| `--bp-accent` / `--bp-accent-contrast`        | Links, active TOC, progress bar                                                                                                                            |
| `--bp-note` / `--bp-note-bg`                  | Note callout                                                                                                                                               |
| `--bp-tip` / `--bp-tip-bg`                    | Tip callout                                                                                                                                                |
| `--bp-warn` / `--bp-warn-bg`                  | Warning callout                                                                                                                                            |
| `--bp-danger` / `--bp-danger-bg`              | Danger callout                                                                                                                                             |
| `--bp-chart-1` … `--bp-chart-6`               | Categorical chart palette                                                                                                                                  |

Retheme by redefining vars on `:root` (and your dark scope) — zero rule overrides needed. Components emit **semantic classes only** (`bp-p`, `bp-h2`, `bp-callout bp-callout--warn`, `bp-figure`, …), so a from-scratch stylesheet is equally supported.

## Sharing — cross-post first, then everywhere else

A post can be spread in one row: the app's own place to post it first, then the
device share sheet, "Copy link", and X, LinkedIn, Bluesky, Hacker News,
WhatsApp, Telegram and email. The package stores no host or product name; the
app passes them in.

```ts
// app/blog/[slug]/article.json/route.ts — the post as importable JSON
export const GET = async (_: Request, { params }) =>
  Response.json(sharedArticle(await getPost((await params).slug), canonicalUrl));
```

```tsx
import { crossPostUrl } from "@bitbaum/bip-kit";
import { ShareRow } from "@bitbaum/bip-kit/react";

<ShareRow
  url={canonicalUrl}
  title={post.title}
  summary={post.summary}
  crossPost={{
    href: crossPostUrl("https://orangecat.ch/articles/new", `${canonicalUrl}/article.json`),
    label: "Post on OrangeCat",
  }}
/>;
```

The cross-post is the row's one primary action. Every choice is a tile of the
same shape — an icon over a short name, at least 44px — in a grid that keeps
them all in view (four to a row on a phone); "Share…" appears only where the
browser offers `navigator.share`. `text` is what X, Bluesky, WhatsApp and
Telegram put beside the link (default: `title`). `exclude={["hackernews"]}`
drops a service; `labels`, `linkLabels` (each tile's verb, its accessible name)
and `linkNames` (the name it shows) translate every word. Without React,
`shareLinks({ url, title, summary?, text? })` returns the same
`{ id, label, name, href }[]`;
each href is the service's documented share or intent URL (sources in
`src/share.ts`). Reddit is not in the list: it documents no share URL to cite.

On the product's own site, the cross-post can act in place instead of linking:
`crossPost={{ label: "Repost on OrangeCat", onClick: openRepost }}` renders a
button, and `newTab: false` keeps a link cross-post in the tab. For content that
is not public, `audience="restricted"` keeps only the cross-post and "Copy link"
and tells the reader who can open the link.

## Feedback — let people answer the roadmap and the changelog

> **In bitbaum products, a vote goes through Solon, not this module.** Voting
> on a roadmap or having a say in its direction is a right someone holds: an
> OrangeCat account and a seat in the product's organisation on
> [Solon](https://solon.orangecat.ch). General "this is broken" feedback on any
> page goes through the Loki feedback widget. This module collects anonymous
> input under a browser key. Use it only where anonymous input is what the
> product actually wants.

Readers can mark a roadmap item **needed** or **not needed**, comment on a
changelog entry, and suggest what is missing. As they type a suggestion, they
see similar ones already on the list and can back one of those instead. No
sign-in and no language model. bip-kit supplies the rules and the UI; your
product supplies storage.

```ts
// app/api/feedback/route.ts
import { createFeedbackHandler, roadmapItemId, changelogEntryId } from "@bitbaum/bip-kit";
import { ROADMAP, CHANGELOG } from "@/lib/config";
import { store } from "@/lib/feedback-store"; // your FeedbackStore over your DB

const ids = new Set([
  ...ROADMAP.buckets.flatMap((b) => b.items.map(roadmapItemId)),
  ...CHANGELOG.map(changelogEntryId),
]);

export const { GET, POST } = createFeedbackHandler({
  store,
  isTarget: (id) => ids.has(id),
  allow: (request, action) => myRateLimit(request, action), // e.g. limitkit
});
```

```tsx
// on the roadmap page (client components; wrap once, place anywhere)
import { FeedbackProvider, StanceButtons, CommentThread, SuggestBox } from "@bitbaum/bip-kit/react";

<FeedbackProvider endpoint="/api/feedback" targetIds={ids} labels={t.feedback}>
  {items.map((item) => (
    <li key={item.title}>
      {item.title}
      <StanceButtons targetId={roadmapItemId(item)} />
      <CommentThread targetId={roadmapItemId(item)} />
    </li>
  ))}
  <SuggestBox />
</FeedbackProvider>;
```

- **Give translated items an `id`.** Without one, each item is keyed by the
  slug of its title, so each language gets its own tally, and renaming an item
  resets its votes.
- **Voters** are a random key the browser keeps (`x-bip-voter`). That makes
  "one vote per person" true for honest readers; the `allow` hook (rate
  limiting per IP) is what stops someone who games it.
- **What gets refused** (`screenText`): empty or 1–2 characters, over 1000
  characters, more than one link, and floods. Criticism is not refused.
- **Store contract:** one stance per voter per target (a second replaces the
  first, `null` withdraws it) and one support per voter per suggestion. The
  tests in `test/feedback.test.js` run against `memoryStore()` and describe
  the behaviour your store must match.

## Claims: what the pages say is true, or planned and linked

A sentence about a product either works (something checks it) or is planned
(it links to its roadmap item). A product keeps one `claims.json`, and
`bip-claims check` in its `verify` fails when a page, the roadmap or the
repository says otherwise.

```json
{
  "pages": ["site/*.html", "content/**/*.md"],
  "facts": {
    "licence": { "value": "MIT", "counted": { "json": { "file": "package.json", "key": "license" } } },
    "worlds": { "value": 12, "counted": { "entries": { "dir": "distro/worlds" } }, "stated": ["(\\w+) painted Worlds"] }
  },
  "claims": [
    { "id": "backup", "state": "works", "say": "Back up to a drive", "proof": { "test": "test/backup.test.ts" } },
    { "id": "phone", "state": "planned", "say": "An app for the phone", "roadmap": "phone-app" }
  ],
  "numbers": [{ "say": "under 1% of one core", "where": "README, the desktop test, 60 s, two runs", "date": "2026-12-19" }]
}
```

```sh
bip-claims check            # exit 0 clean, 1 findings, 2 could not look
bip-claims check --live     # also asks every proof.url whether it answers
```

| Field | What it is |
| --- | --- |
| `pages` | the files to read, as globs from the repository's root. An entry that matches no file is a finding |
| `notPages` | files `pages` matches that are not read: a glob or a file name → its reason. One without a reason, or that leaves out no file, is a finding; the summary says how many were left out |
| `facts` | `value`, or `values` when several are right (two version numbers), then with a `reason`; `counted` (a JSON key, the entries of a folder, the matches or the first capture of a pattern in a file); `stated` (patterns whose first group is what a page says the value is; "twelve" and "12" are the same); `wrong` (patterns that mean a page says otherwise); `notIn` (pages on which this one fact is not looked for: glob → reason) |
| `claims` | `state` is `works`, `preview`, `planned` or `idea`. `works` needs a `proof` (`test`, `path`, or `url`) that exists; `test` and `path` may each be a list, and every file in it must be there. `planned` and `idea` need the `roadmap` id; whatever the state, a `roadmap` id that is given must be on the roadmap. `say`, when given, must still be on a page |
| `numbers` | a measured figure may stand on a page only when it is here, with `where` and `date`. It is found only as a whole figure: `= 500` is not in `= 5000`. With `maxAgeDays` a number older than that is a finding that says how old it is |
| `measured`, `measuredAlso`, `notMeasured` | the patterns for a measured figure. `measured` replaces the defaults (percentages, seconds, "3x faster"); `measuredAlso` adds a product's own beside them. `notMeasured`: the phrases they catch that are no measurement, each with its reason |
| `promiseWords`, `notPromises` | words that promise something not there yet (`"coming soon"`), as patterns, or as language → patterns. Each one a page says must stand in the `say` of a planned or idea claim, or on a label that links to a roadmap item. `notPromises`: phrases they catch that promise nothing, each with its reason. Without `promiseWords` nothing is looked for |
| `roadmap` | only for a product whose roadmap is not a `ROADMAP.md`: id → `{ state, text }`. Otherwise the `{#id}` items of `ROADMAP.md` are read (`roadmapFile` to name another file). A `state` that is one of the four words, or a label kind (`today`), is exact: a label that points at the item must wear it |
| `roadmapPage` | the HTML page the roadmap is drawn on: `file`, and `ids` (a pattern for the whole id of an item, `rm-[a-z0-9-]+`). Every roadmap item must have an element with its id there, and every such id must be in the roadmap. With `title` (tried on what follows the item's opening tag; group 1 is the title) an item that has `text` must read it word for word; with `line` (matches every line of the roadmap from its opening tag) a line without an id is a finding |
| `labels` | where the status labels are in the pages. Default: what `<StatusLabel>` draws. A site with its own markup gives `tag` (group 1: the kind), `kinds` (kind → state), `link` (group 1: the roadmap id), `exception`, and `claim` (group 1: the id of the claim the label is for) |
| `exceptions` | a planned label that links nowhere on purpose, by key, with its reason. One that no page uses is a finding |

```tsx
<StatusLabel state="planned" roadmap="phone-app" />   // a link to /roadmap#step-phone-app
<StatusLabel state="works" />
<StatusLabel state="preview" claim="sync" />          // held to the state of the claim "sync"
```

A label wears the exact state of what it points at, not only "shipped" or
"not shipped": the state of the claims that name its roadmap item, or else
the item's own `state`, or the state of the claim it names (`claim`). A
"preview" label on a planned item is a finding. A `ROADMAP.md` only says
shipped or not, so there the exact state comes from the claims.

What 0.17.0 added, in one list (a 0.16.0 list is read as before):

```json
{
  "pages": ["site/*.html"],
  "notPages": { "site/log.html": "Dated history: what was true on the day of each entry." },
  "facts": {
    "version": {
      "values": ["0.1", "0.3.0-preview"],
      "reason": "The module and the image are versioned apart; a page may name either.",
      "stated": ["\\b[Vv]ersion (\\d[\\w.-]*\\w)"],
      "notIn": { "site/library.html": "It names other people's works and their versions." }
    }
  },
  "roadmap": { "rm-sync": { "state": "preview", "text": "Sync between two devices" } },
  "roadmapPage": {
    "file": "site/mission.html",
    "ids": "rm-[a-z0-9-]+",
    "title": "^<span>([\\s\\S]*?)</span>",
    "line": "<li\\b[^>]*><span>"
  }
}
```

What 0.18.0 added, all of it only when the list asks:

```json
{
  "claims": [
    { "id": "plays", "state": "works", "proof": { "test": ["test/a.test.ts", "test/b.test.ts"], "path": ["src/player.ts"] } },
    { "id": "phone", "state": "planned", "say": "An app for the phone is coming soon.", "roadmap": "phone-app" }
  ],
  "measuredAlso": ["\\bTESTS_READ = \\d+"],
  "numbers": [{ "say": "TESTS_READ = 4500", "where": "A full run, read by hand", "date": "2026-12-23", "maxAgeDays": 60 }],
  "promiseWords": { "en": ["coming soon"], "de": ["kommt bald"] },
  "notPromises": { "Coming Soon (the record)": "The name of a record; nothing of ours is promised." }
}
```

It finds: a planned claim or label with no roadmap item; a claim that names a
roadmap item that is not there; the list and the roadmap disagreeing on
whether something shipped; a label that wears another state than its claim or
roadmap item has; a working claim whose proof is gone; a sentence the list
has and no page says; a fact a page states differently or a program counts
differently; a measured figure not in the list, or one that is too old; a
promise word outside a planned claim's sentence; a roadmap page with an item
more or less than the roadmap, or one that reads differently; an entry of
`pages` that matches no file. It cannot find a new false sentence that nobody
put in the list: that takes a person reading the pages.

A finding about the list itself (a claim, a fact, a number, a pattern) names
the list's file, and the line of the entry when it is found there:
`lib/config/claims.json:212  the number "…" was measured on 2026-10-01, 88 days ago; …`.

Not yet, so the next product to adopt the check knows before it looks:

- **A sentence tied to a place and a language.** `say` is found on any page
  that is read; the check does not know that a sentence belongs at one key of
  one dictionary, or that its German must be there too.
- **`wrong` for part of a file.** A fact's patterns are tried on whole pages
  (`notIn` leaves a whole page out); one section of a file cannot be named.
- **A ready label pattern for JSX.** The default reads what `<StatusLabel>`
  draws in HTML. A product that checks its `.tsx` sources writes its own
  `labels.tag` for `<StatusLabel state="planned" roadmap="…">`.
- **A roadmap that is not in the two forms read.** A `ROADMAP.md` without
  `{#id}` marks, or a roadmap drawn from a TypeScript file, cannot be held to
  the list's `roadmap`; `roadmapPage` reads HTML with ids only.

From code: `checkClaims({ register, roadmap, pages, exists, counted,
registerFile, registerText, today })` and `runClaimsCheck({ root, claims,
live, today })` (`@bitbaum/bip-kit/node`).

## Source: a text stays true to the place its facts are kept

An app has a text (a profile, a product page) and a source: a public GitHub
repository, a website, or an entry of a register that also answers as data (a
Loki project). The source moves on and the text does not.
`@bitbaum/bip-kit/source` reads the source as the facts, keeps a fingerprint
of what it read, and says what in the text no longer matches, field by field,
old beside new. A person decides. Nothing here writes a text by itself, and
nothing here saves one.

Three calls: `read`, `changed`, `propose`.

```ts
import { propose } from "@bitbaum/bip-kit/source";
import { changed, read } from "@bitbaum/bip-kit/source/server";
import { complete } from "@bitbaum/ai-kit";
import { readPage } from "@bitbaum/ai-kit/web";

// 1. Read the source, and the website beside it when there is one.
const now = await read(profile.sourceUrl, {
  also: profile.websiteUrl,
  readers: {
    // A website's address was typed by a person: it is fetched only by the
    // reader handed in here. ai-kit's refuses private addresses, at every redirect.
    page: async (url) => {
      const page = await readPage(url);
      return page.ok ? { ok: true, text: page.text } : { ok: false, error: page.failure.reason };
    },
  },
});
if (!now.ok) return tell(now.message); // a sentence for a person

// 2. The same as when the owner last said the text matches? No model is asked.
if (!changed(profile.confirmedFingerprint, now.facts)) return "unchanged";

// 3. What no longer matches. The model call is the app's own.
const result = await propose({
  facts: now.facts,
  fields: [
    {
      name: "description",
      label: "Description",
      about: "What it is, and for whom.",
      maxLength: 2000,
      current: profile.description,
    },
  ],
  ask: ({ system, user }) =>
    complete({
      maxTokens: 2000,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }).then(
      (answer) => answer.text,
      () => null,
    ),
});
if (!result.ok) return tell("No model could compare them just now.");

for (const change of result.changes) {
  change.current; //  what the text says
  change.proposed; // what it would say
  change.from; //     where in the source it comes from: "the repository's README"
  change.quote; //    the words of that part that show it, or null
  change.drops; //    sentences of the current text the proposal no longer says
}
// When the owner has chosen: save their choices, and keep now.fingerprint.
```

- **`read(source, { also, readers, listings })`** takes an address as it was
  typed (or what `parseSource` made of it) and answers `facts`, their
  `fingerprint` (SHA-256 of the text, the same however it is spaced), and
  which places were `read` and which did `notRead`. A repository is read
  through GitHub's API, only when GitHub says it is public: what it says of
  itself, and its README as a reader sees it (no comments, no pictures).
  `githubReader({ token, userAgent, fetch })` is the default and asks
  api.github.com and nowhere else. A website needs `readers.page`, and a
  register entry needs `readers.listing` and its `listings`; without them
  those are not read, and the answer says so. A source that does not answer
  is `{ ok: false, message }`, never an exception and never an empty source.
- **`changed(fingerprint, facts)`** is true when the facts say something else
  than when the fingerprint was taken, and when there is no fingerprint yet.
  `sourceState(record, url)` tells `unconfirmed`, `confirmed` and `changed`
  for a page that remembers what was read and what was confirmed.
- **`propose({ fields, facts, ask })`** asks the model once and holds its
  answer to these rules in code, whatever the model was told:
  - a text that brings nothing from the source (it only removes, or only
    rewords) is not offered;
  - a text that loses more than two of the current text's words for each word
    it brings is left out, and named in `leftOut`: a thin source must not
    replace a fuller text;
  - a text that holds a number, a web address, an e-mail address or a
    program-style name (`like_this`) found neither in the source nor in the
    current text is left out, and so is one over `maxLength`;
  - each offered text says where it comes from (`from`, worked out by code)
    and which sentences of the current text it drops (`drops`); the model's
    quotation is shown only when the source contains it;
  - nothing a model writes about its own work travels: there is no "reason"
    field to show.

  `{ ok: false, reason }` tells `no-answer` (no model answered) from
  `not-an-answer` (one did, and it was no proposal). Neither reads as
  "nothing needs changing", which is `{ ok: true, changes: [] }`.

The source and the current texts reach the model as JSON strings, 8,000
characters of source in all, so a README cannot end its own quotation and
give orders. Facts written in words are not checked by code: that is what the
owner's look is for.

`@bitbaum/bip-kit/source` runs in a browser too (types, `parseSource`,
`sourceLabel`, `sourceAddress`, `sourceState`, `propose` and the parts it is
made of: `proposalPrompt`, `readProposal`, `weigh`). Reading and the
fingerprint need Node and are `@bitbaum/bip-kit/source/server`. No model
provider is chosen here and no model call is made: `ask` is the app's, with
`@bitbaum/ai-kit`. Written for OrangeCat's project pages ("Update from
source") and moved here with its tests.

## Security model

Typed blocks are the security model:

- **No raw HTML, ever.** Markdown becomes a discriminated union; the renderer emits React elements from typed data. There is no HTML passthrough for content to hide in — which makes the renderer safe for **database/user-submitted content** too, not just committed files.
- **Link hrefs are guarded at render.** `javascript:` and every unknown scheme degrade to plain text (`safeHref` allows http/https/mailto/tel/relative/#).
- **Embeds are allowlisted.** Only YouTube/Vimeo, always via the privacy player. A markdown file can never inject an arbitrary iframe.
- The only `dangerouslySetInnerHTML` sinks are shiki/KaTeX **output generated from escaped source** — never author-supplied markup.
- Parse errors in chart/stats fences **throw** instead of guessing.
- **`/source` fetches no address a person typed.** By itself it asks api.github.com only; a website is read by the reader the app hands in, which has to refuse private addresses. What was read reaches a model as quoted data, and a proposal with a number or an address the source does not show is dropped by code.

## Types you'll actually use

- `ContentBlock` — the discriminated union your renderer switches on
- `Inline` — the inline span union (`text | strong | em | code | link | footnoteRef`)
- `ChartSpec` / `ChartSeries` — the tiny declarative chart contract
- `TocEntry`, `ReadingTimeResult`
- `BlogPostMeta` — minimal post frontmatter (slug, title, summary, tags, …)
- `RoadmapDoc` / `RoadmapBucket` / `RoadmapItem` — a renderable roadmap
- `ChangelogEntry` / `ChangelogTag` — user-facing changelog entries (with an optional `status` word)
- `AtomFeed` / `AtomEntry` / `ChangelogFeedOptions` — for `atomFeed` and `changelogFeed`
- `ReleaseEntry` — desktop/installer release notes
- `SourceRef`, `SourceReading`, `ProfileText`, `ProposedText`, `Proposed` (`@bitbaum/bip-kit/source`) — a source, what was read of it, a text that may be corrected, one proposed change, and what `propose` answers
- `Facts`, `ReadOptions` (`@bitbaum/bip-kit/source/server`) — what `read` takes and answers

## Starter routes

[`templates/next-app`](./templates/next-app) has copy-paste Next.js route stubs for `/blog`, `/roadmap`, and `/changelog`. They're intentionally thin — copy them into your app and style with your own tokens.

## Company vs users

This kit is for **product/company** building-in-public. User-generated blogs belong on a social layer — don't bolt a UGC CMS onto every product domain.

## Used in production

Extracted from, and dogfooded by, [Loki](https://loki.com) (its Thoughts/blog, roadmap, and changelog) and AOZ Wohnen before it was ever a package.

## License

MIT

---

Part of **[bitbaum](https://bitbaum.orangecat.ch)** — AI-native products on open
infrastructure, built in Zürich. Every package here lists the apps that use it:
**[which apps use bip-kit](https://bitbaum.orangecat.ch/packages/#bip-kit)**.
