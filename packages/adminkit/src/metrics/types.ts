/**
 * metricskit: the numbers an owner, a CFO and an investor ask a software
 * product for, computed from what actually happened.
 *
 * PRODUCT-NEUTRAL BY CONSTRUCTION. Nothing in `lib/kits/metrics` imports from
 * the app around it (a test checks this, `kit.test.ts`): an app hands the kit
 * its facts through a `MetricsSource` (payments, costs, sign-ups, activity,
 * cash) and gets back a `Report`. The same kit serves Heidi today and any
 * other bitbaum app tomorrow; once a second app uses it, it moves to its own
 * package (`@bitbaum/metricskit`) unchanged.
 *
 * HONEST BY CONSTRUCTION. Every figure says how it was reached (`basis`), on
 * how many cases it rests (`n`), and, when it cannot be computed yet, WHY
 * (`value: null`, `why`). A lifetime value from three customers is not a
 * number; the kit refuses it rather than print it.
 *
 * MONEY is in MINOR UNITS (rappen, cents) as integers, with one currency per
 * report: the kit never converts currencies, the app does, once, at the edge.
 */

/** How a figure was reached. `measured`: counted from facts. `derived`: computed from measured figures by a stated formula. `assumed`: an input somebody chose. */
export type Basis = 'measured' | 'derived' | 'assumed';

export type Unit =
  'money' | 'percent' | 'count' | 'months' | 'ratio' | 'days' | 'hours' | 'ms' | 'score';

/** A span of time a payment or cost pays for. */
export type Span = { from: Date; until: Date };

export type Payment = {
  id: string;
  /** Who paid: any stable id. */
  customer: string;
  /** Minor units; a refund is negative. */
  amount: number;
  at: Date;
  /** The time it pays for. Absent: counted on the day it was paid. */
  covers?: Span;
  /** `recurring`: a subscription charge (counts in MRR). `one-time`: a pass, a gift, a top-up. */
  kind: 'recurring' | 'one-time';
  plan?: string;
  /** How it was paid ("card", "bank", "bitcoin", a provider's name): for counting a customer once across methods (`identity.ts`). */
  method?: string;
};

/**
 * Where money went. `cogs.*` is the cost of serving the product (gross
 * margin), `opex.*` the cost of running and growing the company.
 */
export type CostCategory =
  | 'cogs.ai'
  | 'cogs.payments'
  | 'cogs.hosting'
  | 'cogs.other'
  | 'opex.marketing'
  | 'opex.tools'
  | 'opex.people'
  | 'opex.other';

export type Cost = {
  id: string;
  category: CostCategory;
  /** Minor units. */
  amount: number;
  at: Date;
  covers?: Span;
  note?: string;
  /** For marketing: the channel it bought ("search", "social", …); matches `Signup.channel`. */
  channel?: string;
};

export type Signup = { actor: string; at: Date; channel?: string };
/** One sign of use: a message sent, a lesson done. Several a day per person are fine. */
export type Activity = { actor: string; at: Date };
export type Cash = { balance: number; at: Date };

/** A visit to the public site, from web analytics. */
export type Visit = { at: Date; source?: string };
/** One day of the running service: requests served, how many failed, and the 95th-percentile response time. */
export type ServiceDay = { day: string; requests: number; failed: number; p95Ms?: number };
/** Time the product was down or badly degraded. */
export type Incident = { start: Date; end?: Date; severity?: 'minor' | 'major' | 'critical' };
/** A release to production; `failed`: it had to be rolled back or hot-fixed. */
export type Deploy = { at: Date; failed?: boolean };
/** People working on the company, in full-time equivalents, from a date on. */
export type Headcount = { at: Date; fte: number };
/**
 * Borrowed money and what the lender asked for. Amounts in minor units.
 * `service`: what is paid each month (interest and principal).
 */
