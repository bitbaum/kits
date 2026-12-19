# Changelog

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
