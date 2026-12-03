/**
 * Automatic top-up: when the balance falls below the person's threshold, buy
 * their chosen amount with the payment method they saved. Pure: the app keeps
 * the state (`AutoTopUpState`) and decides when to ask (after a charge, on a
 * timer). The threshold and the amount are the person's; the timings below
 * are defaults the app may change, not prices.
 */

export type AutoTopUpAttempt = {
  at: string;
  /** `pending`: asked, the payment's outcome not known yet. */
  outcome: "pending" | "succeeded" | "failed";
};

export type AutoTopUpState = {
  lastAttempt: AutoTopUpAttempt | null;
  /** Failures in a row. A success resets it. */
  failures: number;
};

export type AutoTopUpBackoff = {
  /** Wait after the first failure. Default 60 minutes. */
  firstMinutes?: number;
  /** Each further failure multiplies the wait. Default 2. */
  factor?: number;
  /** The wait never exceeds this. Default 24 hours. */
  maxMinutes?: number;
};

export type AutoTopUpDecision =
  | { due: true; amount: number }
  | { due: false; reason: "disabled" | "above_threshold" | "no_amount" }
  /** An attempt is under way, or succeeded so recently that its credit may not be booked yet. */
  | { due: false; reason: "in_flight"; until: string }
  | { due: false; reason: "backing_off"; retryAt: string }
  /** Too many failures in a row: the person has to fix their payment method; the app then resets `failures`. */
  | { due: false; reason: "gave_up"; failures: number };

export const AUTO_TOP_UP_DEFAULTS = {
  firstMinutes: 60,
  factor: 2,
  maxMinutes: 24 * 60,
  maxFailures: 3,
  settleMinutes: 15,
} as const;

/** The wait after `failures` failures in a row. */
export function autoTopUpBackoffMinutes(failures: number, backoff: AutoTopUpBackoff = {}): number {
  if (failures <= 0) return 0;
  const first = backoff.firstMinutes ?? AUTO_TOP_UP_DEFAULTS.firstMinutes;
  const factor = backoff.factor ?? AUTO_TOP_UP_DEFAULTS.factor;
  const max = backoff.maxMinutes ?? AUTO_TOP_UP_DEFAULTS.maxMinutes;
  return Math.min(max, first * factor ** (failures - 1));
}

export function autoTopUpDue(input: {
  enabled?: boolean;
  /** The available balance, smallest unit. */
  balance: number;
  /** Top up when the balance is below this. */
  threshold: number;
  /** How much to buy. */
  amount: number;
  lastAttempt: AutoTopUpAttempt | null;
  failures: number;
  now?: Date;
  backoff?: AutoTopUpBackoff;
  /** Stop after this many failures in a row. Default 3. */
  maxFailures?: number;
  /** After an attempt (pending or succeeded), wait this long for its credit before trying again. Default 15 minutes. */
  settleMinutes?: number;
}): AutoTopUpDecision {
  const now = input.now ?? new Date();
  if (input.enabled === false) return { due: false, reason: "disabled" };
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) return { due: false, reason: "no_amount" };
  if (input.balance >= input.threshold) return { due: false, reason: "above_threshold" };
  const maxFailures = input.maxFailures ?? AUTO_TOP_UP_DEFAULTS.maxFailures;
  if (input.failures >= maxFailures) return { due: false, reason: "gave_up", failures: input.failures };
  const last = input.lastAttempt;
  if (last) {
    const at = new Date(last.at).getTime();
    if (last.outcome === "failed") {
      const retryAt = at + autoTopUpBackoffMinutes(Math.max(1, input.failures), input.backoff) * 60_000;
      if (now.getTime() < retryAt) return { due: false, reason: "backing_off", retryAt: new Date(retryAt).toISOString() };
    } else {
      const until = at + (input.settleMinutes ?? AUTO_TOP_UP_DEFAULTS.settleMinutes) * 60_000;
      if (now.getTime() < until) return { due: false, reason: "in_flight", until: new Date(until).toISOString() };
    }
  }
  return { due: true, amount: input.amount };
}

/** The state after an attempt's outcome is known (or after asking, with `pending`). */
export function recordAutoTopUp(state: AutoTopUpState, outcome: AutoTopUpAttempt["outcome"], at: Date = new Date()): AutoTopUpState {
  return {
    lastAttempt: { at: at.toISOString(), outcome },
    failures: outcome === "succeeded" ? 0 : outcome === "failed" ? state.failures + 1 : state.failures,
  };
}
