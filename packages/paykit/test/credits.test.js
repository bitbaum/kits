import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyCreditEvent,
  autoTopUpBackoffMinutes,
  autoTopUpDue,
  balanceOf,
  checkCharge,
  creditBook,
  expiryDue,
  feeFor,
  limitWindow,
  lotsOf,
  memoryLedger,
  parseAmount,
  providerTopUp,
  recordAutoTopUp,
  refundEligibility,
  topUpFromSettlement,
  topUpQuote,
} from '../dist/credits/index.js';

const t0 = new Date('2026-12-03T10:00:00Z');
const later = (ms) => new Date(t0.getTime() + ms);
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

function setup(over = {}) {
  let now = t0;
  const ledger = memoryLedger();
  const book = creditBook({ ledger, currency: 'CHF', now: () => now, ...over });
  return { ledger, book, at: (d) => (now = d) };
}
const topUp = (book, key, amount, extra = {}) =>
  book.topUp({ account: 'a', idempotencyKey: key, credit: { amount, currency: 'CHF' }, fee: 55, rail: 'card', refundable: true, ...extra });

// ── Quote ──────────────────────────────────────────────────────────────

test('the fee is a percent with a minimum, in integers, rounded up by default', () => {
  const card = { percent: 5.5, min: 80 };
  assert.equal(feeFor(1000, card), 80, '5.5% of 10.00 is 0.55, the minimum 0.80 wins');
  assert.equal(feeFor(10000, card), 550);
  assert.equal(feeFor(1001, { percent: 5.5 }), 56, '55.055 rounds up');
  assert.equal(feeFor(1001, { percent: 5.5, rounding: 'down' }), 55);
  assert.equal(feeFor(1001, { percent: 5.5, rounding: 'nearest' }), 55);
  assert.equal(feeFor(1010, { percent: 5.5, rounding: 'nearest' }), 56, '55.55 rounds to 56');
  assert.equal(feeFor(10000, { percent: 5, fixed: 30, max: 400 }), 400);
  assert.equal(feeFor(10000, null), 0);
  // 0.1 + 0.2 would betray a float: a hundredth of a percent is read exactly.
  assert.equal(feeFor(100_000_000, { percent: 0.29 }), 290_000);
});

test('topUpQuote: the fee per rail, added or included, and the limits', () => {
  const fees = { card: { percent: 5.5, min: 80 }, bitcoin: { percent: 5 } };
  assert.deepEqual(topUpQuote({ amount: 2000, currency: 'chf', rail: 'card', fees }), {
    ok: true,
    rail: 'card',
    credit: { amount: 2000, currency: 'CHF' },
    fee: { amount: 110, currency: 'CHF' },
    total: { amount: 2110, currency: 'CHF' },
  });
  const btc = topUpQuote({ amount: 2000, currency: 'CHF', rail: 'bitcoin', fees });
  assert.equal(btc.fee.amount, 100);
  const included = topUpQuote({ amount: 2000, currency: 'CHF', rail: 'card', fees, mode: 'included' });
  assert.equal(included.credit.amount, 1890);
  assert.equal(included.total.amount, 2000);
  assert.deepEqual(topUpQuote({ amount: 2000, currency: 'CHF', rail: 'twint', fees }), { ok: false, reason: 'unknown_rail', rail: 'twint' });
  assert.equal(topUpQuote({ amount: 2000, currency: 'CHF', rail: 'twint', fees, fee: { percent: 1 } }).fee.amount, 20, 'fee is the fallback');
  assert.equal(topUpQuote({ amount: 400, currency: 'CHF', rail: 'card', fees, minimum: 500 }).reason, 'below_minimum');
  assert.equal(topUpQuote({ amount: 900000, currency: 'CHF', rail: 'card', fees, maximum: 500000 }).reason, 'above_maximum');
  assert.equal(topUpQuote({ amount: 50, currency: 'CHF', rail: 'card', fees, mode: 'included' }).reason, 'fee_exceeds_amount');
  assert.throws(() => topUpQuote({ amount: 10.5, currency: 'CHF', rail: 'card' }), RangeError);
});

