import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOWN, officeHref, prepared, trendWord } from '@bitbaum/adminkit';

const a = (id, urgency, since) => ({
  id,
  area: 'customers',
  urgency,
  title: id,
  act: { label: 'Open', href: 'inbox' },
  ...(since ? { since } : {}),
});

test('urgent first, then the oldest waiting; an undated action goes after the dated ones', async () => {
  const list = await prepared([
    async () => [a('soon-undated', 'soon'), a('soon-new', 'soon', '2026-11-30')],
    async () => [a('now-new', 'now', '2026-11-30'), a('now-undated', 'now')],
    async () => [a('soon-old', 'soon', '2026-11-01'), a('now-old', 'now', '2026-11-28')],
  ]);
  assert.deepEqual(
    list.map((x) => x.id),
    ['now-old', 'now-new', 'now-undated', 'soon-old', 'soon-new', 'soon-undated'],
  );
});

test('the same id from two providers is shown once, as the first provider said it', async () => {
  const list = await prepared([
    async () => [{ ...a('same', 'soon', '2026-11-30'), title: 'first' }],
    async () => [{ ...a('same', 'now', '2026-11-01'), title: 'second' }, a('other', 'soon')],
  ]);
  assert.deepEqual(
    list.map((x) => [x.id, x.title]),
    [
      ['same', 'first'],
      ['other', 'other'],
    ],
  );
});

test('a provider that fails is skipped: rejecting, or throwing before it returns a promise', async () => {
  const list = await prepared([
    async () => {
      throw new Error('down');
    },
    () => {
      throw new Error('not even a promise');
    },
    () => Promise.reject(new Error('rejected')),
    async () => [a('kept', 'now')],
  ]);
  assert.deepEqual(
    list.map((x) => x.id),
    ['kept'],
  );
});

test('no providers, or none that sees anything, is an empty list', async () => {
  assert.deepEqual(await prepared([]), []);
  assert.deepEqual(await prepared([async () => []]), []);
});

test('the Overview shows five', () => assert.equal(SHOWN, 5));

test('a trend reads up, down or the same', () => {
  assert.equal(trendWord({ now: 3, before: 1 }), 'up');
  assert.equal(trendWord({ now: 0, before: 2 }), 'down');
  assert.equal(trendWord({ now: 2, before: 2 }), 'same');
});

test('a bare href is inside the back office; anything else is used as written', () => {
  assert.equal(officeHref('/de/manage', 'inbox'), '/de/manage/inbox');
  assert.equal(officeHref('/de/manage/', 'inbox#r-7'), '/de/manage/inbox#r-7');
  assert.equal(officeHref('/de/manage', ''), '/de/manage');
  assert.equal(officeHref('', ''), '/');
  assert.equal(officeHref('/de/manage', '/de/owner/payments'), '/de/owner/payments');
  assert.equal(officeHref('/de/manage', 'https://example.org/x'), 'https://example.org/x');
  assert.equal(officeHref('/de/manage', 'mailto:a@example.org'), 'mailto:a@example.org');
  assert.equal(officeHref('/de/manage', '?all=1'), '?all=1');
});
