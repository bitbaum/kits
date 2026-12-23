import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  FLOOR_PERCENT,
  NO_LOSS,
  aiRoute,
  lossBudget,
  paidBudget,
  policyFromForm,
  policyQuery,
  readPolicy,
  typedPolicy,
  writePolicy,
} from '@bitbaum/adminkit/spend';
import { AiMoney } from '@bitbaum/adminkit/react';

const CHF = 1_000_000;
const NOW = new Date('2026-12-23T12:00:00Z');
const RAISED = {
  keepPercent: 40,
  lossMicro: 500 * CHF,
  perPersonMicro: 2 * CHF,
  until: '2027-06-30',
};
const who = (more = {}) => ({
  ownKey: false,
  signedIn: true,
  paidMicro: 0,
  spentMicro: 0,
  lossSpentMicro: 0,
  ...more,
});
const form = (values) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};

test('until an owner decides otherwise, somebody who does not pay never reaches a billed model', () => {
  assert.equal(lossBudget(NO_LOSS, NOW), 0);
  assert.deepEqual(aiRoute(NO_LOSS, who(), NOW), {
    route: 'free',
    roomMicro: 0,
    offer: 'subscribe',
  });
  assert.equal(aiRoute(NO_LOSS, who({ signedIn: false }), NOW).offer, 'account');
});

test('a subscriber spends their own money, up to the share, then free models', () => {
  assert.deepEqual(aiRoute(NO_LOSS, who({ paidMicro: 15 * CHF }), NOW), {
    route: 'paid',
    roomMicro: 1_800_000,
    offer: 'none',
  });
  assert.deepEqual(aiRoute(NO_LOSS, who({ paidMicro: 15 * CHF, spentMicro: 1_800_000 }), NOW), {
    route: 'free',
    roomMicro: 0,
    offer: 'own-key',
  });
  assert.equal(paidBudget(NO_LOSS, 100 * CHF, 3 * CHF), 3 * CHF, "the plan's own cap still binds");
});

test('no policy that can be stored makes a subscriber cost more than they paid', () => {
  for (let keepPercent = 0; keepPercent <= 100; keepPercent++) {
    const p = readPolicy(writePolicy({ ...NO_LOSS, keepPercent }));
    assert.ok(p.keepPercent >= FLOOR_PERCENT);
    for (const paid of [0, 1, 79 * CHF]) assert.ok(paidBudget(p, paid) <= paid);
  }
  assert.deepEqual(readPolicy(writePolicy({ ...NO_LOSS, keepPercent: 5 })), NO_LOSS);
});

test('a used-up subscriber does not draw on the loss budget', () => {
  const d = aiRoute(RAISED, who({ paidMicro: CHF, spentMicro: CHF }), NOW);
  assert.equal(d.route, 'free');
});

test('their own key is their bill, whatever the policy', () => {
  for (const p of [NO_LOSS, RAISED])
    assert.deepEqual(aiRoute(p, who({ ownKey: true }), NOW), {
      route: 'own-key',
      roomMicro: 0,
      offer: 'none',
    });
});

test('a loss budget holds per person, in total, and until its last day', () => {
  assert.deepEqual(aiRoute(RAISED, who(), NOW), {
    route: 'subsidised',
    roomMicro: 2 * CHF,
    offer: 'subscribe',
  });
  assert.equal(aiRoute(RAISED, who({ spentMicro: 2 * CHF }), NOW).route, 'free');
  assert.equal(aiRoute(RAISED, who({ lossSpentMicro: 499 * CHF }), NOW).roomMicro, CHF);
  assert.equal(aiRoute(RAISED, who({ lossSpentMicro: 500 * CHF }), NOW).route, 'free');
  assert.equal(aiRoute(RAISED, who({ signedIn: false }), NOW).route, 'free');
  assert.equal(lossBudget(RAISED, new Date('2027-06-30T23:59:00Z')), 500 * CHF);
  assert.equal(lossBudget(RAISED, new Date('2027-07-01T00:00:00Z')), 0);
});

