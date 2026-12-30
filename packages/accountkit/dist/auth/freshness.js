/**
 * Server-side session freshness ("step-up auth" / sudo mode).
 *
 * Sensitive actions across the fleet — remote control while away, heteronym
 * handover, account deletion, payouts, key revocation — require a session that
 * was recently authenticated, not merely still unexpired (14 days).
 *
 * Matches AccountKit's `session.freshAge` (15 minutes by default).
 */
export const DEFAULT_FRESH_AUTH_MS = 15 * 60 * 1000;
export class FreshAuthRequiredError extends Error {
    code = "FRESH_AUTH_REQUIRED";
    ageMs;
    maxAgeMs;
    constructor(ageMs, maxAgeMs) {
        super("Fresh sign-in required for this action");
        this.name = "FreshAuthRequiredError";
        this.ageMs = ageMs;
        this.maxAgeMs = maxAgeMs;
    }
}
function createdTime(input) {
    if (!input || typeof input !== "object")
        return null;
    const raw = "session" in input && input.session && typeof input.session === "object"
        ? input.session.createdAt
        : "createdAt" in input
            ? input.createdAt
            : undefined;
    if (raw instanceof Date) {
        const ms = raw.getTime();
        return Number.isFinite(ms) ? ms : null;
    }
    if (typeof raw === "number")
        return Number.isFinite(raw) ? raw : null;
    if (typeof raw === "string" && raw.trim()) {
        const ms = Date.parse(raw);
        return Number.isFinite(ms) ? ms : null;
    }
    return null;
}
/** Age of the session in milliseconds, or null when unknown/missing. */
export function sessionAgeMs(session, now = new Date()) {
    const at = createdTime(session);
    if (at === null)
        return null;
    return Math.max(0, now.getTime() - at);
}
/** True when the session exists and was created within `maxAgeMs`. */
export function isFreshSession(session, maxAgeMs = DEFAULT_FRESH_AUTH_MS, now = new Date()) {
    const age = sessionAgeMs(session, now);
    return age !== null && age <= maxAgeMs;
}
/** Asserts the session is fresh, otherwise throws `FreshAuthRequiredError`. */
export function requireFreshSession(session, maxAgeMs = DEFAULT_FRESH_AUTH_MS, now = new Date()) {
    const age = sessionAgeMs(session, now);
    if (age === null || age > maxAgeMs) {
        throw new FreshAuthRequiredError(age, maxAgeMs);
    }
}
//# sourceMappingURL=freshness.js.map