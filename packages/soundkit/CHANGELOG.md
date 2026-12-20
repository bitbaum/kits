# Changelog

## 0.1.0 — 2026-12-20

- First version, extracted from the Tlonix site's player (`js/music.js` in the
  site's design source): the seed of the day, the weighted no-repeat draw and
  the hand-picked order, with the draws unchanged (a test replays the site's
  old arithmetic).
- New: the catalogue schema with declared vocabularies and `checkCatalogue`;
  `hostable`, which refuses NC, ND, unnamed licences and an unexplained public
  domain; filters through listkit facets (mood, genre, region, era,
  instrumental); `creditsText`; the listener's `hide` and `like`;
  `createPlayer`, a framework-free controller for one audio element.
