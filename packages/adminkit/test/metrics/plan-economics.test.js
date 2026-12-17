import { test } from 'node:test';
import assert from 'node:assert/strict';
import { percentile, planEconomics } from '@bitbaum/adminkit/metrics';
const people = (plan, costs, revenue = 1e3) =>
  costs.map((modelCost) => ({ plan, revenue, modelCost }));
test('nearest-rank percentiles', () => {
  const xs = Array.from({ length: 100 }, (_, i) => i + 1);
  assert.equal(percentile(xs, 0.9), 90);
  assert.equal(percentile(xs, 0.99), 99);
  assert.equal(percentile([], 0.9), null);
});
test('median from one person, marked few; p90 refused under ten people, p99 under a hundred', () => {
  const [plus] = planEconomics(people('plus', [10, 30, 20]));
  assert.deepEqual(plus.medianCost, { value: 20, status: 'few', n: 3 });
  assert.equal(plus.p90Cost.status, 'refused');
  assert.equal(plus.p90Cost.value, null);
  assert.equal(plus.p99Cost.status, 'refused');
});
test('heavy usage is measured once there are enough people', () => {
  const costs = Array.from({ length: 120 }, (_, i) => (i + 1) * 100);
  const [max] = planEconomics(people('max', costs));
  assert.equal(max.medianCost.status, 'measured');
  assert.equal(max.medianCost.value, 6050);
  assert.deepEqual(max.p90Cost, { value: 10800, status: 'measured', n: 120 });
  assert.deepEqual(max.p99Cost, { value: 11900, status: 'measured', n: 120 });
});
test('contribution is never computed on a missing fee stream, and says what it leaves out', () => {
  const rows = [...people('plus', [100, 100], 1e3), ...people('max', [300], 2e3)];
  const [maxNo] = planEconomics(rows);
  assert.equal(maxNo.contribution.status, 'not-connected');
  assert.equal(maxNo.contribution.value, null);
  const [max, plus] = planEconomics(rows, { paymentFees: 400 });
  assert.equal(plus.plan, 'plus');
  assert.equal(plus.contribution.value, 2e3 - 200 - 200);
  assert.equal(plus.contributionPerPerson.value, 800);
  assert.match(plus.contribution.why ?? '', /Support/);
  assert.equal(max.contribution.value, 2e3 - 300 - 200);
  const [, withSupport] = planEconomics(rows, { paymentFees: 400, support: 300 });
  assert.equal(withSupport.contribution.value, 2e3 - 200 - 200 - 200);
  assert.equal(withSupport.contribution.why, void 0);
});
