# Changelog

## Unreleased — compose an article from a pile

- **`composeArticle(pile, { read, complete }, opts)`**: notes, a pasted chat
  and links become one cohesive, titled article. Links are read by the host's
  reader (ai-kit `readPage` or a PDF-aware one) and cited `[S1]`…; citations
  to keys that are not sources are removed; one invalid answer is repaired;
  links that failed come back with their reason, links past the limit as
  `skippedUrls`. No provider or fetch here. Pieces: `splitPile`,
  `numberSources`, `composeMessages`, `parseComposeAnswer`, `sourcesSection`,
  `COMPOSE_LIMITS`. Prompted by OrangeCat on 15 Nov 2026, where a pasted chat
  with links was refused and, once accepted, its links would not have been
  read.

## 0.3.0 — charts in articles, suggestions the writer decides on

Additions; the one behaviour change is that writing help proposes instead of
rewriting.

- **Charts.** A ` ```chart ` block holds a small spec, JSON (what the Chart tool
  inserts) or CSV with `title:` / `kind:` / `unit:` / `source:` lines. Kinds:
  `bar` (columns in the order given), `ranking`, `line`, `area`; a line over
  labels that are not periods or numbers is drawn as columns. Core:
  `parseChartBlock` (problems in words), `splitChartBlocks`, `chartTable`,
  `chartTableMarkdown` and `chartsToTables` (the same numbers as a table, for
  RSS, share cards and any renderer that cannot draw), `chartBlock`,
  `numbersInText`, `chartValuesNotInText` (a proposed chart may only draw the
  writer's own numbers).
- **`@bitbaum/writingkit/react/chart`**: `ArticleChart` / `ArticleChartBlock`,
  drawn by `@bitbaum/chartkit` (new optional peer, `^0.8.0`) on the server or
  in the browser. Its own entry, so a product without chartkit keeps working.
- **Suggestions.** `Suggestion`, `applySuggestion` (refuses when the text it was
  made from has changed), `wordDiff`, `isRewrite`; React `SuggestionCard` —
  what changes (a rewrite of most of the text is shown whole, not struck
  through), "Use this" / "Keep mine" as two equal cells (Publish stays the one
  primary action), options as one list of equal rows.
- **Where media helps.** `proseParagraphs`, `suggestMedia` (a chart beside the
  paragraph with the most figures, else an illustration after the opening),
  `hasChartableNumbers`.
- `ArticleComposer`: `renderChart` draws chart blocks in Preview (without it
  the numbers show as a table; a broken block says what is wrong); "Write the
  article from this" now shows the article as a suggestion to use or keep
  yours, instead of replacing the text. New labels: `chartProblem`,
  `suggestionAccept`, `suggestionReject`, `suggestionStale`.

## 0.2.0 — the article composer

- `@bitbaum/writingkit/react`: `ArticleComposer` (title and text with microphone
  and writing help, Speak / Photo / Chart tools, preview, drafts that survive
  sign-in, one primary publish action) and `styles.css` on chatkit's tokens.
- Core: `assist` (prompts and checks for "write from a brief" and "improve"),
  `text-edit`, `drafts`; moved here from BiasLens so no product keeps a copy.
- Browser test at 390 / 320 (dark) / 1280px; unit and server-render tests.

## 0.1.0 — bootstrap source

- Revision-safe operation coordinator with captured identities/revisions,
  cancellation, disposal, synchronous application and explicit outcomes.
- Runtime regressions exercise overlapping operations, edited/reverted drafts,
  account switches, ignored aborts, late failures and reentrant cancellation.
- This records source capability; package publication and app adoption are pending.
