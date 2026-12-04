import type { HeaderBag, Money } from "../checkout/types.js";
import type { CreditEvent } from "../credits/events.js";
import type { TopUpQuote } from "../credits/quote.js";
/**
 * Prepaid credit through a Stripe account: a top-up paid on Stripe's page,
 * the same amount bought again automatically with the method the person
 * saved, and unused credit given back.
 *
 * WHAT IS ASKED OF STRIPE, and where each comes from:
 *
 * - A TOP-UP is a hosted Checkout Session with `mode=payment`
 *   (https://docs.stripe.com/api/checkout/sessions/create): one line for the
 *   credit and, when there is one, one for the purchase fee, so the receipt
 *   shows both. The quote travels as metadata on the session and on its
 *   PaymentIntent (`payment_intent_data[metadata]`), so the webhook knows
 *   what was bought without trusting anything the buyer sent.
 * - SAVING THE METHOD for automatic top-up is
 *   `payment_intent_data[setup_future_usage]=off_session`, with
 *   `customer_creation=always` when the app has no customer yet, so there is
 *   a customer to save it on
 *   (https://docs.stripe.com/payments/checkout/save-during-payment).
 * - AN AUTOMATIC TOP-UP is a PaymentIntent for the saved customer and method
 *   with `off_session=true` and `confirm=true`
 *   (https://docs.stripe.com/payments/save-during-payment, "Charge the
 *   saved payment method later"), sent with an `Idempotency-Key` so a retry
 *   never charges twice. A decline answers 402 with the error's `code`
 *   (`card_declined`, `authentication_required`) and
 *   `payment_intent_payment_failed` follows as an event.
 * - A REFUND is `POST /v1/refunds` for the top-up's PaymentIntent and the
 *   unused credit only: the fee is kept (https://docs.stripe.com/api/refunds/create).
 * - EVENTS: `checkout.session.completed` (a paid top-up session),
 *   `payment_intent.succeeded` (every top-up, including automatic ones),
 *   `payment_intent.payment_failed` and `charge.refunded`. A checkout's
 *   completion and its PaymentIntent's success name the same PaymentIntent,
 *   so they land on the same ledger key and credit once.
 *
 * No Stripe SDK, as in `./provider.ts` and `./billing.ts`.
 */
export type StripeCreditsConfig = {
    secretKey?: string;
    webhookSecret?: string;
    /** Where Stripe sends the buyer after paying. May contain `{CHECKOUT_SESSION_ID}`. */
    successUrl?: string;
    cancelUrl?: string;
    /** The credit line on Stripe's page and receipt. Default "Credit". */
    creditName?: (quote: TopUpQuote) => string;
    /** The fee line. Default "Purchase fee". */
    feeName?: (quote: TopUpQuote) => string;
    /** Send the app's account as metadata, so events name it. Default true; when false the app looks the account up from what it stored. */
    sendReference?: boolean;
    /** Whether a card top-up may be refunded at all (the book's refund policy still decides when). Default true. */
    refundable?: (rail: string) => boolean;
    /** For an automatic top-up with a method that may redirect; without it redirects are not allowed off-session. */
    returnUrl?: string;
    locale?: string;
    baseUrl?: string;
    fetch?: typeof fetch;
    now?: () => Date;
    timeoutMs?: number;
};
export declare const STRIPE_CREDIT_EVENTS: readonly ["checkout.session.completed", "payment_intent.succeeded", "payment_intent.payment_failed", "charge.refunded"];
/** Marks a session and PaymentIntent as a credit top-up; the pass provider and billing leave them alone. */
export declare const CREDIT_TOP_UP_KIND = "credit_top_up";
export type TopUpCheckout = {
    provider: "stripe";
    id: string;
    account: string;
    credit: Money;
    fee: Money;
    total: Money;
    payUrl: string;
    expiresAt: string | null;
};
export type OffSessionTopUp = {
    state: "succeeded" | "processing" | "requires_action" | "failed";
    paymentIntentId: string | null;
    /** Stripe's code for a failure: `card_declined`, `authentication_required`, … */
    code: string | null;
};
export declare function stripeCredits(config: StripeCreditsConfig): {
    /**
     * A hosted page where the person pays for `quote`. With
     * `saveForAutoTopUp` the method is saved for automatic top-ups; the
     * `top_up_paid` event then names the customer and the method.
     */
    createTopUpCheckout(input: {
        account: string;
        quote: TopUpQuote;
        customerId?: string | null;
        email?: string | null;
        saveForAutoTopUp?: boolean;
    }): Promise<TopUpCheckout>;
    /**
     * Buy `quote` with the saved method, without the person present. The
     * `idempotencyKey` is the app's for this attempt (e.g. the account and
     * the attempt's time): a retried request returns the first answer
     * instead of charging again. The credit arrives through
     * `payment_intent.succeeded`, not through this answer.
     */
    chargeSaved(input: {
        account: string;
        quote: TopUpQuote;
        customerId: string;
        paymentMethodId: string;
        idempotencyKey: string;
    }): Promise<OffSessionTopUp>;
    /** Give back `amount` (the unused credit `refundEligibility` named, never the fee) of a top-up. `charge.refunded` books it. */
    refundTopUp(input: {
        paymentIntentId: string;
        amount: Money;
        idempotencyKey?: string;
    }): Promise<{
        id: string;
        status: string | null;
    }>;
    /**
     * Authenticate a delivery and say what it means for credit. `event` is
     * null for an authentic event about something else (a pass, a
     * subscription), so one endpoint can serve all three.
     */
    verifyWebhook(rawBody: string, headers: HeaderBag): {
        ok: true;
        event: CreditEvent | null;
    } | {
        ok: false;
        reason: string;
    };
};
export type StripeCredits = ReturnType<typeof stripeCredits>;
