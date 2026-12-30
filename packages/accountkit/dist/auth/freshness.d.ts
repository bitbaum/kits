/**
 * Server-side session freshness ("step-up auth" / sudo mode).
 *
 * Sensitive actions across the fleet — remote control while away, heteronym
 * handover, account deletion, payouts, key revocation — require a session that
 * was recently authenticated, not merely still unexpired (14 days).
 *
 * Matches AccountKit's `session.freshAge` (15 minutes by default).
 */
export declare const DEFAULT_FRESH_AUTH_MS: number;
export declare class FreshAuthRequiredError extends Error {
    readonly code: "FRESH_AUTH_REQUIRED";
    readonly ageMs: number | null;
    readonly maxAgeMs: number;
    constructor(ageMs: number | null, maxAgeMs: number);
}
export type SessionFreshnessInput = {
    createdAt?: Date | string | number | null;
} | {
    session?: {
        createdAt?: Date | string | number | null;
    } | null;
} | null | undefined;
/** Age of the session in milliseconds, or null when unknown/missing. */
export declare function sessionAgeMs(session: SessionFreshnessInput, now?: Date): number | null;
/** True when the session exists and was created within `maxAgeMs`. */
export declare function isFreshSession(session: SessionFreshnessInput, maxAgeMs?: number, now?: Date): boolean;
/** Asserts the session is fresh, otherwise throws `FreshAuthRequiredError`. */
export declare function requireFreshSession(session: SessionFreshnessInput, maxAgeMs?: number, now?: Date): void;
//# sourceMappingURL=freshness.d.ts.map