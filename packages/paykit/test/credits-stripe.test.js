import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCreditEvent, creditBook, memoryLedger, topUpQuote } from '../dist/credits/index.js';
import { STRIPE_CREDIT_EVENTS, signStripePayload, stripeBilling, stripeCredits, stripeProvider } from '../dist/stripe/index.js';

const secret = 'whsec_test';
const now = new Date('2026-12-03T08:00:00Z');
const urls = { successUrl: 'https://app.example/credits?paid={CHECKOUT_SESSION_ID}', cancelUrl: 'https://app.example/credits' };
const quote = topUpQuote({ amount: 2000, currency: 'CHF', rail: 'card', fee: { percent: 5.5, min: 80 } });

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
const meta = (over = {}) => ({ paykit_kind: 'credit_top_up', paykit_account: 'user-1', paykit_credit: '2000', paykit_fee: '110', paykit_rail: 'card', paykit_auto: '0', ...over });
const signed = (type, object, id = 'evt_1') => {
  const body = JSON.stringify({ id, type, created: Math.floor(now.getTime() / 1000), data: { object } });
  return { body, headers: { 'stripe-signature': signStripePayload(body, secret, now) } };
};
const credits = (over = {}) => stripeCredits({ ...urls, secretKey: 'sk_test_x', webhookSecret: secret, now: () => now, ...over });

test('a top-up checkout is mode=payment with the credit and the fee as two lines, and the quote as metadata on the session and its PaymentIntent', async () => {
  const calls = [];
  const c = credits({ creditName: () => 'Heidi credit', fetch: async (url, init) => (calls.push({ url, init }), json(200, { id: 'cs_1', url: 'https://checkout.stripe.com/c/pay/cs_1', expires_at: 1764835200 })) });
  const checkout = await c.createTopUpCheckout({ account: 'user-1', quote, email: 'a@example.ch' });
  assert.equal(calls[0].url, 'https://api.stripe.com/v1/checkout/sessions');
  const form = Object.fromEntries(new URLSearchParams(calls[0].init.body));
  assert.equal(form.mode, 'payment');
  assert.equal(form['line_items[0][price_data][unit_amount]'], '2000');
  assert.equal(form['line_items[0][price_data][product_data][name]'], 'Heidi credit');
  assert.equal(form['line_items[1][price_data][unit_amount]'], '110');
  assert.equal(form['line_items[1][price_data][product_data][name]'], 'Purchase fee');
  assert.equal(form['metadata[paykit_kind]'], 'credit_top_up');
  assert.equal(form['payment_intent_data[metadata][paykit_credit]'], '2000');
  assert.equal(form['payment_intent_data[metadata][paykit_fee]'], '110');
  assert.equal(form['payment_intent_data[metadata][paykit_account]'], 'user-1');
  assert.equal(form.customer_email, 'a@example.ch');
  assert.equal('payment_intent_data[setup_future_usage]' in form, false);
  assert.equal(calls[0].init.body.includes('payment_method_types'), false);
  assert.deepEqual(checkout.total, { amount: 2110, currency: 'CHF' });
  assert.equal(checkout.payUrl, 'https://checkout.stripe.com/c/pay/cs_1');
});

test('turning on auto top-up saves the method off-session and makes sure there is a customer to save it on', async () => {
  const calls = [];
  const c = credits({ sendReference: false, fetch: async (url, init) => (calls.push({ url, init }), json(200, { id: 'cs_1', url: 'https://x' })) });
  await c.createTopUpCheckout({ account: 'user-1', quote, saveForAutoTopUp: true });
  let form = Object.fromEntries(new URLSearchParams(calls[0].init.body));
  assert.equal(form['payment_intent_data[setup_future_usage]'], 'off_session');
  assert.equal(form.customer_creation, 'always');
  assert.equal(calls[0].init.body.includes('user-1'), false, 'sendReference: false sends nothing about the account');
  await c.createTopUpCheckout({ account: 'user-1', quote, saveForAutoTopUp: true, customerId: 'cus_1' });
  form = Object.fromEntries(new URLSearchParams(calls[1].init.body));
  assert.equal(form.customer, 'cus_1');
  assert.equal('customer_creation' in form, false);
});

