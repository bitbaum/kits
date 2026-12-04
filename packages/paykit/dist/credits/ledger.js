export const CREDIT_KINDS = ["top_up", "charge", "refund", "expire", "adjust", "hold", "release"];
/** What an entry does to the balance. */
export function effectOf(entry) {
    switch (entry.kind) {
        case "top_up":
        case "adjust":
            return entry.amount;
        case "charge":
        case "refund":
        case "expire":
            return -entry.amount;
        default:
            return 0;
    }
}
export function isMinorUnits(value) {
    return typeof value === "number" && Number.isSafeInteger(value);
}
export function assertAmount(value, what, allowZero = true) {
    if (!isMinorUnits(value) || value < 0 || (!allowZero && value === 0)) {
        throw new RangeError(`${what} is a whole, ${allowZero ? "non-negative" : "positive"} number of the currency's smallest unit.`);
    }
}
const ms = (iso) => new Date(iso).getTime();
/** Holds that still reserve credit: not closed by a charge or release, and not past their expiry. */
export function openHolds(entries, now = new Date()) {
    const closed = new Set();
    for (const e of entries)
        if ((e.kind === "charge" || e.kind === "release") && e.ref)
            closed.add(e.ref);
    return entries.filter((e) => e.kind === "hold" && !closed.has(e.idempotencyKey) && (!e.expiresAt || ms(e.expiresAt) > now.getTime()));
}
/** The settled balance: everything bought and granted, minus everything used, refunded and expired. */
export function balanceOf(entries) {
    let total = 0;
    for (const e of entries)
        total += effectOf(e);
    return total;
}
export function summarize(entries, now = new Date()) {
    const balance = balanceOf(entries);
    const held = openHolds(entries, now).reduce((sum, h) => sum + h.amount, 0);
    return { currency: entries[0]?.currency ?? null, balance, held, available: balance - held };
}
/** Every lot with what is left of it, FIFO, and the debt beyond them. */
export function lotsOf(entries) {
    const lots = [];
    const byRef = new Map();
    let debt = 0;
    const consume = (amount, first) => {
        let left = amount;
        if (first) {
            const take = Math.min(left, first.remaining);
            first.remaining -= take;
            left -= take;
        }
        for (const lot of lots) {
            if (left === 0)
                break;
            const take = Math.min(left, lot.remaining);
            lot.remaining -= take;
            left -= take;
        }
        debt += left;
    };
    for (const e of entries) {
        const effect = effectOf(e);
        if ((e.kind === "top_up" || e.kind === "adjust") && effect > 0) {
            const lot = {
                ref: e.idempotencyKey,
                kind: e.kind,
                at: e.at,
                amount: e.amount,
                remaining: e.amount,
                rail: e.rail,
                fee: e.fee ?? 0,
                refundable: e.kind === "top_up" && e.refundable === true,
                refunded: 0,
                expired: 0,
            };
            const pay = Math.min(debt, lot.remaining);
            lot.remaining -= pay;
            debt -= pay;
            lots.push(lot);
            byRef.set(lot.ref, lot);
        }
        else if (effect < 0) {
            const lot = e.ref ? byRef.get(e.ref) : undefined;
            if (lot && e.kind === "refund")
                lot.refunded += e.amount;
            if (lot && e.kind === "expire")
                lot.expired += e.amount;
            consume(-effect, e.kind === "refund" || e.kind === "expire" ? lot : undefined);
        }
    }
    return { lots, debt };
}
/** The window a key's spending is counted in, at `now`. */
export function limitWindow(reset, now = new Date()) {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const d = now.getUTCDate();
    switch (reset) {
        case "daily":
            return { start: new Date(Date.UTC(y, m, d)), resetsAt: new Date(Date.UTC(y, m, d + 1)) };
        case "weekly": {
            const sinceMonday = (now.getUTCDay() + 6) % 7;
            return { start: new Date(Date.UTC(y, m, d - sinceMonday)), resetsAt: new Date(Date.UTC(y, m, d - sinceMonday + 7)) };
        }
        case "monthly":
            return { start: new Date(Date.UTC(y, m, 1)), resetsAt: new Date(Date.UTC(y, m + 1, 1)) };
        default:
            return { start: new Date(0), resetsAt: null };
    }
}
/** What has been spent through `key` in the current window, open holds included. */
export function keySpend(entries, key, reset, now = new Date()) {
    const { start } = limitWindow(reset, now);
    let spent = 0;
    for (const e of entries)
        if (e.kind === "charge" && e.key === key && ms(e.at) >= start.getTime())
            spent += e.amount;
    for (const h of openHolds(entries, now))
        if (h.key === key)
            spent += h.amount;
    return spent;
}
/**
 * Whether a use costing `cost` may go ahead. Pure.
 *
 * Refused when the available balance after it would be below `floor`, and so
 * also at no cost while the balance is already below the floor (a negative
 * balance refuses even free uses, as OpenRouter's does), or when it would
 * take the key over its limit in the current window.
 */
