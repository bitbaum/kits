import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defineBackOffice, mayOpen } from '../../dist/index.js';
import {
  NUMBERS_WORDS,
  dayOf,
  numbersScreen,
  plusDays,
  usageReport,
} from '../../dist/numbers/index.js';
import { Numbers } from '../../dist/numbers/react/index.js';

const now = new Date('2026-12-23T12:00:00Z');
const on = (back) => new Date(now.getTime() - back * 24 * 60 * 60_000);
const day = (back) => dayOf(on(back));
const facts = {
  people: [
    { id: 'owner', joined: on(80), name: 'The owner' },
    { id: 'ada', joined: on(20), name: 'Ada', email: 'ada@example.org', via: 'Google' },
    { id: 'bo', joined: on(3), email: 'bo@example.org', via: 'Email link' },
    { id: 'cy', joined: on(10), name: 'Cy', via: 'Google' },
  ],
  use: [
    { actor: 'owner', day: day(0), what: 'Asked', times: 500 },
    { actor: 'ada', day: day(20), what: 'Asked', times: 2 },
    { actor: 'ada', day: day(0), what: 'Asked', times: 3 },
    { actor: 'ada', day: day(0), what: 'Saved' },
    { actor: 'bo', day: day(3), what: 'Asked' },
    { actor: 'cy', day: day(9), what: 'Asked' },
    { actor: null, day: day(1), what: 'Asked', times: 4 },
    { actor: null, day: day(40), what: 'Asked', times: 7 },
  ],
  team: ['owner'],
};
const report = usageReport(facts, now);

test('the owner and the team are nowhere in the figures', () => {
  assert.equal(report.people, 3);
  assert.equal(report.active.today, 1);
  assert.equal(report.did[0].times.now, 2 + 3 + 1 + 1 + 4);
  assert.ok(!report.newest.some((p) => p.id === 'owner'));
});

test('periods: today included, the one before it the same length', () => {
  assert.deepEqual(report.joined, { week: { now: 1, before: 1 }, month: { now: 3, before: 0 } });
  assert.deepEqual(report.active.week, { now: 2, before: 1 });
  const edge = (back) =>
    usageReport({ people: [{ id: 'x', joined: on(back) }], use: [] }, now).joined.week;
  assert.deepEqual([6, 7, 13, 14].map(edge), [
    { now: 1, before: 0 },
    { now: 0, before: 1 },
    { now: 0, before: 1 },
    { now: 0, before: 0 },
  ]);
});

test('came back means a week or more after joining, among those who could have', () => {
  // Bo joined three days ago and cannot be asked yet; Cy was active only the day after.
  assert.deepEqual(report.cameBack, { n: 1, of: 2 });
  assert.deepEqual(report.started, { n: 3, of: 3 });
});

test('somebody without an account is an act, not a person', () => {
  const asked = report.did.find((d) => d.what === 'Asked');
  assert.deepEqual(asked, { what: 'Asked', people: 3, times: { now: 11, before: 7 } });
});

test('without acts, a sign-in says who is here now and nothing about before', () => {
  const people = [
    { id: 'ada', joined: on(20), lastSeen: on(1) },
    { id: 'cy', joined: on(10), lastSeen: on(9) },
    { id: 'di', joined: on(2) },
  ];
  const seen = usageReport({ people, use: [] }, now);
  assert.deepEqual(seen.active, {
    by: 'visits',
    today: 0,
    week: { now: 1, before: null },
    month: { now: 2, before: null },
  });
  assert.equal(seen.started, null);
  assert.deepEqual(seen.cameBack, { n: 1, of: 2 });
  assert.equal(seen.newest[2].lastActive, day(1));
  const shown = html({ report: seen });
  assert.ok(shown.includes(NUMBERS_WORDS.en.seenWeek));
  assert.ok(!shown.includes(NUMBERS_WORDS.en.started));
});

test('no day and no week is left out, and the weeks add up to the days', () => {
  assert.equal(report.days.length, 91);
  assert.equal(report.days.at(-1).day, '2026-12-23');
  assert.equal(report.weeks.length, 13);
  const sum = (rows) => rows.reduce((n, row) => n + row.joined, 0);
  assert.equal(sum(report.weeks), sum(report.days));
  assert.equal(plusDays('2026-03-01', -1), '2026-02-28');
});

test('a day is the reader’s day, not UTC’s', () => {
  assert.equal(dayOf(new Date('2026-12-22T23:30:00Z')), '2026-12-23');
});

test('the screen is for admins only', () => {
  const office = defineBackOffice({ product: 'Demo', screens: [numbersScreen('Demo')] });
  assert.equal(mayOpen(office, 'numbers', 'admin'), true);
  assert.equal(mayOpen(office, 'numbers', 'staff'), false);
});

const html = (props) => renderToStaticMarkup(createElement(Numbers, { base: '/manage', ...props }));

test('who={false} names nobody', () => {
  assert.match(html({ report }), /ada@example\.org/);
  const without = html({ report, who: false });
  for (const said of ['Ada', 'ada@', 'bo@', 'Cy']) assert.ok(!without.includes(said), said);
});

test('acts nobody signed for are counted without «0 people»', () => {
  const use = [{ actor: null, day: day(1), what: 'Asked', times: 4 }];
  const shown = html({ report: usageReport({ people: facts.people, use }, now) });
  assert.ok(shown.includes('4 times'));
  assert.ok(!shown.includes('0 people'));
});

test('nobody yet, and not readable, are two different sentences', () => {
  const empty = html({ report: usageReport({ people: [], use: [] }, now) });
  assert.ok(empty.includes(NUMBERS_WORDS.en.nobody));
  assert.ok(!empty.includes('NaN'));
  assert.ok(html({ report: null }).includes(NUMBERS_WORDS.en.unreadable));
});

test('both languages have every word and the same placeholders', () => {
  const holes = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, text] of Object.entries(NUMBERS_WORDS.en))
    assert.deepEqual(holes(NUMBERS_WORDS.de[key]), holes(text), key);
});
