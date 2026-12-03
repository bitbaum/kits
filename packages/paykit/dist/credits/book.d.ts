/**
 * The ledger operations over the app's store: charge, hold and settle, top
 * up, refund, expire, adjust. Every decision is one of the pure functions in
 * `./ledger.ts`, taken inside the store's transaction, so two calls at once
 * cannot both spend the last franc.
 */
import type { Money } from "../checkout/types.js";
import { type ActivityFilter, type CreditEntry, type CreditMeta, type CreditRefusal, type CreditSummary, type ExpiryPolicy, type KeyLimit, type RefundEligibility, type RefundPolicy } from "./ledger.js";
/**
 * Where the app keeps the entries: one table, append-only.
 *
 * `transact` is the whole concurrency guarantee, so it must be one
 * transaction that serialises per account (a row lock on the account, or a
 * serializable transaction): read the account's entries oldest first, call
 * `decide`, append what it returns, return its result. `idempotencyKey` is
 * unique across the table; `decide` sees the entries and returns nothing for
 * a key that is already there, so a unique violation means a race the
 * transaction should have prevented.
 */
export interface CreditLedger {
    /** Every entry of the account, oldest first. */
    list(account: string): Promise<readonly CreditEntry[]>;
    /** The entry with this key, and its account, wherever it is. */
    find(idempotencyKey: string): Promise<{
        account: string;
        entry: CreditEntry;
    } | null>;
    transact<T>(account: string, decide: (entries: readonly CreditEntry[]) => {
        append: readonly CreditEntry[];
        result: T;
    }): Promise<T>;
}
/** A ledger in memory, for tests and for trying things out. Serialises per account. */
export declare function memoryLedger(): CreditLedger & {
    dump(): {
        account: string;
        entry: CreditEntry;
    }[];
};
export type CreditBookConfig = {
    ledger: CreditLedger;
    /** The credit currency, e.g. `CHF` (or `SAT`). Every entry is in it. */
    currency: string;
    /** The available balance may not go below this by a charge or hold. Default 0. */
    floor?: number;
    /** A spending key's limit, when it has one. */
    keyLimit?: (key: string, account: string) => KeyLimit | null | undefined | Promise<KeyLimit | null | undefined>;
    /** When unused credit can be refunded. Without it nothing is refundable. */
    refunds?: RefundPolicy;
    /** When credit runs out of time. Without it nothing expires. */
    expiry?: ExpiryPolicy;
    /** A hold with no expiry of its own stops reserving after this. Default 60 minutes. */
    holdMinutes?: number;
    now?: () => Date;
};
type Common = {
    account: string;
    idempotencyKey: string;
    meta?: CreditMeta;
};
export type ChargeResult = ({
    ok: true;
    entry: CreditEntry;
    duplicate: boolean;
} & CreditSummary) | CreditRefusal;
export type HoldResult = ({
    ok: true;
    hold: CreditEntry;
    duplicate: boolean;
} & CreditSummary) | CreditRefusal;
export type SettleResult = ({
    ok: true;
    entry: CreditEntry;
    released: number;
    duplicate: boolean;
} & CreditSummary) | {
    ok: false;
    reason: "unknown_hold" | "hold_released";
};
export declare function creditBook(config: CreditBookConfig): {
    currency: string;
    summary(account: string): Promise<CreditSummary & {
        currency: string;
    }>;
    lots(account: string): Promise<{
        lots: import("./ledger.js").CreditLot[];
        debt: number;
    }>;
    activity(account: string, filter?: ActivityFilter): Promise<CreditEntry[]>;
    /** Take `cost` for a use whose price is known now. Refused (402) below the floor or over the key's limit. */
    charge(input: Common & {
        cost: number;
        key?: string | null;
    }): Promise<ChargeResult>;
    /**
     * Reserve `estimate` for a use whose cost is known only after it
     * (a streamed answer). Refused like a charge. Settle it with the actual
     * cost, or release it; one never settled stops reserving at `expiresAt`.
     */
    hold(input: Common & {
        estimate: number;
        key?: string | null;
        expiresAt?: string;
    }): Promise<HoldResult>;
    /**
     * Take the actual cost of a held use and release the rest. The use has
     * happened, so the actual cost is taken even when it is more than the
     * estimate and the balance goes below the floor: the next use is refused.
     */
    settle(input: {
        account: string;
        hold: string;
        actual: number;
        idempotencyKey?: string;
        meta?: CreditMeta;
    }): Promise<SettleResult>;
    /** Close a hold without charging (the use did not happen). */
    release(input: {
        account: string;
        hold: string;
    }): Promise<{
        ok: boolean;
        duplicate: boolean;
    }>;
    /** Add bought credit. Called from `applyCreditEvent`; the key is the payment's own id, so a repeat adds nothing. */
    topUp(input: Common & {
        credit: Money;
        fee: number;
        rail: string;
        refundable: boolean;
        at?: string;
    }): Promise<{
        entry: CreditEntry;
        duplicate: boolean;
    }>;
    /** A correction or a grant: positive adds a lot (never refundable), negative takes credit away. */
    adjust(input: Common & {
        amount: number;
    }): Promise<{
        entry: CreditEntry;
        duplicate: boolean;
    }>;
    /** Whether a top-up's unused credit can be refunded now, under the book's refund policy. */
    refundable(account: string, topUp: string): Promise<RefundEligibility>;
    /**
     * Record money given back for a top-up, from the provider's report of the
     * total refunded so far (Stripe's `amount_refunded`), so a repeated or
     * late report removes nothing twice. Credit removed is the refunded total
     * up to the lot's credit; a refund of more (the fee too) removes the
     * whole lot and no more.
     */
    recordRefund(input: {
        account: string;
        topUp: string;
        refundedTotal: Money;
        meta?: CreditMeta;
    }): Promise<{
        entry: CreditEntry | null;
        duplicate: boolean;
    }>;
    /** Expire what is left of every lot older than the book's expiry. Safe to run on a timer. */
    expire(account: string): Promise<CreditEntry[]>;
    /** Holds that still reserve credit. */
    holds(account: string): Promise<CreditEntry[]>;
};
export type CreditBook = ReturnType<typeof creditBook>;
export {};
