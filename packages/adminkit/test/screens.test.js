import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN_SCREENS, defineBackOffice, mayOpen, screensFor } from '@bitbaum/adminkit';

const office = defineBackOffice({
  product: ' Example ',
  screens: [
    { id: 'quality', title: 'Quality' },
    { id: 'pass-codes', title: { de: 'Pass-Codes', en: 'Pass codes' }, adminOnly: true },
  ],
});
const ids = (screens) => screens.map((s) => s.id);

test('Overview, Inbox, People, Health, Money first, in that order, then the product’s own', () => {
  assert.deepEqual(BUILT_IN_SCREENS, ['overview', 'inbox', 'people', 'health', 'money']);
  assert.deepEqual(ids(office.screens), [
    'overview',
    'inbox',
    'people',
    'health',
    'money',
    'quality',
    'pass-codes',
  ]);
  assert.equal(office.product, 'Example');
  assert.deepEqual(ids(defineBackOffice({ product: 'X' }).screens), [...BUILT_IN_SCREENS]);
});

test('the Overview is the back office’s own path; every other screen is its id', () => {
  assert.deepEqual(
    office.screens.map((s) => s.path),
    ['', 'inbox', 'people', 'health', 'money', 'quality', 'pass-codes'],
  );
  assert.deepEqual(
    office.screens.map((s) => s.builtIn),
    [true, true, true, true, true, false, false],
  );
});

test('People and Money are for admins, and so is a product’s screen that says so', () => {
  assert.deepEqual(ids(office.screens.filter((s) => s.adminOnly)), [
    'people',
    'money',
    'pass-codes',
  ]);
  assert.deepEqual(ids(screensFor(office, 'admin')), ids(office.screens));
  assert.deepEqual(ids(screensFor(office, 'staff')), ['overview', 'inbox', 'health', 'quality']);
});

test('anything that is not a manager’s role gets no screen', () => {
  for (const role of ['user', '', null, undefined, 'ADMIN', 1, {}])
    assert.deepEqual(screensFor(office, role), [], String(role));
});

test('mayOpen: what the gate asks before it renders', () => {
  assert.equal(mayOpen(office, 'people', 'admin'), true);
  assert.equal(mayOpen(office, 'people', 'staff'), false);
  assert.equal(mayOpen(office, 'quality', 'staff'), true);
  assert.equal(mayOpen(office, 'pass-codes', 'staff'), false);
  assert.equal(mayOpen(office, 'nowhere', 'admin'), false);
  assert.equal(mayOpen(office, 'overview', 'user'), false);
});

test('a product cannot take the place of one of the five, repeat an id, or use a path as one', () => {
  const define = (screens) => () => defineBackOffice({ product: 'X', screens });
  assert.throws(define([{ id: 'inbox', title: 'Mine' }]), /exists already/);
  assert.throws(define([{ id: 'overview', title: 'Mine' }]), /exists already/);
  assert.throws(
    define([
      { id: 'a', title: 'A' },
      { id: 'a', title: 'B' },
    ]),
    /exists already/,
  );
  for (const id of ['', 'a/b', '../x', 'Quality', 'a b', '-a', 'a-'])
    assert.throws(define([{ id, title: 'T' }]), /not a screen id/, id);
  assert.throws(() => defineBackOffice({ product: '  ' }), /name/);
});
