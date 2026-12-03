/**
 * What a product offers, at what price, and the list of people who asked to
 * be told when it can be bought.
 *
 * WHY IT IS HERE. `checkout` sells a pass once a payment provider is
 * connected. Before that a product still has to say what it will sell and for
 * how much, and to find out who would buy (owner, 2026-11-30: "we can put the
 * real prices there, what we will charge, but we can say wait list"). Each
 * product would otherwise write its own tier list, its own price formatting
 * and its own "leave your email" route. They are here once.
 *
 * A tier moves from `waitlist` to `checkout` by changing one word: the page
 * and the list stay, and the people on the list are who to write to first.
 *
 * Nothing here draws anything (`@bitbaum/sitekit/react`'s `PlanTable` does)
 * and nothing here stores anything: the list is the product's table, behind
 * `WaitlistStore`.
 */
import type { Money } from "../checkout/types.js";

export type { Money };

/** How a tier is taken today. */
export type TierAccess =
  /** Anyone can use it now, without paying. */
  | "open"
  /** Not on sale yet: the price is what it will cost, the button joins the list. */
  | "waitlist"
  /** On sale through a payment provider (`@bitbaum/paykit/checkout`). */
  | "checkout"
  /** Agreed in a conversation: the button writes to the product. */
  | "contact";

/** How often the price is paid. `once` is a single payment. */
export type TierPeriod = "month" | "year" | "once";

/** One thing a product offers. Its words (name, what is in it) are the product's page to say. */
export type Tier = {
  id: string;
  /** What one period costs, in the currency's smallest unit. Null: agreed in a conversation. */
  price: Money | null;
  period: TierPeriod;
  access: TierAccess;
};

/** The ids of the tiers somebody can ask to be told about. */
export function waitlistTiers(tiers: readonly Tier[]): string[] {
  return tiers.filter((tier) => tier.access === "waitlist").map((tier) => tier.id);
}

/**
 * A price as a reader of `locale` writes it: "CHF 12.00", "12,00 CHF", "21 000 sats".
 *
 * The amount is in the currency's smallest unit, as everywhere in paykit; how
 * many of those make one unit is the currency's own (`Intl` knows: 2 for CHF,
 * 0 for JPY). A whole amount drops its ".00": "CHF 12" reads as a price, "CHF
 * 12.00" as an invoice. Bitcoin is counted in `SAT` and written in sats.
 */
export function formatMoney(money: Money, locale = "en"): string {
  const currency = money.currency.toUpperCase();
  if (currency === "SAT" || currency === "SATS")
    return `${new Intl.NumberFormat(locale).format(money.amount)} sats`;
  let digits = 2;
  try {
    digits =
      new Intl.NumberFormat(locale, { style: "currency", currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
  } catch {
    // Not a currency Intl knows: written as a number and its code.
    return `${new Intl.NumberFormat(locale).format(money.amount)} ${currency}`;
  }
  const value = money.amount / 10 ** digits;
  const whole = Number.isInteger(value);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: whole ? 0 : digits,
    maximumFractionDigits: whole ? 0 : digits,
  }).format(value);
}

/** Somebody who asked to be told when a tier can be bought. */
export type WaitlistEntry = {
  email: string;
  tier: string;
  /** The language they read the page in, to write to them in it. */
  locale?: string;
  /** Where on the product they asked, e.g. "pricing" or "model-sheet". */
  source?: string;
};

export type WaitlistRefusal = "malformed" | "email" | "tier";

const MAX_EMAIL = 254;
// One @, something before it, a dot in what follows, no spaces. Whether the
// address exists is found out by writing to it, not by a longer pattern.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * What arrived at the product's waitlist route, read before any of it is
 * stored. The tier must be one the product offers on a waitlist: a request
 * cannot put a name on a list that does not exist. The email is lower-cased
 * and trimmed, so one person is one row.
 */
