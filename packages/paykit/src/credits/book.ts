/**
 * The ledger operations over the app's store: charge, hold and settle, top
 * up, refund, expire, adjust. Every decision is one of the pure functions in
 * `./ledger.ts`, taken inside the store's transaction, so two calls at once
 * cannot both spend the last franc.
 */
import type { Money } from "../checkout/types.js";
import {
  activityOf,
  assertAmount,
  checkCharge,
  expiryDue,
  isMinorUnits,
  lotsOf,
  openHolds,
  refundEligibility,
  summarize,
  type ActivityFilter,
  type CreditEntry,
  type CreditMeta,
  type CreditRefusal,
  type CreditSummary,
  type ExpiryPolicy,
  type KeyLimit,
  type RefundEligibility,
  type RefundPolicy,
} from "./ledger.js";

/**
 * Where the app keeps the entries: one table, append-only.
 *
 * `transact` is the whole concurrency guarantee, so it must be one
 * transaction that serialises per account (a row lock on the account, or a
 * serializable transaction): read the account's entries oldest first, call
 * `decide`, append what it returns, return its result. `idempotencyKey` is
 * unique across the table; `decide` sees the entries and returns nothing for
 * a key that is already there, so a unique violation means a race the
 * transaction should have prevented.
 */
export interface CreditLedger {
  /** Every entry of the account, oldest first. */
  list(account: string): Promise<readonly CreditEntry[]>;
  /** The entry with this key, and its account, wherever it is. */
  find(idempotencyKey: string): Promise<{ account: string; entry: CreditEntry } | null>;
  transact<T>(account: string, decide: (entries: readonly CreditEntry[]) => { append: readonly CreditEntry[]; result: T }): Promise<T>;
}

/** A ledger in memory, for tests and for trying things out. Serialises per account. */
export function memoryLedger(): CreditLedger & { dump(): { account: string; entry: CreditEntry }[] } {
  const rows: { account: string; entry: CreditEntry }[] = [];
  const queues = new Map<string, Promise<unknown>>();
  return {
    async list(account) {
      return rows.filter((r) => r.account === account).map((r) => r.entry);
    },
    async find(key) {
      return rows.find((r) => r.entry.idempotencyKey === key) ?? null;
    },
    transact(account, decide) {
      const run = (queues.get(account) ?? Promise.resolve()).then(() => {
        const { append, result } = decide(rows.filter((r) => r.account === account).map((r) => r.entry));
        for (const entry of append) {
          if (rows.some((r) => r.entry.idempotencyKey === entry.idempotencyKey)) throw new Error(`Duplicate idempotency key ${entry.idempotencyKey}.`);
        }
        for (const entry of append) rows.push({ account, entry: Object.freeze({ ...entry }) });
        return result;
      });
      queues.set(account, run.catch(() => undefined));
      return run;
    },
    dump() {
      return rows.slice();
    },
  };
}

export type CreditBookConfig = {
  ledger: CreditLedger;
  /** The credit currency, e.g. `CHF` (or `SAT`). Every entry is in it. */
  currency: string;
  /** The available balance may not go below this by a charge or hold. Default 0. */
  floor?: number;
  /** A spending key's limit, when it has one. */
  keyLimit?: (key: string, account: string) => KeyLimit | null | undefined | Promise<KeyLimit | null | undefined>;
  /** When unused credit can be refunded. Without it nothing is refundable. */
  refunds?: RefundPolicy;
  /** When credit runs out of time. Without it nothing expires. */
  expiry?: ExpiryPolicy;
  /** A hold with no expiry of its own stops reserving after this. Default 60 minutes. */
  holdMinutes?: number;
  now?: () => Date;
};

type Common = { account: string; idempotencyKey: string; meta?: CreditMeta };

export type ChargeResult = ({ ok: true; entry: CreditEntry; duplicate: boolean } & CreditSummary) | CreditRefusal;
export type HoldResult = ({ ok: true; hold: CreditEntry; duplicate: boolean } & CreditSummary) | CreditRefusal;
export type SettleResult =
  | ({ ok: true; entry: CreditEntry; released: number; duplicate: boolean } & CreditSummary)
  | { ok: false; reason: "unknown_hold" | "hold_released" };

