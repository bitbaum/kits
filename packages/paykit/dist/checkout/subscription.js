const later = (a, b) => {
    if (!a)
        return b;
    if (!b)
        return a;
    return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
};
/** Is `event` older than what the record already reflects. */
const stale = (record, at) => !!record?.updatedAt && !!at && new Date(at).getTime() < new Date(record.updatedAt).getTime();
const FAILING = new Set(["past_due", "unpaid"]);
/** A record from what the provider says now, e.g. after reading the subscription at checkout. */
export function recordFromSnapshot(snapshot, at = null) {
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
export function applySubscriptionEvent(record, event) {
    switch (event.type) {
        case "checkout_completed": {
            if (!event.subscriptionId)
                return record;
            if (record && record.subscriptionId === event.subscriptionId)
                return { ...record, customerId: record.customerId ?? event.customerId };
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
            if (!record || record.subscriptionId !== event.subscriptionId)
                return record;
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
            if (!record || record.subscriptionId !== event.subscriptionId)
                return record;
            if (stale(record, event.createdAt))
                return record;
            return { ...record, paymentFailed: true, updatedAt: later(record.updatedAt, event.createdAt) };
        }
        case "subscription_updated":
        case "subscription_ended": {
            const s = event.subscription;
            if (record && record.subscriptionId !== s.id)
                return record;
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
            if (record && (record.status === "canceled" || stale(record, event.createdAt)))
                return { ...record, periodEnd: later(record.periodEnd, vouched) };
            const status = event.type === "subscription_ended" ? "canceled" : s.status;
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
export function subscriptionAccessUntil(record) {
    if (!record || record.status === "incomplete" || record.status === "incomplete_expired")
        return null;
    return record.periodEnd;
}
export function subscriptionStanding(record, now = new Date()) {
    const until = subscriptionAccessUntil(record);
    if (!record || (!until && !record.paymentFailed))
        return { state: "none" };
    const ahead = !!until && new Date(until).getTime() > now.getTime();
    if (record.paymentFailed && record.status !== "canceled")
        return { state: "payment_failed", date: ahead ? until : null };
    if (!ahead)
        return { state: "ended", date: until };
    if (record.status === "canceled" || record.cancelAtPeriodEnd)
        return { state: "ends", date: until };
    return { state: "renews", date: until };
}