test('parseAmount reads typed money as text, never through a float', () => {
  assert.equal(parseAmount('12', 'CHF'), 1200);
  assert.equal(parseAmount('12.5', 'CHF'), 1250);
  assert.equal(parseAmount('12,05', 'CHF'), 1205);
  assert.equal(parseAmount("1'000.10", 'CHF'), 100010);
  assert.equal(parseAmount('0.29', 'CHF'), 29);
  assert.equal(parseAmount('12.345', 'CHF'), null);
  assert.equal(parseAmount('2100', 'SAT'), 2100);
  assert.equal(parseAmount('1.5', 'SAT'), null);
  assert.equal(parseAmount('-3', 'CHF'), null);
  assert.equal(parseAmount('abc', 'CHF'), null);
});

// ── Charge, floor, key limits ──────────────────────────────────────────

test('a charge is refused with 402 when it would go below the floor, and a negative balance refuses even a free use', async () => {
  const { book } = setup();
  await topUp(book, 'stripe:pi_1', 1000);
  const ok = await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 900, meta: { model: 'm1' } });
  assert.equal(ok.ok, true);
  assert.equal(ok.balance, 100);
  const refused = await book.charge({ account: 'a', idempotencyKey: 'c2', cost: 101 });
  assert.deepEqual(refused, { ok: false, reason: 'insufficient_credit', status: 402, cost: 101, available: 100, floor: 0 });
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c3', cost: 100 })).ok, true, 'down to exactly the floor');

  await book.adjust({ account: 'a', idempotencyKey: 'adj-1', amount: -50 });
  assert.equal((await book.summary('a')).balance, -50);
  const free = await book.charge({ account: 'a', idempotencyKey: 'c4', cost: 0 });
  assert.equal(free.ok, false);
  assert.equal(free.reason, 'insufficient_credit');
});

test('the floor is the app\'s: an allowance below zero lets uses run into debt up to it', async () => {
  const { book } = setup({ floor: -500 });
  await topUp(book, 't1', 100);
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 600 })).ok, true);
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c2', cost: 1 })).reason, 'insufficient_credit');
});

test('the same idempotency key charges once', async () => {
  const { book, ledger } = setup();
  await topUp(book, 't1', 1000);
  const first = await book.charge({ account: 'a', idempotencyKey: 'req-9', cost: 300 });
  const again = await book.charge({ account: 'a', idempotencyKey: 'req-9', cost: 300 });
  assert.equal(first.duplicate, false);
  assert.equal(again.duplicate, true);
  assert.equal(again.balance, 700);
  assert.equal(ledger.dump().length, 2);
});

test('two charges at once cannot both spend the last franc', async () => {
  const { book } = setup();
  await topUp(book, 't1', 100);
  const results = await Promise.all([1, 2, 3].map((n) => book.charge({ account: 'a', idempotencyKey: `c${n}`, cost: 60 })));
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal((await book.summary('a')).balance, 40);
});

test('a key has its own limit per daily, weekly or monthly window, counted at UTC boundaries', async () => {
  const limits = { k1: { limit: 500, reset: 'daily' } };
  const { book, at } = setup({ keyLimit: (key) => limits[key] });
  await topUp(book, 't1', 10_000);
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 400, key: 'k1' })).ok, true);
  const over = await book.charge({ account: 'a', idempotencyKey: 'c2', cost: 101, key: 'k1' });
  assert.deepEqual(over, { ok: false, reason: 'key_limit', status: 402, cost: 101, key: 'k1', limit: 500, spent: 400, resetsAt: '2026-12-04T00:00:00.000Z' });
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c3', cost: 101, key: 'k2' })).ok, true, 'another key is not limited');
  at(new Date('2026-12-04T00:00:00Z'));
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c4', cost: 500, key: 'k1' })).ok, true, 'a new day');
});

test('limitWindow: a week starts on Monday, a month on the 1st, never-resetting has no end', () => {
  const wed = new Date('2026-12-02T15:00:00Z');
  assert.equal(limitWindow('weekly', wed).start.toISOString(), '2026-11-30T00:00:00.000Z');
  assert.equal(limitWindow('weekly', wed).resetsAt.toISOString(), '2026-12-07T00:00:00.000Z');
  assert.equal(limitWindow('weekly', new Date('2026-12-06T23:59:00Z')).start.toISOString(), '2026-11-30T00:00:00.000Z', 'Sunday is the end of the week');
  assert.equal(limitWindow('monthly', wed).resetsAt.toISOString(), '2027-01-01T00:00:00.000Z');
  assert.equal(limitWindow(null, wed).resetsAt, null);
});

