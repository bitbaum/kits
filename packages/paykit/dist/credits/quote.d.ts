/**
 * What a top-up costs: the credit, the purchase fee and the total, before
 * anything is paid. The fee is the app's (a percent with a minimum, per way
 * of paying); nothing here names a number.
 */
import type { Money } from "../checkout/types.js";
export type FeeRule = {
    /** Percent of the purchase, e.g. 5.5. Read to a hundredth of a percent (a basis point); never used as a float on money. */
    percent?: number;
    /** A flat part, in the smallest unit. */
    fixed?: number;
    /** At least this, in the smallest unit. */
    min?: number;
    /** At most this, in the smallest unit. */
    max?: number;
    /** How a part of the smallest unit is rounded. Default `up`. */
    rounding?: "up" | "nearest" | "down";
};
export type TopUpQuote = {
    rail: string;
    /** Credit added to the balance. */
    credit: Money;
    /** The purchase fee: not credit, and never refunded. */
    fee: Money;
    /** What the person pays: credit + fee. */
    total: Money;
};
export type TopUpQuoteResult = ({
    ok: true;
} & TopUpQuote) | {
    ok: false;
    reason: "below_minimum" | "above_maximum";
    limit: Money;
} | {
    ok: false;
    reason: "unknown_rail";
    rail: string;
} | {
    ok: false;
    reason: "fee_exceeds_amount";
};
/** The fee on `base` under `rule`. Integer arithmetic throughout. */
export declare function feeFor(base: number, rule: FeeRule | null | undefined): number;
/**
 * What topping up `amount` costs through `rail`.
 *
 * `fees[rail]` wins over `fee`; a `fees` map without the rail and without a
 * `fee` refuses the rail. With `mode: "added"` (the default) the person gets
 * `amount` of credit and pays the fee on top; with `"included"` they pay
 * `amount` and the fee comes out of the credit.
 */
export declare function topUpQuote(input: {
    amount: number;
    currency: string;
    rail: string;
    fee?: FeeRule | null;
    fees?: Readonly<Record<string, FeeRule | null>>;
    mode?: "added" | "included";
    /** Smallest and largest top-up, in credit, in the smallest unit. */
    minimum?: number;
    maximum?: number;
}): TopUpQuoteResult;
/** How many of the smallest unit make one of the currency (2 for CHF, 0 for JPY and SAT). */
export declare function minorDigits(currency: string): number;
/**
 * An amount a person typed («12», «12.5», «12,50») in the smallest unit, or
 * null when it is not one. Read as text, never through a float.
 */
export declare function parseAmount(text: string, currency: string): number | null;