export type Loan = {
  id: string;
  lender: string;
  balance: number;
  at: Date;
  service?: number;
  /** Annual interest rate, percent. */
  rate?: number;
  maturity?: Date;
  covenants?: { minCash?: number; minRunwayMonths?: number; minMrr?: number };
};
/** A sales opportunity (B2B). `value` in minor units, per year. */
export type Deal = { id: string; opened: Date; value: number; closed?: Date; won?: boolean };
/** A support request. */
export type Ticket = { opened: Date; firstReply?: Date; solved?: Date };
/** An answer to "How likely are you to recommend us?", 0–10. */
export type Survey = { at: Date; score: number };

/**
 * Everything the kit needs, for one currency. An app builds this from its own tables (`adapter`).
 *
 * The first five streams are the core. The rest are OPTIONAL and mean
 * different things when absent and when empty: `undefined` is "not
 * connected" (the figures built on it say what to connect), `[]` is
 * "connected, nothing happened" (the figures read zero or are refused).
 */
export type Facts = {
  currency: string;
  payments: readonly Payment[];
  costs: readonly Cost[];
  signups: readonly Signup[];
  activity: readonly Activity[];
  /** The latest bank balance the owner entered, for runway. */
  cash?: Cash | null;
  visits?: readonly Visit[];
  service?: readonly ServiceDay[];
  incidents?: readonly Incident[];
  deploys?: readonly Deploy[];
  headcount?: readonly Headcount[];
  loans?: readonly Loan[];
  deals?: readonly Deal[];
  tickets?: readonly Ticket[];
  surveys?: readonly Survey[];
  /**
   * Pairs of customer ids that are the same customer (a second card, a
   * second provider, a second account the app knows is theirs). Merged
   * before anything is computed (`identity.ts`); never guessed by the kit.
   */
  sameCustomer?: readonly (readonly [string, string])[];
};

/** The fact streams, by name: what a figure needs. */
export type Stream =
  | 'payments'
  | 'costs'
  | 'marketing'
  | 'cash'
  | 'signups'
  | 'activity'
  | 'visits'
  | 'service'
  | 'incidents'
  | 'deploys'
  | 'headcount'
  | 'loans'
  | 'deals'
  | 'tickets'
  | 'surveys';

export type MetricId =
  | 'mrr'
  | 'arr'
  | 'mrrGrowth'
  | 'payingCustomers'
  | 'arppu'
  | 'revenue'
  | 'nonRecurringRevenue'
  | 'cogs'
  | 'grossMargin'
  | 'opex'
  | 'netBurn'
  | 'runway'
  | 'logoChurn'
  | 'grr'
  | 'nrr'
  | 'quickRatio'
  | 'cac'
  | 'ltv'
  | 'ltvToCac'
  | 'payback'
  | 'signups'
  | 'conversion'
  | 'dau'
  | 'wau'
  | 'mau'
  | 'stickiness'
  | 'ruleOf40';

export type Metric = {
  /** A `MetricId` for the core figures, a catalog id (`catalog.ts`) for the rest. */
  id: string;
  label: string;
  unit: Unit;
  /** null: not computable yet; `why` says what is missing. */
  value: number | null;
  basis: Basis;
  /** How many cases it rests on (customers, people, months). */
  n?: number;
  /** The formula, in words, so a reader can check it. */
  formula: string;
  why?: string;
  /** The same figure month by month, oldest first, where it has a history. */
  series?: { month: string; value: number | null }[];
};

export type Movement = {
  month: string;
  startMrr: number;
  newMrr: number;
  expansion: number;
  reactivation: number;
  contraction: number;
  churned: number;
  endMrr: number;
};
export type CohortRow = { month: string; size: number; active: number[] };

export type Report = {
  currency: string;
  asOf: string;
  months: string[];
  metrics: Record<MetricId, Metric>;
  movements: Movement[];
  cohorts: CohortRow[];
  /** Revenue and costs month by month, for the P&L view. */
  pnl: {
    month: string;
    revenue: number;
    cogs: number;
    opex: number;
    byCategory: Partial<Record<CostCategory, number>>;
  }[];
};
