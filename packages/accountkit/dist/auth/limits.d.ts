import { type Limiter, type LimitResult } from "limitkit";
/**
 * Rate limits for the account endpoints, the same in every product.
 *
 * KEYED ON THE PROXY'S HOP, NEVER THE FIRST X-Forwarded-For ENTRY. limitkit's
 * `clientIp()` reads the LAST hop, the one Caddy appended, which the caller
 * cannot choose. `trustedProxies: 1` is Caddy on the box.
 */
export declare const authLimits: {
    /** Guessing a password, a code or a passkey assertion. */
    credential: Limiter;
    /** Anything that sends an email: protects inboxes and the shared quota. */
    mail: Limiter;
    /** The same, per recipient, so rotating IPs cannot flood one inbox. */
    mailTo: Limiter;
    /** Everything else under /api/auth (session reads, sign-out, listing). */
    auth: Limiter;
};
export type AuthBucket = "credential" | "mail" | "auth";
/** Which bucket a better-auth path (after /api/auth) spends from. */
export declare function authBucket(path: string): AuthBucket;
/** The most a product may ask for: past it, one address is not a team. */
export declare const MAX_ARRIVALS_PER_HOUR = 100;
/**
 * For a product that a whole team joins at once, on one Wi-Fi: new accounts
 * from one address get a bucket of their own, `perHour` wide, instead of the
 * five an hour of `mail`. Signing in with a password stays in `credential`,
 * and one recipient still gets at most three mails an hour (`mailTo`).
 */
export declare function arrivalLimiter(perHour: number): Limiter;
export declare function callerKey(headers: Headers, scope: string): string;
/** A recipient as a bucket key: hashed, so the limiter never holds an address. */
export declare function recipientKey(email: string): string;
export declare function tooMany(result: LimitResult): Response;
/** Returns a Response to send INSTEAD of handling the request, or null to go on. */
export declare function rateLimitAuthRequest(request: Request, arrivals?: Limiter | null): Promise<Response | null>;
//# sourceMappingURL=limits.d.ts.map