import assert from 'node:assert/strict';
import test from 'node:test';
import { applySubscriptionEvent, recordFromSnapshot, subscriptionAccessUntil, subscriptionStanding } from '../dist/checkout/index.js';
import { subscriptionPricing } from '../dist/plans/index.js';
import { StripeError, introCouponId, signStripePayload, stripeBilling, stripeProvider } from '../dist/stripe/index.js';

const secret = 'whsec_test';
const now = new Date('2026-12-03T08:00:00Z');
const unix = (iso) => Math.floor(new Date(iso).getTime() / 1000);
const urls = { successUrl: 'https://app.example/pass/checkout/{CHECKOUT_SESSION_ID}', cancelUrl: 'https://app.example/plans' };
const monthly = { id: 'plus-month', interval: 'month', price: { amount: 1200, currency: 'CHF' }, intro: { amount: { amount: 600, currency: 'CHF' }, months: 3 } };
const yearly = { id: 'plus-year', interval: 'year', price: { amount: 9900, currency: 'CHF' } };

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
const sessionAnswer = { id: 'cs_sub_1', url: 'https://checkout.stripe.com/c/pay/cs_sub_1', expires_at: unix('2026-12-04T08:00:00Z') };

test('a subscription checkout is mode=subscription with an inline recurring price and names no payment method', async () => {
  const calls = [];
  const billing = stripeBilling({
    ...urls,
    secretKey: 'sk_test_x',
    sendReference: false,
    locale: 'de',
    productName: (plan) => `Heidi Plus (${plan.interval})`,
    fetch: async (url, init) => (calls.push({ url, init }), json(200, sessionAnswer)),
  });
  const checkout = await billing.createSubscriptionCheckout({ plan: yearly, reference: 'user-1', email: 'a@example.ch' });
  assert.equal(calls.length, 1, 'no intro, no coupon call');
  assert.equal(calls[0].url, 'https://api.stripe.com/v1/checkout/sessions');
  const form = Object.fromEntries(new URLSearchParams(calls[0].init.body));
  assert.deepEqual(form, {
    mode: 'subscription',
    success_url: urls.successUrl,
    cancel_url: urls.cancelUrl,
    'metadata[plan_id]': 'plus-year',
    'subscription_data[metadata][plan_id]': 'plus-year',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'chf',
    'line_items[0][price_data][unit_amount]': '9900',
    'line_items[0][price_data][recurring][interval]': 'year',
    'line_items[0][price_data][product_data][name]': 'Heidi Plus (year)',
    customer_email: 'a@example.ch',
    locale: 'de',
  });
  assert.equal(calls[0].init.body.includes('payment_method_types'), false);
  assert.equal(calls[0].init.body.includes('user-1'), false);
  assert.deepEqual(checkout, {
    provider: 'stripe',
    id: 'cs_sub_1',
    reference: 'user-1',
    planId: 'plus-year',
    amount: { amount: 9900, currency: 'CHF' },
    payUrl: sessionAnswer.url,
    expiresAt: '2026-12-04T08:00:00.000Z',
  });
});

test('the intro is a repeating coupon with a deterministic id: created once, then found', async () => {
  assert.equal(introCouponId(monthly), 'paykit-intro-chf-600-3m');
  const calls = [];
  let exists = false;
  const billing = stripeBilling({
    ...urls,
    secretKey: 'sk_test_x',
    introName: (intro) => `Erste ${intro.months} Monate`,
    fetch: async (url, init) => {
      calls.push({ url, method: init.method, body: init.body });
      if (url.endsWith('/v1/coupons/paykit-intro-chf-600-3m')) {
        return exists ? json(200, { id: 'paykit-intro-chf-600-3m', valid: true }) : json(404, { error: { code: 'resource_missing', message: 'No such coupon' } });
      }
      if (url.endsWith('/v1/coupons')) return (exists = true), json(200, { id: 'paykit-intro-chf-600-3m' });
      return json(200, sessionAnswer);
    },
  });
  const first = await billing.createSubscriptionCheckout({ plan: monthly, reference: 'user-1', customerId: 'cus_1' });
  assert.deepEqual(
    calls.map((c) => [c.method, new URL(c.url).pathname]),
    [
      ['GET', '/v1/coupons/paykit-intro-chf-600-3m'],
      ['POST', '/v1/coupons'],
      ['POST', '/v1/checkout/sessions'],
    ],
  );
  assert.deepEqual(Object.fromEntries(new URLSearchParams(calls[1].body)), {
    id: 'paykit-intro-chf-600-3m',
    amount_off: '600',
    currency: 'chf',
    duration: 'repeating',
    duration_in_months: '3',
    name: 'Erste 3 Monate',
    'metadata[source]': 'paykit',
  });
  const form = Object.fromEntries(new URLSearchParams(calls[2].body));
  assert.equal(form['discounts[0][coupon]'], 'paykit-intro-chf-600-3m');
  assert.equal(form.customer, 'cus_1');
  assert.equal('customer_email' in form, false);
  // The first charge is the intro price.
  assert.deepEqual(first.amount, { amount: 600, currency: 'CHF' });

  calls.length = 0;
  await billing.createSubscriptionCheckout({ plan: monthly, reference: 'user-2' });
  assert.deepEqual(calls.map((c) => c.method), ['GET', 'POST'], 'the second time it is only read');
});

