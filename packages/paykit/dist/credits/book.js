import { activityOf, assertAmount, checkCharge, expiryDue, isMinorUnits, lotsOf, openHolds, refundEligibility, summarize, } from "./ledger.js";
/** A ledger in memory, for tests and for trying things out. Serialises per account. */
export function memoryLedger() {
    const rows = [];
    const queues = new Map();
    return {
        async list(account) {
            return rows.filter((r) => r.account === account).map((r) => r.entry);
        },
        async find(key) {
            return rows.find((r) => r.entry.idempotencyKey === key) ?? null;
        },
        transact(account, decide) {
            const run = (queues.get(account) ?? Promise.resolve()).then(() => {
                const { append, result } = decide(rows.filter((r) => r.account === account).map((r) => r.entry));
                for (const entry of append) {
                    if (rows.some((r) => r.entry.idempotencyKey === entry.idempotencyKey))
                        throw new Error(`Duplicate idempotency key ${entry.idempotencyKey}.`);
                }
                for (const entry of append)
                    rows.push({ account, entry: Object.freeze({ ...entry }) });
                return result;
            });
            queues.set(account, run.catch(() => undefined));
            return run;
        },
        dump() {
            return rows.slice();
        },
    };
}
export function creditBook(config) {
    const { ledger } = config;
    const currency = config.currency.toUpperCase();
    const floor = config.floor ?? 0;
    const now = config.now ?? (() => new Date());
    if (!isMinorUnits(floor))
        throw new RangeError("A floor is a whole number of the currency's smallest unit.");
    const entry = (over) => ({
        currency,
        at: now().toISOString(),
        key: null,
        ref: null,
        rail: null,
        fee: null,
        refundable: null,
        expiresAt: null,
        meta: {},
        ...over,
    });
    const existing = (entries, key) => entries.find((e) => e.idempotencyKey === key);
    const checkCurrency = (money) => {
        if (money.currency.toUpperCase() !== currency)
            throw new RangeError(`This book counts ${currency}, not ${money.currency}.`);
    };
    const limitFor = async (key, account) => (key && config.keyLimit ? ((await config.keyLimit(key, account)) ?? null) : null);
    return {
        currency,
        async summary(account) {
            return { ...summarize(await ledger.list(account), now()), currency };
        },
        async lots(account) {
            return lotsOf(await ledger.list(account));
        },
        async activity(account, filter) {
            return activityOf(await ledger.list(account), filter);
        },
        /** Take `cost` for a use whose price is known now. Refused (402) below the floor or over the key's limit. */
        async charge(input) {
            assertAmount(input.cost, "A cost");
            const limit = await limitFor(input.key, input.account);
            return ledger.transact(input.account, (entries) => {
                const at = now();
                const done = existing(entries, input.idempotencyKey);
                if (done)
                    return { append: [], result: { ok: true, entry: done, duplicate: true, ...summarize(entries, at) } };
                const refusal = checkCharge(entries, { cost: input.cost, key: input.key, limit, floor, now: at });
                if (refusal)
                    return { append: [], result: refusal };
                const charged = entry({ idempotencyKey: input.idempotencyKey, kind: "charge", amount: input.cost, key: input.key ?? null, meta: input.meta ?? {} });
                return { append: [charged], result: { ok: true, entry: charged, duplicate: false, ...summarize([...entries, charged], at) } };
            });
        },
        /**
         * Reserve `estimate` for a use whose cost is known only after it
         * (a streamed answer). Refused like a charge. Settle it with the actual
         * cost, or release it; one never settled stops reserving at `expiresAt`.
         */
        async hold(input) {
            assertAmount(input.estimate, "An estimate");
            const limit = await limitFor(input.key, input.account);
            return ledger.transact(input.account, (entries) => {
                const at = now();
                const done = existing(entries, input.idempotencyKey);
                if (done)
                    return { append: [], result: { ok: true, hold: done, duplicate: true, ...summarize(entries, at) } };
                const refusal = checkCharge(entries, { cost: input.estimate, key: input.key, limit, floor, now: at });
                if (refusal)
                    return { append: [], result: refusal };
                const hold = entry({
                    idempotencyKey: input.idempotencyKey,
                    kind: "hold",
                    amount: input.estimate,
                    key: input.key ?? null,
                    expiresAt: input.expiresAt ?? new Date(at.getTime() + (config.holdMinutes ?? 60) * 60_000).toISOString(),
                    meta: input.meta ?? {},
                });
                return { append: [hold], result: { ok: true, hold, duplicate: false, ...summarize([...entries, hold], at) } };
            });
        },
        /**
         * Take the actual cost of a held use and release the rest. The use has
         * happened, so the actual cost is taken even when it is more than the
         * estimate and the balance goes below the floor: the next use is refused.
         */
        async settle(input) {
            assertAmount(input.actual, "A cost");
            const key = input.idempotencyKey ?? `${input.hold}:settle`;
            return ledger.transact(input.account, (entries) => {
                const at = now();
                const hold = entries.find((e) => e.kind === "hold" && e.idempotencyKey === input.hold);
                if (!hold)
                    return { append: [], result: { ok: false, reason: "unknown_hold" } };
                const closing = entries.find((e) => (e.kind === "charge" || e.kind === "release") && e.ref === hold.idempotencyKey);
                if (closing?.kind === "release")
                    return { append: [], result: { ok: false, reason: "hold_released" } };
                if (closing)
                    return { append: [], result: { ok: true, entry: closing, released: Math.max(0, hold.amount - closing.amount), duplicate: true, ...summarize(entries, at) } };
                const charged = entry({ idempotencyKey: key, kind: "charge", amount: input.actual, key: hold.key, ref: hold.idempotencyKey, meta: { ...hold.meta, ...(input.meta ?? {}) } });
                return { append: [charged], result: { ok: true, entry: charged, released: Math.max(0, hold.amount - input.actual), duplicate: false, ...summarize([...entries, charged], at) } };
            });
        },
        /** Close a hold without charging (the use did not happen). */
        async release(input) {
            return ledger.transact(input.account, (entries) => {
                const hold = entries.find((e) => e.kind === "hold" && e.idempotencyKey === input.hold);
                if (!hold)
                    return { append: [], result: { ok: false, duplicate: false } };
                if (entries.some((e) => (e.kind === "charge" || e.kind === "release") && e.ref === hold.idempotencyKey))
                    return { append: [], result: { ok: true, duplicate: true } };
                return { append: [entry({ idempotencyKey: `${hold.idempotencyKey}:release`, kind: "release", amount: hold.amount, key: hold.key, ref: hold.idempotencyKey })], result: { ok: true, duplicate: false } };
            });
        },
        /** Add bought credit. Called from `applyCreditEvent`; the key is the payment's own id, so a repeat adds nothing. */
        async topUp(input) {
            checkCurrency(input.credit);
            assertAmount(input.credit.amount, "Credit", false);
            assertAmount(input.fee, "A fee");
            return ledger.transact(input.account, (entries) => {
                const done = existing(entries, input.idempotencyKey);
                if (done)
                    return { append: [], result: { entry: done, duplicate: true } };
                const added = entry({
                    idempotencyKey: input.idempotencyKey,
                    kind: "top_up",
                    amount: input.credit.amount,
                    rail: input.rail,
                    fee: input.fee,
                    refundable: input.refundable,
                    meta: input.meta ?? {},
                    ...(input.at ? { at: input.at } : {}),
                });
                return { append: [added], result: { entry: added, duplicate: false } };
            });
        },
        /** A correction or a grant: positive adds a lot (never refundable), negative takes credit away. */
        async adjust(input) {
            if (!isMinorUnits(input.amount) || input.amount === 0)
                throw new RangeError("An adjustment is a whole, non-zero number of the smallest unit.");
            return ledger.transact(input.account, (entries) => {
                const done = existing(entries, input.idempotencyKey);
                if (done)
                    return { append: [], result: { entry: done, duplicate: true } };
                const adjusted = entry({ idempotencyKey: input.idempotencyKey, kind: "adjust", amount: input.amount, meta: input.meta ?? {} });
                return { append: [adjusted], result: { entry: adjusted, duplicate: false } };
            });
        },
        /** Whether a top-up's unused credit can be refunded now, under the book's refund policy. */
        async refundable(account, topUp) {
            if (!config.refunds)
                return { ok: false, reason: "not_refundable" };
            return refundEligibility(await ledger.list(account), topUp, config.refunds, now());
        },
        /**
         * Record money given back for a top-up, from the provider's report of the
         * total refunded so far (Stripe's `amount_refunded`), so a repeated or
         * late report removes nothing twice. Credit removed is the refunded total
         * up to the lot's credit; a refund of more (the fee too) removes the
         * whole lot and no more.
         */
        async recordRefund(input) {
            checkCurrency(input.refundedTotal);
            return ledger.transact(input.account, (entries) => {
                const lot = entries.find((e) => e.kind === "top_up" && e.idempotencyKey === input.topUp);
                if (!lot)
                    return { append: [], result: { entry: null, duplicate: false } };
                const already = entries.filter((e) => e.kind === "refund" && e.ref === lot.idempotencyKey).reduce((sum, e) => sum + e.amount, 0);
                const due = Math.min(input.refundedTotal.amount, lot.amount) - already;
                if (due <= 0)
                    return { append: [], result: { entry: null, duplicate: true } };
                const key = `${lot.idempotencyKey}:refund:${already + due}`;
                const refunded = entry({ idempotencyKey: key, kind: "refund", amount: due, ref: lot.idempotencyKey, rail: lot.rail, meta: input.meta ?? {} });
                return { append: [refunded], result: { entry: refunded, duplicate: false } };
            });
        },
        /** Expire what is left of every lot older than the book's expiry. Safe to run on a timer. */
        async expire(account) {
            const policy = config.expiry;
            if (!policy)
                return [];
            return ledger.transact(account, (entries) => {
                const at = now();
                const append = expiryDue(entries, policy, at)
                    .filter((due) => !existing(entries, `${due.ref}:expire`))
                    .map((due) => entry({ idempotencyKey: `${due.ref}:expire`, kind: "expire", amount: due.amount, ref: due.ref }));
                return { append, result: append };
            });
        },
        /** Holds that still reserve credit. */
        async holds(account) {
            return openHolds(await ledger.list(account), now());
        },
    };
}
