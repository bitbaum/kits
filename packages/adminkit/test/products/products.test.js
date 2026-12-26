import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defineBackOffice, mayOpen } from '../../dist/index.js';
import { usageReport } from '../../dist/numbers/index.js';
import {
  answerMetrics,
  figuresOf,
  productMetrics,
  productsScreen,
  readProducts,
  totalsOf,
} from '../../dist/products/index.js';
import { Products } from '../../dist/products/react/index.js';

const now = new Date('2026-12-26T12:00:00Z');
const report = usageReport(
  {
    people: [
      { id: 'owner', joined: now, name: 'The owner' },
      { id: 'ada', joined: now, name: 'Ada', email: 'ada@example.org', lastSeen: now },
      { id: 'bo', joined: new Date('2026-06-01T12:00:00Z') },
    ],
    use: [],
    team: ['owner'],
  },
  now,
);
const metrics = productMetrics({
  app: 'one',
  report,
  customersByPlan: { plus: 2, pro: 1 },
  mrrChf: 87,
  now,
});
const asked = (authorization) =>
  new Request('https://one.example/api/admin/metrics', {
    headers: authorization ? { authorization } : {},
  });

test('a product exports counts, without the team and without anybody’s name', () => {
  assert.deepEqual(figuresOf(JSON.parse(JSON.stringify(metrics))), {
    accounts: 2,
    joined: 1,
    active: 1,
    paying: 3,
    mrrChf: 87,
  });
  assert.doesNotMatch(JSON.stringify(metrics), /Ada|example\.org|"ada"/);
});

test('without the right token the address does not exist, and nothing is read', async () => {
  let read = 0;
  const load = async () => {
    read += 1;
    return metrics;
  };
  for (const [header, token] of [
    [undefined, 'secret'],
    ['Bearer wrong', 'secret'],
    ['Bearer ', 'secret'],
    ['secret', 'secret'],
    ['Bearer undefined', undefined],
    ['Bearer ', ''],
  ])
    assert.equal((await answerMetrics(asked(header), token, load)).status, 404);
  assert.equal(read, 0);
  const answer = await answerMetrics(asked('Bearer secret'), 'secret', load);
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('cache-control'), 'no-store');
  const failed = await answerMetrics(asked('Bearer secret'), 'secret', async () => {
    throw new Error('password=hunter2');
  });
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /hunter2/);
});

test('what is missing or nonsense is null, never zero', () => {
  assert.equal(figuresOf({ schema: 'something/else', users: { total: 4 } }), null);
  assert.equal(figuresOf(null), null);
  assert.deepEqual(
    figuresOf({
      schema: metrics.schema,
      users: { total: '12', signups: -1, active_30d: 0 },
      revenue: { customers_by_plan: { pro: null }, mrr_gross: null },
    }),
    { accounts: null, joined: null, active: 0, paying: null, mrrChf: null },
  );
  const unread = figuresOf(productMetrics({ app: 'x', report: null, now }));
  assert.equal(unread.accounts, null);
});

const products = [
  { id: 'one', name: 'One', url: 'https://one.example', office: '/manage', token: 't1' },
  { id: 'down', name: 'Down', url: 'https://down.example', token: 't2' },
  { id: 'slow', name: 'Slow', url: 'https://slow.example', token: 't3' },
  { id: 'new', name: 'New', url: 'https://new.example' },
  { id: 'plain', name: 'Plain', url: 'http://plain.example', token: 't5' },
];
const sent = [];
const web = async (url, { headers, redirect, signal }) => {
  sent.push({ url: url.href, token: headers.authorization, redirect });
  if (url.host === 'slow.example')
    return new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
  if (url.host === 'down.example') return new Response('no', { status: 503 });
  return url.pathname === '/api/health' ? Response.json({ ok: true }) : Response.json(metrics);
};

test('every product is a row, whatever it answers, and a token goes to its own https address only', async () => {
  // AbortSignal.timeout does not keep Node running by itself.
  const alive = setInterval(() => {}, 5);
  const rows = await readProducts(products, { fetch: web, timeoutMs: 20 });
  clearInterval(alive);
  assert.deepEqual(
    rows.map((r) => [r.id, r.up, r.state]),
    [
      ['one', true, 'read'],
      ['down', false, 'unreadable'],
      ['slow', null, 'unreadable'],
      ['new', true, 'off'],
      ['plain', true, 'off'],
    ],
  );
  assert.equal(rows[0].href, 'https://one.example/manage');
  assert.ok(sent.every((s) => s.redirect === 'error'));
  assert.deepEqual(
    sent
      .filter((s) => s.token)
      .map((s) => [s.url, s.token])
      .sort(),
    [
      ['https://down.example/api/admin/metrics', 'Bearer t2'],
      ['https://one.example/api/admin/metrics', 'Bearer t1'],
      ['https://slow.example/api/admin/metrics', 'Bearer t3'],
    ],
  );
  assert.deepEqual(totalsOf(rows).accounts, { sum: 2, known: 1 });

  const html = renderToStaticMarkup(createElement(Products, { rows }));
  assert.match(html, /Something is wrong here: Down\. No answer from: Slow\./);
  assert.match(html, /from 1 of 5 products/);
  assert.match(html, /Figures not connected yet/);
  // What needs a look comes before the busiest product.
  assert.ok(html.indexOf('data-adk-product="down"') < html.indexOf('data-adk-product="one"'));
});

test('a sum nobody knows is not a zero, a real zero is', () => {
  const row = (figures) => ({
    id: 'a',
    name: 'A',
    href: 'https://a.example/',
    up: true,
    state: 'read',
    figures: { accounts: 0, joined: null, active: null, paying: null, mrrChf: null, ...figures },
  });
  const html = renderToStaticMarkup(createElement(Products, { rows: [row({})], lang: 'de' }));
  assert.match(html, /Alle Produkte laufen\./);
  assert.match(html, /<dd class="adk-figure">0<\/dd>/);
  assert.match(html, /Nicht erfasst/);
  assert.match(renderToStaticMarkup(createElement(Products, { rows: [] })), /No product is listed/);
});

test('the screen is for admins only', () => {
  const office = defineBackOffice({ product: 'One', screens: [productsScreen()] });
  assert.equal(mayOpen(office, 'products', 'admin'), true);
  assert.equal(mayOpen(office, 'products', 'staff'), false);
});
