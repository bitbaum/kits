/**
 * Automatic top-up: when the balance falls below the person's threshold, buy
 * their chosen amount with the payment method they saved. Pure: the app keeps
 * the state (`AutoTopUpState`) and decides when to ask (after a charge, on a
 * timer). The threshold and the amount are the person's; the timings below
 * are defaults the app may change, not prices.
 */
export type AutoTopUpAttempt = {
    at: string;
    /** `pending`: asked, the payment's outcome not known yet. */
    outcome: "pending" | "succeeded" | "failed";
};
export type AutoTopUpState = {
    lastAttempt: AutoTopUpAttempt | null;
    /** Failures in a row. A success resets it. */
    failures: number;
};
export type AutoTopUpBackoff = {
    /** Wait after the first failure. Default 60 minutes. */
    firstMinutes?: number;
    /** Each further failure multiplies the wait. Default 2. */
    factor?: number;
    /** The wait never exceeds this. Default 24 hours. */
    maxMinutes?: number;
};
export type AutoTopUpDecision = {
    due: true;
    amount: number;
} | {
    due: false;
    reason: "disabled" | "above_threshold" | "no_amount";
}
/** An attempt is under way, or succeeded so recently that its credit may not be booked yet. */
 | {
    due: false;
    reason: "in_flight";
    until: string;
} | {
    due: false;
    reason: "backing_off";
    retryAt: string;
}
/** Too many failures in a row: the person has to fix their payment method; the app then resets `failures`. */
 | {
    due: false;
    reason: "gave_up";
    failures: number;
};
export declare const AUTO_TOP_UP_DEFAULTS: {
    readonly firstMinutes: 60;
    readonly factor: 2;
    readonly maxMinutes: number;
    readonly maxFailures: 3;
    readonly settleMinutes: 15;
};
/** The wait after `failures` failures in a row. */
export declare function autoTopUpBackoffMinutes(failures: number, backoff?: AutoTopUpBackoff): number;
export declare function autoTopUpDue(input: {
    enabled?: boolean;
    /** The available balance, smallest unit. */
    balance: number;
    /** Top up when the balance is below this. */
    threshold: number;
    /** How much to buy. */
    amount: number;
    lastAttempt: AutoTopUpAttempt | null;
    failures: number;
    now?: Date;
    backoff?: AutoTopUpBackoff;
    /** Stop after this many failures in a row. Default 3. */
    maxFailures?: number;
    /** After an attempt (pending or succeeded), wait this long for its credit before trying again. Default 15 minutes. */
    settleMinutes?: number;
}): AutoTopUpDecision;
/** The state after an attempt's outcome is known (or after asking, with `pending`). */
export declare function recordAutoTopUp(state: AutoTopUpState, outcome: AutoTopUpAttempt["outcome"], at?: Date): AutoTopUpState;
