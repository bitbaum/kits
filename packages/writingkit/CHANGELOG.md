# Changelog

## 0.4.1 — 2026-11-21

- Published from GitLab to complete its trusted publishing (no npm login needed for releases from now on). No code change.

## 0.4.0 — AI-first writing: compose an article from a pile

- **`PileComposer`** (react): throw everything in (typed or spoken thoughts,
  a pasted chat, links, documents, pictures) and press one button, "Write the
  article". The result opens in `ArticleComposer` for changes. Checked in the
  browser at 390 and 320 px: microphone, 44 px controls, no sideways scroll,
  one primary action, and a failed compose keeps the material.
- **`composeArticle(items | string, { read, complete, describe?, illustrate? })`**:
  links and documents become cited sources `[S#]`, and citations to unknown
  keys are removed. Speech is cleaned up with the voice kept. The writer's
  pictures are described and placed as captioned figures, and none are lost.
  `[[FIND: …]]` spots are filled by the app's picture finder or returned. A
  chart is kept only if it draws numbers that are in the material. One bad
  answer is repaired, and every failure says what to do. No provider or fetch
  here.
- A picture that cannot be stored shows the app's own reason (the `Error`
  thrown by `uploadImage`), else `labels.uploadFailed`; it no longer reads as
  an unreadable document.
- Prompted by OrangeCat on 15 Nov 2026, where a pasted chat with links was
  refused and, once accepted, its links would not have been read.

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