// ── Holds ──────────────────────────────────────────────────────────────

test('hold, then settle the actual cost: the rest is released, and the available balance counted the hold meanwhile', async () => {
  const { book } = setup();
  await topUp(book, 't1', 1000);
  const hold = await book.hold({ account: 'a', idempotencyKey: 'h1', estimate: 600, key: 'k1', meta: { model: 'm1' } });
  assert.equal(hold.ok, true);
  assert.equal(hold.available, 400);
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 500 })).reason, 'insufficient_credit');
  const settled = await book.settle({ account: 'a', hold: 'h1', actual: 250 });
  assert.equal(settled.ok, true);
  assert.equal(settled.released, 350);
  assert.equal(settled.balance, 750);
  assert.equal(settled.available, 750);
  assert.equal(settled.entry.key, 'k1');
  assert.equal(settled.entry.meta.model, 'm1');
  assert.equal((await book.settle({ account: 'a', hold: 'h1', actual: 250 })).duplicate, true);
});

test('a settle above the estimate still takes the actual cost (the use happened), and the next use is refused', async () => {
  const { book } = setup();
  await topUp(book, 't1', 500);
  await book.hold({ account: 'a', idempotencyKey: 'h1', estimate: 400 });
  const settled = await book.settle({ account: 'a', hold: 'h1', actual: 700 });
  assert.equal(settled.balance, -200);
  assert.equal((await book.charge({ account: 'a', idempotencyKey: 'c', cost: 0 })).ok, false);
});

test('release closes a hold without charging; a hold that never settles stops reserving when it expires', async () => {
  const { book, at } = setup({ holdMinutes: 5 });
  await topUp(book, 't1', 1000);
  await book.hold({ account: 'a', idempotencyKey: 'h1', estimate: 300 });
  assert.deepEqual(await book.release({ account: 'a', hold: 'h1' }), { ok: true, duplicate: false });
  assert.deepEqual(await book.settle({ account: 'a', hold: 'h1', actual: 1 }), { ok: false, reason: 'hold_released' });
  assert.equal((await book.summary('a')).available, 1000);
  await book.hold({ account: 'a', idempotencyKey: 'h2', estimate: 300 });
  assert.equal((await book.summary('a')).held, 300);
  at(later(6 * 60_000));
  assert.equal((await book.summary('a')).held, 0);
  assert.deepEqual(await book.settle({ account: 'a', hold: 'nope', actual: 1 }), { ok: false, reason: 'unknown_hold' });
});

test('a key\'s open holds count against its limit', async () => {
  const { book } = setup({ keyLimit: () => ({ limit: 500, reset: 'monthly' }) });
  await topUp(book, 't1', 5000);
  await book.hold({ account: 'a', idempotencyKey: 'h1', estimate: 400, key: 'k' });
  assert.equal((await book.hold({ account: 'a', idempotencyKey: 'h2', estimate: 200, key: 'k' })).reason, 'key_limit');
});

// ── Lots, expiry, refunds ──────────────────────────────────────────────

test('use is taken from the oldest lot first; balance is always Σ remaining − debt', async () => {
  const { book, ledger, at } = setup();
  await topUp(book, 't1', 500);
  at(later(HOUR));
  await topUp(book, 't2', 500);
  await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 700 });
  const entries = await ledger.list('a');
  const { lots, debt } = lotsOf(entries);
  assert.deepEqual(lots.map((l) => [l.ref, l.remaining]), [['t1', 0], ['t2', 300]]);
  assert.equal(debt, 0);
  assert.equal(balanceOf(entries), lots.reduce((s, l) => s + l.remaining, 0) - debt);

  await book.adjust({ account: 'a', idempotencyKey: 'x', amount: -400 });
  const after = lotsOf(await ledger.list('a'));
  assert.equal(after.debt, 100);
  await topUp(book, 't3', 300);
  const paid = lotsOf(await ledger.list('a'));
  assert.equal(paid.debt, 0);
  assert.equal(paid.lots.at(-1).remaining, 200, 'the debt is paid first out of the next lot');
  assert.equal(balanceOf(await ledger.list('a')), 200);
});

