import type { HeaderBag, Money } from "../checkout/types.js";
import type { IntroOffer, SubscriptionEvent, SubscriptionPlan, SubscriptionSnapshot } from "../checkout/subscription.js";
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
export declare const STRIPE_SUBSCRIPTION_EVENTS: readonly ["checkout.session.completed", "invoice.paid", "invoice.payment_failed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"];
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
/** The coupon id for an intro offer: the same offer always gets the same id. */
export declare function introCouponId(plan: Pick<SubscriptionPlan, "price" | "intro">): string | null;
/** A Stripe Subscription object as a snapshot. Reads both the current and the pre-2025-03-31 shape. */
export declare function snapshotOf(subscription: Record<string, unknown>): SubscriptionSnapshot | null;
export declare function stripeBilling(config: StripeBillingConfig): {
    ensureIntroCoupon: (plan: SubscriptionPlan) => Promise<string | null>;
    /**
     * A hosted page where the buyer subscribes to `plan`.
     *
     * `customerId` reuses a Stripe customer the app already has for this
     * buyer (a returning subscriber); otherwise Stripe makes one, and the
     * `checkout_completed` event names it. `email` prefills the page.
     */
    createSubscriptionCheckout(input: {
        plan: SubscriptionPlan;
        reference: string;
        customerId?: string | null;
        email?: string | null;
    }): Promise<SubscriptionCheckout>;
    /** The checkout read back: has the first charge gone through, and which subscription did it make. */
    readSubscriptionCheckout(id: string): Promise<SubscriptionCheckoutState>;
    /** The subscription as Stripe has it now. */
    readSubscription(id: string): Promise<SubscriptionSnapshot>;
    /**
     * Stop the subscription now, with no further charge
     * (https://docs.stripe.com/api/subscriptions/cancel: "Cancels a
     * customer's subscription immediately. The customer won't be charged
     * again"). For an app's own reasons, such as the account being deleted;
     * a buyer who cancels does so in the portal, where by default it runs to
     * the period end. A subscription that is already gone is not an error.
     */
    cancelSubscription(id: string): Promise<SubscriptionSnapshot | null>;
    /** A page at Stripe where the customer manages or cancels, and comes back to `returnUrl`. */
    createPortalSession(input: {
        customerId: string;
        returnUrl: string;
        locale?: string;
    }): Promise<{
        url: string;
    }>;
    /**
     * Authenticate a delivery and say what it means for a subscription.
     *
     * `rawBody` exactly as received. `event` is null for an authentic event
     * about something else (including a one-time payment's checkout, which
     * `stripeProvider().verifyWebhook` reads), so one endpoint can serve both.
     */
    verifyWebhook(rawBody: string, headers: HeaderBag): {
        ok: true;
        event: SubscriptionEvent | null;
    } | {
        ok: false;
        reason: string;
    };
};
export type StripeBilling = ReturnType<typeof stripeBilling>;
