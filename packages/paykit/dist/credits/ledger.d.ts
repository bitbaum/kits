/**
 * Prepaid credit: what a person bought, what they used, what is left.
 *
 * WHY IT IS HERE. A product whose cost follows use (a model call, a minute of
 * audio) can sell a balance instead of, or beside, a subscription: the person
 * pays in advance, each use is taken off, and the balance is topped up by hand
 * or automatically when it runs low. This is how OpenRouter charges
 * (https://openrouter.ai/docs/faq, "Pricing and fees";
 * https://openrouter.ai/docs/api-reference/limits). Every product that does
 * it needs the same ledger, the same "may this call go ahead" and the same
 * refund and expiry rules, so they are here once. Prices, fees, floors,
 * thresholds and windows are the app's: nothing here names an amount.
 *
 * MONEY IS AN INTEGER in the smallest unit of the account's credit currency
 * (`1000` is CHF 10.00), as everywhere in paykit. Nothing is ever a float.
 *
 * THE LEDGER IS APPEND-ONLY. A balance is never stored; it is the sum of the
 * entries. Every entry carries an idempotency key, unique across the ledger,
 * so a webhook delivered twice or a retried request appends nothing new.
 *
 * Kinds, and what each does to the balance:
 *
 * - `top_up`  + credit bought (the fee is recorded on it and is not credit)
 * - `adjust`  ± a correction or a grant by the app (signed)
 * - `charge`  − what a use cost
 * - `refund`  − credit given back as money (`ref` names the top-up)
 * - `expire`  − credit that ran out of time (`ref` names the top-up)
 * - `hold`    0 reserves an estimate; the available balance excludes it
 * - `release` 0 closes a hold without charging (`ref` names the hold)
 *
 * A `charge` whose `ref` names a hold settles it: the hold is closed and the
 * actual cost is taken.
 *
 * LOTS. Each top-up (and each positive adjustment) is a lot. Use is taken from
 * the oldest lot first (FIFO), so expiry and refund eligibility are about what
 * is really left of that purchase. Use beyond every lot is a debt, paid first
 * out of the next lot. At every point: balance = Σ lot remaining − debt.
 */
import type { Money } from "../checkout/types.js";
export type CreditKind = "top_up" | "charge" | "refund" | "expire" | "adjust" | "hold" | "release";
export declare const CREDIT_KINDS: readonly CreditKind[];
export type CreditMeta = Readonly<Record<string, string | number | boolean | null>>;
export type CreditEntry = {
    /** Unique across the ledger. The same key never appends twice. */
    idempotencyKey: string;
    kind: CreditKind;
    /** Smallest unit. Positive for every kind but `adjust`, which is signed. */
    amount: number;
    /** The account's credit currency, upper case. */
    currency: string;
    /** ISO time it happened. */
    at: string;
    /** The spending key (an API key, a device, a member) it was used through, when there is one. */
    key: string | null;
    /** The entry this one is about: the top-up a refund or expiry draws on, the hold a charge or release closes. */
    ref: string | null;
    /** `top_up`: how it was paid (`card`, `bitcoin`, …, the app's words). */
    rail: string | null;
    /** `top_up`: the purchase fee paid on top of the credit. Kept on a refund. */
    fee: number | null;
    /** `top_up`: whether this purchase can ever be refunded (Bitcoin never is). */
    refundable: boolean | null;
    /** `hold`: after this the hold no longer reserves anything (a call that never settled). */
    expiresAt: string | null;
    /** The app's own facts: the model, the feature, the request id. Filterable in activity. */
    meta: CreditMeta;
};
/** What an entry does to the balance. */
export declare function effectOf(entry: Pick<CreditEntry, "kind" | "amount">): number;
export declare function isMinorUnits(value: unknown): value is number;
export declare function assertAmount(value: unknown, what: string, allowZero?: boolean): asserts value is number;
/** Holds that still reserve credit: not closed by a charge or release, and not past their expiry. */
export declare function openHolds(entries: readonly CreditEntry[], now?: Date): CreditEntry[];
/** The settled balance: everything bought and granted, minus everything used, refunded and expired. */
export declare function balanceOf(entries: readonly CreditEntry[]): number;
export type CreditSummary = {
    currency: string | null;
    /** Settled balance. Negative when use outran the credit. */
    balance: number;
    /** Reserved by open holds. */
    held: number;
    /** What a new use may draw on: balance − held. */
    available: number;
};
export declare function summarize(entries: readonly CreditEntry[], now?: Date): CreditSummary;
export type CreditLot = {
    /** The top-up's (or adjustment's) idempotency key. */
    ref: string;
    kind: "top_up" | "adjust";
    at: string;
    amount: number;
    remaining: number;
    rail: string | null;
    fee: number;
    refundable: boolean;
    refunded: number;
    expired: number;
};
/** Every lot with what is left of it, FIFO, and the debt beyond them. */
export declare function lotsOf(entries: readonly CreditEntry[]): {
    lots: CreditLot[];
    debt: number;
};
/** How often a key's spending limit starts again. Boundaries are UTC midnight; a week starts on Monday. */
export type LimitReset = "daily" | "weekly" | "monthly" | null;
export type KeyLimit = {
    /** At most this much may be spent through the key per window. */
    limit: number;
    /** Null: the limit never resets. */
    reset: LimitReset;
};
/** The window a key's spending is counted in, at `now`. */
export declare function limitWindow(reset: LimitReset, now?: Date): {
    start: Date;
    resetsAt: Date | null;
};
/** What has been spent through `key` in the current window, open holds included. */
export declare function keySpend(entries: readonly CreditEntry[], key: string, reset: LimitReset, now?: Date): number;
/**
 * Why a use is refused. `status` is the HTTP status to answer with: 402
 * Payment Required, as OpenRouter answers a negative balance or an exhausted
 * key limit.
 */