test('a stored policy comes back as written; a damaged one loses nothing', () => {
  assert.deepEqual(readPolicy(writePolicy(RAISED)), RAISED);
  for (const raw of [
    undefined,
    '',
    'null',
    '[]',
    '{',
    '{"keepPercent":50}',
    JSON.stringify({ ...RAISED, until: null }),
    JSON.stringify({ ...RAISED, until: '2027-02-31' }),
    JSON.stringify({ ...RAISED, lossMicro: -1 }),
    JSON.stringify({ ...RAISED, lossMicro: '500' }),
    JSON.stringify({ ...RAISED, perPersonMicro: 501 * CHF }),
  ])
    assert.deepEqual(readPolicy(raw), NO_LOSS, String(raw));
});

test('the form: amounts as people type them, and the field to correct', () => {
  const good = { keep: '40', loss: "1'200.50", person: '2,50', until: '2027-06-30' };
  assert.deepEqual(policyFromForm(form(good), { now: NOW }), {
    ok: true,
    policy: {
      keepPercent: 40,
      lossMicro: 1_200_500_000,
      perPersonMicro: 2_500_000,
      until: '2027-06-30',
    },
  });
  const bad = (more) => policyFromForm(form({ ...good, ...more }), { now: NOW }).field;
  assert.equal(bad({ keep: '' }), 'keep');
  assert.equal(bad({ keep: '10' }), 'keep');
  assert.equal(bad({ keep: '101' }), 'keep');
  assert.equal(bad({ loss: 'viel' }), 'loss');
  assert.equal(bad({ loss: '-5' }), 'loss');
  assert.equal(bad({ person: '' }), 'person');
  assert.equal(bad({ person: '5000' }), 'person');
  assert.equal(bad({ until: '' }), 'until');
  assert.equal(bad({ until: '2026-12-01' }), 'until');
  assert.ok(policyFromForm(form({ keep: '88', loss: '0', person: '0', until: '' })).ok);
});

test('a refused form comes back with what was typed, on the field to correct', () => {
  const typed = { keep: '70', loss: '200', person: '', until: '2027-06-30' };
  const back = Object.fromEntries(new URLSearchParams(policyQuery(form(typed), 'person')));
  assert.deepEqual(typedPolicy(back), { problem: 'person', typed });
  assert.deepEqual(typedPolicy({ keep: '70', saved: '1' }), { problem: null, typed: {} });
  assert.deepEqual(typedPolicy({ problem: 'x', keep: '70' }), { problem: null, typed: {} });
  const html = renderToStaticMarkup(
    h(AiMoney, {
      product: 'Shop',
      money: String,
      currency: 'CHF',
      month: null,
      policy: NO_LOSS,
      save: '/save',
      ...typedPolicy(back),
    }),
  );
  assert.match(html, /id="adk-loss"[^>]*value="200"/);
  assert.ok(html.indexOf('id="adk-policy"') < html.indexOf('data-adk-month'));
});

test('the screen says the most that can be lost first, and marks the field to correct', () => {
  const render = (props) =>
    renderToStaticMarkup(
      h(AiMoney, {
        product: 'Shop',
        money: (m) => `CHF ${(m / CHF).toFixed(2)}`,
        currency: 'CHF',
        month: null,
        save: '/save',
        now: NOW,
        ...props,
      }),
    );
  const safe = render({ policy: NO_LOSS, plans: [{ name: 'Plus', priceMicro: 15 * CHF }] });
  assert.match(safe, /data-adk-verdict="good"[^>]*>Shop cannot lose money on AI/);
  assert.match(safe, /Of CHF 15\.00, at most CHF 1\.80 goes to models and at least CHF 13\.20/);
  assert.match(safe, /data-adk-month="unreadable"/);
  assert.match(safe, /name="keep"[^>]*value="88"/);
  const open = render({
    policy: RAISED,
    lang: 'de',
    problem: 'person',
    month: { paidInMicro: 10 * CHF, paidAiMicro: 2 * CHF, lossAiMicro: 20 * CHF },
  });
  assert.match(open, /data-adk-verdict="bad"[^>]*>Shop kann mit KI höchstens CHF 500\.00/);
  assert.match(open, /Es bleiben CHF -12\.00/);
  assert.equal(open.match(/aria-invalid="true"/g).length, 1);
  assert.doesNotMatch(open, /\{\w+\}/, 'every placeholder is filled');
});
