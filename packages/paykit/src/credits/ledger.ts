/**
 * Prepaid credit: what a person bought, what they used, what is left.
 *
 * WHY IT IS HERE. A product whose cost follows use (a model call, a minute of
 * audio) can sell a balance instead of, or beside, a subscription: the person
 * pays in advance, each use is taken off, and the balance is topped up by hand
 * or automatically when it runs low. This is how OpenRouter charges
 * (https://openrouter.ai/docs/faq, "Pricing and fees";
 * https://openrouter.ai/docs/api-reference/limits). Every product that does
 * it needs the same ledger, the same "may this call go ahead" and the same
 * refund and expiry rules, so they are here once. Prices, fees, floors,
 * thresholds and windows are the app's: nothing here names an amount.
 *
 * MONEY IS AN INTEGER in the smallest unit of the account's credit currency
 * (`1000` is CHF 10.00), as everywhere in paykit. Nothing is ever a float.
 *
 * THE LEDGER IS APPEND-ONLY. A balance is never stored; it is the sum of the
 * entries. Every entry carries an idempotency key, unique across the ledger,
 * so a webhook delivered twice or a retried request appends nothing new.
 *
 * Kinds, and what each does to the balance:
 *
 * - `top_up`  + credit bought (the fee is recorded on it and is not credit)
 * - `adjust`  ± a correction or a grant by the app (signed)
 * - `charge`  − what a use cost
 * - `refund`  − credit given back as money (`ref` names the top-up)
 * - `expire`  − credit that ran out of time (`ref` names the top-up)
 * - `hold`    0 reserves an estimate; the available balance excludes it
 * - `release` 0 closes a hold without charging (`ref` names the hold)
 *
 * A `charge` whose `ref` names a hold settles it: the hold is closed and the
 * actual cost is taken.
 *
 * LOTS. Each top-up (and each positive adjustment) is a lot. Use is taken from
 * the oldest lot first (FIFO), so expiry and refund eligibility are about what
 * is really left of that purchase. Use beyond every lot is a debt, paid first
 * out of the next lot. At every point: balance = Σ lot remaining − debt.
 */
import type { Money } from "../checkout/types.js";

export type CreditKind = "top_up" | "charge" | "refund" | "expire" | "adjust" | "hold" | "release";

export const CREDIT_KINDS: readonly CreditKind[] = ["top_up", "charge", "refund", "expire", "adjust", "hold", "release"];

export type CreditMeta = Readonly<Record<string, string | number | boolean | null>>;

export type CreditEntry = {
  /** Unique across the ledger. The same key never appends twice. */
  idempotencyKey: string;
  kind: CreditKind;
  /** Smallest unit. Positive for every kind but `adjust`, which is signed. */
  amount: number;
  /** The account's credit currency, upper case. */
  currency: string;
  /** ISO time it happened. */
  at: string;
  /** The spending key (an API key, a device, a member) it was used through, when there is one. */
  key: string | null;
  /** The entry this one is about: the top-up a refund or expiry draws on, the hold a charge or release closes. */
  ref: string | null;
  /** `top_up`: how it was paid (`card`, `bitcoin`, …, the app's words). */
  rail: string | null;
  /** `top_up`: the purchase fee paid on top of the credit. Kept on a refund. */
  fee: number | null;
  /** `top_up`: whether this purchase can ever be refunded (Bitcoin never is). */
  refundable: boolean | null;
  /** `hold`: after this the hold no longer reserves anything (a call that never settled). */
  expiresAt: string | null;
  /** The app's own facts: the model, the feature, the request id. Filterable in activity. */
  meta: CreditMeta;
};

/** What an entry does to the balance. */
export function effectOf(entry: Pick<CreditEntry, "kind" | "amount">): number {
  switch (entry.kind) {
    case "top_up":
    case "adjust":
      return entry.amount;
    case "charge":
    case "refund":
    case "expire":
      return -entry.amount;
    default:
      return 0;
  }
}

