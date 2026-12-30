/** Request outcomes for product logging. No identity or request payload crosses this interface. */
export type AuthEvent = {
  action: "registration" | "sign_in" | "verification" | "link";
  method:
    | "password"
    | "email_link"
    | "email_code"
    | "passkey"
    | "social"
    | "google"
    | "orangecat"
    | "github"
    | "other";
  outcome: "accepted" | "rejected" | "rate_limited" | "unavailable";
  status: number;
};

type Attempt = Pick<AuthEvent, "action" | "method">;

const actions: Readonly<Record<string, Attempt>> = {
  "POST /sign-up/email": { action: "registration", method: "password" },
  "POST /sign-in/email": { action: "sign_in", method: "password" },
  "POST /sign-in/domain": { action: "sign_in", method: "password" },
  "POST /sign-in/social": { action: "sign_in", method: "social" },
  "POST /sign-in/magic-link": { action: "sign_in", method: "email_link" },
  "GET /magic-link/verify": { action: "verification", method: "email_link" },
  "GET /verify-email": { action: "verification", method: "email_link" },
  "POST /sign-in/email-otp": { action: "verification", method: "email_code" },
  "POST /email-otp/verify-email": {
    action: "verification",
    method: "email_code",
  },
  "POST /passkey/verify-authentication": {
    action: "sign_in",
    method: "passkey",
  },
  "POST /link-social": { action: "link", method: "social" },
};

export function authAttempt(request: Request): Attempt | undefined {
  const path = new URL(request.url).pathname;
  const prefix = "/api/auth";
  if (!path.startsWith(prefix + "/")) return;
  const endpoint = path.slice(prefix.length);
  const direct = actions[`${request.method} ${endpoint}`];
  if (direct) return direct;
  const provider =
    request.method === "GET" &&
    /^\/(?:oauth2\/)?callback\/([^/]+)$/.exec(endpoint)?.[1];
  if (!provider) return;
  const method =
    provider === "bitbaum-signin" || provider === "google"
      ? "google"
      : provider === "orangecat" || provider === "github"
        ? provider
        : "other";
  return { action: "sign_in", method };
}

export function authEvent(attempt: Attempt, response: Response): AuthEvent {
  const status = response.status;
  const location = response.headers.get("location");
  let callbackRejected = false;
  if (location && status >= 300 && status < 400) {
    try {
      const { searchParams } = new URL(location, "https://auth.invalid");
      callbackRejected =
        searchParams.has("error") || searchParams.has("error_description");
    } catch {
      callbackRejected = true;
    }
  }
  const outcome =
    status === 429
      ? "rate_limited"
      : status >= 500
        ? "unavailable"
        : status >= 400 || callbackRejected
          ? "rejected"
          : "accepted";
  return { ...attempt, status, outcome };
}
