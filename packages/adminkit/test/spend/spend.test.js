import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fundedBudget,
  paymentKeyMode,
  spendActions,
  spendAlarm,
  spendSafety,
} from '@bitbaum/adminkit/spend';

// A product called Shop, declared the way a product declares its paths.
const PATHS = [
  { id: 'models', kind: 'paid', models: ['SHOP_PAID_MODELS'], key: 'ROUTER_API_KEY' },
  { id: 'voice', kind: 'paid-key', key: 'VOICE_API_KEY' },
  {
    id: 'route',
    kind: 'account-pattern',
    pattern: /^SHOP_ROUTE_[A-Z]+_API_KEY$/,
    placeholder: 'SHOP_ROUTE_GROQ_API_KEY',
  },
  { id: 'chat', kind: 'account', keys: ['GROQ_API_KEY'] },
  { id: 'own-key', kind: 'never' },
  { id: 'payments', kind: 'payments', key: 'STRIPE_SECRET_KEY' },
];

const shop = (env, gate = {}) =>
  spendSafety(env, {
    gate: {
      killSwitch: true,
      optedIn: false,
      killSwitchName: 'AI_PAID_DISABLED=0',
      optInName: 'SHOP_AI_PAID_OK=1',
      ...gate,
    },
    caps: { calls: 3 },
    paths: PATHS,
  });
const verdicts = (s) => Object.fromEntries(s.paths.map((p) => [p.id, p.verdict]));
const OPEN = { killSwitch: false, optedIn: true };

test('nothing set: nothing can bill', () => {
  const s = shop({});
  assert.equal(s.safe, true);
  assert.deepEqual(s.caps, { calls: 3 });
  assert.deepEqual(verdicts(s), {
    models: 'blocked',
    voice: 'blocked',
    route: 'blocked',
    chat: 'blocked',
    'own-key': 'never',
    payments: 'blocked',
  });
  assert.deepEqual(s.paths.find((p) => p.id === 'route').switches, [
    { name: 'SHOP_ROUTE_GROQ_API_KEY', on: false },
  ]);
});

test('keys and models alone do not open paid calls while the gate is shut', () => {
  const env = { ROUTER_API_KEY: 'k', SHOP_PAID_MODELS: 'm', VOICE_API_KEY: 'v' };
  assert.equal(shop(env).safe, true);
  assert.equal(shop(env, { killSwitch: false }).safe, true, 'switch off but not opted in');
  assert.equal(shop(env, { optedIn: true }).safe, true, 'opted in but the kill switch is on');
});

test('gate open: a named paid row with its key is capped; without a model it stays blocked', () => {
  const s = shop({ ROUTER_API_KEY: 'k', SHOP_PAID_MODELS: 'm' }, OPEN);
  assert.equal(verdicts(s).models, 'capped');
  assert.equal(verdicts(s).voice, 'blocked');
  assert.equal(s.safe, false);
  assert.deepEqual(
    s.paths[0].switches.map((x) => [x.name, x.on]),
    [
      ['SHOP_PAID_MODELS', true],
      ['ROUTER_API_KEY', true],
      ['AI_PAID_DISABLED=0', true],
      ['SHOP_AI_PAID_OK=1', true],
    ],
  );
  assert.equal(verdicts(shop({ ROUTER_API_KEY: 'k' }, OPEN)).models, 'blocked');
});

test('account paths depend on the plan, never on the gate; payment keys by mode', () => {
  const s = shop({
    GROQ_API_KEY: 'g',
    SHOP_ROUTE_OPENROUTER_API_KEY: 'y',
    SHOP_ROUTE_GROQ_API_KEY: 'x',
    STRIPE_SECRET_KEY: 'sk_live_1',
  });
  assert.equal(verdicts(s).chat, 'account');
  assert.equal(verdicts(s).route, 'account');
  assert.deepEqual(
    s.paths.find((p) => p.id === 'route').switches.map((x) => x.name),
    ['SHOP_ROUTE_GROQ_API_KEY', 'SHOP_ROUTE_OPENROUTER_API_KEY'],
  );
  assert.equal(verdicts(s).payments, 'fees');
  assert.equal(s.safe, true);
  assert.equal(verdicts(shop({ STRIPE_SECRET_KEY: 'sk_test_1' })).payments, 'never');
  assert.equal(paymentKeyMode('rk_live_x'), 'live');
  assert.equal(paymentKeyMode(' '), null);
});

test('a blank value counts as unset', () => {
  assert.equal(
    verdicts(shop({ ROUTER_API_KEY: '  ', SHOP_PAID_MODELS: 'm' }, OPEN)).models,
    'blocked',
  );
});

test('the budget customers fund: the cap per payer, summed; non-payers add only cost', () => {
  const capOf = (tier, paid) =>
    Math.min(tier === 'max' ? 2_950_000 : 1_000_000, Math.floor(paid * 0.12));
  const f = fundedBudget(
    [
      { tier: 'plus', revenueMicro: 15_000_000, costMicro: 200_000 },
      { tier: 'max', revenueMicro: 100_000_000, costMicro: 0 },
      { tier: null, revenueMicro: 0, costMicro: 50_000 },
    ],
    capOf,
    (t) => (t === 'max' ? 'max' : 'plus'),
  );
  assert.deepEqual(f, {
    payers: 2,
    revenueMicro: 115_000_000,
    fundedMicro: 1_000_000 + 2_950_000,
    spentMicro: 250_000,
  });
});

test('the alarm and the prepared work it becomes', () => {
  const words = {
    open: (n) => `${n} open`,
    openDetail: 'why',
    over: (a) => `over by ${a}`,
    overDetail: 'fund',
    act: 'See',
  };
  const money = (m) => (m / 1e6).toFixed(2);
  const quiet = spendAlarm(shop({}), { payers: 1, revenueMicro: 1, fundedMicro: 5, spentMicro: 5 });
  assert.deepEqual(quiet, { open: [], overMicro: null });
  assert.deepEqual(spendActions(quiet, words, { money }), []);

  const loud = spendAlarm(
    shop({ ROUTER_API_KEY: 'k', SHOP_PAID_MODELS: 'm', VOICE_API_KEY: 'v' }, OPEN),
    {
      payers: 1,
      revenueMicro: 10_000_000,
      fundedMicro: 1_200_000,
      spentMicro: 1_500_000,
    },
  );
  assert.deepEqual(loud, { open: ['models', 'voice'], overMicro: 300_000 });
  const items = spendActions(loud, words, { money });
  assert.deepEqual(
    items.map((i) => [i.id, i.area, i.urgency, i.title, i.act.href]),
    [
      ['money:spend-open', 'money', 'now', '2 open', 'money/safety'],
      ['money:spend-over', 'money', 'now', 'over by 0.30', 'money/safety'],
    ],
  );
  assert.equal(
    spendActions(loud, words, { money, href: '/admin/safety' })[0].act.href,
    '/admin/safety',
  );
});
