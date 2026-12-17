import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeReport } from '@bitbaum/adminkit/metrics';
import { hasPlan, planAgainstActual, planned } from '@bitbaum/adminkit/metrics';
const AS_OF = /* @__PURE__ */ new Date('2026-12-14T12:00:00.000Z');
const month = (m) => ({
  id: m,
  customer: 'a',
  amount: 2e3,
  at: /* @__PURE__ */ new Date(`${m}-01T00:00:00Z`),
  covers: {
    from: /* @__PURE__ */ new Date(`${m}-01T00:00:00Z`),
    until: new Date(
      /* @__PURE__ */ new Date(`${m}-01T00:00:00Z`).setUTCMonth(
        /* @__PURE__ */ new Date(`${m}-01T00:00:00Z`).getUTCMonth() + 1,
      ),
    ),
  },
  kind: 'recurring',
});
const facts = {
  currency: 'CHF',
  payments: ['2026-09', '2026-10', '2026-11', '2026-12'].map(month),
  costs: [],
  signups: [],
  activity: [],
};
test("a later plan line wins; actuals only for complete months; variance is actual minus plan, better or worse by the figure's direction", () => {
  const lines = [
    { id: '1', figure: 'revenue', amount: 1500, from: '2026-10', until: '2026-12' },
    { id: '2', figure: 'revenue', amount: 2500, from: '2026-11' },
    { id: '3', figure: 'opex', amount: 1e3, from: '2026-11' },
  ];
  assert.equal(planned(lines, 'revenue', '2026-10'), 1500);
  assert.equal(planned(lines, 'revenue', '2026-11'), 2500);
  assert.equal(planned(lines, 'revenue', '2026-09'), null);
  const r = planAgainstActual(computeReport(facts, AS_OF, 12), lines);
  const oct = r.months.find((m) => m.month === '2026-10');
  const nov = r.months.find((m) => m.month === '2026-11');
  const dec = r.months.find((m) => m.month === '2026-12');
  assert.deepEqual(
    [oct.cells.revenue.actual, oct.cells.revenue.variance, oct.cells.revenue.better],
    [2e3, 500, true],
  );
  assert.equal(oct.cells.revenue.ratio, 500 / 1500);
  assert.deepEqual([nov.cells.revenue.variance, nov.cells.revenue.better], [-500, false]);
  assert.deepEqual(
    [nov.cells.opex.actual, nov.cells.opex.variance, nov.cells.opex.better],
    [0, -1e3, true],
  );
  assert.equal(dec.complete, false);
  assert.deepEqual(
    [dec.cells.revenue.plan, dec.cells.revenue.actual, dec.cells.revenue.variance],
    [2500, null, null],
  );
  assert.deepEqual(
    [r.total.revenue.plan, r.total.revenue.actual, r.total.revenue.months],
    [4e3, 4e3, 2],
  );
  assert.equal(r.total.revenue.better, null);
  assert.ok(hasPlan(r));
  assert.ok(!hasPlan(planAgainstActual(computeReport(facts, AS_OF, 12), [])));
});
test('the net result is derived from a full plan of revenue and both costs, and says so', () => {
  const lines = [
    { id: '1', figure: 'revenue', amount: 3e3, from: '2026-11', until: '2026-11' },
    { id: '2', figure: 'cogs', amount: 500, from: '2026-11', until: '2026-11' },
    { id: '3', figure: 'opex', amount: 1e3, from: '2026-11', until: '2026-11' },
  ];
  const nov = planAgainstActual(computeReport(facts, AS_OF, 12), lines).months.find(
    (m) => m.month === '2026-11',
  );
  assert.deepEqual(
    [
      nov.cells.netResult.plan,
      nov.cells.netResult.planFrom,
      nov.cells.netResult.actual,
      nov.cells.netResult.variance,
    ],
    [1500, 'derived', 2e3, 500],
  );
  const entered = planAgainstActual(computeReport(facts, AS_OF, 12), [
    ...lines,
    { id: '4', figure: 'netResult', amount: -200, from: '2026-11' },
  ]).months.find((m) => m.month === '2026-11');
  assert.deepEqual(
    [entered.cells.netResult.plan, entered.cells.netResult.planFrom],
    [-200, 'entered'],
  );
});
