/**
 * One HTTPS call to Stripe's REST API, shared by the one-time provider and
 * the subscription calls. Stripe takes form fields and answers JSON; an error
 * carries `error.message` (written for whoever holds the key) and, for many
 * errors, `error.code` (https://docs.stripe.com/error-codes).
 */
export class StripeError extends Error {
  readonly status: number;
  /** Stripe's machine-readable code (`resource_missing`, `resource_already_exists`, …) when it sent one. */
  readonly code: string | null;
  /** Stripe's whole `error` object when it sent one (a declined off-session payment names its `payment_intent` there). */
  readonly detail: Record<string, unknown> | null;
  constructor(message: string, status: number, code: string | null = null, detail: Record<string, unknown> | null = null) {
    super(message);
    this.name = "StripeError";
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type StripeHttp = (
  path: string,
  init: { method: "GET" | "POST" | "DELETE"; form?: URLSearchParams; /** Sent as `Idempotency-Key`: Stripe answers a retry with the first result. */ idempotencyKey?: string },
) => Promise<Record<string, unknown>>;

export function stripeHttp(config: { secretKey?: string; baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }): StripeHttp {
  const baseUrl = (config.baseUrl ?? "https://api.stripe.com").replace(/\/+$/, "");
  const doFetch = config.fetch ?? fetch;
  const timeoutMs = config.timeoutMs ?? 15_000;
  return async (path, init) => {
    if (!config.secretKey) throw new StripeError("No Stripe key is configured.", 0);
    const response = await doFetch(`${baseUrl}${path}`, {
      method: init.method,
      headers: {
        authorization: `Bearer ${config.secretKey}`,
        ...(init.form ? { "content-type": "application/x-www-form-urlencoded" } : {}),
        ...(init.idempotencyKey ? { "idempotency-key": init.idempotencyKey } : {}),
      },
      ...(init.form ? { body: init.form.toString() } : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok || !isRecord(body)) {
      const error = isRecord(body) ? body.error : null;
      const message = isRecord(error) && typeof error.message === "string" ? error.message : `Stripe answered ${response.status}`;
      const code = isRecord(error) && typeof error.code === "string" ? error.code : null;
      throw new StripeError(message, response.status, code, isRecord(error) ? error : null);
    }
    return body;
  };
}

export const isoFromUnix = (seconds: unknown): string | null =>
  typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
