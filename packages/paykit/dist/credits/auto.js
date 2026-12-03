/**
 * Automatic top-up: when the balance falls below the person's threshold, buy
 * their chosen amount with the payment method they saved. Pure: the app keeps
 * the state (`AutoTopUpState`) and decides when to ask (after a charge, on a
 * timer). The threshold and the amount are the person's; the timings below
 * are defaults the app may change, not prices.
 */
export const AUTO_TOP_UP_DEFAULTS = {
    firstMinutes: 60,
    factor: 2,
    maxMinutes: 24 * 60,
    maxFailures: 3,
    settleMinutes: 15,
};
/** The wait after `failures` failures in a row. */
export function autoTopUpBackoffMinutes(failures, backoff = {}) {
    if (failures <= 0)
        return 0;
    const first = backoff.firstMinutes ?? AUTO_TOP_UP_DEFAULTS.firstMinutes;
    const factor = backoff.factor ?? AUTO_TOP_UP_DEFAULTS.factor;
    const max = backoff.maxMinutes ?? AUTO_TOP_UP_DEFAULTS.maxMinutes;
    return Math.min(max, first * factor ** (failures - 1));
}
export function autoTopUpDue(input) {
    const now = input.now ?? new Date();
    if (input.enabled === false)
        return { due: false, reason: "disabled" };
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
        return { due: false, reason: "no_amount" };
    if (input.balance >= input.threshold)
        return { due: false, reason: "above_threshold" };
    const maxFailures = input.maxFailures ?? AUTO_TOP_UP_DEFAULTS.maxFailures;
    if (input.failures >= maxFailures)
        return { due: false, reason: "gave_up", failures: input.failures };
    const last = input.lastAttempt;
    if (last) {
        const at = new Date(last.at).getTime();
        if (last.outcome === "failed") {
            const retryAt = at + autoTopUpBackoffMinutes(Math.max(1, input.failures), input.backoff) * 60_000;
            if (now.getTime() < retryAt)
                return { due: false, reason: "backing_off", retryAt: new Date(retryAt).toISOString() };
        }
        else {
            const until = at + (input.settleMinutes ?? AUTO_TOP_UP_DEFAULTS.settleMinutes) * 60_000;
            if (now.getTime() < until)
                return { due: false, reason: "in_flight", until: new Date(until).toISOString() };
        }
    }
    return { due: true, amount: input.amount };
}
/** The state after an attempt's outcome is known (or after asking, with `pending`). */
export function recordAutoTopUp(state, outcome, at = new Date()) {
    return {
        lastAttempt: { at: at.toISOString(), outcome },
        failures: outcome === "succeeded" ? 0 : outcome === "failed" ? state.failures + 1 : state.failures,
    };
}