test('a quote whose total is not credit + fee is refused before Stripe is asked', async () => {
  const c = credits({ fetch: async () => assert.fail('no call') });
  await assert.rejects(() => c.createTopUpCheckout({ account: 'a', quote: { ...quote, total: { amount: 1, currency: 'CHF' } } }), /credit plus its fee/);
});

test('an automatic top-up is an off-session, confirmed PaymentIntent with an Idempotency-Key', async () => {
  const calls = [];
  const c = credits({ fetch: async (url, init) => (calls.push({ url, init }), json(200, { id: 'pi_9', status: 'succeeded' })) });
  const out = await c.chargeSaved({ account: 'user-1', quote, customerId: 'cus_1', paymentMethodId: 'pm_1', idempotencyKey: 'auto:user-1:2026-12-03T08' });
  assert.deepEqual(out, { state: 'succeeded', paymentIntentId: 'pi_9', code: null });
  assert.equal(calls[0].url, 'https://api.stripe.com/v1/payment_intents');
  assert.equal(calls[0].init.headers['idempotency-key'], 'auto:user-1:2026-12-03T08');
  const form = Object.fromEntries(new URLSearchParams(calls[0].init.body));
  assert.equal(form.amount, '2110');
  assert.equal(form.currency, 'chf');
  assert.equal(form.off_session, 'true');
  assert.equal(form.confirm, 'true');
  assert.equal(form.customer, 'cus_1');
  assert.equal(form.payment_method, 'pm_1');
  assert.equal(form['automatic_payment_methods[allow_redirects]'], 'never');
  assert.equal(form['metadata[paykit_auto]'], '1');
});

test('a declined automatic top-up answers failed with Stripe\'s code, not an exception', async () => {
  const c = credits({
    fetch: async () => json(402, { error: { type: 'card_error', code: 'authentication_required', message: 'needs auth', payment_intent: { id: 'pi_7', status: 'requires_payment_method' } } }),
  });
  assert.deepEqual(await c.chargeSaved({ account: 'a', quote, customerId: 'cus_1', paymentMethodId: 'pm_1', idempotencyKey: 'k' }), {
    state: 'failed',
    paymentIntentId: 'pi_7',
    code: 'authentication_required',
  });
  const broken = credits({ fetch: async () => json(500, { error: { message: 'down' } }) });
  await assert.rejects(() => broken.chargeSaved({ account: 'a', quote, customerId: 'cus_1', paymentMethodId: 'pm_1', idempotencyKey: 'k' }), /down/);
});

test('refundTopUp refunds the given amount of the PaymentIntent', async () => {
  const calls = [];
  const c = credits({ fetch: async (url, init) => (calls.push({ url, init }), json(200, { id: 're_1', status: 'succeeded' })) });
  assert.deepEqual(await c.refundTopUp({ paymentIntentId: 'pi_1', amount: { amount: 600, currency: 'CHF' }, idempotencyKey: 'refund-1' }), { id: 're_1', status: 'succeeded' });
  const form = Object.fromEntries(new URLSearchParams(calls[0].init.body));
  assert.equal(calls[0].url, 'https://api.stripe.com/v1/refunds');
  assert.equal(form.payment_intent, 'pi_1');
  assert.equal(form.amount, '600');
});

