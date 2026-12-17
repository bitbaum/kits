import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeReport } from '@bitbaum/adminkit/metrics';
import { askMetric, matchByWords } from '@bitbaum/adminkit/metrics';
const D = (s) => /* @__PURE__ */ new Date(`${s}T00:00:00.000Z`);
const facts = {
  currency: 'CHF',
  payments: [
    {
      id: 'p1',
      customer: 'a',
      amount: 1500,
      at: D('2026-11-01'),
      kind: 'recurring',
      covers: { from: D('2026-11-01'), until: D('2026-12-01') },
    },
  ],
  costs: [],
  signups: [{ actor: 'a', at: D('2026-10-20') }],
  activity: [{ actor: 'a', at: D('2026-12-13') }],
};
const report = computeReport(facts, /* @__PURE__ */ new Date('2026-12-14T12:00:00.000Z'), 4);
const never = async () => {
  throw new Error('no model may be called');
};
test('clear words pick the figure without asking any model', async () => {
  const r = await askMetric('How many sign-ups did we have?', report, never);
  assert.equal(r.status, 'found');
  assert.equal(r.status === 'found' && r.metric.id, 'signups');
  assert.equal(r.status === 'found' && r.via, 'words');
  const m = await askMetric('what is our MRR', report, never);
  assert.equal(m.status === 'found' && m.metric.id, 'mrr');
});
test('a model answer counts only when it is an id on the list; anything else is refused and the next model asked', async () => {
  const seen = [];
  const ask = async (_messages, attempt) => {
    seen.push(attempt);
    return attempt === 0
      ? { text: 'monthly_revenue_total', model: 'm1' }
      : { text: ' `nrr`. ', model: 'm2' };
  };
  const r = await askMetric('Wie gut halten wir Umsatz?', report, ask);
  assert.deepEqual(seen, [0, 1]);
  assert.equal(r.status === 'found' && r.metric.id, 'nrr');
  assert.equal(r.status === 'found' && r.via, 'model');
  assert.equal(r.status === 'found' && r.model, 'm2');
});
test('NONE, failures or no model: not known, with suggestions, never a guess', async () => {
  const none = async () => ({ text: 'NONE', model: 'm' });
  const a = await askMetric('Wie ist das Wetter?', report, none);
  assert.equal(a.status, 'unknown');
  assert.ok(a.status === 'unknown' && a.suggestions.length > 0);
  const broken = async () => {
    throw new Error('down');
  };
  assert.equal((await askMetric('Wie ist das Wetter?', report, broken)).status, 'unknown');
  assert.equal((await askMetric('Wie ist das Wetter?', report)).status, 'unknown');
});
test('word matching ranks label and id words; ties do not decide', () => {
  const metrics = Object.values(report.metrics);
  const ranked = matchByWords('paying customers', metrics);
  assert.equal(ranked[0]?.metric.id, 'payingCustomers');
  const tie = matchByWords('active people', metrics);
  assert.equal(tie[0]?.score, tie[1]?.score);
});