export function creditBook(config: CreditBookConfig) {
  const { ledger } = config;
  const currency = config.currency.toUpperCase();
  const floor = config.floor ?? 0;
  const now = config.now ?? (() => new Date());
  if (!isMinorUnits(floor)) throw new RangeError("A floor is a whole number of the currency's smallest unit.");

  const entry = (over: Partial<CreditEntry> & Pick<CreditEntry, "idempotencyKey" | "kind" | "amount">): CreditEntry => ({
    currency,
    at: now().toISOString(),
    key: null,
    ref: null,
    rail: null,
    fee: null,
    refundable: null,
    expiresAt: null,
    meta: {},
    ...over,
  });
  const existing = (entries: readonly CreditEntry[], key: string) => entries.find((e) => e.idempotencyKey === key);
  const checkCurrency = (money: Money) => {
    if (money.currency.toUpperCase() !== currency) throw new RangeError(`This book counts ${currency}, not ${money.currency}.`);
  };
  const limitFor = async (key: string | null | undefined, account: string) => (key && config.keyLimit ? ((await config.keyLimit(key, account)) ?? null) : null);

  return {
    currency,

    async summary(account: string): Promise<CreditSummary & { currency: string }> {
      return { ...summarize(await ledger.list(account), now()), currency };
    },

    async lots(account: string) {
      return lotsOf(await ledger.list(account));
    },

    async activity(account: string, filter?: ActivityFilter): Promise<CreditEntry[]> {
      return activityOf(await ledger.list(account), filter);
    },

    /** Take `cost` for a use whose price is known now. Refused (402) below the floor or over the key's limit. */
    async charge(input: Common & { cost: number; key?: string | null }): Promise<ChargeResult> {
      assertAmount(input.cost, "A cost");
      const limit = await limitFor(input.key, input.account);
      return ledger.transact<ChargeResult>(input.account, (entries) => {
        const at = now();
        const done = existing(entries, input.idempotencyKey);
        if (done) return { append: [], result: { ok: true, entry: done, duplicate: true, ...summarize(entries, at) } };
        const refusal = checkCharge(entries, { cost: input.cost, key: input.key, limit, floor, now: at });
        if (refusal) return { append: [], result: refusal };
        const charged = entry({ idempotencyKey: input.idempotencyKey, kind: "charge", amount: input.cost, key: input.key ?? null, meta: input.meta ?? {} });
        return { append: [charged], result: { ok: true, entry: charged, duplicate: false, ...summarize([...entries, charged], at) } };
      });
    },

    /**
     * Reserve `estimate` for a use whose cost is known only after it
     * (a streamed answer). Refused like a charge. Settle it with the actual
     * cost, or release it; one never settled stops reserving at `expiresAt`.
     */
    async hold(input: Common & { estimate: number; key?: string | null; expiresAt?: string }): Promise<HoldResult> {
      assertAmount(input.estimate, "An estimate");
      const limit = await limitFor(input.key, input.account);
      return ledger.transact<HoldResult>(input.account, (entries) => {
        const at = now();
        const done = existing(entries, input.idempotencyKey);
        if (done) return { append: [], result: { ok: true, hold: done, duplicate: true, ...summarize(entries, at) } };
        const refusal = checkCharge(entries, { cost: input.estimate, key: input.key, limit, floor, now: at });
        if (refusal) return { append: [], result: refusal };
        const hold = entry({
          idempotencyKey: input.idempotencyKey,
          kind: "hold",
          amount: input.estimate,
          key: input.key ?? null,
          expiresAt: input.expiresAt ?? new Date(at.getTime() + (config.holdMinutes ?? 60) * 60_000).toISOString(),
          meta: input.meta ?? {},
        });
        return { append: [hold], result: { ok: true, hold, duplicate: false, ...summarize([...entries, hold], at) } };
      });
    },

    /**
     * Take the actual cost of a held use and release the rest. The use has
     * happened, so the actual cost is taken even when it is more than the
     * estimate and the balance goes below the floor: the next use is refused.
     */
    async settle(input: { account: string; hold: string; actual: number; idempotencyKey?: string; meta?: CreditMeta }): Promise<SettleResult> {
      assertAmount(input.actual, "A cost");
      const key = input.idempotencyKey ?? `${input.hold}:settle`;
      return ledger.transact<SettleResult>(input.account, (entries) => {
        const at = now();
        const hold = entries.find((e) => e.kind === "hold" && e.idempotencyKey === input.hold);
        if (!hold) return { append: [], result: { ok: false, reason: "unknown_hold" } };
        const closing = entries.find((e) => (e.kind === "charge" || e.kind === "release") && e.ref === hold.idempotencyKey);
        if (closing?.kind === "release") return { append: [], result: { ok: false, reason: "hold_released" } };
        if (closing) return { append: [], result: { ok: true, entry: closing, released: Math.max(0, hold.amount - closing.amount), duplicate: true, ...summarize(entries, at) } };
        const charged = entry({ idempotencyKey: key, kind: "charge", amount: input.actual, key: hold.key, ref: hold.idempotencyKey, meta: { ...hold.meta, ...(input.meta ?? {}) } });
        return { append: [charged], result: { ok: true, entry: charged, released: Math.max(0, hold.amount - input.actual), duplicate: false, ...summarize([...entries, charged], at) } };
      });
    },

    /** Close a hold without charging (the use did not happen). */
    async release(input: { account: string; hold: string }): Promise<{ ok: boolean; duplicate: boolean }> {
      return ledger.transact<{ ok: boolean; duplicate: boolean }>(input.account, (entries) => {
        const hold = entries.find((e) => e.kind === "hold" && e.idempotencyKey === input.hold);
        if (!hold) return { append: [], result: { ok: false, duplicate: false } };
        if (entries.some((e) => (e.kind === "charge" || e.kind === "release") && e.ref === hold.idempotencyKey)) return { append: [], result: { ok: true, duplicate: true } };
        return { append: [entry({ idempotencyKey: `${hold.idempotencyKey}:release`, kind: "release", amount: hold.amount, key: hold.key, ref: hold.idempotencyKey })], result: { ok: true, duplicate: false } };
      });
    },

    /** Add bought credit. Called from `applyCreditEvent`; the key is the payment's own id, so a repeat adds nothing. */
    async topUp(input: Common & { credit: Money; fee: number; rail: string; refundable: boolean; at?: string }): Promise<{ entry: CreditEntry; duplicate: boolean }> {
      checkCurrency(input.credit);
      assertAmount(input.credit.amount, "Credit", false);
      assertAmount(input.fee, "A fee");
      return ledger.transact<{ entry: CreditEntry; duplicate: boolean }>(input.account, (entries) => {
        const done = existing(entries, input.idempotencyKey);
        if (done) return { append: [], result: { entry: done, duplicate: true } };
        const added = entry({
          idempotencyKey: input.idempotencyKey,
          kind: "top_up",
          amount: input.credit.amount,
          rail: input.rail,
          fee: input.fee,
          refundable: input.refundable,
          meta: input.meta ?? {},
          ...(input.at ? { at: input.at } : {}),
        });
        return { append: [added], result: { entry: added, duplicate: false } };
      });
    },

    /** A correction or a grant: positive adds a lot (never refundable), negative takes credit away. */
    async adjust(input: Common & { amount: number }): Promise<{ entry: CreditEntry; duplicate: boolean }> {
      if (!isMinorUnits(input.amount) || input.amount === 0) throw new RangeError("An adjustment is a whole, non-zero number of the smallest unit.");
      return ledger.transact<{ entry: CreditEntry; duplicate: boolean }>(input.account, (entries) => {
        const done = existing(entries, input.idempotencyKey);
        if (done) return { append: [], result: { entry: done, duplicate: true } };
        const adjusted = entry({ idempotencyKey: input.idempotencyKey, kind: "adjust", amount: input.amount, meta: input.meta ?? {} });
        return { append: [adjusted], result: { entry: adjusted, duplicate: false } };
      });
    },

    /** Whether a top-up's unused credit can be refunded now, under the book's refund policy. */
    async refundable(account: string, topUp: string): Promise<RefundEligibility> {
      if (!config.refunds) return { ok: false, reason: "not_refundable" };
      return refundEligibility(await ledger.list(account), topUp, config.refunds, now());
    },

    /**
     * Record money given back for a top-up, from the provider's report of the
     * total refunded so far (Stripe's `amount_refunded`), so a repeated or
     * late report removes nothing twice. Credit removed is the refunded total
     * up to the lot's credit; a refund of more (the fee too) removes the
     * whole lot and no more.
     */
    async recordRefund(input: { account: string; topUp: string; refundedTotal: Money; meta?: CreditMeta }): Promise<{ entry: CreditEntry | null; duplicate: boolean }> {
      checkCurrency(input.refundedTotal);
      return ledger.transact<{ entry: CreditEntry | null; duplicate: boolean }>(input.account, (entries) => {
        const lot = entries.find((e) => e.kind === "top_up" && e.idempotencyKey === input.topUp);
        if (!lot) return { append: [], result: { entry: null, duplicate: false } };
        const already = entries.filter((e) => e.kind === "refund" && e.ref === lot.idempotencyKey).reduce((sum, e) => sum + e.amount, 0);
        const due = Math.min(input.refundedTotal.amount, lot.amount) - already;
        if (due <= 0) return { append: [], result: { entry: null, duplicate: true } };
        const key = `${lot.idempotencyKey}:refund:${already + due}`;
        const refunded = entry({ idempotencyKey: key, kind: "refund", amount: due, ref: lot.idempotencyKey, rail: lot.rail, meta: input.meta ?? {} });
        return { append: [refunded], result: { entry: refunded, duplicate: false } };
      });
    },

    /** Expire what is left of every lot older than the book's expiry. Safe to run on a timer. */
    async expire(account: string): Promise<CreditEntry[]> {
      const policy = config.expiry;
      if (!policy) return [];
      return ledger.transact<CreditEntry[]>(account, (entries) => {
        const at = now();
        const append = expiryDue(entries, policy, at)
          .filter((due) => !existing(entries, `${due.ref}:expire`))
          .map((due) => entry({ idempotencyKey: `${due.ref}:expire`, kind: "expire", amount: due.amount, ref: due.ref }));
        return { append, result: append };
      });
    },

    /** Holds that still reserve credit. */
    async holds(account: string): Promise<CreditEntry[]> {
      return openHolds(await ledger.list(account), now());
    },
  };
}

export type CreditBook = ReturnType<typeof creditBook>;