export function isMinorUnits(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

export function assertAmount(value: unknown, what: string, allowZero = true): asserts value is number {
  if (!isMinorUnits(value) || value < 0 || (!allowZero && value === 0)) {
    throw new RangeError(`${what} is a whole, ${allowZero ? "non-negative" : "positive"} number of the currency's smallest unit.`);
  }
}

const ms = (iso: string) => new Date(iso).getTime();

/** Holds that still reserve credit: not closed by a charge or release, and not past their expiry. */
export function openHolds(entries: readonly CreditEntry[], now: Date = new Date()): CreditEntry[] {
  const closed = new Set<string>();
  for (const e of entries) if ((e.kind === "charge" || e.kind === "release") && e.ref) closed.add(e.ref);
  return entries.filter((e) => e.kind === "hold" && !closed.has(e.idempotencyKey) && (!e.expiresAt || ms(e.expiresAt) > now.getTime()));
}

/** The settled balance: everything bought and granted, minus everything used, refunded and expired. */
export function balanceOf(entries: readonly CreditEntry[]): number {
  let total = 0;
  for (const e of entries) total += effectOf(e);
  return total;
}

export type CreditSummary = {
  currency: string | null;
  /** Settled balance. Negative when use outran the credit. */
  balance: number;
  /** Reserved by open holds. */
  held: number;
  /** What a new use may draw on: balance − held. */
  available: number;
};

export function summarize(entries: readonly CreditEntry[], now: Date = new Date()): CreditSummary {
  const balance = balanceOf(entries);
  const held = openHolds(entries, now).reduce((sum, h) => sum + h.amount, 0);
  return { currency: entries[0]?.currency ?? null, balance, held, available: balance - held };
}

export type CreditLot = {
  /** The top-up's (or adjustment's) idempotency key. */
  ref: string;
  kind: "top_up" | "adjust";
  at: string;
  amount: number;
  remaining: number;
  rail: string | null;
  fee: number;
  refundable: boolean;
  refunded: number;
  expired: number;
};

/** Every lot with what is left of it, FIFO, and the debt beyond them. */
export function lotsOf(entries: readonly CreditEntry[]): { lots: CreditLot[]; debt: number } {
  const lots: CreditLot[] = [];
  const byRef = new Map<string, CreditLot>();
  let debt = 0;

  const consume = (amount: number, first?: CreditLot) => {
    let left = amount;
    if (first) {
      const take = Math.min(left, first.remaining);
      first.remaining -= take;
      left -= take;
    }
    for (const lot of lots) {
      if (left === 0) break;
      const take = Math.min(left, lot.remaining);
      lot.remaining -= take;
      left -= take;
    }
    debt += left;
  };

  for (const e of entries) {
    const effect = effectOf(e);
    if ((e.kind === "top_up" || e.kind === "adjust") && effect > 0) {
      const lot: CreditLot = {
        ref: e.idempotencyKey,
        kind: e.kind,
        at: e.at,
        amount: e.amount,
        remaining: e.amount,
        rail: e.rail,
        fee: e.fee ?? 0,
        refundable: e.kind === "top_up" && e.refundable === true,
        refunded: 0,
        expired: 0,
      };
      const pay = Math.min(debt, lot.remaining);
      lot.remaining -= pay;
      debt -= pay;
      lots.push(lot);
      byRef.set(lot.ref, lot);
    } else if (effect < 0) {
      const lot = e.ref ? byRef.get(e.ref) : undefined;
      if (lot && e.kind === "refund") lot.refunded += e.amount;
      if (lot && e.kind === "expire") lot.expired += e.amount;
      consume(-effect, e.kind === "refund" || e.kind === "expire" ? lot : undefined);
    }
  }
  return { lots, debt };
}

/** How often a key's spending limit starts again. Boundaries are UTC midnight; a week starts on Monday. */
export type LimitReset = "daily" | "weekly" | "monthly" | null;

export type KeyLimit = {
  /** At most this much may be spent through the key per window. */
  limit: number;
  /** Null: the limit never resets. */
  reset: LimitReset;
};

/** The window a key's spending is counted in, at `now`. */
export function limitWindow(reset: LimitReset, now: Date = new Date()): { start: Date; resetsAt: Date | null } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  switch (reset) {
    case "daily":
      return { start: new Date(Date.UTC(y, m, d)), resetsAt: new Date(Date.UTC(y, m, d + 1)) };
    case "weekly": {
      const sinceMonday = (now.getUTCDay() + 6) % 7;
      return { start: new Date(Date.UTC(y, m, d - sinceMonday)), resetsAt: new Date(Date.UTC(y, m, d - sinceMonday + 7)) };
    }
    case "monthly":
      return { start: new Date(Date.UTC(y, m, 1)), resetsAt: new Date(Date.UTC(y, m + 1, 1)) };
    default:
      return { start: new Date(0), resetsAt: null };
  }
}

/** What has been spent through `key` in the current window, open holds included. */
export function keySpend(entries: readonly CreditEntry[], key: string, reset: LimitReset, now: Date = new Date()): number {
  const { start } = limitWindow(reset, now);
  let spent = 0;
  for (const e of entries) if (e.kind === "charge" && e.key === key && ms(e.at) >= start.getTime()) spent += e.amount;
  for (const h of openHolds(entries, now)) if (h.key === key) spent += h.amount;
  return spent;
}

/**
 * Why a use is refused. `status` is the HTTP status to answer with: 402
 * Payment Required, as OpenRouter answers a negative balance or an exhausted
 * key limit.
 */
export type CreditRefusal =
  | { ok: false; reason: "insufficient_credit"; status: 402; cost: number; available: number; floor: number }
  | { ok: false; reason: "key_limit"; status: 402; cost: number; key: string; limit: number; spent: number; resetsAt: string | null };