export function readWaitlistEntry(
  raw: unknown,
  tiers: readonly string[],
): { ok: true; entry: WaitlistEntry } | { ok: false; reason: WaitlistRefusal } {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "malformed" };
  const v = raw as Record<string, unknown>;
  const email = typeof v.email === "string" ? v.email.trim().toLowerCase() : "";
  if (!email || email.length > MAX_EMAIL || !EMAIL.test(email))
    return { ok: false, reason: "email" };
  const tier = typeof v.tier === "string" ? v.tier : "";
  if (!tiers.includes(tier)) return { ok: false, reason: "tier" };
  const locale =
    typeof v.locale === "string" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(v.locale)
      ? v.locale
      : undefined;
  const source =
    typeof v.source === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/.test(v.source)
      ? v.source
      : undefined;
  return {
    ok: true,
    entry: { email, tier, ...(locale ? { locale } : {}), ...(source ? { source } : {}) },
  };
}

/**
 * The product's table. `add` must be one statement that is safe to repeat
 * (a unique key on email and tier): the same person asking twice is `already`,
 * never a second row and never an error.
 */
export interface WaitlistStore {
  add(entry: WaitlistEntry & { at: string }): Promise<"added" | "already">;
}

/** What the route answers; the screen reads `ok` and `already`. */
export type WaitlistAnswer = { ok: boolean; already?: boolean; reason?: WaitlistRefusal };

/**
 * The whole of a product's waitlist route: the body it was sent, the status to
 * answer with and the JSON to send. The route around it is the product's,
 * because the rate limit and the origin check in front of it are.
 *
 * The answer never says whether an address was already on the list unless it
 * is the caller's own request that put it there twice: `already` only tells
 * the person who just typed it that they need not do so again.
 */
export async function joinWaitlist(opts: {
  body: unknown;
  /** The tier ids open for a waitlist (`waitlistTiers(tiers)`). */
  tiers: readonly string[];
  store: WaitlistStore;
  now?: () => Date;
}): Promise<{ status: 200 | 400; body: WaitlistAnswer }> {
  const read = readWaitlistEntry(opts.body, opts.tiers);
  if (!read.ok) return { status: 400, body: { ok: false, reason: read.reason } };
  const at = (opts.now?.() ?? new Date()).toISOString();
  const result = await opts.store.add({ ...read.entry, at });
  return { status: 200, body: { ok: true, ...(result === "already" ? { already: true } : {}) } };
}

/**
 * A monthly and a yearly price side by side, as a plans page compares them.
 *
 * Every number a page prints about the two is computed here from the prices
 * the product set, never typed: the year divided by twelve, and how much the
 * year saves against twelve months, in whole percent, rounded down so the
 * page never promises more than is true. `savePercent` is null unless the
 * year really is cheaper. An intro (`firstMonths` at `introAmount`) is shown
 * as it is; the saving is against the regular monthly price, because that is
 * what a monthly subscriber pays after the intro.
 */
export type SubscriptionPricing = {
  month: Money | null;
  year: Money | null;
  /** The year's price spread over twelve months, in whole smallest units (rounded to the nearest). */
  yearPerMonth: Money | null;
  savePercent: number | null;
  intro: { amount: Money; months: number } | null;
};

export function subscriptionPricing(input: {
  month?: Money | null;
  year?: Money | null;
  intro?: { amount: Money; months: number } | null;
}): SubscriptionPricing {
  const month = input.month && input.month.amount > 0 ? input.month : null;
  const year = input.year && input.year.amount > 0 ? input.year : null;
  const yearPerMonth = year ? { amount: Math.round(year.amount / 12), currency: year.currency } : null;
  let savePercent: number | null = null;
  if (month && year && month.currency.toUpperCase() === year.currency.toUpperCase()) {
    const percent = Math.floor((1 - year.amount / (12 * month.amount)) * 100);
    savePercent = percent > 0 ? percent : null;
  }
  const intro =
    month &&
    input.intro &&
    Number.isInteger(input.intro.months) &&
    input.intro.months > 0 &&
    input.intro.amount.currency.toUpperCase() === month.currency.toUpperCase() &&
    input.intro.amount.amount >= 0 &&
    input.intro.amount.amount < month.amount
      ? input.intro
      : null;
  return { month, year, yearPerMonth, savePercent, intro };
}