test('expiry: what is left of a lot older than the configured age expires, once', async () => {
  const { book, ledger, at } = setup({ expiry: { afterDays: 365 } });
  await topUp(book, 't1', 1000);
  await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 300 });
  at(later(200 * DAY));
  await topUp(book, 't2', 1000);
  assert.deepEqual(expiryDue(await ledger.list('a'), { afterDays: 365 }, later(364 * DAY)), []);
  at(later(365 * DAY));
  const expired = await book.expire('a');
  assert.deepEqual(expired.map((e) => [e.kind, e.ref, e.amount]), [['expire', 't1', 700]]);
  assert.deepEqual(await book.expire('a'), []);
  assert.equal((await book.summary('a')).balance, 1000);
  const none = setup();
  assert.deepEqual(await none.book.expire('a'), [], 'without a policy nothing expires');
});

test('refund eligibility: unused credit only, inside the window, never the fee, never a rail that does not refund', async () => {
  const policy = { windowHours: 24, neverRefund: ['bitcoin'] };
  const { book, ledger, at } = setup({ refunds: policy });
  await topUp(book, 'stripe:pi_1', 1000);
  await topUp(book, 'orangecat:inv_1', 1000, { rail: 'bitcoin' });
  await topUp(book, 'stripe:pi_2', 1000, { refundable: false });
  await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 400 });

  assert.deepEqual(await book.refundable('a', 'stripe:pi_1'), {
    ok: true,
    ref: 'stripe:pi_1',
    amount: { amount: 600, currency: 'CHF' },
    feeKept: { amount: 55, currency: 'CHF' },
    rail: 'card',
  });
  assert.equal((await book.refundable('a', 'orangecat:inv_1')).reason, 'not_refundable');
  assert.equal((await book.refundable('a', 'stripe:pi_2')).reason, 'not_refundable');
  assert.equal((await book.refundable('a', 'nope')).reason, 'unknown_top_up');
  at(later(24 * HOUR + 1));
  assert.equal((await book.refundable('a', 'stripe:pi_1')).reason, 'window_passed');
  assert.equal(refundEligibility(await ledger.list('a'), 'stripe:pi_1', policy, later(HOUR)).ok, true);
  assert.equal((await setup().book.refundable('a', 'x')).reason, 'not_refundable', 'no policy, no refunds');
});

test('recordRefund removes the refunded credit once, from the cumulative total Stripe reports', async () => {
  const { book } = setup();
  await topUp(book, 'stripe:pi_1', 1000);
  const first = await book.recordRefund({ account: 'a', topUp: 'stripe:pi_1', refundedTotal: { amount: 400, currency: 'CHF' } });
  assert.equal(first.entry.amount, 400);
  assert.equal((await book.recordRefund({ account: 'a', topUp: 'stripe:pi_1', refundedTotal: { amount: 400, currency: 'CHF' } })).duplicate, true);
  const more = await book.recordRefund({ account: 'a', topUp: 'stripe:pi_1', refundedTotal: { amount: 1055, currency: 'CHF' } });
  assert.equal(more.entry.amount, 600, 'a refund of the fee too removes the lot and no more');
  assert.equal((await book.summary('a')).balance, 0);
  await assert.rejects(() => book.recordRefund({ account: 'a', topUp: 'stripe:pi_1', refundedTotal: { amount: 1, currency: 'EUR' } }), RangeError);
});

test('activity: newest first, holds hidden, filterable by key, kind and meta', async () => {
  const { book, at } = setup();
  await topUp(book, 't1', 1000);
  at(later(1000));
  await book.charge({ account: 'a', idempotencyKey: 'c1', cost: 10, key: 'k1', meta: { model: 'm1' } });
  at(later(2000));
  await book.charge({ account: 'a', idempotencyKey: 'c2', cost: 20, key: 'k2', meta: { model: 'm2' } });
  at(later(3000));
  await book.hold({ account: 'a', idempotencyKey: 'h1', estimate: 5 });
  assert.deepEqual((await book.activity('a')).map((e) => e.idempotencyKey), ['c2', 'c1', 't1']);
  assert.deepEqual((await book.activity('a', { key: 'k1' })).map((e) => e.idempotencyKey), ['c1']);
  assert.deepEqual((await book.activity('a', { kinds: ['top_up'] })).map((e) => e.idempotencyKey), ['t1']);
  assert.deepEqual((await book.activity('a', { meta: { model: 'm2' } })).map((e) => e.idempotencyKey), ['c2']);
  assert.deepEqual((await book.activity('a', { limit: 1 })).map((e) => e.idempotencyKey), ['c2']);
  assert.deepEqual((await book.activity('a', { kinds: ['hold'] })).map((e) => e.idempotencyKey), ['h1']);
});

