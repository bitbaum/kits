/**
 * Why a turn got no answer, in the same few words in every product.
 *
 * A model chain that is full, one that broke, and a picked model that is gone
 * are three different things to tell a person, and every product told them in
 * its own way or not at all: a full free allowance read "That did not go
 * through", so people retried at once into the same wall. The server already
 * knows which it was (`@bitbaum/ai-kit` `runTurn` throws `TurnUnanswered`
 * with a reason and when to try again). This is the way from there to the
 * failed bubble:
 *
 *     // the route
 *     catch (error) { const said = turnFailureResponse(error); if (said) return said; throw error; }
 *
 *     // the transport
 *     if (!res.ok) { const why = await readTurnFailure(res); if (why) throw turnFailureError(why, labels); }
 *
 * No import of ai-kit: the error is read by its shape, so either package can
 * be newer than the other.
 */

/** `crowded`: every model is at its limit. `failed`: they were asked and broke. `gone`: the picked model is not there. `deferred`: nobody waits for this, it stepped back. */
export type TurnFailureKind = "crowded" | "failed" | "gone" | "deferred";

export const TURN_FAILURE_KINDS: readonly TurnFailureKind[] = [
  "crowded",
  "failed",
  "gone",
  "deferred",
];

/** What crosses from the server to the page. Never a model's name or an error's text. */
export type TurnFailureWire = {
  kind: TurnFailureKind;
  /** When the first model is expected back, epoch milliseconds. */
  retryAt?: number;
};

/** The words. English here; a product passes its own, a few or all. Each sentence is whole. */
export type TurnFailureLabels = {
  /** Every model is at its limit, and nothing says for how long. */
  crowded: string;
  /** The same, with a wait of under a minute: `{seconds}` is replaced. */
  crowdedSeconds: string;
  /** The same, with a longer wait: `{minutes}` is replaced. */
  crowdedMinutes: string;
  failed: string;
  gone: string;
};

export const DEFAULT_TURN_FAILURE_LABELS: TurnFailureLabels = {
  crowded: "Many people are asking right now. Try again in a moment.",
  crowdedSeconds: "Many people are asking right now. Try again in {seconds} seconds.",
  crowdedMinutes: "Many people are asking right now. Try again in about {minutes} minutes.",
  failed: "That did not work. Try again.",
  gone: "The model you picked is not available. Pick another one.",
};

const isKind = (value: unknown): value is TurnFailureKind =>
  typeof value === "string" && (TURN_FAILURE_KINDS as readonly string[]).includes(value);

/**
 * Read an error thrown by a turn. Null for anything else, so a route can fall
 * through to its own handling. Only the reason and the time are taken: what
 * each model answered stays on the server.
 */
export function turnFailureWire(error: unknown): TurnFailureWire | null {
  if (!error || typeof error !== "object") return null;
  const { name, reason, retryAt } = error as {
    name?: unknown;
    reason?: unknown;
    retryAt?: unknown;
  };
  if (name !== "TurnUnanswered" || !isKind(reason)) return null;
  return {
    kind: reason,
    ...(typeof retryAt === "number" && Number.isFinite(retryAt) ? { retryAt } : {}),
  };
}

/** The status a failed turn answers with: 503, except a picked model that is gone (409). */
export const turnFailureStatus = (kind: TurnFailureKind): number => (kind === "gone" ? 409 : 503);

/**
 * The HTTP answer for a turn that got none, or null when the error is not a
 * turn's. Carries `Retry-After` when the wait is known.
 */
export function turnFailureResponse(error: unknown, now = Date.now()): Response | null {
  const wire = turnFailureWire(error);
  if (!wire) return null;
  const wait = wire.retryAt ? Math.max(1, Math.ceil((wire.retryAt - now) / 1000)) : null;
  return new Response(JSON.stringify({ turnFailure: wire }), {
    status: turnFailureStatus(wire.kind),
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...(wait ? { "Retry-After": String(wait) } : {}),
    },
  });
}

/** Read a parsed body. Accepts only the shape `turnFailureResponse` writes. */
export function parseTurnFailure(body: unknown): TurnFailureWire | null {
  const said = (body as { turnFailure?: unknown } | null)?.turnFailure;
  if (!said || typeof said !== "object") return null;
  const { kind, retryAt } = said as { kind?: unknown; retryAt?: unknown };
  if (!isKind(kind)) return null;
  return { kind, ...(typeof retryAt === "number" && Number.isFinite(retryAt) ? { retryAt } : {}) };
}

/** Read a response that was not ok. Null when it says nothing about the turn; the response is left readable. */
export async function readTurnFailure(response: Response): Promise<TurnFailureWire | null> {
  if (response.ok) return null;
  try {
    return parseTurnFailure(await response.clone().json());
  } catch {
    return null;
  }
}

/**
 * What to tell the person. A wait under a minute is said in seconds, up to an
 * hour in minutes, and a longer one not as a number: "in 600 minutes" helps
 * nobody. `deferred` has no words of its own, since nobody was waiting; if it
 * reaches a person anyway it reads as crowded.
 */
export function turnFailureMessage(
  wire: TurnFailureWire,
  labels: Partial<TurnFailureLabels> = {},
  now = Date.now(),
): string {
  const l = { ...DEFAULT_TURN_FAILURE_LABELS, ...labels };
  if (wire.kind === "failed") return l.failed;
  if (wire.kind === "gone") return l.gone;
  const wait = wire.retryAt ? Math.ceil((wire.retryAt - now) / 1000) : 0;
  if (wait > 0 && wait < 60) return l.crowdedSeconds.replace("{seconds}", String(wait));
  if (wait >= 60 && wait <= 3600)
    return l.crowdedMinutes.replace("{minutes}", String(Math.ceil(wait / 60)));
  return l.crowded;
}

/** Retry helps unless the picked model is gone. */
export const turnFailureRetries = (wire: TurnFailureWire): boolean => wire.kind !== "gone";
