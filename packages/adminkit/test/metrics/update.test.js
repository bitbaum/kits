import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeReport } from '@bitbaum/adminkit/metrics';
import { numbersIn } from '@bitbaum/adminkit/metrics';
import {
  costBound,
  draftUpdate,
  updateFacts,
  updateMessages,
  updateText,
} from '@bitbaum/adminkit/metrics';
const AS_OF = /* @__PURE__ */ new Date('2026-12-14T12:00:00.000Z');
const pay = (customer, m, amount) => {
  const from = /* @__PURE__ */ new Date(`${m}-01T00:00:00Z`);
  const until = new Date(from);
  until.setUTCMonth(until.getUTCMonth() + 1);
  return {
    id: `${customer}${m}`,
    customer,
    amount,
    at: from,
    covers: { from, until },
    kind: 'recurring',
  };
};
const facts = {
  currency: 'CHF',
  payments: [
    pay('a', '2026-10', 1500),
    pay('a', '2026-11', 1500),
    pay('b', '2026-11', 1500),
    pay('a', '2026-12', 1500),
    pay('b', '2026-12', 1500),
  ],
  costs: [
    {
      id: 'c',
      category: 'opex.tools',
      amount: 5e4,
      at: /* @__PURE__ */ new Date('2026-11-05T00:00:00Z'),
    },
  ],
  signups: [],
  activity: [],
  cash: { balance: 2e6, at: /* @__PURE__ */ new Date('2026-12-01T00:00:00Z') },
};
const report = computeReport(facts, AS_OF, 12);
test('the insider update has every headline figure with its change, what went wrong, what cannot be computed, and the asks', () => {
  const f = updateFacts(
    report,
    {
      company: 'Acme',
      audience: 'insider',
      highlights: '- Shipped the app',
      lowlights: 'Hiring slow',
      asks: 'Intros to lenders\n\n',
    },
    'en',
  );
  assert.equal(f.month, '2026-11');
  const mrr = f.figures.find((x) => x.id === 'mrr');
  assert.match(mrr.change, /^\+CHF\s15\.00$/);
  assert.equal(mrr.good, true);
  assert.ok(f.figures.some((x) => x.id === 'netBurn'));
  assert.ok(f.refused.some((r) => r.label && r.why));
  const text = updateText(f);
  assert.match(text, /Acme: update for 2026-11/);
  assert.match(text, /Did not go well:\n- Net burn moved the wrong way/);
  assert.match(text, /- Hiring slow/);
  assert.match(text, /Asks:\n- Intros to lenders$/);
});
test('the outsider update leaves out cash, burn, runway and what went wrong, and says so', () => {
  const f = updateFacts(
    report,
    { company: 'Acme', audience: 'outsider', lowlights: 'Hiring slow' },
    'en',
  );
  assert.deepEqual(
    f.figures.map((x) => x.id),
    ['mrr', 'mrrGrowth', 'payingCustomers', 'mau'].filter(
      (id) => report.metrics[id].value !== null,
    ),
  );
  assert.deepEqual(f.lowlights, []);
  const text = updateText(f);
  assert.doesNotMatch(text, /Net burn|Runway|Did not go well|Hiring/);
  assert.match(text, /Cash, burn and runway go to investors in the full update\.$/);
});
test("the cost is a ceiling stated before asking: prompt bytes plus the answer's limit, per call", () => {
  const messages = updateMessages(updateFacts(report, { company: 'Acme', audience: 'insider' }));
  const bytes = messages.reduce((s, m) => s + Buffer.byteLength(m.content), 0);
  const c = costBound(messages, { maxTokens: 2e3, attempts: 3, pricePerMillion: 0 });
  assert.deepEqual(
    [c.calls, c.tokensPerCall, c.tokens, c.cost],
    [3, bytes + 2e3, 3 * (bytes + 2e3), 0],
  );
  assert.equal(
    costBound(messages, { maxTokens: 0, attempts: 1, pricePerMillion: 1e6 }).cost,
    bytes,
  );
});
test('a draft with an invented number, or one that drops a figure, is thrown away; the update without a model stands', async () => {
  const f = updateFacts(report, { company: 'Acme', audience: 'insider' }, 'en');
  const facts2 = updateText(f);
  const honest = facts2.replace('update for', 'Our update for');
  const answers = [
    'MRR grew to CHF 99 thanks to 7 new hires.',
    'Short and sweet, nothing else.',
    honest,
  ];
  const asked = [];
  const draft = await draftUpdate(f, async (_m, attempt) => {
    asked.push(attempt);
    return { text: answers[attempt], model: `m${attempt}` };
  });
  assert.equal(draft.status, 'checked');
  assert.equal(draft.text, honest);
  assert.deepEqual(
    draft.rejected.map((r) => r.model),
    ['m0', 'm1'],
  );
  assert.ok(draft.rejected[0].numbers.includes('99'));
  assert.ok(draft.rejected[1].numbers.some((n) => n.endsWith('missing')));
  const none = await draftUpdate(f, async () => {
    throw new Error('down');
  });
  assert.equal(none.status, 'facts-only');
  assert.equal(none.text, facts2);
  assert.ok(numbersIn(none.text).length > 0);
});