export type CreditRefusal = {
    ok: false;
    reason: "insufficient_credit";
    status: 402;
    cost: number;
    available: number;
    floor: number;
} | {
    ok: false;
    reason: "key_limit";
    status: 402;
    cost: number;
    key: string;
    limit: number;
    spent: number;
    resetsAt: string | null;
};
/**
 * Whether a use costing `cost` may go ahead. Pure.
 *
 * Refused when the available balance after it would be below `floor`, and so
 * also at no cost while the balance is already below the floor (a negative
 * balance refuses even free uses, as OpenRouter's does), or when it would
 * take the key over its limit in the current window.
 */
export declare function checkCharge(entries: readonly CreditEntry[], input: {
    cost: number;
    key?: string | null;
    limit?: KeyLimit | null;
    floor?: number;
    now?: Date;
}): CreditRefusal | null;
/** When a purchase may be given back as money. */
export type RefundPolicy = {
    /** Hours after the purchase during which unused credit can be refunded. */
    windowHours: number;
    /** Rails that are never refunded (`bitcoin`, `lightning`). A top-up recorded as not refundable never is either. */
    neverRefund?: readonly string[];
};
export type RefundEligibility = {
    ok: true;
    ref: string;
    amount: Money;
    feeKept: Money;
    rail: string | null;
} | {
    ok: false;
    reason: "unknown_top_up" | "not_refundable" | "window_passed" | "nothing_left";
};
/**
 * Whether the unused credit of one top-up can be refunded now, and how much.
 * Only what is left of that lot, never the fee.
 */
export declare function refundEligibility(entries: readonly CreditEntry[], ref: string, policy: RefundPolicy, now?: Date): RefundEligibility;
/** When credit runs out of time: lots older than this many days expire with what is left of them. */
export type ExpiryPolicy = {
    afterDays: number;
};
/** Lots whose time is up and that still have credit left. Pure. */
export declare function expiryDue(entries: readonly CreditEntry[], policy: ExpiryPolicy, now?: Date): {
    ref: string;
    amount: number;
}[];
export type ActivityFilter = {
    key?: string | null;
    /** Default: every kind but `hold` and `release`, which are bookkeeping. */
    kinds?: readonly CreditKind[];
    since?: string;
    until?: string;
    /** Entries whose `meta` has each of these values, e.g. `{ model: "…" }`. */
    meta?: CreditMeta;
    limit?: number;
};
/** The entries a person reads, newest first. */
export declare function activityOf(entries: readonly CreditEntry[], filter?: ActivityFilter): CreditEntry[];
