import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  accrued,
  computeReport,
  monthsCovered,
  monthsUpTo,
  movements,
  mrrByCustomer,
} from '@bitbaum/adminkit/metrics';
const D = (s) => /* @__PURE__ */ new Date(`${s}T00:00:00.000Z`);
const monthly = (customer, from, amount = 1500, id = `${customer}-${from}`) => {
  const start = D(from);
  const until = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, start.getUTCDate()),
  );
  return { id, customer, amount, at: start, kind: 'recurring', covers: { from: start, until } };
};
const facts = (over = {}) => ({
  currency: 'CHF',
  payments: [],
  costs: [],
  signups: [],
  activity: [],
  ...over,
});
test('months, and money spread over the time it pays for', () => {
  assert.deepEqual(monthsUpTo(D('2026-12-14'), 3), ['2026-10', '2026-11', '2026-12']);
  const year = {
    amount: 36500,
    at: D('2026-01-01'),
    covers: { from: D('2026-01-01'), until: D('2027-01-01') },
  };
  assert.equal(Math.round(accrued(year, D('2026-02-01'), D('2026-03-01'))), 2800, '28 of 365 days');
  assert.equal(
    accrued({ amount: 500, at: D('2026-02-10') }, D('2026-02-01'), D('2026-03-01')),
    500,
  );
  assert.equal(accrued({ amount: 500, at: D('2026-03-10') }, D('2026-02-01'), D('2026-03-01')), 0);
});
test('MRR counts recurring payments covering the instant, normalised to a month; a pass is not MRR', () => {
  const yearly = {
    id: 'y',
    customer: 'y',
    amount: 12900,
    at: D('2026-06-01'),
    kind: 'recurring',
    covers: { from: D('2026-06-01'), until: D('2027-06-01') },
  };
  const pass = {
    id: 'p',
    customer: 'p',
    amount: 1500,
    at: D('2026-12-01'),
    kind: 'one-time',
    covers: { from: D('2026-12-01'), until: D('2026-12-31') },
  };
  const m = mrrByCustomer([monthly('a', '2026-12-01'), yearly, pass], D('2026-12-10'));
  assert.equal(Math.round(m.get('a')), 1500);
  assert.equal(m.get('y'), 12900 / 12);
  assert.equal(
    monthsCovered({ from: D('2026-02-01'), until: D('2026-03-01') }),
    1,
    '28 days is a month',
  );
  assert.equal(
    monthsCovered({ from: D('2026-03-01'), until: D('2026-04-01') }),
    1,
    '31 days is a month',
  );
  assert.ok(
    Math.abs(monthsCovered({ from: D('2026-03-01'), until: D('2026-03-08') }) - 7 / 30.4375) < 1e-9,
    'a week by its days',
  );
  assert.equal(m.has('p'), false);
});
test('MRR movements: new, expansion, contraction, churn and reactivation, customer by customer', () => {
  const payments = [
    // a: pays Oct and Nov, gone in Dec (churn in Dec).
    monthly('a', '2026-10-01'),
    monthly('a', '2026-11-01'),
    // b: Nov at 1500, Dec at 2900 (expansion).
    monthly('b', '2026-11-01'),
    monthly('b', '2026-12-01', 2900),
    // c: new in Dec.
    monthly('c', '2026-12-01'),
    // d: paid in Aug (before the months shown), back in Dec (reactivation).
    monthly('d', '2026-08-01'),
    monthly('d', '2026-12-01'),
  ];
  const [, , dec] = movements(payments, ['2026-10', '2026-11', '2026-12']);
  assert.equal(dec.month, '2026-12');
  assert.equal(Math.round(dec.startMrr), 3e3, 'a and b at the end of November');
  assert.equal(Math.round(dec.churned), 1500, 'a');
  assert.equal(Math.round(dec.expansion), 1400, 'b: 1500 \u2192 2900');
  assert.equal(Math.round(dec.newMrr), 1500, 'c');
  assert.equal(Math.round(dec.reactivation), 1500, 'd');
  assert.equal(Math.round(dec.endMrr), 2900 + 1500 + 1500);
});
test('the report: flows from the last complete month, states at asOf, and refusals with reasons', () => {
  const r = computeReport(
    facts({
      payments: [
        monthly('a', '2026-11-01'),
        monthly('a', '2026-12-01'),
        monthly('b', '2026-11-20'),
      ],
      costs: [
        { id: 'ai', category: 'cogs.ai', amount: 300, at: D('2026-11-15') },
        { id: 'ads', category: 'opex.marketing', amount: 4e3, at: D('2026-11-20') },
        {
          id: 'host',
          category: 'cogs.hosting',
          amount: 1200,
          at: D('2026-11-01'),
          covers: { from: D('2026-11-01'), until: D('2026-12-01') },
        },
      ],
      signups: [
        { actor: 'a', at: D('2026-10-25') },
        { actor: 'b', at: D('2026-11-01') },
        { actor: 'z', at: D('2026-11-02') },
      ],
      activity: [
        { actor: 'a', at: D('2026-12-14') },
        { actor: 'b', at: D('2026-12-10') },
        { actor: 'z', at: D('2026-11-20') },
      ],
      cash: { balance: 1e5, at: D('2026-12-01') },
    }),
    /* @__PURE__ */ new Date('2026-12-14T12:00:00.000Z'),
    3,
  );
  const v = (id) => r.metrics[id].value;
  assert.equal(Math.round(v('mrr')), 3e3, 'a (December) and b (20 November to 20 December)');
  assert.equal(v('payingCustomers'), 2);
  assert.equal(Math.round(v('arr')), 36e3);
  const nov = r.pnl.find((p) => p.month === '2026-11');
  assert.equal(Math.round(nov.revenue), 1500 + 550);
  assert.equal(v('cogs'), 1500);
  assert.equal(v('opex'), 4e3);
  assert.equal(
    Math.round(v('grossMargin')),
    Math.round(((nov.revenue - 1500) / nov.revenue) * 100),
  );
  assert.equal(
    Math.round(v('cac')),
    2e3,
    '4000 of marketing \xF7 2 new paying customers in November',
  );
  assert.equal(Math.round(v('runway') * 10) / 10, Math.round((1e5 / 3450) * 10) / 10);
  assert.equal(v('ltv'), null);
  assert.match(r.metrics.logoChurn.why, /Needs 3 complete months/);
  assert.equal(v('dau'), 1);
  assert.equal(v('wau'), 2);
  assert.equal(v('mau'), 3);
  assert.equal(v('signups'), 2, 'b and z in November');
  assert.equal(r.metrics.conversion.n, 3);
  assert.equal(Math.round(v('conversion')), 67);
  assert.equal(r.months.join(), '2026-10,2026-11,2026-12');
});
test('runway: cash over the average net burn of the last complete months', () => {
  const r = computeReport(
    facts({
      costs: [{ id: 'c', category: 'opex.tools', amount: 1e3, at: D('2026-11-10') }],
      cash: { balance: 6e3, at: D('2026-12-01') },
    }),
    /* @__PURE__ */ new Date('2026-12-14T00:00:00.000Z'),
    2,
  );
  assert.equal(r.metrics.runway.value, 6);
  assert.equal(r.metrics.runway.basis, 'derived');
});
test('churn and lifetime value appear only once three months each start with ten paying customers', () => {
  const payments = [];
  const people = Array.from({ length: 12 }, (_, i) => `c${i}`);
  const starts = ['2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'];
  people.forEach((p, i) => starts.forEach((s, k) => k < 2 + i && payments.push(monthly(p, s))));
  const r = computeReport(
    facts({
      payments,
      costs: [{ id: 'ai', category: 'cogs.ai', amount: 1e3, at: D('2026-11-10') }],
    }),
    /* @__PURE__ */ new Date('2026-12-14T00:00:00.000Z'),
    5,
  );
  assert.notEqual(r.metrics.logoChurn.value, null, r.metrics.logoChurn.why ?? '');
  assert.ok(r.metrics.logoChurn.value > 0);
  assert.notEqual(r.metrics.ltv.value, null, r.metrics.ltv.why ?? '');
});
test('nothing at all: every figure is either zero or refused with a reason, never NaN', () => {
  const r = computeReport(facts(), /* @__PURE__ */ new Date('2026-12-14T00:00:00.000Z'));
  for (const m of Object.values(r.metrics)) {
    if (m.value === null) assert.ok(m.why, m.id);
    else assert.ok(Number.isFinite(m.value), m.id);
  }
});
test('Rule of 40 waits for a year of recurring revenue, and then uses growth over that year, never one month compounded', () => {
  const short = computeReport(
    facts({
      payments: [
        monthly('a', '2026-11-01'),
        monthly('a', '2026-12-01'),
        monthly('b', '2026-11-01', 2900),
      ],
    }),
    /* @__PURE__ */ new Date('2026-12-14T00:00:00.000Z'),
    3,
  );
  assert.equal(short.metrics.ruleOf40.value, null);
  assert.match(short.metrics.ruleOf40.why, /a full year/);
  const payments = [];
  for (let m = 0; m < 13; m++)
    payments.push(
      monthly('a', `${m < 2 ? 2025 : 2026}-${String(((m + 10) % 12) + 1).padStart(2, '0')}-01`),
    );
  for (const m of ['2026-11-01', '2026-12-01']) payments.push(monthly('b', m));
  const r = computeReport(
    facts({ payments }),
    /* @__PURE__ */ new Date('2026-12-14T00:00:00.000Z'),
    12,
  );
  assert.equal(Math.round(r.metrics.ruleOf40.value), 200);
});
test("the investor update shows the report's own numbers, and lists what is not computable with why", async () => {
  const { investorUpdate } = await import('@bitbaum/adminkit/metrics');
  const r = computeReport(
    facts({ payments: [monthly('a', '2026-12-01'), monthly('b', '2026-11-20')] }),
    /* @__PURE__ */ new Date('2026-12-14T12:00:00.000Z'),
    3,
  );
  const md = investorUpdate(r, { company: 'Example' });
  assert.match(md, /^# Example: update as of 2026-12-14/);
  assert.match(md, /\| Monthly recurring revenue \| CHF\s30\.00 \| measured, n = 2 \|/);
  assert.match(md, /## Not computable yet[\s\S]*\*\*Runway\*\*: No cash balance entered\./);
  assert.equal(md.match(/^\| 2026-1[0-2] /gm)?.length, 6, 'three months in each table');
});
