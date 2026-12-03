/**
 * Payments for credit, in the same words whichever provider reported them,
 * and how each one lands in the ledger.
 */
import type { Checkout, Money, PaymentProvider, SettledEvent } from "../checkout/types.js";
import type { CreditBook } from "./book.js";
import type { CreditEntry } from "./ledger.js";
import type { TopUpQuote } from "./quote.js";
export type CreditEvent = {
    type: "top_up_paid";
    provider: string;
    /** The provider's id for the payment (Stripe: the PaymentIntent). The ledger entry's key is `${provider}:${paymentId}`. */
    paymentId: string;
    /** The app's account, when the provider carried it back. Otherwise the app looks it up from what it stored. */
    account: string | null;
    credit: Money;
    fee: number;
    /** What should have arrived (credit + fee, or the price in another currency). */
    expected: Money;
    /** What did arrive, when the provider says. */
    paid: Money | null;
    rail: string;
    refundable: boolean;
    autoTopUp: boolean;
    /** For an automatic top-up later: the customer and the saved method (Stripe). */
    customerId: string | null;
    paymentMethodId: string | null;
    eventId: string | null;
} | {
    type: "top_up_failed";
    provider: string;
    paymentId: string;
    account: string | null;
    code: string | null;
    autoTopUp: boolean;
    eventId: string | null;
} | {
    type: "top_up_refunded";
    provider: string;
    paymentId: string;
    account: string | null;
    refundedTotal: Money;
    eventId: string | null;
};
export type CreditEventOutcome = {
    outcome: "credited";
    account: string;
    entry: CreditEntry;
} | {
    outcome: "refunded";
    account: string;
    entry: CreditEntry;
} | {
    outcome: "duplicate";
    account: string;
}
/** Nothing for the ledger; the app records the failed attempt (`recordAutoTopUp`) and may tell the person. */
 | {
    outcome: "failed";
    account: string | null;
    code: string | null;
    autoTopUp: boolean;
} | {
    outcome: "unknown_account";
} | {
    outcome: "unknown_top_up";
} | {
    outcome: "underpaid";
    expected: Money;
    received: Money;
};
export declare const topUpKey: (provider: string, paymentId: string) => string;
/**
 * Apply a verified credit event to the book, once. `account` resolves an
 * event that does not carry one (the app stored the checkout).
 */
export declare function applyCreditEvent(book: Pick<CreditBook, "topUp" | "recordRefund">, event: CreditEvent, options: {
    ledger: {
        find(key: string): Promise<{
            account: string;
        } | null>;
    };
    account?: (event: CreditEvent) => Promise<string | null> | string | null;
}): Promise<CreditEventOutcome>;
/** What the app stores for a top-up paid through a `PaymentProvider` (OrangeCat): the only link from its settlement back to the account. */
export type PendingTopUp = {
    provider: string;
    checkoutId: string;
    account: string;
    credit: Money;
    fee: number;
    rail: string;
    /** What the buyer pays, in the provider's currency (SAT). */
    price: Money;
    refundable: boolean;
};
/**
 * A top-up paid through a `PaymentProvider` such as OrangeCat. The credit and
 * fee come from the quote, in the credit currency; `price` is what the buyer
 * pays in the provider's currency (whole SAT for OrangeCat), converted by the
 * app at its own rate. A Bitcoin payment is never refunded, so a top-up
 * through OrangeCat is recorded as not refundable whatever is passed.
 */
export declare function providerTopUp(input: {
    provider: PaymentProvider;
    account: string;
    quote: TopUpQuote;
    price: Money;
    /** The provider's reference for what is paid (OrangeCat: the product). */
    providerRef: string;
    refundable?: boolean;
}): Promise<{
    checkout: Checkout;
    pending: PendingTopUp;
}>;
/** A provider's settlement of a stored top-up, as a credit event. */
export declare function topUpFromSettlement(event: SettledEvent, pending: PendingTopUp): CreditEvent;
