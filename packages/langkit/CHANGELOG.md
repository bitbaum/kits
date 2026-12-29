# Changelog

## 0.5.0 — 2026-12-29

- Add a browser audit for visible text and control labels. Report foreign-language markup, likely unmarked English, unexpected Latin-only Russian copy, and paragraphs copied from another locale of the same route. Deliberately bilingual blocks need a registered reason.

## 0.4.0 — 2026-12-25

- **Portuguese**: `pt` and `pt-BR`. Klangy speaks Brazilian Portuguese and
  langkit could not name it. A reader who asks for `pt` or `pt-PT` gets
  `pt-BR` when that is the only form an app has.

## 0.3.0 — 2026-12-19

For a static site, first the Tlonix site (`bitbaum/tlonix` `site/`), which
did all three of these by hand because langkit could not.

- **`langkit check` reads numbered placeholders** (`<0>…</0>`, `<1/>`), the
  markup of messages extracted from HTML and of react-i18next's `<Trans>`.
  Before, ICU rejected them: 1,587 of the Tlonix site's 3,098 German messages
  (51%) were syntax findings, and a self-closing `<1/>` was read as text, so
  a translation could drop one unseen. Now a dropped, added, repeated or
  moved placeholder, or a self-closing one opened, is a new finding,
  `markup`; `strictOrder` / `--strict-order` also makes a changed order one.
  The site's tables pass with no finding (48 of its messages in three
  languages are the fixture, `test/fixtures/tlonix/`).
- **Test languages: `en-XA` and `ar-XB`.** `pseudoLocalize(message | table,
  locale)`, `langkit pseudo <dir> --out <dir>`, and `PSEUDO_LANGUAGES`: list
  `en-XA` or `ar-XB` in `defineLanguages` and it is a language made from the
  default one, with no file (like `de-CH`). Arguments, plurals, `#`, quoting
  and tags are left as they were. The letters and the 40% are the Tlonix
  site's (`build.py --pseudo`), so its layout check sees the same pages.
- **`@bitbaum/langkit/format`**: one ICU message formatted with `Intl` and
  nothing else, for a page with no framework (`format`, `createFormatter`,
  `parseMessage`; `dist/format.global.js` for a `<script>` tag). It formats
  what use-intl formats the same way (one table runs through both in
  `test/format.test.js`), plus numbered placeholders.
- `LanguageInfo.formatTag` (optional): the tag `Intl` formats a language with
  when it is not its code; an app's `formatTags` still wins.

For the apps already on langkit (biaslens, heidi, petvity, solon, the app
template and loki's site template): nothing to change, and nothing they see
changes. Their messages have no numbered placeholders, so `check` reports
what it reported; `LANGUAGES` and `LanguageCode` are unchanged (the test
languages are a separate list); `createMessages` and the switcher are
untouched. The one type that grew is `ProblemKind`, by `"markup"`: code that
maps every kind to a label adds one.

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
