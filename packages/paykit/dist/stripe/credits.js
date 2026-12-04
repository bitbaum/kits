import { readHeader } from "../checkout/types.js";
import { StripeError, isRecord, isoFromUnix, stripeHttp } from "./http.js";
import { STRIPE_SIGNATURE_HEADER, verifyStripeSignature } from "./signature.js";
export const STRIPE_CREDIT_EVENTS = ["checkout.session.completed", "payment_intent.succeeded", "payment_intent.payment_failed", "charge.refunded"];
/** Marks a session and PaymentIntent as a credit top-up; the pass provider and billing leave them alone. */
export const CREDIT_TOP_UP_KIND = "credit_top_up";
const idOf = (value) => typeof value === "string" && value ? value : isRecord(value) && typeof value.id === "string" ? value.id : null;
const intOf = (value) => {
    const n = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
    return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
};
export function stripeCredits(config) {
    const now = config.now ?? (() => new Date());
    const call = stripeHttp(config);
    const refundable = config.refundable ?? (() => true);
    function checkQuote(quote) {
        const ok = (m) => Number.isSafeInteger(m.amount) && m.amount >= 0 && /^[A-Za-z]{3}$/.test(m.currency);
        if (!ok(quote.credit) || !ok(quote.fee) || !ok(quote.total) || quote.credit.amount <= 0)
            throw new StripeError("A top-up is a whole, positive amount in a currency's smallest unit.", 0);
        if (quote.credit.amount + quote.fee.amount !== quote.total.amount)
            throw new StripeError("A top-up's total is its credit plus its fee.", 0);
    }
    function metadata(form, prefix, input) {
        form.set(`${prefix}[paykit_kind]`, CREDIT_TOP_UP_KIND);
        if (config.sendReference !== false)
            form.set(`${prefix}[paykit_account]`, input.account);
        form.set(`${prefix}[paykit_credit]`, String(input.quote.credit.amount));
        form.set(`${prefix}[paykit_fee]`, String(input.quote.fee.amount));
        form.set(`${prefix}[paykit_rail]`, input.quote.rail);
        form.set(`${prefix}[paykit_auto]`, input.auto ? "1" : "0");
    }
    /** The top-up a PaymentIntent's or session's metadata describes, or null when it is not one of ours. */
    function readTopUp(object) {
        const meta = isRecord(object.metadata) ? object.metadata : null;
        if (!meta || meta.paykit_kind !== CREDIT_TOP_UP_KIND)
            return null;
        const credit = intOf(meta.paykit_credit);
        const fee = intOf(meta.paykit_fee);
        const currency = typeof object.currency === "string" ? object.currency.toUpperCase() : null;
        if (credit === null || fee === null || !currency)
            return null;
        const rail = typeof meta.paykit_rail === "string" && meta.paykit_rail ? meta.paykit_rail : "card";
        return {
            account: typeof meta.paykit_account === "string" && meta.paykit_account ? meta.paykit_account : null,
            credit: { amount: credit, currency },
            fee,
            rail,
            autoTopUp: meta.paykit_auto === "1",
        };
    }
    return {
        /**
         * A hosted page where the person pays for `quote`. With
         * `saveForAutoTopUp` the method is saved for automatic top-ups; the
         * `top_up_paid` event then names the customer and the method.
         */
        async createTopUpCheckout(input) {
            const { quote } = input;
            checkQuote(quote);
            if (!config.successUrl || !config.cancelUrl)
                throw new StripeError("A top-up checkout needs a success and a cancel address.", 0);
            const currency = quote.total.currency.toLowerCase();
            const form = new URLSearchParams();
            form.set("mode", "payment");
            if (config.sendReference !== false)
                form.set("client_reference_id", input.account);
            form.set("success_url", config.successUrl);
            form.set("cancel_url", config.cancelUrl);
            metadata(form, "metadata", { account: input.account, quote, auto: false });
            metadata(form, "payment_intent_data[metadata]", { account: input.account, quote, auto: false });
            form.set("line_items[0][quantity]", "1");
            form.set("line_items[0][price_data][currency]", currency);
            form.set("line_items[0][price_data][unit_amount]", String(quote.credit.amount));
            form.set("line_items[0][price_data][product_data][name]", config.creditName?.(quote) ?? "Credit");
            if (quote.fee.amount > 0) {
                form.set("line_items[1][quantity]", "1");
                form.set("line_items[1][price_data][currency]", currency);
                form.set("line_items[1][price_data][unit_amount]", String(quote.fee.amount));
                form.set("line_items[1][price_data][product_data][name]", config.feeName?.(quote) ?? "Purchase fee");
            }
            if (input.saveForAutoTopUp)
                form.set("payment_intent_data[setup_future_usage]", "off_session");
            if (input.customerId)
                form.set("customer", input.customerId);
            else {
                if (input.email)
                    form.set("customer_email", input.email);
                if (input.saveForAutoTopUp)
                    form.set("customer_creation", "always");
            }
            if (config.locale)
                form.set("locale", config.locale);
            const session = await call("/v1/checkout/sessions", { method: "POST", form });
            if (typeof session.id !== "string" || typeof session.url !== "string")
                throw new StripeError("Stripe returned no payment page.", 502);
            return {
                provider: "stripe",
                id: session.id,
                account: input.account,
                credit: quote.credit,
                fee: quote.fee,
                total: quote.total,
                payUrl: session.url,
                expiresAt: isoFromUnix(session.expires_at),
            };
        },
        /**
         * Buy `quote` with the saved method, without the person present. The
         * `idempotencyKey` is the app's for this attempt (e.g. the account and
         * the attempt's time): a retried request returns the first answer
         * instead of charging again. The credit arrives through
         * `payment_intent.succeeded`, not through this answer.
         */
        async chargeSaved(input) {
            const { quote } = input;
            checkQuote(quote);
            if (!input.customerId || !input.paymentMethodId)
                throw new StripeError("An automatic top-up needs a saved customer and payment method.", 0);
            const form = new URLSearchParams();
            form.set("amount", String(quote.total.amount));
            form.set("currency", quote.total.currency.toLowerCase());
            form.set("customer", input.customerId);
            form.set("payment_method", input.paymentMethodId);
            form.set("off_session", "true");
            form.set("confirm", "true");
            if (config.returnUrl)
                form.set("return_url", config.returnUrl);
            else {
                form.set("automatic_payment_methods[enabled]", "true");
                form.set("automatic_payment_methods[allow_redirects]", "never");
            }
            metadata(form, "metadata", { account: input.account, quote, auto: true });
            try {
                const intent = await call("/v1/payment_intents", { method: "POST", form, idempotencyKey: input.idempotencyKey });
                const status = intent.status;
                return {
                    state: status === "succeeded" ? "succeeded" : status === "processing" ? "processing" : status === "requires_action" ? "requires_action" : "failed",
                    paymentIntentId: idOf(intent.id),
                    code: null,
                };
            }
            catch (error) {
                if (!(error instanceof StripeError) || error.status !== 402)
                    throw error;
                return { state: "failed", paymentIntentId: idOf(error.detail?.payment_intent), code: error.code };
            }
        },
        /** Give back `amount` (the unused credit `refundEligibility` named, never the fee) of a top-up. `charge.refunded` books it. */
        async refundTopUp(input) {
            if (!Number.isSafeInteger(input.amount.amount) || input.amount.amount <= 0)
                throw new StripeError("A refund is a whole, positive amount.", 0);
            const form = new URLSearchParams();
            form.set("payment_intent", input.paymentIntentId);
            form.set("amount", String(input.amount.amount));
            form.set("metadata[paykit_kind]", CREDIT_TOP_UP_KIND);
            const refund = await call("/v1/refunds", { method: "POST", form, ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}) });
            const id = idOf(refund.id);
            if (!id)
                throw new StripeError("Stripe returned no refund.", 502);
            return { id, status: typeof refund.status === "string" ? refund.status : null };
        },
        /**
         * Authenticate a delivery and say what it means for credit. `event` is
         * null for an authentic event about something else (a pass, a
         * subscription), so one endpoint can serve all three.
         */
        verifyWebhook(rawBody, headers) {
            if (!config.webhookSecret)
                return { ok: false, reason: "no_webhook_secret" };
            const verdict = verifyStripeSignature(rawBody, config.webhookSecret, readHeader(headers, STRIPE_SIGNATURE_HEADER), { now: now() });
            if (!verdict.valid)
                return { ok: false, reason: verdict.reason };
            let payload;
            try {
                payload = JSON.parse(rawBody);
            }
            catch {
                return { ok: false, reason: "malformed_body" };
            }
            if (!isRecord(payload))
                return { ok: false, reason: "malformed_body" };
            const type = typeof payload.type === "string" ? payload.type : "";
            if (!STRIPE_CREDIT_EVENTS.includes(type))
                return { ok: true, event: null };
            const object = isRecord(payload.data) ? payload.data.object : null;
            if (!isRecord(object))
                return { ok: false, reason: "malformed_body" };
            const eventId = typeof payload.id === "string" ? payload.id : null;
            if (type === "charge.refunded") {
                const paymentId = idOf(object.payment_intent);
                const refunded = intOf(object.amount_refunded);
                if (!paymentId || refunded === null || typeof object.currency !== "string")
                    return { ok: true, event: null };
                const meta = isRecord(object.metadata) ? object.metadata : {};
                return {
                    ok: true,
                    event: {
                        type: "top_up_refunded",
                        provider: "stripe",
                        paymentId,
                        account: typeof meta.paykit_account === "string" ? meta.paykit_account : null,
                        refundedTotal: { amount: refunded, currency: object.currency.toUpperCase() },
                        eventId,
                    },
                };
            }
            const topUp = readTopUp(object);
            if (!topUp)
                return { ok: true, event: null };
            if (type === "checkout.session.completed") {
                // Not paid yet (a method that confirms later): `payment_intent.succeeded` follows.
                if (object.mode !== "payment" || object.payment_status !== "paid")
                    return { ok: true, event: null };
                const paymentId = idOf(object.payment_intent) ?? idOf(object.id);
                const total = intOf(object.amount_total);
                if (!paymentId)
                    return { ok: false, reason: "malformed_body" };
                return {
                    ok: true,
                    event: {
                        type: "top_up_paid",
                        provider: "stripe",
                        paymentId,
                        account: topUp.account,
                        credit: topUp.credit,
                        fee: topUp.fee,
                        expected: { amount: topUp.credit.amount + topUp.fee, currency: topUp.credit.currency },
                        paid: total === null ? null : { amount: total, currency: topUp.credit.currency },
                        rail: topUp.rail,
                        refundable: refundable(topUp.rail),
                        autoTopUp: topUp.autoTopUp,
                        customerId: idOf(object.customer),
                        paymentMethodId: null,
                        eventId,
                    },
                };
            }
            const paymentId = idOf(object.id);
            if (!paymentId)
                return { ok: false, reason: "malformed_body" };
            if (type === "payment_intent.payment_failed") {
                const error = isRecord(object.last_payment_error) ? object.last_payment_error : null;
                const code = error ? (typeof error.decline_code === "string" ? error.decline_code : typeof error.code === "string" ? error.code : null) : null;
                return { ok: true, event: { type: "top_up_failed", provider: "stripe", paymentId, account: topUp.account, code, autoTopUp: topUp.autoTopUp, eventId } };
            }
            const received = intOf(object.amount_received);
            return {
                ok: true,
                event: {
                    type: "top_up_paid",
                    provider: "stripe",
                    paymentId,
                    account: topUp.account,
                    credit: topUp.credit,
                    fee: topUp.fee,
                    expected: { amount: topUp.credit.amount + topUp.fee, currency: topUp.credit.currency },
                    paid: received === null ? null : { amount: received, currency: topUp.credit.currency },
                    rail: topUp.rail,
                    refundable: refundable(topUp.rail),
                    autoTopUp: topUp.autoTopUp,
                    customerId: idOf(object.customer),
                    paymentMethodId: idOf(object.payment_method),
                    eventId,
                },
            };
        },
    };
}