test('a coupon made by a racing request is the same offer, and other errors are not swallowed', async () => {
  const billing = stripeBilling({
    ...urls,
    secretKey: 'sk_test_x',
    fetch: async (url) => {
      if (url.includes('/v1/coupons/')) return json(404, { error: { code: 'resource_missing', message: 'No such coupon' } });
      if (url.endsWith('/v1/coupons')) return json(400, { error: { code: 'resource_already_exists', message: 'Coupon already exists.' } });
      return json(200, sessionAnswer);
    },
  });
  assert.equal(await billing.ensureIntroCoupon(monthly), 'paykit-intro-chf-600-3m');
  const broken = stripeBilling({ ...urls, secretKey: 'sk_test_x', fetch: async () => json(401, { error: { message: 'Invalid API Key' } }) });
  await assert.rejects(broken.ensureIntroCoupon(monthly), (e) => e instanceof StripeError && e.status === 401);
});

test('plans that cannot be sold are refused before any call', async () => {
  let called = 0;
  const billing = stripeBilling({ ...urls, secretKey: 'sk_test_x', fetch: async () => (called++, json(200, sessionAnswer)) });
  const bad = [
    { ...yearly, price: { amount: 0, currency: 'CHF' } },
    { ...yearly, interval: 'week' },
    { ...yearly, intro: monthly.intro },
    { ...monthly, intro: { amount: { amount: 1200, currency: 'CHF' }, months: 3 } },
    { ...monthly, intro: { amount: { amount: 600, currency: 'EUR' }, months: 3 } },
    { ...monthly, intro: { amount: { amount: 600, currency: 'CHF' }, months: 0 } },
  ];
  for (const plan of bad) await assert.rejects(billing.createSubscriptionCheckout({ plan, reference: 'u' }), StripeError);
  await assert.rejects(stripeBilling({ secretKey: 'sk_test_x' }).createSubscriptionCheckout({ plan: yearly, reference: 'u' }), StripeError);
  assert.equal(called, 0);
});

test('the portal is a Billing Portal session for the customer', async () => {
  let seen;
  const billing = stripeBilling({ secretKey: 'sk_test_x', fetch: async (url, init) => ((seen = { url, body: init.body }), json(200, { url: 'https://billing.stripe.com/p/session/x' })) });
  assert.deepEqual(await billing.createPortalSession({ customerId: 'cus_1', returnUrl: 'https://app.example/settings', locale: 'fr' }), { url: 'https://billing.stripe.com/p/session/x' });
  assert.equal(seen.url, 'https://api.stripe.com/v1/billing_portal/sessions');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(seen.body)), { customer: 'cus_1', return_url: 'https://app.example/settings', locale: 'fr' });
  await assert.rejects(billing.createPortalSession({ customerId: '', returnUrl: 'x' }), StripeError);
});

test('cancelSubscription stops it now, and one that is already gone is not an error', async () => {
  const seen = [];
  const answers = [json(200, { id: 'sub_1', status: 'canceled', ended_at: unix('2026-12-03T08:00:00Z'), items: { data: [] } }), json(404, { error: { code: 'resource_missing', message: 'No such subscription' } })];
  const billing = stripeBilling({ secretKey: 'sk_test_x', fetch: async (url, init) => (seen.push([new URL(url).pathname, init.method]), answers.shift()) });
  assert.equal((await billing.cancelSubscription('sub_1')).status, 'canceled');
  assert.equal(await billing.cancelSubscription('sub_1'), null);
  assert.deepEqual(seen[0], ['/v1/subscriptions/sub_1', 'DELETE']);
});

