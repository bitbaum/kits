/**
 * One HTTPS call to Stripe's REST API, shared by the one-time provider and
 * the subscription calls. Stripe takes form fields and answers JSON; an error
 * carries `error.message` (written for whoever holds the key) and, for many
 * errors, `error.code` (https://docs.stripe.com/error-codes).
 */
export declare class StripeError extends Error {
    readonly status: number;
    /** Stripe's machine-readable code (`resource_missing`, `resource_already_exists`, …) when it sent one. */
    readonly code: string | null;
    /** Stripe's whole `error` object when it sent one (a declined off-session payment names its `payment_intent` there). */
    readonly detail: Record<string, unknown> | null;
    constructor(message: string, status: number, code?: string | null, detail?: Record<string, unknown> | null);
}
export declare function isRecord(value: unknown): value is Record<string, unknown>;
export type StripeHttp = (path: string, init: {
    method: "GET" | "POST" | "DELETE";
    form?: URLSearchParams; /** Sent as `Idempotency-Key`: Stripe answers a retry with the first result. */
    idempotencyKey?: string;
}) => Promise<Record<string, unknown>>;
export declare function stripeHttp(config: {
    secretKey?: string;
    baseUrl?: string;
    fetch?: typeof fetch;
    timeoutMs?: number;
}): StripeHttp;
export declare const isoFromUnix: (seconds: unknown) => string | null;
