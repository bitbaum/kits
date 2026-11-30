# Changelog

## 0.2.0 — 2026-11-30

The first version on npm; 0.1.0 was merged private and never published.

- `rememberLocale`: the route that remembers a reader's choice in an app with
  no language in its URL — a relative 303, a checked `next`, `Secure` over
  HTTPS. With `switchLocaleHref`, `localeCookie` and `isSafeNextPath`.
- `alternateLanguages`: hreflang alternates for Next's metadata.
- `langkit check --code <dirs>`: messages no code appears to ask for, as a
  report, or a failure with `--fail-unused`. `findUnused` and `literalsOf`
  from `@bitbaum/langkit/check`.
- The switcher no longer widens a phone page: with nineteen languages a 390px
  page scrolled sideways to 1081px, because sitekit's actions slot does not
  shrink. Holding a switcher it now may, and the languages scroll inside.
  Checked in a real browser (`test/switcher-browser.test.js`).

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
