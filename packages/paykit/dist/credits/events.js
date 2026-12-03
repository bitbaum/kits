export const topUpKey = (provider, paymentId) => `${provider}:${paymentId}`;
/**
 * Apply a verified credit event to the book, once. `account` resolves an
 * event that does not carry one (the app stored the checkout).
 */
export async function applyCreditEvent(book, event, options) {
    const key = topUpKey(event.provider, event.paymentId);
    switch (event.type) {
        case "top_up_paid": {
            const account = event.account ?? (await options.account?.(event)) ?? null;
            if (!account)
                return { outcome: "unknown_account" };
            if (event.paid && (event.paid.currency.toUpperCase() !== event.expected.currency.toUpperCase() || event.paid.amount < event.expected.amount)) {
                return { outcome: "underpaid", expected: event.expected, received: event.paid };
            }
            const { entry, duplicate } = await book.topUp({
                account,
                idempotencyKey: key,
                credit: event.credit,
                fee: event.fee,
                rail: event.rail,
                refundable: event.refundable,
                meta: { provider: event.provider, auto: event.autoTopUp },
            });
            return duplicate ? { outcome: "duplicate", account } : { outcome: "credited", account, entry };
        }
        case "top_up_failed":
            return { outcome: "failed", account: event.account ?? (await options.account?.(event)) ?? null, code: event.code, autoTopUp: event.autoTopUp };
        case "top_up_refunded": {
            const found = await options.ledger.find(key);
            if (!found)
                return { outcome: "unknown_top_up" };
            const { entry, duplicate } = await book.recordRefund({ account: found.account, topUp: key, refundedTotal: event.refundedTotal, meta: { provider: event.provider } });
            return entry && !duplicate ? { outcome: "refunded", account: found.account, entry } : { outcome: "duplicate", account: found.account };
        }
    }
}
/**
 * A top-up paid through a `PaymentProvider` such as OrangeCat. The credit and
 * fee come from the quote, in the credit currency; `price` is what the buyer
 * pays in the provider's currency (whole SAT for OrangeCat), converted by the
 * app at its own rate. A Bitcoin payment is never refunded, so a top-up
 * through OrangeCat is recorded as not refundable whatever is passed.
 */
export async function providerTopUp(input) {
    const checkout = await input.provider.createCheckout({
        plan: { id: "credit-top-up", days: 0, price: input.price, providerRef: input.providerRef },
        reference: input.account,
    });
    return {
        checkout,
        pending: {
            provider: input.provider.id,
            checkoutId: checkout.id,
            account: input.account,
            credit: input.quote.credit,
            fee: input.quote.fee.amount,
            rail: input.quote.rail,
            price: checkout.amount,
            refundable: input.provider.id === "orangecat" ? false : (input.refundable ?? false),
        },
    };
}
/** A provider's settlement of a stored top-up, as a credit event. */
export function topUpFromSettlement(event, pending) {
    return {
        type: "top_up_paid",
        provider: pending.provider,
        paymentId: event.externalId,
        account: pending.account,
        credit: pending.credit,
        fee: pending.fee,
        expected: pending.price,
        paid: event.amount,
        rail: pending.rail,
        refundable: pending.refundable,
        autoTopUp: false,
        customerId: null,
        paymentMethodId: null,
        eventId: event.eventId,
    };
}