/**
 * Whether a use costing `cost` may go ahead. Pure.
 *
 * Refused when the available balance after it would be below `floor`, and so
 * also at no cost while the balance is already below the floor (a negative
 * balance refuses even free uses, as OpenRouter's does), or when it would
 * take the key over its limit in the current window.
 */
export function checkCharge(
  entries: readonly CreditEntry[],
  input: { cost: number; key?: string | null; limit?: KeyLimit | null; floor?: number; now?: Date },
): CreditRefusal | null {
  const now = input.now ?? new Date();
  const floor = input.floor ?? 0;
  assertAmount(input.cost, "A cost");
  if (!isMinorUnits(floor)) throw new RangeError("A floor is a whole number of the currency's smallest unit.");
  const { available } = summarize(entries, now);
  if (available - input.cost < floor) return { ok: false, reason: "insufficient_credit", status: 402, cost: input.cost, available, floor };
  if (input.key && input.limit) {
    assertAmount(input.limit.limit, "A key limit");
    const spent = keySpend(entries, input.key, input.limit.reset, now);
    if (spent + input.cost > input.limit.limit) {
      return {
        ok: false,
        reason: "key_limit",
        status: 402,
        cost: input.cost,
        key: input.key,
        limit: input.limit.limit,
        spent,
        resetsAt: limitWindow(input.limit.reset, now).resetsAt?.toISOString() ?? null,
      };
    }
  }
  return null;
}

/** When a purchase may be given back as money. */
export type RefundPolicy = {
  /** Hours after the purchase during which unused credit can be refunded. */
  windowHours: number;
  /** Rails that are never refunded (`bitcoin`, `lightning`). A top-up recorded as not refundable never is either. */
  neverRefund?: readonly string[];
};

export type RefundEligibility =
  | { ok: true; ref: string; amount: Money; feeKept: Money; rail: string | null }
  | { ok: false; reason: "unknown_top_up" | "not_refundable" | "window_passed" | "nothing_left" };

/**
 * Whether the unused credit of one top-up can be refunded now, and how much.
 * Only what is left of that lot, never the fee.
 */
export function refundEligibility(entries: readonly CreditEntry[], ref: string, policy: RefundPolicy, now: Date = new Date()): RefundEligibility {
  const entry = entries.find((e) => e.idempotencyKey === ref && e.kind === "top_up");
  const lot = lotsOf(entries).lots.find((l) => l.ref === ref);
  if (!entry || !lot) return { ok: false, reason: "unknown_top_up" };
  if (!lot.refundable || (lot.rail && policy.neverRefund?.includes(lot.rail))) return { ok: false, reason: "not_refundable" };
  if (now.getTime() - ms(entry.at) > policy.windowHours * 3_600_000) return { ok: false, reason: "window_passed" };
  if (lot.remaining <= 0) return { ok: false, reason: "nothing_left" };
  return { ok: true, ref, amount: { amount: lot.remaining, currency: entry.currency }, feeKept: { amount: lot.fee, currency: entry.currency }, rail: lot.rail };
}

/** When credit runs out of time: lots older than this many days expire with what is left of them. */
export type ExpiryPolicy = { afterDays: number };

/** Lots whose time is up and that still have credit left. Pure. */
export function expiryDue(entries: readonly CreditEntry[], policy: ExpiryPolicy, now: Date = new Date()): { ref: string; amount: number }[] {
  const ageMs = policy.afterDays * 86_400_000;
  return lotsOf(entries)
    .lots.filter((lot) => lot.remaining > 0 && ms(lot.at) + ageMs <= now.getTime())
    .map((lot) => ({ ref: lot.ref, amount: lot.remaining }));
}

export type ActivityFilter = {
  key?: string | null;
  /** Default: every kind but `hold` and `release`, which are bookkeeping. */
  kinds?: readonly CreditKind[];
  since?: string;
  until?: string;
  /** Entries whose `meta` has each of these values, e.g. `{ model: "…" }`. */
  meta?: CreditMeta;
  limit?: number;
};

/** The entries a person reads, newest first. */
export function activityOf(entries: readonly CreditEntry[], filter: ActivityFilter = {}): CreditEntry[] {
  const kinds = new Set(filter.kinds ?? CREDIT_KINDS.filter((k) => k !== "hold" && k !== "release"));
  const out = entries.filter(
    (e) =>
      kinds.has(e.kind) &&
      (filter.key === undefined || e.key === filter.key) &&
      (!filter.since || ms(e.at) >= ms(filter.since)) &&
      (!filter.until || ms(e.at) < ms(filter.until)) &&
      (!filter.meta || Object.entries(filter.meta).every(([k, v]) => e.meta[k] === v)),
  );
  out.reverse();
  return filter.limit !== undefined ? out.slice(0, filter.limit) : out;
}
