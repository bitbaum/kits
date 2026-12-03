import type { Money } from "./types.js";

/**
 * Access that renews by itself until the buyer stops it.
 *
 * A pass (`./entitlement.ts`) is one payment for a number of days. A
 * subscription is a provider charging the buyer again at the end of every
 * period until they cancel, and the access it buys is "until the end of the
 * period that was paid". So what the app keeps is not a count of days but the
 * provider's own record, reduced to the few facts a screen and a gate need:
 * whose subscription, which plan, its state, when the paid period ends,
 * whether it stops there, and whether the last charge failed.
 *
 * Nothing here names a provider. `@bitbaum/paykit/stripe`'s `stripeBilling`
 * turns Stripe's events into `SubscriptionEvent`s; `applySubscriptionEvent`
 * folds them into a `SubscriptionRecord`; `subscriptionStanding` says what to
 * show. Bitcoin has no recurring charge, so it never appears here: a product
 * that takes Bitcoin keeps selling a pass beside the subscription.
 */

export type SubscriptionInterval = "month" | "year";

/** An introductory price: the first `months` monthly charges cost `amount` instead of the plan's price. */
export type IntroOffer = { amount: Money; months: number };

/** What is for sale: a price charged every interval until cancelled. */
export type SubscriptionPlan = {
  /** The app's own name for it, e.g. `plus-month`. */
  id: string;
  interval: SubscriptionInterval;
  /** What one interval costs, in the currency's smallest unit. */
  price: Money;
  /** Only for a monthly plan, and only cheaper than its price. */
  intro?: IntroOffer | null;
};

/** The provider's word for the subscription's state. Stripe's set; other providers map onto it. */
export type SubscriptionStatus =
  | "incomplete"
  | "incomplete_expired"
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "paused";

/** A subscription as the provider describes it at one moment. */
export type SubscriptionSnapshot = {
  id: string;
  customerId: string | null;
  status: SubscriptionStatus;
  /** ISO end of the period being served now; null when the provider did not say. */
  periodEnd: string | null;
  /** It stops at `periodEnd` instead of renewing. */
  cancelAtPeriodEnd: boolean;
  /** ISO time it is scheduled to stop, when one is set. */
  cancelAt: string | null;
  /** ISO time it ended, once it has. */
  endedAt: string | null;
  /** `plan_id` from the subscription's metadata, when the checkout set it. */
  planId: string | null;
};

type EventBase = {
  /** The provider's id for this delivery: idempotency is the app's, keyed on it. */
  eventId: string | null;
  /** ISO time the provider created the event; events can arrive out of order. */
  createdAt: string | null;
};

/** What a provider reported about a subscription, in the same words whichever provider it was. */
export type SubscriptionEvent = EventBase &
  (
    | {
        /** The buyer finished the checkout. Match it to the buyer through the checkout the app stored. */
        type: "checkout_completed";
        checkoutId: string;
        subscriptionId: string | null;
        customerId: string | null;
        /** The first charge went through (or nothing was due). */
        paid: boolean;
        planId: string | null;
      }
    | {
        /** A charge was paid: access runs to the end of the period it paid for. */
        type: "invoice_paid";
        subscriptionId: string;
        customerId: string | null;
        invoiceId: string | null;
        periodEnd: string | null;
        amount: Money | null;
      }
    | {
        /** A charge failed. The provider retries on its own schedule. */
        type: "payment_failed";
        subscriptionId: string;
        customerId: string | null;
        invoiceId: string | null;
        /** ISO time of the next attempt, when one is planned. */
        nextAttemptAt: string | null;
      }
    | { type: "subscription_updated"; subscription: SubscriptionSnapshot }
    | {
        /** It ended. Access already paid for still runs to its period end. */
        type: "subscription_ended";
        subscription: SubscriptionSnapshot;
      }
  );

/** What the app keeps per subscription. */
export type SubscriptionRecord = {
  subscriptionId: string;
  customerId: string | null;
  planId: string | null;
  status: SubscriptionStatus;
  /** ISO end of the latest period paid for: access runs until then. */
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** The latest charge failed and no charge has succeeded since. */
  paymentFailed: boolean;
  /** ISO time of the newest provider event folded in, so an older one cannot undo it. */
  updatedAt: string | null;
};

const later = (a: string | null, b: string | null): string | null => {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
};

/** Is `event` older than what the record already reflects. */
const stale = (record: SubscriptionRecord | null, at: string | null): boolean =>
  !!record?.updatedAt && !!at && new Date(at).getTime() < new Date(record.updatedAt).getTime();

const FAILING: ReadonlySet<SubscriptionStatus> = new Set(["past_due", "unpaid"]);

/** A record from what the provider says now, e.g. after reading the subscription at checkout. */
export function recordFromSnapshot(snapshot: SubscriptionSnapshot, at: string | null = null): SubscriptionRecord {
  return {
    subscriptionId: snapshot.id,
    customerId: snapshot.customerId,
    planId: snapshot.planId,
    status: snapshot.status,
    // Only a subscription in good standing has paid for its period (see `applySubscriptionEvent`).
    periodEnd: snapshot.status === "active" || snapshot.status === "trialing" ? snapshot.periodEnd : null,
    cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd || snapshot.cancelAt !== null,
    paymentFailed: FAILING.has(snapshot.status),
    updatedAt: at,
  };
}

