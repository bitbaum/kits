import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bundlers such as Next's Turbopack refuse a barrel that re-exports itself
// ("circular re-export"), though Node accepts it. 0.2.1 shipped one.
test('the metrics index does not re-export itself', () => {
  const src = readFileSync(new URL('../../src/metrics/index.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /from '\.\/index(\.js)?'/);
});
