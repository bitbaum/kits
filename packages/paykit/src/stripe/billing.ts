import { readHeader } from "../checkout/types.js";
import type { HeaderBag, Money } from "../checkout/types.js";
import type {
  IntroOffer,
  SubscriptionEvent,
  SubscriptionPlan,
  SubscriptionSnapshot,
  SubscriptionStatus,
} from "../checkout/subscription.js";
import { StripeError, isRecord, isoFromUnix, stripeHttp } from "./http.js";
import { STRIPE_SIGNATURE_HEADER, verifyStripeSignature } from "./signature.js";

/**
 * Subscriptions through a Stripe account: a price charged every month or
 * every year until the buyer cancels, with an optional introductory price.
 *
 * WHAT IS ASKED OF STRIPE, and where each comes from:
 *
 * - THE CHECKOUT is a hosted Checkout Session with `mode=subscription`
 *   (https://docs.stripe.com/api/checkout/sessions/create). The price is
 *   created inline with `line_items[0][price_data]` and
 *   `price_data[recurring][interval]` = `month` or `year`, so nothing has to
 *   be set up in the Dashboard first. In subscription mode Stripe creates the
 *   Customer itself when none is passed (same page, `customer`).
 * - WAYS TO PAY are the seller's Dashboard, as for a pass: no
 *   `payment_method_types` is sent, and Stripe offers the methods the account
 *   has on that can be charged again. TWINT is one of them: Stripe lists it
 *   with "Recurring payments: Supported" and "Billing: Supported", through a
 *   mandate the buyer approves in their TWINT app
 *   (https://docs.stripe.com/payments/twint, "Capabilities" and "Mandates").
 * - THE INTRO PRICE is a coupon with `duration=repeating` and
 *   `duration_in_months=N` and `amount_off` = the regular price minus the
 *   intro price (https://docs.stripe.com/api/coupons/create), attached to the
 *   session with `discounts[0][coupon]`. Its id is derived from the offer
 *   (`paykit-intro-chf-600-3m`), so it is created once and found again:
 *   the coupon is read first, created when Stripe says `resource_missing`,
 *   and a creation that races another and gets `resource_already_exists`
 *   is the same coupon (https://docs.stripe.com/error-codes).
 * - MANAGE OR CANCEL is Stripe's customer portal: a Billing Portal session
 *   for the customer (https://docs.stripe.com/api/customer_portal/sessions/create).
 *   What the portal allows (cancel, switch, update the card) is set once in
 *   the Dashboard's portal settings.
 * - EVENTS are verified with the endpoint secret (`./signature.ts`) and
 *   reduced to `SubscriptionEvent`s, following
 *   https://docs.stripe.com/billing/subscriptions/webhooks:
 *   `checkout.session.completed` (subscription mode only),
 *   `invoice.paid`, `invoice.payment_failed`,
 *   `customer.subscription.created`/`.updated` and `.deleted`.
 *
 * API VERSIONS. Since `2025-03-31.basil` the period end is on each
 * subscription item (`items.data[].current_period_end`) and an invoice names
 * its subscription under `parent.subscription_details.subscription`
 * (https://docs.stripe.com/api/subscriptions/object,
 * https://docs.stripe.com/api/invoices/object). Accounts pinned to an older
 * version send `current_period_end` on the subscription and `subscription`
 * on the invoice. Both shapes are read, so the account's version does not
 * matter. An invoice's paid period is read from its lines'
 * `period.end`, which every version has.
 *
 * No Stripe SDK: HTTPS calls and one HMAC, as in `./provider.ts`.
 */
export type StripeBillingConfig = {
  /** A secret or restricted key that may write Checkout Sessions, Coupons and Billing Portal sessions and read Subscriptions. */
  secretKey?: string;
  /** The `whsec_…` secret of the webhook endpoint. Without it `verifyWebhook` refuses everything. */
  webhookSecret?: string;
  /** Where Stripe sends the buyer after subscribing. May contain `{CHECKOUT_SESSION_ID}`. */
  successUrl?: string;
  /** Where Stripe sends a buyer who backs out. */
  cancelUrl?: string;
  /** What the line on Stripe's page is called. Default: the plan's id. */
  productName?: (plan: SubscriptionPlan) => string;
  /** The intro coupon's name on invoices and receipts (at most 40 characters). Default: "Intro". */
  introName?: (intro: IntroOffer) => string;
  /** Send the app's `reference` as `client_reference_id`. Default true. */
  sendReference?: boolean;
  /** Stripe's page in this language. Default: Stripe decides from the browser. */
  locale?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
};

export const STRIPE_SUBSCRIPTION_EVENTS = [
  "checkout.session.completed",
  "invoice.paid",
  "invoice.payment_failed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
] as const;

