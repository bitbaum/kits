/**
 * The screens as the server renders them: plain markup, no browser. What a
 * product's actions rely on (the hidden inputs), who sees which button, the
 * empty states, and one primary button per screen.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defineBackOffice } from '@bitbaum/adminkit';
import {
  BackOfficeFrame,
  Health,
  Inbox,
  InvitationLanding,
  Money,
  Overview,
  People,
} from '@bitbaum/adminkit/react';

const html = (type, props) => renderToStaticMarkup(h(type, props));
const count = (markup, needle) => markup.split(needle).length - 1;
const noop = async () => {};
const action = (id, urgency = 'soon') => ({
  id,
  area: 'customers',
  urgency,
  title: `Title ${id}`,
  act: { label: `Do ${id}`, href: 'inbox' },
});
const office = defineBackOffice({
  product: 'Example',
  screens: [
    { id: 'quality', title: { de: 'Qualität', en: 'Quality' }, lead: 'Whether it is right.' },
  ],
});

test('the frame: one navigation row with the screens the role gets, the current one marked, lang set', () => {
  const frame = (props) =>
    html(BackOfficeFrame, { office, current: 'inbox', base: '/de/manage', lang: 'de', ...props });
  const admin = frame({ role: 'admin' });
  assert.match(admin, /^<div class="adk" lang="de" data-adk-screen="inbox">/);
  assert.equal(count(admin, '<nav '), 1);
  assert.deepEqual(
    [...admin.matchAll(/class="adk-nav-link"[^>]*>([^<]+)</g)].map((m) => m[1]),
    ['Übersicht', 'Anfragen', 'Team', 'Zustand', 'Geld', 'Qualität'],
  );
  assert.deepEqual(
    [...admin.matchAll(/<a href="([^"]+)" class="adk-nav-link"/g)].map((m) => m[1]),
    [
      '/de/manage',
      '/de/manage/inbox',
      '/de/manage/people',
      '/de/manage/health',
      '/de/manage/money',
      '/de/manage/quality',
    ],
  );
  assert.equal(count(admin, 'aria-current="page"'), 1);
  assert.match(admin, /aria-current="page">Anfragen</);
  assert.match(admin, /<p class="adk-eyebrow">Example verwalten<\/p>/);
  assert.match(admin, /<h1 class="adk-title">Anfragen<\/h1>/);

  const staff = frame({ role: 'staff' });
  assert.doesNotMatch(staff, />Team</);
  assert.doesNotMatch(staff, />Geld</);
  assert.match(staff, />Qualität</);

  const own = frame({ role: 'staff', current: 'quality', lang: 'en' });
  assert.match(
    own,
    /<h1 class="adk-title">Quality<\/h1><p class="adk-lead">Whether it is right\.<\/p>/,
  );
  assert.equal(count(frame({ role: 'user' }), 'adk-nav-link'), 0);
});

test('Overview: five actions, the first one primary, the rest one tap away', () => {
  const actions = [1, 2, 3, 4, 5, 6, 7].map((n) => action(String(n)));
  const base = { product: 'Example', base: '/manage', actions };
  const first = html(Overview, base);
  assert.equal(count(first, '<li class="adk-card'), 5);
  assert.equal(count(first, 'adk-primary'), 1);
  assert.match(first, /<a href="\/manage\/inbox" class="adk-button adk-primary">Do 1<\/a>/);
  assert.match(first, /<a href="\/manage\?all=1" class="adk-link">See all 7<\/a>/);
  const all = html(Overview, { ...base, all: true });
  assert.equal(count(all, '<li class="adk-card'), 7);
  assert.doesNotMatch(all, /See all/);
});

test('Overview: nothing waiting is one sentence and one button', () => {
  const empty = html(Overview, { product: 'Example', lang: 'de', base: '/de/manage', actions: [] });
  assert.match(empty, /lang="de"/);
  assert.match(
    empty,
    /<div class="adk-empty" data-adk-empty="true"><p>Nichts wartet auf dich\.<\/p><a href="\/de\/manage\/health" class="adk-button">Schauen, ob alles funktioniert<\/a><\/div>/,
  );
  const own = html(Overview, {
    product: 'Example',
    base: '/manage',
    actions: [],
    emptyAction: { label: 'Invite a reader', href: 'quality' },
  });
  assert.match(own, /<a href="\/manage\/quality" class="adk-button">Invite a reader<\/a>/);
});

test('Overview: a draft is shown folded with who it is for; trends say the week before', () => {
  const markup = html(Overview, {
    product: 'Example',
    base: '/manage',
    actions: [
      {
        ...action('1', 'now'),
        draft: { kind: 'mail', to: 'a@example.org', subject: 'Your pilot', body: 'Dear <Anna>' },
      },
    ],
    trends: [
      { label: 'Visits', now: 4, before: 2 },
      { label: 'Accounts', now: 1, before: 1 },
    ],
  });
  assert.match(markup, /<summary>Prepared text<\/summary>/);
  assert.match(markup, /To a@example\.org · Your pilot/);
  assert.match(markup, /Dear &lt;Anna&gt;/);
  assert.match(markup, /adk-card-now/);
  assert.equal(count(markup, 'adk-arrow'), 1);
  assert.match(markup, /before that 2/);
});

const items = [
  {
    id: 'a',
    receivedAt: '2026-11-28T08:00:00Z',
    from: 'Org A',
    replyTo: 'a@example.org',
    draft: 'Dear A',
    done: false,
  },
  {
    id: 'b',
    receivedAt: '2026-11-27T08:00:00Z',
    from: 'Org B',
    replyTo: 'b@example.org',
    done: false,
  },
  { id: 'c', receivedAt: '2026-11-26T08:00:00Z', from: 'Person C', message: 'Thanks', done: false },
  {
    id: 'd',
    receivedAt: '2026-11-20T08:00:00Z',
    from: 'Org D',
    replyTo: 'd@example.org',
    done: true,
    reply: { text: 'Gladly.', at: '2026-11-21T08:00:00Z' },
  },
];

test('Inbox: the reply is written into the field, the forms carry the item, one send button is primary', () => {
  const markup = html(Inbox, { product: 'Example', items, reply: noop, setDone: noop });
  // Two can be answered (a, b); c has no address; d is answered.
  assert.equal(count(markup, '<textarea'), 2);
  assert.match(
    markup,
    /<textarea class="adk-field adk-user" name="body" aria-label="Your reply" rows="10" required="">Dear A<\/textarea>/,
  );
  assert.equal(count(markup, 'adk-primary'), 1);
  assert.match(markup, /Reply to a@example\.org/);
  for (const id of ['a', 'b', 'c', 'd'])
    assert.ok(count(markup, `<input type="hidden" name="id" value="${id}"/>`) >= 1, id);
  assert.equal(count(markup, '<input type="hidden" name="id" value="a"/>'), 2);
  assert.equal(count(markup, '<input type="hidden" name="done" value="1"/>'), 3);
  assert.equal(count(markup, '<input type="hidden" name="done" value="0"/>'), 1);
  assert.match(markup, /<summary>Answered on 21 Nov 2026<\/summary>/);
  assert.match(markup, />Open again</);
  assert.equal(count(markup, 'Done without a reply'), 3);
});

test('Inbox: a product’s own field takes the place of the textarea', () => {
  const seen = [];
  const markup = html(Inbox, {
    product: 'Example',
    lang: 'de',
    items: items.slice(0, 1),
    reply: noop,
    setDone: noop,
    renderReplyField: (props) => {
      seen.push(props);
      return h('div', { 'data-own-field': props.name }, props.defaultValue);
    },
  });
  assert.deepEqual(seen, [{ name: 'body', defaultValue: 'Dear A', label: 'Deine Antwort' }]);
  assert.match(markup, /<div data-own-field="body">Dear A<\/div>/);
  assert.doesNotMatch(markup, /<textarea/);
});

test('Inbox: what the last send did, and the empty state', () => {
  const base = { product: 'Example', items, reply: noop, setDone: noop };
  assert.match(
    html(Inbox, { ...base, notice: 'sent' }),
    /role="status"[^>]*>Sent\. The request is done\./,
  );
  assert.match(
    html(Inbox, { ...base, notice: 'failed' }),
    /role="alert"[^>]*>The reply could not be sent\./,
  );
  const empty = html(Inbox, { ...base, items: [] });
  assert.match(
    empty,
    /<div class="adk-empty" data-adk-empty="true"><p>No request yet\.<\/p><\/div>/,
  );
  const withStep = html(Inbox, {
    ...base,
    items: [],
    base: '/manage',
    emptyAction: { label: 'See the form', href: '/organisations' },
  });
  assert.match(withStep, /<a href="\/organisations" class="adk-button">See the form<\/a>/);
});

const team = [
  { userId: 'u1', name: 'Mao', email: 'mao@example.org', role: 'admin' },
  { userId: 'u2', name: null, email: 'anna@example.org', role: 'admin' },
  { userId: 'u3', name: null, email: 'u3@orangecat.invalid', role: 'staff' },
];
const people = (props) =>
  html(People, {
    product: 'Example',
    managers: team,
    pending: [],
    events: [],
    actor: { userId: 'u1', role: 'admin' },
    invite: noop,
    revoke: noop,
    remove: noop,
    ...props,
  });

test('People: an admin can remove everybody but themselves; staff nobody; the last admin stays', () => {
  const admin = people({});
  assert.deepEqual(
    [...admin.matchAll(/name="user" value="([^"]+)"/g)].map((m) => m[1]),
    ['u2', 'u3'],
  );
  assert.match(admin, /Mao \(you\)/);
  assert.match(admin, /aria-label="Remove anna@example\.org"/);
  assert.match(admin, /aria-label="Remove Signed in with OrangeCat"/);
  assert.doesNotMatch(admin, /orangecat\.invalid/);
  assert.doesNotMatch(people({ actor: { userId: 'u3', role: 'staff' } }), /name="user"/);
  const lastAdmin = people({ managers: [team[1], team[2]], actor: { userId: 'x', role: 'admin' } });
  assert.deepEqual(
    [...lastAdmin.matchAll(/name="user" value="([^"]+)"/g)].map((m) => m[1]),
    ['u3'],
  );
  // The product's own rule decides when it passes one.
  assert.doesNotMatch(people({ mayRemove: () => false }), /name="user"/);
});

test('People: the invitation form, the link shown once, pending ones with withdraw, the history', () => {
  const markup = people({
    lang: 'de',
    fresh: 'https://example.org/join?t=abc',
    pending: [{ id: 'p1', role: 'staff', expiresAt: '2026-12-05T12:00:00Z' }],
    events: [
      {
        id: 'e2',
        at: '2026-11-29T12:00:00Z',
        action: 'removed',
        actorName: 'Mao',
        targetName: null,
      },
      {
        id: 'e1',
        at: '2026-11-20T12:00:00Z',
        action: 'first-admin',
        actorName: null,
        targetName: 'Mao',
      },
    ],
  });
  assert.match(markup, /Der Einladungslink ist bereit\./);
  assert.match(markup, /https:\/\/example\.org\/join\?t=abc/);
  assert.match(markup, /<input type="radio" name="role" checked="" value="staff"\/>/);
  assert.match(markup, /<input type="radio" name="role" value="admin"\/>/);
  assert.equal(count(markup, 'adk-primary'), 1);
  assert.match(markup, /class="adk-button adk-primary">Einladungslink erstellen</);
  assert.match(markup, /Mitarbeit · gültig bis 05\.12\.2026/);
  assert.match(
    markup,
    /<input type="hidden" name="id" value="p1"\/><button type="submit" class="adk-button">Zurückziehen/,
  );
  assert.match(markup, /Mao hat jemand entfernt\./);
  assert.match(markup, /Mao wurde der erste Admin\./);

  const quiet = people({});
  assert.doesNotMatch(quiet, /data-adk-fresh/);
  assert.match(quiet, /No invitation is open\./);
  assert.match(quiet, /Nothing recorded yet\./);
});

test('Health: one sentence first, then rows; what is broken can be acted on; details for support are folded', () => {
  const good = html(Health, {
    product: 'Example',
    base: '/manage',
    checks: [
      { id: 'site', ok: true },
      { id: 'mail', ok: true },
    ],
  });
  assert.match(good, /data-adk-verdict="good">Everything works\.</);
  assert.doesNotMatch(good, /<details/);
  const bad = html(Health, {
    product: 'Example',
    lang: 'de',
    base: '/manage',
    checks: [
      { id: 'site', ok: true },
      { id: 'mail', ok: false, act: { label: 'Ansehen', href: 'health' } },
      { id: 'data', ok: false, status: 'Eigener Satz' },
      { id: 'payments', ok: true, name: 'Zahlungen', status: 'Kommen an' },
    ],
    notes: ['Eine Notiz.'],
    support: {
      version: 'abc123',
      errors: [{ message: 'Boom', where: 'somewhere', count: 3, lastSeen: '2026-11-29T18:00:00Z' }],
    },
  });
  assert.match(bad, /data-adk-verdict="bad">2 Sachen funktionieren nicht\.</);
  assert.match(bad, /Wird nicht gesendet: Anmeldelinks und Antworten kommen nicht an/);
  assert.match(bad, /<a href="\/manage\/health" class="adk-button">Ansehen<\/a>/);
  assert.match(bad, /Eigener Satz/);
  assert.match(bad, /Zahlungen<\/span><span class="adk-pair-value">Kommen an/);
  assert.match(
    bad,
    /<details class="adk-details adk-block" data-adk-support="true"><summary>Angaben für den Support<\/summary>/,
  );
  assert.ok(bad.indexOf('abc123') > bad.indexOf('<details'), 'the version is inside the fold');
  assert.match(bad, /somewhere · 3× · zuletzt am 29\.11\.2026/);
  const one = html(Health, { product: 'Example', base: '/m', checks: [{ id: 'chat', ok: false }] });
  assert.match(one, /1 thing is not working\./);
  for (const checks of [null, []]) {
    const unknown = html(Health, { product: 'Example', base: '/manage', checks });
    assert.match(unknown, /The state could not be read just now\./);
    assert.match(unknown, /<a href="\/manage\/health" class="adk-button">Try again<\/a>/);
  }
});

test('Money: numbers, ways to pay with what is missing, and the three empty states', () => {
  const markup = html(Money, {
    product: 'Example',
    base: '/manage',
    figures: [{ label: 'Passes valid now', value: 14 }],
    ways: [
      { name: 'TWINT', on: true },
      {
        name: 'Card',
        on: false,
        missing: 'The contract is not signed.',
        act: { label: 'Set up', href: '/pay' },
      },
    ],
    links: [{ title: 'Pass codes', body: 'Issue codes.', href: '/codes' }],
  });
  assert.match(
    markup,
    /<dt class="adk-secondary">Passes valid now<\/dt><dd class="adk-figure">14<\/dd>/,
  );
  assert.match(markup, /data-adk-way="on".*Switched on/);
  assert.match(
    markup,
    /Not switched on yet.*The contract is not signed\..*<a href="\/pay" class="adk-button">Set up<\/a>/,
  );
  assert.match(markup, /<a href="\/codes" class="adk-rowlink">/);
  const unreadable = html(Money, { product: 'Example', base: '/manage', figures: null });
  assert.match(unreadable, /The numbers could not be read just now\./);
  assert.match(unreadable, /<a href="\/manage\/money" class="adk-button">Try again<\/a>/);
  const none = html(Money, { product: 'Example', base: '/manage', figures: [], ways: [] });
  assert.match(none, /Nothing has come in yet\./);
  assert.match(none, /No way to pay is set up yet\./);
});

test('the invitation landing: opening it shows a button and nothing else happens', () => {
  let accepted = 0;
  const signedIn = html(InvitationLanding, {
    product: 'Example',
    lang: 'de',
    state: 'signed-in',
    role: 'staff',
    account: 'anna@example.org',
    accept: async () => void accepted++,
  });
  assert.equal(accepted, 0, 'rendering the page accepts nothing');
  assert.match(signedIn, /lang="de" data-adk-join="signed-in"/);
  assert.match(signedIn, /Du bist eingeladen, Example mitzuverwalten/);
  assert.match(
    signedIn,
    /Du bist angemeldet als <strong class="adk-user">anna@example\.org<\/strong>\. Dieses Konto bekommt den Zugang\./,
  );
  assert.match(
    signedIn,
    /<button type="submit" class="adk-button adk-primary">Einladung annehmen<\/button>/,
  );
  const nameless = html(InvitationLanding, {
    product: 'Example',
    state: 'signed-in',
    role: 'admin',
    account: null,
    accept: noop,
  });
  assert.match(nameless, /You are signed in with OrangeCat\. This account will get the access\./);
  const signedOut = html(InvitationLanding, {
    product: 'Example',
    state: 'signed-out',
    role: 'admin',
    signInHref: '/sign-in?next=x',
  });
  assert.doesNotMatch(signedOut, /<form/);
  assert.match(
    signedOut,
    /<a href="\/sign-in\?next=x" class="adk-button adk-primary">Sign in and accept<\/a>/,
  );
  const dead = html(InvitationLanding, { product: 'Example', state: 'dead', homeHref: '/' });
  assert.match(dead, /This invitation no longer works/);
  assert.match(dead, /<a href="\/" class="adk-button adk-primary">To the Example home page<\/a>/);
  for (const page of [signedIn, nameless, signedOut, dead])
    assert.equal(count(page, 'adk-primary'), 1);
});

test('labels: a product’s words replace the catalogue’s on the screen', () => {
  const markup = html(Inbox, {
    product: 'Example',
    items: [],
    reply: noop,
    setDone: noop,
    labels: { inbox: { none: 'No feedback yet.' } },
  });
  assert.match(markup, /No feedback yet\./);
});
