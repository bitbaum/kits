/** The back office from one route: who gets what, and that a "no" loads nothing. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { accessForms, defineBackOffice, screenOf } from '@bitbaum/adminkit';
import { Inbox, backOfficePage, invitationPage } from '@bitbaum/adminkit/react';
import { createElement as h } from 'react';

const office = defineBackOffice({
  product: 'Example',
  screens: [
    { id: 'quality', title: 'Quality' },
    { id: 'unfinished', title: 'No loader' },
  ],
});
const admin = { userId: 'a', role: 'admin' };
const noop = async () => {};

function site(over = {}) {
  const loaded = [];
  const says = (name, value) => async () => (loaded.push(name), value);
  const page = (screen, who) =>
    backOfficePage({
      office,
      screen,
      who,
      base: '/manage',
      leads: { health: 'Is it up?' },
      overview: says('overview', { actions: [] }),
      inbox: says('inbox', { items: [] }),
      people: says('people', {
        managers: [{ userId: 'a', name: 'Anna', email: null, role: 'admin' }],
        pending: [],
        events: [],
        invite: noop,
        revoke: noop,
        remove: noop,
      }),
      health: says('health', { checks: [{ id: 'site', ok: true }] }),
      money: says('money', { figures: null }),
      own: { quality: says('quality', 'All right.') },
      ...over,
    });
  return { loaded, page };
}

test('every screen renders in the frame, and only the one asked for is loaded', async () => {
  for (const screen of ['overview', 'inbox', 'people', 'health', 'money', 'quality']) {
    const { loaded, page } = site();
    const html = renderToStaticMarkup(await page(screen, admin));
    assert.ok(html.includes(`data-adk-screen="${screen}"`), screen);
    assert.deepEqual(loaded, [screen]);
  }
  assert.match(renderToStaticMarkup(await site().page('health', admin)), /Is it up\?/);
  assert.match(renderToStaticMarkup(await site().page('people', admin)), /Anna/);
});

test('every kind of "no" is the same null, and nothing was read to say it', async () => {
  const { loaded, page } = site();
  const staff = { userId: 's', role: 'staff' };
  for (const [screen, who] of [
    ['overview', null],
    ['overview', undefined],
    ['overview', { userId: 'c', role: 'customer' }],
    ['people', staff],
    ['money', staff],
    ['nowhere', admin],
    ['constructor', admin],
    ['unfinished', admin],
    [null, admin],
  ])
    assert.equal(await page(screen, who), null, `${screen} for ${who?.role}`);
  assert.deepEqual(loaded, []);
  assert.notEqual(await page('health', staff), null);
});

test('screenOf: a catch-all route to a screen', () => {
  assert.equal(screenOf(undefined), 'overview');
  assert.equal(screenOf([]), 'overview');
  assert.equal(screenOf(['people']), 'people');
  assert.equal(screenOf(['overview']), null);
  assert.equal(screenOf(['people', 'x']), null);
});

test('an invitation: dead, signed out, signed in; an empty token is not looked up', async () => {
  let asked = 0;
  const open = (over) =>
    invitationPage({
      product: 'Example',
      token: 't',
      peek: async () => (asked++, 'staff'),
      user: null,
      homeHref: '/',
      signInHref: '/in',
      accept: noop,
      ...over,
    }).then(renderToStaticMarkup);
  assert.match(await open({ peek: async () => null }), /data-adk-join="dead"/);
  assert.match(await open({ token: '' }), /data-adk-join="dead"/);
  assert.match(await open({ token: ['a', 'b'] }), /data-adk-join="dead"/);
  assert.equal(asked, 0);
  assert.match(await open(), /href="\/in"/);
  assert.match(await open({ user: { email: 'a@example.org' } }), /a@example\.org/);
});

const form = (fields) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

test('accessForms: an admin’s forms reach accountkit, nobody else’s do', async () => {
  const calls = [];
  const changes = {
    invite: async (who, role) => (calls.push(['invite', who.userId, role]), 'token'),
    revoke: async (who, id) => (calls.push(['revoke', who.userId, id]), true),
    remove: async (who, user) => (calls.push(['remove', who.userId, user]), true),
  };
  const can = accessForms(changes, admin);
  assert.equal(await can.invite(form({ role: 'staff' })), 'token');
  assert.equal(await can.invite(form({ role: 'owner' })), null);
  assert.equal(await can.invite(form({})), null);
  assert.equal(await can.revoke(form({ id: 'x' })), true);
  assert.equal(await can.remove(form({ user: 'b' })), true);
  assert.deepEqual(calls, [
    ['invite', 'a', 'staff'],
    ['revoke', 'a', 'x'],
    ['remove', 'a', 'b'],
  ]);
  for (const who of [null, undefined, { userId: 's', role: 'staff' }]) {
    const no = accessForms(changes, who);
    assert.equal(await no.invite(form({ role: 'admin' })), null);
    assert.equal(await no.revoke(form({ id: 'x' })), false);
    assert.equal(await no.remove(form({ user: 'b' })), false);
  }
  assert.equal(calls.length, 3);
});

test('accessForms: accountkit’s refusal is a quiet no; a failure is not hidden', async () => {
  const throwing = (error) => {
    const fail = async () => {
      throw error;
    };
    return accessForms({ invite: fail, revoke: fail, remove: fail }, admin);
  };
  const refusal = Object.assign(new Error('back office: admin-only'), { name: 'ManagerRefusal' });
  assert.equal(await throwing(refusal).remove(form({ user: 'b' })), false);
  await assert.rejects(throwing(new Error('no database')).remove(form({ user: 'b' })), /database/);
});

test('an Inbox that cannot answer or close shows where to, and no dead button', () => {
  const item = {
    id: '1',
    receivedAt: '2026-12-01T10:00:00Z',
    from: 'Anna',
    replyTo: 'a@example.org',
    done: false,
    act: { label: 'Open it', href: '/feedback/1' },
  };
  const html = renderToStaticMarkup(h(Inbox, { product: 'Example', items: [item] }));
  assert.match(html, /href="\/feedback\/1"/);
  assert.ok(!html.includes('<form') && !html.includes('<button'));
});