test('the webhook: a paid checkout and its PaymentIntent credit once; the PaymentIntent names the saved method', async () => {
  const c = credits();
  const ledger = memoryLedger();
  const book = creditBook({ ledger, currency: 'CHF', now: () => now });

  const done = signed('checkout.session.completed', { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', amount_total: 2110, currency: 'chf', customer: 'cus_1', metadata: meta() });
  const v1 = c.verifyWebhook(done.body, done.headers);
  assert.equal(v1.ok, true);
  assert.equal(v1.event.type, 'top_up_paid');
  assert.equal(v1.event.paymentId, 'pi_1');
  assert.deepEqual(v1.event.expected, { amount: 2110, currency: 'CHF' });
  assert.equal((await applyCreditEvent(book, v1.event, { ledger })).outcome, 'credited');

  const succeeded = signed('payment_intent.succeeded', { id: 'pi_1', object: 'payment_intent', amount_received: 2110, currency: 'chf', customer: 'cus_1', payment_method: 'pm_1', metadata: meta() }, 'evt_2');
  const v2 = c.verifyWebhook(succeeded.body, succeeded.headers);
  assert.equal(v2.event.paymentMethodId, 'pm_1');
  assert.equal(v2.event.customerId, 'cus_1');
  assert.equal((await applyCreditEvent(book, v2.event, { ledger })).outcome, 'duplicate');
  assert.equal((await book.summary('user-1')).balance, 2000);
});

test('the webhook: a failed and a refunded top-up, and everything that is not a top-up is left alone', () => {
  const c = credits();
  const failed = signed('payment_intent.payment_failed', { id: 'pi_2', currency: 'chf', last_payment_error: { code: 'card_declined', decline_code: 'insufficient_funds' }, metadata: meta({ paykit_auto: '1' }) });
  assert.deepEqual(c.verifyWebhook(failed.body, failed.headers).event, { type: 'top_up_failed', provider: 'stripe', paymentId: 'pi_2', account: 'user-1', code: 'insufficient_funds', autoTopUp: true, eventId: 'evt_1' });

  const refunded = signed('charge.refunded', { id: 'ch_1', payment_intent: 'pi_1', amount_refunded: 600, currency: 'chf', metadata: {} });
  assert.deepEqual(c.verifyWebhook(refunded.body, refunded.headers).event, { type: 'top_up_refunded', provider: 'stripe', paymentId: 'pi_1', account: null, refundedTotal: { amount: 600, currency: 'CHF' }, eventId: 'evt_1' });

  const pass = signed('checkout.session.completed', { id: 'cs_9', mode: 'payment', payment_status: 'paid', amount_total: 1200, currency: 'chf', metadata: { plan_id: 'month' } });
  assert.deepEqual(c.verifyWebhook(pass.body, pass.headers), { ok: true, event: null });
  const unpaid = signed('checkout.session.completed', { id: 'cs_1', mode: 'payment', payment_status: 'unpaid', payment_intent: 'pi_1', currency: 'chf', metadata: meta() });
  assert.deepEqual(c.verifyWebhook(unpaid.body, unpaid.headers), { ok: true, event: null });
  const other = signed('invoice.paid', { id: 'in_1' });
  assert.deepEqual(c.verifyWebhook(other.body, other.headers), { ok: true, event: null });
  assert.equal(c.verifyWebhook(other.body, { 'stripe-signature': 't=1,v1=00' }).ok, false);
  assert.deepEqual(credits({ webhookSecret: undefined }).verifyWebhook(other.body, other.headers), { ok: false, reason: 'no_webhook_secret' });
  assert.deepEqual([...STRIPE_CREDIT_EVENTS], ['checkout.session.completed', 'payment_intent.succeeded', 'payment_intent.payment_failed', 'charge.refunded']);
});

test('one endpoint, three readers: the pass provider and billing ignore a top-up\'s checkout', () => {
  const done = signed('checkout.session.completed', { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', amount_total: 2110, currency: 'chf', metadata: meta() });
  const pass = stripeProvider({ ...urls, webhookSecret: secret, now: () => now });
  assert.deepEqual(pass.verifyWebhook(done.body, done.headers), { ok: true, event: null });
  const billing = stripeBilling({ ...urls, webhookSecret: secret, now: () => now });
  assert.deepEqual(billing.verifyWebhook(done.body, done.headers), { ok: true, event: null });
});

test('a rail the app never refunds is recorded as not refundable', () => {
  const c = credits({ refundable: (rail) => rail !== 'twint' });
  const ev = signed('payment_intent.succeeded', { id: 'pi_3', amount_received: 2110, currency: 'chf', metadata: meta({ paykit_rail: 'twint' }) });
  assert.equal(c.verifyWebhook(ev.body, ev.headers).event.refundable, false);
});
