import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCommit, healthResponse, probeWithin, summariseHealth } from '@bitbaum/sitekit/health';

const parts = { commit: null, db: 'up', accounts: true, mail: false, ai: false };

test('healthy means the database answers and people can sign in; mail and AI only report', () => {
  assert.equal(summariseHealth(parts).ok, true);
  assert.equal(summariseHealth({ ...parts, db: 'down' }).ok, false);
  assert.equal(summariseHealth({ ...parts, db: 'unconfigured' }).ok, false);
  assert.equal(summariseHealth({ ...parts, accounts: false }).ok, false);
});

test("a product's own parts are carried through and decide nothing", () => {
  const health = summariseHealth({ ...parts, sharedSignIn: false });
  assert.equal(health.sharedSignIn, false);
  assert.equal(health.ok, true);
  assert.deepEqual(health.off, ['mail', 'ai', 'sharedSignIn'], 'what is switched off, by name');
  assert.deepEqual(summariseHealth({ ...parts, mail: true, ai: true }).off, []);
});

test('only a full commit id is a commit', () => {
  const full = 'a'.repeat(40);
  assert.equal(buildCommit(full), full);
  assert.equal(buildCommit('abc1234'), null);
  assert.equal(buildCommit(''), null);
  assert.equal(buildCommit('dev'), null);
});

test('a probe is up, down, too slow, or not there to ask', async () => {
  assert.equal(await probeWithin(true, async () => 1), 'up');
  assert.equal(await probeWithin(true, async () => Promise.reject(new Error('no'))), 'down');
  assert.equal(await probeWithin(true, () => new Promise((r) => setTimeout(r, 200)), 20), 'down');
  let asked = false;
  assert.equal(await probeWithin(false, async () => (asked = true)), 'unconfigured');
  assert.equal(asked, false, 'a database that is not configured is not asked');
});

test('the response says 503 with the same body, and is never cached', async () => {
  const good = healthResponse(summariseHealth(parts));
  assert.equal(good.status, 200);
  assert.equal(good.headers.get('cache-control'), 'no-store');
  const bad = healthResponse(summariseHealth({ ...parts, db: 'down' }));
  assert.equal(bad.status, 503);
  assert.deepEqual(await bad.json(), { ok: false, ...parts, db: 'down', off: ['mail', 'ai'] });
});