test('the ledger refuses floats and the wrong currency', async () => {
  const { book } = setup();
  await assert.rejects(() => book.charge({ account: 'a', idempotencyKey: 'c', cost: 1.5 }), RangeError);
  await assert.rejects(() => book.topUp({ account: 'a', idempotencyKey: 't', credit: { amount: 100, currency: 'EUR' }, fee: 0, rail: 'card', refundable: true }), RangeError);
  await assert.rejects(() => book.adjust({ account: 'a', idempotencyKey: 'x', amount: 0 }), RangeError);
  assert.throws(() => checkCharge([], { cost: -1 }), RangeError);
});

// ── Events ─────────────────────────────────────────────────────────────

const paid = (over = {}) => ({
  type: 'top_up_paid',
  provider: 'stripe',
  paymentId: 'pi_1',
  account: 'a',
  credit: { amount: 1000, currency: 'CHF' },
  fee: 80,
  expected: { amount: 1080, currency: 'CHF' },
  paid: { amount: 1080, currency: 'CHF' },
  rail: 'card',
  refundable: true,
  autoTopUp: false,
  customerId: 'cus_1',
  paymentMethodId: 'pm_1',
  eventId: 'evt_1',
  ...over,
});

test('applyCreditEvent credits a paid top-up once, refuses underpayment, and finds the account of a refund', async () => {
  const { book, ledger } = setup();
  const credited = await applyCreditEvent(book, paid(), { ledger });
  assert.equal(credited.outcome, 'credited');
  assert.equal(credited.entry.idempotencyKey, 'stripe:pi_1');
  assert.equal(credited.entry.fee, 80);
  assert.equal((await applyCreditEvent(book, paid({ eventId: 'evt_2' }), { ledger })).outcome, 'duplicate');
  assert.equal((await applyCreditEvent(book, paid({ paymentId: 'pi_2', paid: { amount: 1000, currency: 'CHF' } }), { ledger })).outcome, 'underpaid');
  assert.equal((await applyCreditEvent(book, paid({ paymentId: 'pi_3', account: null }), { ledger })).outcome, 'unknown_account');
  assert.equal((await applyCreditEvent(book, paid({ paymentId: 'pi_3', account: null }), { ledger, account: () => 'a' })).outcome, 'credited');

  const refunded = await applyCreditEvent(book, { type: 'top_up_refunded', provider: 'stripe', paymentId: 'pi_1', account: null, refundedTotal: { amount: 1000, currency: 'CHF' }, eventId: 'e' }, { ledger });
  assert.equal(refunded.outcome, 'refunded');
  assert.equal(refunded.account, 'a');
  assert.equal((await applyCreditEvent(book, { type: 'top_up_refunded', provider: 'stripe', paymentId: 'pi_x', account: null, refundedTotal: { amount: 1, currency: 'CHF' }, eventId: null }, { ledger })).outcome, 'unknown_top_up');
  const failed = await applyCreditEvent(book, { type: 'top_up_failed', provider: 'stripe', paymentId: 'pi_9', account: 'a', code: 'card_declined', autoTopUp: true, eventId: null }, { ledger });
  assert.deepEqual(failed, { outcome: 'failed', account: 'a', code: 'card_declined', autoTopUp: true });
});