/**
 * The record after one more event. Pure, and safe to call twice with the same
 * event or with events out of order:
 *
 * - the paid period end only ever moves later, so a late or repeated
 *   `invoice_paid` cannot shorten access;
 * - a state change older than the newest one already folded in is ignored,
 *   except that its period end still counts;
 * - an ended subscription stays ended, and keeps the period it paid for.
 *
 * `checkout_completed` names the subscription but says nothing about its
 * period: read the subscription (`stripeBilling().readSubscription`) and
 * fold its snapshot in as a `subscription_updated`.
 */
export function applySubscriptionEvent(record: SubscriptionRecord | null, event: SubscriptionEvent): SubscriptionRecord | null {
  switch (event.type) {
    case "checkout_completed": {
      if (!event.subscriptionId) return record;
      if (record && record.subscriptionId === event.subscriptionId) return { ...record, customerId: record.customerId ?? event.customerId };
      return {
        subscriptionId: event.subscriptionId,
        customerId: event.customerId,
        planId: event.planId,
        status: event.paid ? "active" : "incomplete",
        periodEnd: null,
        cancelAtPeriodEnd: false,
        paymentFailed: false,
        updatedAt: event.createdAt,
      };
    }
    case "invoice_paid": {
      if (!record || record.subscriptionId !== event.subscriptionId) return record;
      const ended = record.status === "canceled" || record.status === "incomplete_expired";
      return {
        ...record,
        customerId: record.customerId ?? event.customerId,
        periodEnd: later(record.periodEnd, event.periodEnd),
        paymentFailed: stale(record, event.createdAt) ? record.paymentFailed : false,
        status: ended ? record.status : "active",
      };
    }
    case "payment_failed": {
      if (!record || record.subscriptionId !== event.subscriptionId) return record;
      if (stale(record, event.createdAt)) return record;
      return { ...record, paymentFailed: true, updatedAt: later(record.updatedAt, event.createdAt) };
    }
    case "subscription_updated":
    case "subscription_ended": {
      const s = event.subscription;
      if (record && record.subscriptionId !== s.id) return record;
      const base = record ?? recordFromSnapshot(s, null);
      // A subscription's period moves on when the renewal invoice is made, not
      // when it is paid: a `past_due` or `unpaid` subscription "continues to
      // generate invoices each billing period"
      // (https://docs.stripe.com/billing/subscriptions/overview#subscription-statuses),
      // so its period end names a period nobody has paid for.
      // Only a subscription in good standing vouches for its period; a paid
      // renewal arrives as `invoice_paid`, with the period it paid for.
      const vouched = s.status === "active" || s.status === "trialing" ? s.periodEnd : null;
      const periodEnd = later(base.periodEnd, vouched);
      if (record && (record.status === "canceled" || stale(record, event.createdAt))) return { ...record, periodEnd: later(record.periodEnd, vouched) };
      const status: SubscriptionStatus = event.type === "subscription_ended" ? "canceled" : s.status;
      return {
        ...base,
        customerId: base.customerId ?? s.customerId,
        planId: s.planId ?? base.planId,
        status,
        periodEnd,
        cancelAtPeriodEnd: status === "canceled" ? false : s.cancelAtPeriodEnd || s.cancelAt !== null,
        paymentFailed: FAILING.has(status) ? true : status === "active" || status === "trialing" ? false : base.paymentFailed,
        updatedAt: later(base.updatedAt, event.createdAt),
      };
    }
  }
}

/** Until when the subscription gives access: the paid period's end, or null when nothing was paid. */
export function subscriptionAccessUntil(record: SubscriptionRecord | null | undefined): string | null {
  if (!record || record.status === "incomplete" || record.status === "incomplete_expired") return null;
  return record.periodEnd;
}

/**
 * What a settings screen says about it, in one state:
 *
 * - `renews`: it will charge again on `date`;
 * - `ends`: it was cancelled and stops on `date`, with access until then;
 * - `payment_failed`: the last charge failed; access runs to `date` (if still ahead) while the provider retries;
 * - `ended`: no access from it any more;
 * - `none`: no subscription, or one that never started.
 */
export type SubscriptionStanding =
  | { state: "renews"; date: string }
  | { state: "ends"; date: string }
  | { state: "payment_failed"; date: string | null }
  | { state: "ended"; date: string | null }
  | { state: "none" };

export function subscriptionStanding(record: SubscriptionRecord | null | undefined, now: Date = new Date()): SubscriptionStanding {
  const until = subscriptionAccessUntil(record);
  if (!record || (!until && !record.paymentFailed)) return { state: "none" };
  const ahead = !!until && new Date(until).getTime() > now.getTime();
  if (record.paymentFailed && record.status !== "canceled") return { state: "payment_failed", date: ahead ? until : null };
  if (!ahead) return { state: "ended", date: until };
  if (record.status === "canceled" || record.cancelAtPeriodEnd) return { state: "ends", date: until as string };
  return { state: "renews", date: until as string };
}
