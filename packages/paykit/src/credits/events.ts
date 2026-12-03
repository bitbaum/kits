/**
 * Payments for credit, in the same words whichever provider reported them,
 * and how each one lands in the ledger.
 */
import type { Checkout, Money, PaymentProvider, SettledEvent } from "../checkout/types.js";
import type { CreditBook } from "./book.js";
import type { CreditEntry } from "./ledger.js";
import type { TopUpQuote } from "./quote.js";

export type CreditEvent =
  | {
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
    }
  | { type: "top_up_failed"; provider: string; paymentId: string; account: string | null; code: string | null; autoTopUp: boolean; eventId: string | null }
  | { type: "top_up_refunded"; provider: string; paymentId: string; account: string | null; refundedTotal: Money; eventId: string | null };

export type CreditEventOutcome =
  | { outcome: "credited"; account: string; entry: CreditEntry }
  | { outcome: "refunded"; account: string; entry: CreditEntry }
  | { outcome: "duplicate"; account: string }
  /** Nothing for the ledger; the app records the failed attempt (`recordAutoTopUp`) and may tell the person. */
  | { outcome: "failed"; account: string | null; code: string | null; autoTopUp: boolean }
  | { outcome: "unknown_account" }
  | { outcome: "unknown_top_up" }
  | { outcome: "underpaid"; expected: Money; received: Money };

export const topUpKey = (provider: string, paymentId: string) => `${provider}:${paymentId}`;

/**
 * Apply a verified credit event to the book, once. `account` resolves an
 * event that does not carry one (the app stored the checkout).
 */
export async function applyCreditEvent(
  book: Pick<CreditBook, "topUp" | "recordRefund">,
  event: CreditEvent,
  options: { ledger: { find(key: string): Promise<{ account: string } | null> }; account?: (event: CreditEvent) => Promise<string | null> | string | null },
): Promise<CreditEventOutcome> {
  const key = topUpKey(event.provider, event.paymentId);
  switch (event.type) {
    case "top_up_paid": {
      const account = event.account ?? (await options.account?.(event)) ?? null;
      if (!account) return { outcome: "unknown_account" };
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
      if (!found) return { outcome: "unknown_top_up" };
      const { entry, duplicate } = await book.recordRefund({ account: found.account, topUp: key, refundedTotal: event.refundedTotal, meta: { provider: event.provider } });
      return entry && !duplicate ? { outcome: "refunded", account: found.account, entry } : { outcome: "duplicate", account: found.account };
    }
  }
}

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
export async function providerTopUp(input: {
  provider: PaymentProvider;
  account: string;
  quote: TopUpQuote;
  price: Money;
  /** The provider's reference for what is paid (OrangeCat: the product). */
  providerRef: string;
  refundable?: boolean;
}): Promise<{ checkout: Checkout; pending: PendingTopUp }> {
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
export function topUpFromSettlement(event: SettledEvent, pending: PendingTopUp): CreditEvent {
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