/** A checkout the buyer can be sent to. The app stores it: it links the subscription back to the buyer. */
export type SubscriptionCheckout = {
  provider: "stripe";
  id: string;
  reference: string;
  planId: string;
  /** What the first charge is before tax: the intro price when there is one. */
  amount: Money;
  payUrl: string;
  expiresAt: string | null;
};

/** Where a subscription checkout stands, read back from Stripe. */
export type SubscriptionCheckoutState = {
  state: "pending" | "paid" | "expired";
  subscriptionId: string | null;
  customerId: string | null;
};

const STATUSES: ReadonlySet<string> = new Set([
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
]);

const idOf = (value: unknown): string | null =>
  typeof value === "string" && value ? value : isRecord(value) && typeof value.id === "string" ? value.id : null;

const isMoney = (m: Money) => Number.isInteger(m.amount) && /^[A-Za-z]{3}$/.test(m.currency);

/** The coupon id for an intro offer: the same offer always gets the same id. */
export function introCouponId(plan: Pick<SubscriptionPlan, "price" | "intro">): string | null {
  const intro = plan.intro;
  if (!intro) return null;
  const off = plan.price.amount - intro.amount.amount;
  return `paykit-intro-${plan.price.currency.toLowerCase()}-${off}-${intro.months}m`;
}

/** A Stripe Subscription object as a snapshot. Reads both the current and the pre-2025-03-31 shape. */
export function snapshotOf(subscription: Record<string, unknown>): SubscriptionSnapshot | null {
  const id = idOf(subscription.id);
  if (!id) return null;
  const items = isRecord(subscription.items) && Array.isArray(subscription.items.data) ? subscription.items.data : [];
  let periodEnd: string | null = isoFromUnix(subscription.current_period_end);
  for (const item of items) {
    if (!isRecord(item)) continue;
    const end = isoFromUnix(item.current_period_end);
    if (end && (!periodEnd || end > periodEnd)) periodEnd = end;
  }
  const status = typeof subscription.status === "string" && STATUSES.has(subscription.status) ? (subscription.status as SubscriptionStatus) : "incomplete";
  const metadata = isRecord(subscription.metadata) ? subscription.metadata : {};
  return {
    id,
    customerId: idOf(subscription.customer),
    status,
    periodEnd,
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
    cancelAt: isoFromUnix(subscription.cancel_at),
    endedAt: isoFromUnix(subscription.ended_at),
    planId: typeof metadata.plan_id === "string" ? metadata.plan_id : null,
  };
}

function invoiceSubscription(invoice: Record<string, unknown>): string | null {
  const parent = isRecord(invoice.parent) ? invoice.parent : null;
  const details = parent && isRecord(parent.subscription_details) ? parent.subscription_details : null;
  return idOf(details?.subscription) ?? idOf(invoice.subscription);
}

/** The latest service period end on the invoice's lines; the invoice's own `period_end` is not the service period. */
function invoicePeriodEnd(invoice: Record<string, unknown>): string | null {
  const lines = isRecord(invoice.lines) && Array.isArray(invoice.lines.data) ? invoice.lines.data : [];
  let end: string | null = null;
  for (const line of lines) {
    if (!isRecord(line) || !isRecord(line.period)) continue;
    const at = isoFromUnix(line.period.end);
    if (at && (!end || at > end)) end = at;
  }
  return end;
}

