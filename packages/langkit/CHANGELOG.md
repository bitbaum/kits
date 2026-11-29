# Changelog

## 0.1.0 — 2026-11-29

- First version. The language list with fallbacks and regional variants
  (`defineLanguages`, `LANGUAGES`); choosing a page's language
  (`pickLocale`: the reader's choice, the browser, the content, the default);
  typed ICU messages on use-intl that work in server components
  (`createMessages`); Swiss German as a transform (`swissGerman`); the
  `langkit check` command and `checkMessages`; `toIcu` for moving hand-written
  copy tables; `LanguageSwitcher` for sitekit's header.
- `docs/survey-2026-11-29.md`: how each app in the fleet is multilingual today.
  `docs/decision.md`: why ICU MessageFormat on next-intl's engine.
- `test/biaslens-proof.test.js`: BiasLens's rewrite studio copy, all 107
  entries in four languages, says the same through langkit.