test('reading back: the checkout and the subscription, in the current and the older API shape', async () => {
  const answers = {
    '/v1/checkout/sessions/cs_sub_1': { id: 'cs_sub_1', status: 'complete', payment_status: 'paid', subscription: 'sub_1', customer: 'cus_1' },
    '/v1/subscriptions/sub_1': { id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: false, metadata: { plan_id: 'plus-month' }, items: { data: [{ current_period_end: unix('2027-01-03T08:00:00Z') }] } },
    '/v1/subscriptions/sub_old': { id: 'sub_old', customer: { id: 'cus_2' }, status: 'past_due', current_period_end: unix('2027-02-01T00:00:00Z'), cancel_at_period_end: true, items: { data: [] } },
  };
  const billing = stripeBilling({ secretKey: 'sk_test_x', fetch: async (url) => json(200, answers[new URL(url).pathname]) });
  assert.deepEqual(await billing.readSubscriptionCheckout('cs_sub_1'), { state: 'paid', subscriptionId: 'sub_1', customerId: 'cus_1' });
  assert.deepEqual(await billing.readSubscription('sub_1'), {
    id: 'sub_1',
    customerId: 'cus_1',
    status: 'active',
    periodEnd: '2027-01-03T08:00:00.000Z',
    cancelAtPeriodEnd: false,
    cancelAt: null,
    endedAt: null,
    planId: 'plus-month',
  });
  const old = await billing.readSubscription('sub_old');
  assert.equal(old.periodEnd, '2027-02-01T00:00:00.000Z');
  assert.equal(old.customerId, 'cus_2');
  assert.equal(old.cancelAtPeriodEnd, true);
});

function signed(event) {
  const body = JSON.stringify({ created: unix('2026-12-03T08:00:00Z'), ...event });
  return [body, { 'Stripe-Signature': signStripePayload(body, secret, now) }];
}

