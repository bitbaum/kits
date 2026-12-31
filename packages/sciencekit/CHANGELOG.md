# Changelog

## 0.3.0 — 2026-12-31

- Added **IACR Cryptology ePrint Archive** (`eprint.iacr.org/rss/rss.xml`, CC0
  metadata, moderated by IACR) as a first-class source: `IACR_RSS_URL`,
  `parseIacrRss`, `iacrIdOf`, `PACE.iacr`, cross-source deduplication, and
  optional `"iacr"` inclusion in `newSince` / `createFrontierSearch`.
- Wired **`@bitbaum/searchkit`** into `filterFrontierPapers` so every Frontier
  search box gets typo tolerance, accent/umlaut folding, and Algolia-order field
  matching out of the box.

## 0.2.0 — 2026-12-31

- Extracted the Frontier research pipeline and UI (originally built in Tlonix)
  into `@bitbaum/sciencekit` so every product shares one verified Frontier
  implementation:
  - `@bitbaum/sciencekit/frontier` (also re-exported from root): `createFrontier`,
    `gatherFrontier`, `createFrontierSearch`, `frontierLive`, `toPaper`,
    `mergePapers`, `paperId`, `UNMODERATED_VENUES`, `createPaperReader`,
    `arxivHtmlUrl`, `paperPlainText`, and `filterFrontierPapers` (lifted facet
    counts, search, recency/review filters, sort).
  - `@bitbaum/sciencekit/react` and `@bitbaum/sciencekit/styles.css`: token-driven
    `<FrontierView />` component built on `@bitbaum/design-tokens` CSS variables
    with optional `renderAction` slot.
- Zero breaking changes to `0.1.0` exports; React remains an optional peer
  dependency.

## 0.1.0 — 2026-12-19

- First version, moved from Substrata (`lib/science-sources.ts`,
  `lib/science-grants.ts`, the fetch in `lib/science-store.ts` and the text
  rules in `lib/science.ts`): request builders and parsers for OpenAlex,
  arXiv, NSF, OpenAIRE and DOE awards via USAspending; `relevance`,
  `normalise`, `mentions`, `titleKey`, `snippet`; `collect`. Output on the
  recorded fixtures is identical to Substrata's before the move.
- New: `authors` on every item; `dedupe` across sources by arXiv id, DOI and
  title; `newSince(query, date)`; `arxivUrl`'s `since`/`until`;
  `openAlexUrl`'s `since`/`perPage`; a pacer shared by the process instead of
  a fixed sleep before every arXiv request; the contact is a parameter.
- Changed: OpenAlex `conference-paper` works are kept (they were dropped).
- Known: on 2026-12-19 `api.openaire.eu/graph/v1/projects` answered
  `405 No static resource`; `collect` names it in `failed` and keeps the other
  sources. The fixture for it follows the documented response shape.
