# @bitbaum/sciencekit

What is new in science on a topic, from the open databases, read the same way
everywhere.

Substrata tracks research on supply-chain bottlenecks; the Tlonix library asks
every week which new papers belong on its shelves. Both need the same things:
the right request to each database, a parser that keeps the source's numbers,
a judgement of whether a result is really about the topic, one entry per work
across sources, and a fetch that does not get the fleet blocked. This package
is that, extracted from Substrata's science pipeline (December 2026) with its
output unchanged.

No database, no runtime dependencies; React (`>=18`) is optional for `<FrontierView />`.

```ts
import { newSince, snippet } from "@bitbaum/sciencekit";

const week = new Date(Date.now() - 7 * 86_400_000);
const { items, failed } = await newSince(
  { phrases: ["recursive self-improvement", "self-improving agent"], context: ["agent"] },
  week,
  { contact: "https://example.org/contact", name: "My reading list" },
);
for (const p of items) console.log(p.publishedOn, p.title, p.authors[0], p.url, snippet(p.abstract, 160));
// failed: ["arxiv (export.arxiv.org 503)"] when a source is down; the others still count.
```

## What it decides

| Decision | Why |
| --- | --- |
| **A contact is required.** `contact` is an email address or a URL; it goes in the User-Agent, and an address also in OpenAlex's `mailto`. | A database that is hammered writes to the contact before it blocks the address range. No address is built in: each app sends its own, and a public repository can send a URL. |
| **Each source at its own pace, per process.** arXiv 3.1 s between requests (it asks for 3), OpenAlex 100 ms (its polite pool allows 10 a second), the grant APIs unpaced. `sharedPacer` is one queue per source for the whole process. | Two callers in one server (a cron run and a reader pressing "update") would each take arXiv's whole allowance. The first request is not delayed: Substrata used to sleep 3.1 s before every arXiv call, whether or not one had just been made. |
| **Every number as the source reported it,** on the day it was fetched: citations, amounts, institution names, dates. Missing is `null`, never `0`. | A number on a page must be the source's, so it can be checked against the source. |
| **Relevance is judged again** (`relevance`): 3 per phrase in the title, 1 per phrase in the abstract, 1 per context word in the title, 0 if an excluded word appears; keep `MIN_RELEVANCE` (2) or more. Plurals count. | The databases match a phrase anywhere in an abstract: that is how an astrophysics preprint about "extreme ultraviolet" emission landed under lithography. |
| **One work, one entry** (`dedupe`): items sharing an arXiv id (from the id, a `10.48550/arXiv.` DOI or an arxiv.org link), a DOI (any case) or a title key (first 14 normalised words) are merged; the first copy stays and fills its gaps, with the highest citation count reported. | The same paper arrives as the arXiv preprint, OpenAlex's record of that preprint and the journal version, each naming the others differently. |
| **A failing source is named, not fatal.** `collect` and `newSince` return `{ items, failed }`. One retry after 2 s; 15 s per request; `remainingMs` stops new requests near the caller's deadline. | The grant APIs drop a request now and then under no load. A page with four sources and a note beats an error page. |
| **OpenAlex conference papers are papers.** `conference-paper` (ICLR, NeurIPS: ~950,000 works in 2026) is kept beside articles, preprints, reviews, chapters, dissertations and reports; datasets, errata and peer reviews are not. | Substrata's list before the move lacked the type, and dropped every conference paper. |

## The sources

| Source | Builder | Parser | Notes |
| --- | --- | --- | --- |
| [OpenAlex](https://docs.openalex.org) | `openAlexUrl(q, now, "recent" \| "cited", { contact, apiKey?, since?, perPage? })` | `parseOpenAlex` | Newest over two years (40) or most cited over five (15) unless `since`/`perPage` say otherwise. Abstracts rebuilt from the inverted index. |
| [arXiv](https://info.arxiv.org/help/api) | `arxivUrl(q, { maxResults?, since?, until? })` | `parseArxiv` | Title or abstract, newest submissions first; `since` adds `submittedDate`. Ids without version. |
| [IACR ePrint](https://eprint.iacr.org/) | `IACR_RSS_URL` | `parseIacrRss` | CC0 cryptology preprints moderated by IACR; opt-in via `sources: ["openalex", "arxiv", "iacr"]` in `newSince` / `createFrontierSearch`. |
| [NSF awards](https://resources.research.gov/common/webapi/awardapisearch-v1.htm) | `nsfUrl(phrase, now)` | `parseNsf` | One phrase per call: NSF drops every hit when quoted phrases are OR-ed. Three years. |
| [OpenAIRE](https://graph.openaire.eu/docs/apis/graph-api/) | `openAireUrl(phrase, now)` | `parseOpenAire` | EU CORDIS and national funders; NSF's copies skipped. On 2026-12-19 the endpoint answered 405 (see CHANGELOG). |
| [USAspending](https://api.usaspending.gov) (US DOE) | `usaSpendingBody(q, now)` to `USASPENDING_URL` | `parseUsaSpending` | DOE grants and cooperative agreements; ARPA-E marked by its award prefix. |

`collect(q, options)` runs all five for one query (OpenAlex both ways, NSF and
OpenAIRE once per phrase, DOE, then arXiv last); `newSince(q, date, options)`
asks arXiv and OpenAlex for what was published on or after `date`, judged,
merged and sorted (`order: "cited"` asks OpenAlex alone, most cited first).

## What it leaves to the app

Which topics to search and what counts as context; where results are stored;
what a result means for the app (Substrata's pipeline stage is Substrata's);
labels and layout. `ScienceItem.authors` is new in this package: Substrata's
table has no column for it and ignores it.

## Frontier (`@bitbaum/sciencekit/frontier` & `@bitbaum/sciencekit/react`)

Extracted from Tlonix's Frontier pipeline so any product can publish a live,
self-refreshing research frontier on its own topics:

```ts
import { createFrontier, createFrontierSearch, frontierLive } from "@bitbaum/sciencekit/frontier";

export const frontier = createFrontier({
  topics,
  live: frontierLive(process.env, "MYAPP_FRONTIER"),
  seed: () => seedSnapshot,
  search: createFrontierSearch({
    contact: "https://example.org/contact",
    name: "MyApp frontier",
  }),
});
```

Render it in any Next.js / React app with `@bitbaum/sciencekit/react` and
`@bitbaum/sciencekit/styles.css` (built on `@bitbaum/design-tokens`):

```tsx
import { FrontierView } from "@bitbaum/sciencekit/react";
import "@bitbaum/sciencekit/styles.css";

<FrontierView frontier={frontier.current()} topics={topics} />;
```

- **Moderated venues only:** `UNMODERATED_VENUES` filters out unmoderated dumps
  while keeping arXiv and edited journals/conferences.
- **Non-blocking refresh:** `current()` serves immediately from memory/seed and
  refreshes in the background every 6 hours (`REFRESH_MS`); failed topics keep
  their previous in-window papers.
- **Safe paper text reader:** `createPaperReader()` extracts plain text (with
  LaTeX math `alttext` preserved and bibliography stripped) strictly from
  validated `arxiv:<id>` URLs.

## Tests

`test/fixtures` holds responses recorded from the real APIs on 2026-12-19,
trimmed to a few results. `test/fixtures/substrata-before.json` is what
Substrata's own parsers returned for them before the move; the package must
return exactly that, plus `authors`. No test touches the network.
