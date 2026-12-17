import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BENCHMARKS, benchmarksFor, placeOf } from '@bitbaum/adminkit/metrics';
import { BY_ID } from '@bitbaum/adminkit/metrics';
import { LENSES } from '@bitbaum/adminkit/metrics';
test('every benchmark names a real figure, a reader, a dated source with a link, and how well it fits', () => {
  const lenses = new Set(LENSES.map((l) => l.id));
  for (const b of BENCHMARKS) {
    const where = `${b.metric} \xB7 ${b.source.publisher}`;
    assert.ok(BY_ID.has(b.metric), `${where}: unknown figure`);
    for (const l of b.lenses) assert.ok(lenses.has(l), `${where}: unknown lens ${l}`);
    assert.match(b.source.url, /^https:\/\//, where);
    assert.ok(b.source.date.trim(), `${where}: no date`);
    assert.ok(b.says.trim() && b.segment.trim(), where);
    if (b.fit !== 'same')
      assert.ok(b.fitNote?.trim(), `${where}: a benchmark that does not fit exactly says why`);
  }
});
test('marks: only where the source measures closely, and never on money (sources state other currencies)', () => {
  for (const b of BENCHMARKS) {
    if (!b.marks) continue;
    const where = `${b.metric} \xB7 ${b.source.publisher}`;
    assert.notEqual(b.fit, 'differs', `${where}: a mark on a benchmark that measures differently`);
    assert.notEqual(BY_ID.get(b.metric).unit, 'money', `${where}: a money mark`);
    const better = BY_ID.get(b.metric).better;
    for (const m of b.marks)
      assert.equal(m.dir, better === 'down' ? 'atMost' : 'atLeast', `${where}: ${m.label}`);
  }
});
test("placing a value: the strictest mark met and the next one, in the source's words", () => {
  const sacks = BENCHMARKS.find((b) => b.metric === 'burnMultiple' && b.marks);
  assert.deepEqual(
    Object.fromEntries(Object.entries(placeOf(1.7, sacks)).map(([k, m]) => [k, m?.value ?? null])),
    { meets: 2, short: 1.5 },
  );
  assert.equal(placeOf(0.8, sacks).short, null);
  assert.equal(placeOf(4, sacks).meets, null);
  assert.equal(placeOf(4, sacks).short.value, 3);
  const up = {
    ...sacks,
    metric: 'nps',
    marks: [
      { label: 'median', value: 33, dir: 'atLeast' },
      { label: 'top', value: 49, dir: 'atLeast' },
    ],
  };
  assert.equal(placeOf(40, up).meets.label, 'median');
  assert.equal(placeOf(40, up).short.label, 'top');
  assert.equal(placeOf(1, { ...sacks, fit: 'differs' }), null);
  assert.equal(placeOf(null, sacks), null);
});
test("benchmarks for a reader come first; the founder's view sees all", () => {
  const lender = benchmarksFor('runway', 'lender');
  assert.ok(lender.forReader.some((b) => b.source.publisher === 'First Citizens Bank'));
  assert.ok(lender.others.some((b) => b.source.publisher === 'CRV'));
  assert.equal(benchmarksFor('runway', 'operate').others.length, 0);
  assert.deepEqual(benchmarksFor('nonRecurringRevenue', 'seed'), { forReader: [], others: [] });
});
test("the feed carries each figure's benchmarks with their sources, and places nothing it has no value for", async () => {
  const { readout } = await import('@bitbaum/adminkit/metrics');
  const { toFeed } = await import('@bitbaum/adminkit/metrics');
  const r = readout(
    { currency: 'CHF', payments: [], costs: [], signups: [], activity: [] },
    /* @__PURE__ */ new Date('2026-12-14T00:00:00Z'),
  );
  const feed = toFeed(r, { company: 'Test', lens: 'lender' });
  const runway = feed.metrics.find((m) => m.id === 'runway');
  assert.ok(runway.benchmarks.length >= 3);
  assert.equal(runway.benchmarks[0].forReader, true);
  assert.ok(
    runway.benchmarks.every((b) => b.place === null && b.source.url.startsWith('https://')),
  );
  assert.match(feed.method.benchmarks, /context only/);
});