export function stripeBilling(config: StripeBillingConfig) {
  const now = config.now ?? (() => new Date());
  const call = stripeHttp(config);

  function checkPlan(plan: SubscriptionPlan) {
    if (!isMoney(plan.price) || plan.price.amount <= 0) {
      throw new StripeError("A subscription is priced in a whole, positive number of the currency's smallest unit.", 0);
    }
    if (plan.interval !== "month" && plan.interval !== "year") throw new StripeError("A subscription renews every month or every year.", 0);
    const intro = plan.intro;
    if (intro) {
      if (plan.interval !== "month") throw new StripeError("An intro price is for a monthly subscription.", 0);
      if (!Number.isInteger(intro.months) || intro.months < 1 || intro.months > 36) throw new StripeError("An intro lasts 1 to 36 months.", 0);
      if (!isMoney(intro.amount) || intro.amount.currency.toUpperCase() !== plan.price.currency.toUpperCase() || intro.amount.amount < 0 || intro.amount.amount >= plan.price.amount) {
        throw new StripeError("An intro price is cheaper than the plan, in the same currency.", 0);
      }
    }
  }

  /**
   * The coupon for this plan's intro, created the first time and found every
   * time after. Returns its id, or null when the plan has no intro.
   */
  async function ensureIntroCoupon(plan: SubscriptionPlan): Promise<string | null> {
    checkPlan(plan);
    const id = introCouponId(plan);
    const intro = plan.intro;
    if (!id || !intro) return null;
    try {
      const found = await call(`/v1/coupons/${encodeURIComponent(id)}`, { method: "GET" });
      if (found.valid === false) throw new StripeError(`The intro coupon ${id} is no longer valid in Stripe.`, 409);
      return id;
    } catch (error) {
      if (!(error instanceof StripeError) || (error.code !== "resource_missing" && error.status !== 404)) throw error;
    }
    const form = new URLSearchParams();
    form.set("id", id);
    form.set("amount_off", String(plan.price.amount - intro.amount.amount));
    form.set("currency", plan.price.currency.toLowerCase());
    form.set("duration", "repeating");
    form.set("duration_in_months", String(intro.months));
    form.set("name", (config.introName?.(intro) ?? "Intro").slice(0, 40));
    form.set("metadata[source]", "paykit");
    try {
      await call("/v1/coupons", { method: "POST", form });
    } catch (error) {
      // Another request made it between our read and our write: it is the same offer.
      if (!(error instanceof StripeError) || error.code !== "resource_already_exists") throw error;
    }
    return id;
  }

  return {
    ensureIntroCoupon,

    /**
     * A hosted page where the buyer subscribes to `plan`.
     *
     * `customerId` reuses a Stripe customer the app already has for this
     * buyer (a returning subscriber); otherwise Stripe makes one, and the
     * `checkout_completed` event names it. `email` prefills the page.
     */
    async createSubscriptionCheckout(input: {
      plan: SubscriptionPlan;
      reference: string;
      customerId?: string | null;
      email?: string | null;
    }): Promise<SubscriptionCheckout> {
      const { plan, reference } = input;
      checkPlan(plan);
      if (!config.successUrl || !config.cancelUrl) throw new StripeError("A subscription checkout needs a success and a cancel address.", 0);
      const coupon = await ensureIntroCoupon(plan);

      const form = new URLSearchParams();
      form.set("mode", "subscription");
      if (config.sendReference !== false) form.set("client_reference_id", reference);
      form.set("success_url", config.successUrl);
      form.set("cancel_url", config.cancelUrl);
      form.set("metadata[plan_id]", plan.id);
      form.set("subscription_data[metadata][plan_id]", plan.id);
      form.set("line_items[0][quantity]", "1");
      form.set("line_items[0][price_data][currency]", plan.price.currency.toLowerCase());
      form.set("line_items[0][price_data][unit_amount]", String(plan.price.amount));
      form.set("line_items[0][price_data][recurring][interval]", plan.interval);
      form.set("line_items[0][price_data][product_data][name]", config.productName?.(plan) ?? plan.id);
      if (coupon) form.set("discounts[0][coupon]", coupon);
      if (input.customerId) form.set("customer", input.customerId);
      else if (input.email) form.set("customer_email", input.email);
      if (config.locale) form.set("locale", config.locale);

      const session = await call("/v1/checkout/sessions", { method: "POST", form });
      if (typeof session.id !== "string" || typeof session.url !== "string") throw new StripeError("Stripe returned no payment page.", 502);
      return {
        provider: "stripe",
        id: session.id,
        reference,
        planId: plan.id,
        amount: { amount: plan.intro ? plan.intro.amount.amount : plan.price.amount, currency: plan.price.currency.toUpperCase() },
        payUrl: session.url,
        expiresAt: isoFromUnix(session.expires_at),
      };
    },

    /** The checkout read back: has the first charge gone through, and which subscription did it make. */
    async readSubscriptionCheckout(id: string): Promise<SubscriptionCheckoutState> {
      const session = await call(`/v1/checkout/sessions/${encodeURIComponent(id)}`, { method: "GET" });
      // `no_payment_required`: nothing was due today (a 100 % intro), and the subscription still started.
      const paid = session.status === "complete" && (session.payment_status === "paid" || session.payment_status === "no_payment_required");
      return {
        state: paid ? "paid" : session.status === "expired" ? "expired" : "pending",
        subscriptionId: idOf(session.subscription),
        customerId: idOf(session.customer),
      };
    },

    /** The subscription as Stripe has it now. */
    async readSubscription(id: string): Promise<SubscriptionSnapshot> {
      const subscription = await call(`/v1/subscriptions/${encodeURIComponent(id)}`, { method: "GET" });
      const snapshot = snapshotOf(subscription);
      if (!snapshot) throw new StripeError("Stripe returned no subscription.", 502);
      return snapshot;
    },

    /**
     * Stop the subscription now, with no further charge
     * (https://docs.stripe.com/api/subscriptions/cancel: "Cancels a
     * customer's subscription immediately. The customer won't be charged
     * again"). For an app's own reasons, such as the account being deleted;
     * a buyer who cancels does so in the portal, where by default it runs to
     * the period end. A subscription that is already gone is not an error.
     */
    async cancelSubscription(id: string): Promise<SubscriptionSnapshot | null> {
      try {
        return snapshotOf(await call(`/v1/subscriptions/${encodeURIComponent(id)}`, { method: "DELETE" }));
      } catch (error) {
        if (error instanceof StripeError && (error.code === "resource_missing" || error.status === 404)) return null;
        throw error;
      }
    },

    /** A page at Stripe where the customer manages or cancels, and comes back to `returnUrl`. */
    async createPortalSession(input: { customerId: string; returnUrl: string; locale?: string }): Promise<{ url: string }> {
      if (!input.customerId) throw new StripeError("No customer to manage.", 0);
      const form = new URLSearchParams();
      form.set("customer", input.customerId);
      form.set("return_url", input.returnUrl);
      const locale = input.locale ?? config.locale;
      if (locale) form.set("locale", locale);
      const session = await call("/v1/billing_portal/sessions", { method: "POST", form });
      if (typeof session.url !== "string") throw new StripeError("Stripe returned no portal page.", 502);
      return { url: session.url };
    },

    /**
     * Authenticate a delivery and say what it means for a subscription.
     *
     * `rawBody` exactly as received. `event` is null for an authentic event
     * about something else (including a one-time payment's checkout, which
     * `stripeProvider().verifyWebhook` reads), so one endpoint can serve both.
     */
    verifyWebhook(rawBody: string, headers: HeaderBag): { ok: true; event: SubscriptionEvent | null } | { ok: false; reason: string } {
      if (!config.webhookSecret) return { ok: false, reason: "no_webhook_secret" };
      const verdict = verifyStripeSignature(rawBody, config.webhookSecret, readHeader(headers, STRIPE_SIGNATURE_HEADER), { now: now() });
      if (!verdict.valid) return { ok: false, reason: verdict.reason };
      let payload: unknown;
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return { ok: false, reason: "malformed_body" };
      }
      if (!isRecord(payload)) return { ok: false, reason: "malformed_body" };
      const type = typeof payload.type === "string" ? payload.type : "";
      if (!(STRIPE_SUBSCRIPTION_EVENTS as readonly string[]).includes(type)) return { ok: true, event: null };
      const object = isRecord(payload.data) ? payload.data.object : null;
      if (!isRecord(object)) return { ok: false, reason: "malformed_body" };
      const base = { eventId: typeof payload.id === "string" ? payload.id : null, createdAt: isoFromUnix(payload.created) };

      switch (type) {
        case "checkout.session.completed": {
          if (object.mode !== "subscription") return { ok: true, event: null };
          const id = idOf(object.id);
          if (!id) return { ok: false, reason: "malformed_body" };
          const metadata = isRecord(object.metadata) ? object.metadata : {};
          return {
            ok: true,
            event: {
              ...base,
              type: "checkout_completed",
              checkoutId: id,
              subscriptionId: idOf(object.subscription),
              customerId: idOf(object.customer),
              paid: object.payment_status === "paid" || object.payment_status === "no_payment_required",
              planId: typeof metadata.plan_id === "string" ? metadata.plan_id : null,
            },
          };
        }
        case "invoice.paid":
        case "invoice.payment_failed": {
          const subscriptionId = invoiceSubscription(object);
          // An invoice that is not a subscription's: nothing to do here.
          if (!subscriptionId) return { ok: true, event: null };
          const customerId = idOf(object.customer);
          const invoiceId = idOf(object.id);
          if (type === "invoice.payment_failed") {
            return { ok: true, event: { ...base, type: "payment_failed", subscriptionId, customerId, invoiceId, nextAttemptAt: isoFromUnix(object.next_payment_attempt) } };
          }
          const paid = object.amount_paid;
          return {
            ok: true,
            event: {
              ...base,
              type: "invoice_paid",
              subscriptionId,
              customerId,
              invoiceId,
              periodEnd: invoicePeriodEnd(object),
              amount: typeof paid === "number" && Number.isInteger(paid) && typeof object.currency === "string" ? { amount: paid, currency: object.currency.toUpperCase() } : null,
            },
          };
        }
        default: {
          const subscription = snapshotOf(object);
          if (!subscription) return { ok: false, reason: "malformed_body" };
          return {
            ok: true,
            event: type === "customer.subscription.deleted" ? { ...base, type: "subscription_ended", subscription } : { ...base, type: "subscription_updated", subscription },
          };
        }
      }
    },
  };
}

export type StripeBilling = ReturnType<typeof stripeBilling>;
