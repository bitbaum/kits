import { createHash } from "node:crypto";
import {
  clientIp,
  slidingWindow,
  toHeaders,
  type Limiter,
  type LimitResult,
} from "limitkit";

/**
 * Rate limits for the account endpoints, the same in every product.
 *
 * KEYED ON THE PROXY'S HOP, NEVER THE FIRST X-Forwarded-For ENTRY. limitkit's
 * `clientIp()` reads the LAST hop, the one Caddy appended, which the caller
 * cannot choose. `trustedProxies: 1` is Caddy on the box.
 */
export const authLimits = {
  /** Guessing a password, a code or a passkey assertion. */
  credential: slidingWindow({ limit: 10, windowMs: 15 * 60_000 }),
  /** Anything that sends an email: protects inboxes and the shared quota. */
  mail: slidingWindow({ limit: 5, windowMs: 60 * 60_000 }),
  /** The same, per recipient, so rotating IPs cannot flood one inbox. */
  mailTo: slidingWindow({ limit: 3, windowMs: 60 * 60_000 }),
  /** Everything else under /api/auth (session reads, sign-out, listing). */
  auth: slidingWindow({ limit: 300, windowMs: 10 * 60_000 }),
};

export type AuthBucket = "credential" | "mail" | "auth";

const MAIL = new Set([
  "/sign-up/email",
  "/sign-in/magic-link",
  "/send-verification-email",
  "/request-password-reset",
  "/forget-password",
  "/change-email",
]);

const CREDENTIAL_PREFIXES = [
  "/sign-in/email",
  "/sign-in/domain",
  "/account/identify",
  "/heteronyms/create",
  "/heteronyms/remove",
  "/heteronyms/handover/",
  "/provision/claim",
  "/sign-in/social",
  "/reset-password",
  "/change-password",
  "/verify-password",
  "/two-factor/",
  "/passkey/verify-authentication",
  "/passkey/generate-authenticate-options",
  "/magic-link/verify",
  // Lightning login: minting a challenge and a wallet's signature. Claiming
  // (/sign-in/lightning, /lightning/link) is polled by the page and bound to
  // the browser's own cookie, so it spends the ordinary bucket.
  "/lightning/start",
  "/lightning/callback",
  "/delete-user",
];

/** Which bucket a better-auth path (after /api/auth) spends from. */
export function authBucket(path: string): AuthBucket {
  if (MAIL.has(path)) return "mail";
  if (CREDENTIAL_PREFIXES.some((p) => path === p || path.startsWith(p)))
    return "credential";
  return "auth";
}

/** Making an account: what a room full of new people does from one address. */
const ARRIVALS = new Set(["/sign-up/email", "/sign-in/social"]);

/** The most a product may ask for: past it, one address is not a team. */
export const MAX_ARRIVALS_PER_HOUR = 100;

/**
 * For a product that a whole team joins at once, on one Wi-Fi: new accounts
 * from one address get a bucket of their own, `perHour` wide, instead of the
 * five an hour of `mail`. Signing in with a password stays in `credential`,
 * and one recipient still gets at most three mails an hour (`mailTo`).
 */
export function arrivalLimiter(perHour: number): Limiter {
  if (
    !Number.isInteger(perHour) ||
    perHour < 1 ||
    perHour > MAX_ARRIVALS_PER_HOUR
  )
    throw new Error(
      `accountkit: arrivalsPerHour must be a whole number from 1 to ${MAX_ARRIVALS_PER_HOUR}`,
    );
  return slidingWindow({ limit: perHour, windowMs: 60 * 60_000 });
}

export function callerKey(headers: Headers, scope: string): string {
  return `${scope}:${clientIp(headers, { trustedProxies: 1 })}`;
}

/** A recipient as a bucket key: hashed, so the limiter never holds an address. */
export function recipientKey(email: string): string {
  return `mail-to:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex")}`;
}

export function tooMany(result: LimitResult): Response {
  return Response.json(
    { error: "rate_limited", retryAfterSeconds: result.retryAfterSeconds },
    {
      status: 429,
      headers: { ...toHeaders(result), "Cache-Control": "no-store" },
    },
  );
}

/** The address a mail-sending request would write to, read from a CLONE of its body. */
async function recipientOf(request: Request): Promise<string | null> {
  try {
    const body: unknown = await request.clone().json();
    const fields = (body as { email?: unknown; newEmail?: unknown }) ?? {};
    const value =
      typeof fields.email === "string" ? fields.email : fields.newEmail;
    return typeof value === "string" && value.includes("@") ? value : null;
  } catch {
    return null;
  }
}

/** Returns a Response to send INSTEAD of handling the request, or null to go on. */
export async function rateLimitAuthRequest(
  request: Request,
  arrivals: Limiter | null = null,
): Promise<Response | null> {
  const path = new URL(request.url).pathname.replace(/^\/api\/auth/, "") || "/";
  const bucket: AuthBucket =
    request.method === "GET" ? "auth" : authBucket(path);
  const arriving =
    arrivals !== null && request.method !== "GET" && ARRIVALS.has(path);
  const byCaller = arriving
    ? arrivals.check(callerKey(request.headers, "auth-arrivals"))
    : authLimits[bucket].check(callerKey(request.headers, `auth-${bucket}`));
  if (!byCaller.allowed) return tooMany(byCaller);
  if (bucket === "mail") {
    const email = await recipientOf(request);
    if (email) {
      const byRecipient = authLimits.mailTo.check(recipientKey(email));
      if (!byRecipient.allowed) return tooMany(byRecipient);
    }
  }
  return null;
}