test('webhooks: each subscription event becomes one normalised event; others and one-time checkouts are not', () => {
  const billing = stripeBilling({ webhookSecret: secret, now: () => now });
  const read = (event) => billing.verifyWebhook(...signed(event));

  assert.deepEqual(read({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_sub_1', mode: 'subscription', payment_status: 'paid', subscription: 'sub_1', customer: 'cus_1', metadata: { plan_id: 'plus-month' } } } }), {
    ok: true,
    event: { eventId: 'evt_1', createdAt: '2026-12-03T08:00:00.000Z', type: 'checkout_completed', checkoutId: 'cs_sub_1', subscriptionId: 'sub_1', customerId: 'cus_1', paid: true, planId: 'plus-month' },
  });
  assert.deepEqual(read({ id: 'evt_2', type: 'checkout.session.completed', data: { object: { id: 'cs_pay', mode: 'payment', payment_status: 'paid' } } }), { ok: true, event: null });

  // Current shape: parent.subscription_details.subscription; the period is the line's.
  const paid = read({
    id: 'evt_3',
    type: 'invoice.paid',
    data: { object: { id: 'in_1', customer: 'cus_1', amount_paid: 600, currency: 'chf', period_end: unix('2026-12-03T08:00:00Z'), parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_1' } }, lines: { data: [{ period: { start: unix('2026-12-03T08:00:00Z'), end: unix('2027-01-03T08:00:00Z') } }] } } },
  });
  assert.deepEqual(paid.event, { eventId: 'evt_3', createdAt: '2026-12-03T08:00:00.000Z', type: 'invoice_paid', subscriptionId: 'sub_1', customerId: 'cus_1', invoiceId: 'in_1', periodEnd: '2027-01-03T08:00:00.000Z', amount: { amount: 600, currency: 'CHF' } });
  // Older shape: invoice.subscription.
  assert.equal(read({ id: 'evt_4', type: 'invoice.paid', data: { object: { id: 'in_2', subscription: 'sub_1', lines: { data: [] } } } }).event.subscriptionId, 'sub_1');
  // An invoice that is no subscription's.
  assert.deepEqual(read({ id: 'evt_5', type: 'invoice.paid', data: { object: { id: 'in_3', lines: { data: [] } } } }), { ok: true, event: null });

  const failed = read({ id: 'evt_6', type: 'invoice.payment_failed', data: { object: { id: 'in_4', customer: 'cus_1', subscription: 'sub_1', next_payment_attempt: unix('2026-12-06T08:00:00Z') } } });
  assert.equal(failed.event.type, 'payment_failed');
  assert.equal(failed.event.nextAttemptAt, '2026-12-06T08:00:00.000Z');

  const updated = read({ id: 'evt_7', type: 'customer.subscription.updated', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: true, items: { data: [{ current_period_end: unix('2027-01-03T08:00:00Z') }] } } } });
  assert.equal(updated.event.type, 'subscription_updated');
  assert.equal(updated.event.subscription.cancelAtPeriodEnd, true);
  const deleted = read({ id: 'evt_8', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', status: 'canceled', ended_at: unix('2027-01-03T08:00:00Z') } } });
  assert.equal(deleted.event.type, 'subscription_ended');

  assert.deepEqual(read({ id: 'evt_9', type: 'charge.refunded', data: { object: {} } }), { ok: true, event: null });
  const [body] = signed({ id: 'evt_1', type: 'invoice.paid', data: { object: {} } });
  assert.deepEqual(billing.verifyWebhook(body, { 'Stripe-Signature': signStripePayload(body, 'whsec_other', now) }), { ok: false, reason: 'signature_mismatch' });
  assert.deepEqual(stripeBilling({}).verifyWebhook(body, {}), { ok: false, reason: 'no_webhook_secret' });
});

test("the one-time provider leaves a subscription's checkout alone, so one endpoint can serve both", () => {
  const provider = stripeProvider({ ...urls, webhookSecret: secret, now: () => now });
  const [body, headers] = signed({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_sub_1', mode: 'subscription', payment_status: 'paid' } } });
  assert.deepEqual(provider.verifyWebhook(body, headers), { ok: true, event: null });
});

const at = (iso) => ({ eventId: null, createdAt: iso });
const snapshot = (over = {}) => ({ id: 'sub_1', customerId: 'cus_1', status: 'active', periodEnd: '2027-01-03T08:00:00.000Z', cancelAtPeriodEnd: false, cancelAt: null, endedAt: null, planId: 'plus-month', ...over });

test('records: paid extends, a repeat or a late event never shortens, a failure shows, deleted stops renewing but keeps the paid period', () => {
  let record = applySubscriptionEvent(null, { ...at('2026-12-03T08:00:00Z'), type: 'checkout_completed', checkoutId: 'cs', subscriptionId: 'sub_1', customerId: 'cus_1', paid: true, planId: 'plus-month' });
  record = applySubscriptionEvent(record, { ...at('2026-12-03T08:00:01Z'), type: 'subscription_updated', subscription: snapshot() });
  assert.equal(subscriptionAccessUntil(record), '2027-01-03T08:00:00.000Z');
  assert.deepEqual(subscriptionStanding(record, now), { state: 'renews', date: '2027-01-03T08:00:00.000Z' });

  const renewal = { ...at('2027-01-03T08:00:05Z'), type: 'invoice_paid', subscriptionId: 'sub_1', customerId: 'cus_1', invoiceId: 'in_2', periodEnd: '2027-02-03T08:00:00.000Z', amount: null };
  record = applySubscriptionEvent(record, renewal);
  assert.equal(record.periodEnd, '2027-02-03T08:00:00.000Z');
  assert.deepEqual(applySubscriptionEvent(record, renewal), record, 'the same event twice changes nothing');
  // The first invoice, delivered late, does not take the month back.
  record = applySubscriptionEvent(record, { ...renewal, ...at('2026-12-03T08:00:00Z'), periodEnd: '2027-01-03T08:00:00.000Z' });
  assert.equal(record.periodEnd, '2027-02-03T08:00:00.000Z');

  const failing = applySubscriptionEvent(record, { ...at('2027-02-03T08:00:05Z'), type: 'payment_failed', subscriptionId: 'sub_1', customerId: 'cus_1', invoiceId: 'in_3', nextAttemptAt: null });
  assert.deepEqual(subscriptionStanding(failing, new Date('2027-02-02T00:00:00Z')), { state: 'payment_failed', date: '2027-02-03T08:00:00.000Z' });
  assert.deepEqual(subscriptionStanding(failing, new Date('2027-02-04T00:00:00Z')), { state: 'payment_failed', date: null });
  // A later successful charge clears it.
  const recovered = applySubscriptionEvent(failing, { ...renewal, ...at('2027-02-04T08:00:00Z'), periodEnd: '2027-03-03T08:00:00.000Z' });
  assert.equal(recovered.paymentFailed, false);

  // Cancelled in the portal: renews no more, access until the period end.
  const cancelled = applySubscriptionEvent(record, { ...at('2027-01-10T00:00:00Z'), type: 'subscription_updated', subscription: snapshot({ cancelAtPeriodEnd: true, periodEnd: '2027-02-03T08:00:00.000Z' }) });
  assert.deepEqual(subscriptionStanding(cancelled, new Date('2027-01-11T00:00:00Z')), { state: 'ends', date: '2027-02-03T08:00:00.000Z' });
  const ended = applySubscriptionEvent(cancelled, { ...at('2027-02-03T08:00:00Z'), type: 'subscription_ended', subscription: snapshot({ status: 'canceled', periodEnd: '2027-02-03T08:00:00.000Z' }) });
  assert.equal(ended.status, 'canceled');
  assert.equal(subscriptionAccessUntil(ended), '2027-02-03T08:00:00.000Z');
  assert.deepEqual(subscriptionStanding(ended, new Date('2027-02-04T00:00:00Z')), { state: 'ended', date: '2027-02-03T08:00:00.000Z' });
  // An older "active" update arriving after the end does not revive it.
  assert.equal(applySubscriptionEvent(ended, { ...at('2027-01-01T00:00:00Z'), type: 'subscription_updated', subscription: snapshot() }).status, 'canceled');
  // Events about another subscription change nothing.
  assert.deepEqual(applySubscriptionEvent(record, { ...renewal, subscriptionId: 'sub_other' }), record);
  assert.deepEqual(subscriptionStanding(null), { state: 'none' });
});

test('pricing: the year per month and the saving are computed, rounded down, and an intro must be cheaper', () => {
  const chf = (amount) => ({ amount, currency: 'CHF' });
  assert.deepEqual(subscriptionPricing({ month: chf(1200), year: chf(9900), intro: { amount: chf(600), months: 3 } }), {
    month: chf(1200),
    year: chf(9900),
    yearPerMonth: chf(825),
    savePercent: 31,
    intro: { amount: chf(600), months: 3 },
  });
  // 300 against 12 x 30 = 360 is 16.67 %: the page says 16, never 17.
  assert.equal(subscriptionPricing({ month: chf(3000), year: chf(30000) }).savePercent, 16);
  assert.equal(subscriptionPricing({ month: chf(1000), year: chf(12000) }).savePercent, null);
  assert.equal(subscriptionPricing({ month: chf(1000), year: { amount: 9000, currency: 'EUR' } }).savePercent, null);
  assert.equal(subscriptionPricing({ month: chf(1200), intro: { amount: chf(1200), months: 3 } }).intro, null);
  assert.equal(subscriptionPricing({ year: chf(9900), intro: { amount: chf(600), months: 3 } }).intro, null);
  assert.deepEqual(subscriptionPricing({}), { month: null, year: null, yearPerMonth: null, savePercent: null, intro: null });
});

test("a past_due or unpaid subscription does not extend access: its period end is not a paid one", () => {
  const record = {
    subscriptionId: "sub_pd",
    customerId: "cus_pd",
    planId: "plus-month",
    status: "active",
    periodEnd: "2027-02-01T00:00:00.000Z",
    cancelAtPeriodEnd: false,
    paymentFailed: false,
    updatedAt: "2027-01-01T00:00:00.000Z",
  };
  const snapshot = (status, periodEnd) => ({ id: "sub_pd", customerId: "cus_pd", status, periodEnd, cancelAtPeriodEnd: false, cancelAt: null, endedAt: null, planId: "plus-month" });
  const pastDue = applySubscriptionEvent(record, {
    type: "subscription_updated",
    eventId: "evt_pd",
    createdAt: "2027-02-01T01:00:00.000Z",
    subscription: snapshot("past_due", "2027-03-01T00:00:00.000Z"),
  });
  assert.equal(pastDue.periodEnd, "2027-02-01T00:00:00.000Z");
  assert.equal(pastDue.paymentFailed, true);
  assert.equal(subscriptionAccessUntil(pastDue), "2027-02-01T00:00:00.000Z");
  // First seen as past_due: nothing is granted until an invoice is paid.
  assert.equal(recordFromSnapshot(snapshot("unpaid", "2027-03-01T00:00:00.000Z")).periodEnd, null);
  // The paid invoice then moves it.
  const paid = applySubscriptionEvent(pastDue, {
    type: "invoice_paid",
    eventId: "evt_pd2",
    createdAt: "2027-02-03T00:00:00.000Z",
    subscriptionId: "sub_pd",
    customerId: "cus_pd",
    invoiceId: "in_pd",
    periodEnd: "2027-03-01T00:00:00.000Z",
    amount: null,
  });
  assert.equal(paid.periodEnd, "2027-03-01T00:00:00.000Z");
  assert.equal(paid.paymentFailed, false);
});