export function checkCharge(entries, input) {
    const now = input.now ?? new Date();
    const floor = input.floor ?? 0;
    assertAmount(input.cost, "A cost");
    if (!isMinorUnits(floor))
        throw new RangeError("A floor is a whole number of the currency's smallest unit.");
    const { available } = summarize(entries, now);
    if (available - input.cost < floor)
        return { ok: false, reason: "insufficient_credit", status: 402, cost: input.cost, available, floor };
    if (input.key && input.limit) {
        assertAmount(input.limit.limit, "A key limit");
        const spent = keySpend(entries, input.key, input.limit.reset, now);
        if (spent + input.cost > input.limit.limit) {
            return {
                ok: false,
                reason: "key_limit",
                status: 402,
                cost: input.cost,
                key: input.key,
                limit: input.limit.limit,
                spent,
                resetsAt: limitWindow(input.limit.reset, now).resetsAt?.toISOString() ?? null,
            };
        }
    }
    return null;
}
/**
 * Whether the unused credit of one top-up can be refunded now, and how much.
 * Only what is left of that lot, never the fee.
 */
export function refundEligibility(entries, ref, policy, now = new Date()) {
    const entry = entries.find((e) => e.idempotencyKey === ref && e.kind === "top_up");
    const lot = lotsOf(entries).lots.find((l) => l.ref === ref);
    if (!entry || !lot)
        return { ok: false, reason: "unknown_top_up" };
    if (!lot.refundable || (lot.rail && policy.neverRefund?.includes(lot.rail)))
        return { ok: false, reason: "not_refundable" };
    if (now.getTime() - ms(entry.at) > policy.windowHours * 3_600_000)
        return { ok: false, reason: "window_passed" };
    if (lot.remaining <= 0)
        return { ok: false, reason: "nothing_left" };
    return { ok: true, ref, amount: { amount: lot.remaining, currency: entry.currency }, feeKept: { amount: lot.fee, currency: entry.currency }, rail: lot.rail };
}
/** Lots whose time is up and that still have credit left. Pure. */
export function expiryDue(entries, policy, now = new Date()) {
    const ageMs = policy.afterDays * 86_400_000;
    return lotsOf(entries)
        .lots.filter((lot) => lot.remaining > 0 && ms(lot.at) + ageMs <= now.getTime())
        .map((lot) => ({ ref: lot.ref, amount: lot.remaining }));
}
/** The entries a person reads, newest first. */
export function activityOf(entries, filter = {}) {
    const kinds = new Set(filter.kinds ?? CREDIT_KINDS.filter((k) => k !== "hold" && k !== "release"));
    const out = entries.filter((e) => kinds.has(e.kind) &&
        (filter.key === undefined || e.key === filter.key) &&
        (!filter.since || ms(e.at) >= ms(filter.since)) &&
        (!filter.until || ms(e.at) < ms(filter.until)) &&
        (!filter.meta || Object.entries(filter.meta).every(([k, v]) => e.meta[k] === v)));
    out.reverse();
    return filter.limit !== undefined ? out.slice(0, filter.limit) : out;
}
