import { assertAmount, isMinorUnits } from "./ledger.js";
function divide(numerator, denominator, rounding) {
    const whole = Math.floor(numerator / denominator);
    const rest = numerator - whole * denominator;
    if (rest === 0)
        return whole;
    if (rounding === "down")
        return whole;
    if (rounding === "nearest")
        return rest * 2 >= denominator ? whole + 1 : whole;
    return whole + 1;
}
/** The fee on `base` under `rule`. Integer arithmetic throughout. */
export function feeFor(base, rule) {
    assertAmount(base, "An amount");
    if (!rule)
        return 0;
    const basisPoints = Math.round((rule.percent ?? 0) * 100);
    if (!Number.isFinite(basisPoints) || basisPoints < 0)
        throw new RangeError("A fee percent is a non-negative number.");
    for (const part of [rule.fixed, rule.min, rule.max])
        if (part !== undefined)
            assertAmount(part, "A fee part");
    let fee = divide(base * basisPoints, 10_000, rule.rounding) + (rule.fixed ?? 0);
    if (rule.min !== undefined)
        fee = Math.max(fee, rule.min);
    if (rule.max !== undefined)
        fee = Math.min(fee, rule.max);
    return fee;
}
/**
 * What topping up `amount` costs through `rail`.
 *
 * `fees[rail]` wins over `fee`; a `fees` map without the rail and without a
 * `fee` refuses the rail. With `mode: "added"` (the default) the person gets
 * `amount` of credit and pays the fee on top; with `"included"` they pay
 * `amount` and the fee comes out of the credit.
 */
export function topUpQuote(input) {
    assertAmount(input.amount, "A top-up", false);
    if (!/^[A-Za-z]{3,4}$/.test(input.currency))
        throw new RangeError("A currency is a three-letter code (or SAT).");
    const currency = input.currency.toUpperCase();
    const money = (amount) => ({ amount, currency });
    let rule;
    if (input.fees && Object.prototype.hasOwnProperty.call(input.fees, input.rail))
        rule = input.fees[input.rail];
    else if (input.fee !== undefined)
        rule = input.fee;
    else if (input.fees)
        return { ok: false, reason: "unknown_rail", rail: input.rail };
    const fee = feeFor(input.amount, rule);
    const credit = input.mode === "included" ? input.amount - fee : input.amount;
    if (credit <= 0)
        return { ok: false, reason: "fee_exceeds_amount" };
    if (input.minimum !== undefined && isMinorUnits(input.minimum) && credit < input.minimum)
        return { ok: false, reason: "below_minimum", limit: money(input.minimum) };
    if (input.maximum !== undefined && isMinorUnits(input.maximum) && credit > input.maximum)
        return { ok: false, reason: "above_maximum", limit: money(input.maximum) };
    return { ok: true, rail: input.rail, credit: money(credit), fee: money(fee), total: money(credit + fee) };
}
/** How many of the smallest unit make one of the currency (2 for CHF, 0 for JPY and SAT). */
export function minorDigits(currency) {
    const code = currency.toUpperCase();
    if (code === "SAT" || code === "SATS")
        return 0;
    try {
        return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
    }
    catch {
        return 2;
    }
}
/**
 * An amount a person typed («12», «12.5», «12,50») in the smallest unit, or
 * null when it is not one. Read as text, never through a float.
 */
export function parseAmount(text, currency) {
    const digits = minorDigits(currency);
    const match = /^\s*(\d{1,12})(?:[.,](\d*))?\s*$/.exec(text.replace(/['’\s](?=\d{3}\b)/g, ""));
    if (!match)
        return null;
    const fraction = match[2] ?? "";
    if (fraction.length > digits)
        return null;
    const value = Number(match[1]) * 10 ** digits + Number(fraction.padEnd(digits, "0") || "0");
    return Number.isSafeInteger(value) ? value : null;
}
