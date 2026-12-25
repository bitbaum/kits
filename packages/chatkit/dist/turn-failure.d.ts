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
export declare const TURN_FAILURE_KINDS: readonly TurnFailureKind[];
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
export declare const DEFAULT_TURN_FAILURE_LABELS: TurnFailureLabels;
/**
 * Read an error thrown by a turn. Null for anything else, so a route can fall
 * through to its own handling. Only the reason and the time are taken: what
 * each model answered stays on the server.
 */
export declare function turnFailureWire(error: unknown): TurnFailureWire | null;
/** The status a failed turn answers with: 503, except a picked model that is gone (409). */
export declare const turnFailureStatus: (kind: TurnFailureKind) => number;
/**
 * The HTTP answer for a turn that got none, or null when the error is not a
 * turn's. Carries `Retry-After` when the wait is known.
 */
export declare function turnFailureResponse(error: unknown, now?: number): Response | null;
/** Read a parsed body. Accepts only the shape `turnFailureResponse` writes. */
export declare function parseTurnFailure(body: unknown): TurnFailureWire | null;
/** Read a response that was not ok. Null when it says nothing about the turn; the response is left readable. */
export declare function readTurnFailure(response: Response): Promise<TurnFailureWire | null>;
/**
 * What to tell the person. A wait under a minute is said in seconds, up to an
 * hour in minutes, and a longer one not as a number: "in 600 minutes" helps
 * nobody. `deferred` has no words of its own, since nobody was waiting; if it
 * reaches a person anyway it reads as crowded.
 */
export declare function turnFailureMessage(wire: TurnFailureWire, labels?: Partial<TurnFailureLabels>, now?: number): string;
/** Retry helps unless the picked model is gone. */
export declare const turnFailureRetries: (wire: TurnFailureWire) => boolean;
//# sourceMappingURL=turn-failure.d.ts.map