test('a top-up through OrangeCat is paid in sats and recorded as never refundable', async () => {
  const created = [];
  const provider = {
    id: 'orangecat',
    async createCheckout(input) {
      created.push(input);
      return { provider: 'orangecat', id: 'inv_1', reference: input.reference, planId: input.plan.id, amount: input.plan.price, invoice: 'lnbc1', payUrl: 'lightning:lnbc1', expiresAt: null };
    },
    async status() {
      return { state: 'pending', paidAt: null };
    },
    verifyWebhook() {
      return { ok: true, event: null };
    },
  };
  const quote = topUpQuote({ amount: 2000, currency: 'CHF', rail: 'bitcoin', fee: { percent: 5 } });
  const { checkout, pending } = await providerTopUp({ provider, account: 'a', quote, price: { amount: 21000, currency: 'SAT' }, providerRef: 'prod-credit', refundable: true });
  assert.equal(created[0].plan.price.currency, 'SAT');
  assert.equal(created[0].plan.providerRef, 'prod-credit');
  assert.equal(checkout.id, 'inv_1');
  assert.equal(pending.refundable, false);

  const { book, ledger } = setup({ refunds: { windowHours: 24 } });
  const event = topUpFromSettlement({ provider: 'orangecat', externalId: 'inv_1', amount: { amount: 21000, currency: 'SAT' }, providerRef: 'prod-credit', eventId: 'e1' }, pending);
  const out = await applyCreditEvent(book, event, { ledger });
  assert.equal(out.outcome, 'credited');
  assert.equal(out.entry.amount, 2000);
  assert.equal(out.entry.fee, 100);
  assert.equal((await book.refundable('a', 'orangecat:inv_1')).reason, 'not_refundable');
  const short = topUpFromSettlement({ provider: 'orangecat', externalId: 'inv_2', amount: { amount: 20000, currency: 'SAT' }, providerRef: null, eventId: null }, { ...pending, checkoutId: 'inv_2' });
  assert.equal((await applyCreditEvent(book, short, { ledger })).outcome, 'underpaid');
});

// ── Auto top-up ────────────────────────────────────────────────────────

test('autoTopUpDue: below the threshold, not while one is in flight, backing off after failures, giving up after the cap', () => {
  const base = { balance: 400, threshold: 500, amount: 2000, lastAttempt: null, failures: 0, now: t0 };
  assert.deepEqual(autoTopUpDue(base), { due: true, amount: 2000 });
  assert.equal(autoTopUpDue({ ...base, balance: 500 }).reason, 'above_threshold');
  assert.equal(autoTopUpDue({ ...base, enabled: false }).reason, 'disabled');
  assert.equal(autoTopUpDue({ ...base, amount: 0 }).reason, 'no_amount');

  const pending = { at: t0.toISOString(), outcome: 'pending' };
  assert.deepEqual(autoTopUpDue({ ...base, lastAttempt: pending, now: later(60_000) }), { due: false, reason: 'in_flight', until: later(15 * 60_000).toISOString() });
  assert.equal(autoTopUpDue({ ...base, lastAttempt: pending, now: later(15 * 60_000) }).due, true);
  assert.equal(autoTopUpDue({ ...base, lastAttempt: { at: t0.toISOString(), outcome: 'succeeded' }, now: later(60_000) }).reason, 'in_flight');

  const failed = { at: t0.toISOString(), outcome: 'failed' };
  assert.deepEqual(autoTopUpDue({ ...base, lastAttempt: failed, failures: 1, now: later(59 * 60_000) }), { due: false, reason: 'backing_off', retryAt: later(HOUR).toISOString() });
  assert.equal(autoTopUpDue({ ...base, lastAttempt: failed, failures: 1, now: later(HOUR) }).due, true);
  assert.equal(autoTopUpDue({ ...base, lastAttempt: failed, failures: 2, now: later(HOUR) }).reason, 'backing_off');
  assert.equal(autoTopUpDue({ ...base, lastAttempt: failed, failures: 2, now: later(2 * HOUR) }).due, true);
  assert.deepEqual(autoTopUpDue({ ...base, lastAttempt: failed, failures: 3, now: later(30 * DAY) }), { due: false, reason: 'gave_up', failures: 3 });
  assert.equal(autoTopUpDue({ ...base, lastAttempt: failed, failures: 3, maxFailures: 5, now: later(30 * DAY) }).due, true);

  assert.equal(autoTopUpBackoffMinutes(1), 60);
  assert.equal(autoTopUpBackoffMinutes(3), 240);
  assert.equal(autoTopUpBackoffMinutes(20), 1440, 'capped');
  assert.equal(autoTopUpBackoffMinutes(2, { firstMinutes: 10, factor: 3 }), 30);
});

test('recordAutoTopUp counts failures in a row and a success resets them', () => {
  let state = { lastAttempt: null, failures: 0 };
  state = recordAutoTopUp(state, 'pending', t0);
  state = recordAutoTopUp(state, 'failed', t0);
  state = recordAutoTopUp(state, 'failed', t0);
  assert.equal(state.failures, 2);
  state = recordAutoTopUp(state, 'succeeded', t0);
  assert.deepEqual(state, { lastAttempt: { at: t0.toISOString(), outcome: 'succeeded' }, failures: 0 });
});
