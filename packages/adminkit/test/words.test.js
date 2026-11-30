import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCESS_ACTIONS,
  BACK_OFFICE_WORDS,
  BUILT_IN_SCREENS,
  HEALTH_CHECKS,
  LANGS,
  backOfficeLang,
  backOfficeWords,
  counted,
  fill,
  formatDay,
} from '@bitbaum/adminkit';

/** Every line of a catalogue as [path, text]. */
const lines = (tree, path = '') =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [[`${path}${key}`, value]] : lines(value, `${path}${key}.`),
  );
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('German and English have the same lines, each with the same placeholders', () => {
  assert.deepEqual([...LANGS], ['de', 'en']);
  const de = new Map(lines(BACK_OFFICE_WORDS.de));
  const en = new Map(lines(BACK_OFFICE_WORDS.en));
  assert.deepEqual([...de.keys()], [...en.keys()]);
  assert.ok(de.size > 100, `${de.size} lines`);
  for (const [path, text] of de) {
    assert.ok(text.trim(), `de ${path} says something`);
    assert.ok(en.get(path).trim(), `en ${path} says something`);
    assert.deepEqual(placeholders(text), placeholders(en.get(path)), path);
  }
});

test('the catalogue has a name and a sentence for each of the five screens, a row for each check, a line for each event', () => {
  for (const lang of LANGS) {
    const w = BACK_OFFICE_WORDS[lang];
    assert.deepEqual(Object.keys(w.screens), [...BUILT_IN_SCREENS]);
    assert.deepEqual(Object.keys(w.leads), [...BUILT_IN_SCREENS]);
    assert.deepEqual(Object.keys(w.health.rows), [...HEALTH_CHECKS]);
    assert.deepEqual(Object.keys(w.people.event), [...ACCESS_ACTIONS]);
  }
});

test('German is Swiss and informal; no line in either language uses a builder’s word', () => {
  const builder =
    /\b(deploy\w*|server|env|commit|route|endpoint|api|json|token|hash|id|uuid|database|datenbank|cron|log|logs|url|http\w*)\b/i;
  for (const lang of LANGS)
    for (const [path, text] of lines(BACK_OFFICE_WORDS[lang])) {
      assert.doesNotMatch(text, builder, `${lang} ${path}`);
      assert.doesNotMatch(text, /\//, `${lang} ${path}: no path`);
    }
  for (const [path, text] of lines(BACK_OFFICE_WORDS.de)) {
    assert.doesNotMatch(text, /ß/, `de ${path}`);
    assert.doesNotMatch(
      text,
      /\b(Sie|Ihr|Ihre|Ihnen|Ihrem|Ihren)\b/,
      `de ${path}: «du», not «Sie»`,
    );
  }
});

test('the product’s name is filled everywhere; no line keeps {product}', () => {
  for (const lang of LANGS) {
    const w = backOfficeWords(lang, 'Loki');
    assert.match(w.eyebrow, /Loki/);
    assert.match(w.join.title, /Loki/);
    for (const [path, text] of lines(w)) assert.doesNotMatch(text, /\{product\}/, path);
    for (const [path, text] of lines(w)) assert.doesNotMatch(text, /Heidi/, path);
  }
  assert.equal(backOfficeWords('de', 'Loki').eyebrow, 'Loki verwalten');
});

test('an override replaces one line and leaves the rest; a key that does not exist is ignored', () => {
  const w = backOfficeWords('en', 'Loki', {
    screens: { inbox: 'Feedback' },
    people: { roles: { staff: 'Staff: requests and health' } },
    join: { back: 'Back to {product}' },
    nope: { deeper: 'x' },
    inbox: 'not a group',
  });
  assert.equal(w.screens.inbox, 'Feedback');
  assert.equal(w.screens.people, 'Team');
  assert.equal(w.people.roles.staff, 'Staff: requests and health');
  assert.equal(w.people.roles.admin, BACK_OFFICE_WORDS.en.people.roles.admin);
  assert.equal(w.join.back, 'Back to Loki');
  assert.equal(w.inbox.none, BACK_OFFICE_WORDS.en.inbox.none);
  assert.equal('nope' in w, false);
  // The catalogue itself is not written to.
  assert.equal(BACK_OFFICE_WORDS.en.screens.inbox, 'Requests');
});

test('fill and counted', () => {
  assert.equal(fill('See all {n}', { n: 7 }), 'See all 7');
  assert.equal(fill('{actor} removed {target}.', { actor: 'A', target: 'B' }), 'A removed B.');
  assert.equal(fill('{unknown} stays', { n: 1 }), '{unknown} stays');
  assert.equal(fill('{toString}', {}), '{toString}');
  const bad = BACK_OFFICE_WORDS.de.health.bad;
  assert.equal(counted(bad, 1), '1 Sache funktioniert nicht.');
  assert.equal(counted(bad, 3), '3 Sachen funktionieren nicht.');
});

test('German and its varieties read German; everybody else English', () => {
  for (const locale of ['de', 'de-CH', 'gsw', 'gsw-CH', 'DE'])
    assert.equal(backOfficeLang(locale), 'de');
  for (const locale of ['en', 'fr', 'ru', 'den', '', null, undefined])
    assert.equal(backOfficeLang(locale), 'en');
});

test('a date is written for a reader, in the product’s time zone', () => {
  assert.equal(formatDay('2026-11-30T23:30:00Z', 'de'), '01.12.2026');
  assert.equal(formatDay('2026-11-30T23:30:00Z', 'en'), '1 Dec 2026');
  assert.equal(formatDay('2026-11-30T23:30:00Z', 'en', 'UTC'), '30 Nov 2026');
  assert.equal(formatDay('not a date', 'de'), '');
});
