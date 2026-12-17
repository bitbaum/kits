import { unified } from './identity.js';
import type {
  CohortRow,
  Cost,
  CostCategory,
  Facts,
  Metric,
  MetricId,
  Movement,
  Payment,
  Report,
} from './types.js';

/**
 * From facts to a `Report`. Pure: the same facts and the same `asOf` give the
 * same report, so every figure can be tested and re-derived.
 *
 * TWO KINDS OF FIGURE, and the report keeps them apart:
 *
 *   - a STATE at `asOf` (MRR, paying customers, DAU/WAU/MAU): what is true now;
 *   - a FLOW over the last COMPLETE month (revenue, costs, burn, churn, CAC,
 *     conversion): a half month would read as a collapse every first of the
 *     month. The month it is read from is named in `months`.
 *
 * MONEY ACCRUES over the time it pays for (`covers`): a year paid in January
 * is a twelfth of revenue in each month, not a windfall in one. MRR counts
 * recurring payments only, normalised to a month (`AVG_MONTH_DAYS`).
 */

const DAY = 86_400_000;
/** 365.25 / 12: one month of a year's payment, and the length MRR normalises to. */
export const AVG_MONTH_DAYS = 30.4375;

/** Below these, a rate is noise, and the figures built on it are refused (`why`). */
export const MIN = { customersForChurn: 10, monthsForChurn: 3, cohortForConversion: 1 } as const;

export const monthKey = (d: Date) => d.toISOString().slice(0, 7);
export const monthStart = (key: string) => new Date(`${key}-01T00:00:00.000Z`);
const nextMonth = (key: string) => {
  const d = monthStart(key);
  return monthKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)));
};
export const monthEnd = (key: string) => monthStart(nextMonth(key));

/** The `count` months up to and including the month of `asOf`, oldest first. */
export function monthsUpTo(asOf: Date, count: number): string[] {
  const out: string[] = [];
  let key = monthKey(asOf);
  for (let i = 0; i < count; i++) {
    out.unshift(key);
    const d = monthStart(key);
    key = monthKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)));
  }
  return out;
}

/** The part of an amount that falls between `from` and `until`. */
export function accrued(
  item: { amount: number; at: Date; covers?: { from: Date; until: Date } },
  from: Date,
  until: Date,
): number {
  if (!item.covers) return item.at >= from && item.at < until ? item.amount : 0;
  const whole = item.covers.until.getTime() - item.covers.from.getTime();
  if (whole <= 0) return item.at >= from && item.at < until ? item.amount : 0;
  const inside =
    Math.min(until.getTime(), item.covers.until.getTime()) -
    Math.max(from.getTime(), item.covers.from.getTime());
  return inside > 0 ? (item.amount * inside) / whole : 0;
}

/**
 * How many months a period pays for. Billing periods are calendar months (28–31 days), so a
 * period within four days a month of a whole number of months counts as that many: a monthly
 * plan is the same MRR in February and in March. Anything else (a week, ten days) by its days.
 */
export function monthsCovered(covers: { from: Date; until: Date }): number {
  const days = Math.max(1, (covers.until.getTime() - covers.from.getTime()) / DAY);
  const whole = Math.round(days / AVG_MONTH_DAYS);
  return whole >= 1 && Math.abs(days - whole * AVG_MONTH_DAYS) <= 4 * whole
    ? whole
    : days / AVG_MONTH_DAYS;
}

/** Each customer's MRR at an instant: recurring payments whose period holds it, normalised to a month. */
export function mrrByCustomer(payments: readonly Payment[], at: Date): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of payments) {
    if (p.kind !== 'recurring' || !p.covers) continue;
    if (!(p.covers.from <= at && at < p.covers.until)) continue;
    out.set(p.customer, (out.get(p.customer) ?? 0) + p.amount / monthsCovered(p.covers));
  }
  for (const [c, v] of out) if (v <= 0) out.delete(c);
  return out;
}

const sum = (values: Iterable<number>) => {
  let s = 0;
  for (const v of values) s += v;
  return s;
};

/** How MRR moved from one month end to the next, customer by customer. */
export function movements(payments: readonly Payment[], months: readonly string[]): Movement[] {
  const out: Movement[] = [];
  const everPaid = new Set<string>();
  // Who paid anything recurring before the first month shown: a return is a reactivation, not new.
  const first = months[0] ? monthStart(months[0]) : new Date(0);
  for (const p of payments)
    if (p.kind === 'recurring' && (p.covers?.from ?? p.at) < first) everPaid.add(p.customer);
  let before = mrrByCustomer(payments, new Date(first.getTime() - 1));
  for (const month of months) {
    const after = mrrByCustomer(payments, new Date(monthEnd(month).getTime() - 1));
    const m: Movement = {
      month,
      startMrr: sum(before.values()),
      newMrr: 0,
      expansion: 0,
      reactivation: 0,
      contraction: 0,
      churned: 0,
      endMrr: sum(after.values()),
    };
    for (const [c, v] of after) {
      const was = before.get(c) ?? 0;
      if (was === 0) {
        if (everPaid.has(c)) m.reactivation += v;
        else m.newMrr += v;
      } else if (v > was) m.expansion += v - was;
      else if (v < was) m.contraction += was - v;
    }
    for (const [c, was] of before) if (!after.has(c)) m.churned += was;
    for (const c of after.keys()) everPaid.add(c);
    out.push(m);
    before = after;
  }
  return out;
}

function costsIn(
  costs: readonly Cost[],
  from: Date,
  until: Date,
  prefix: 'cogs.' | 'opex.',
): number {
  return sum(
    costs.filter((c) => c.category.startsWith(prefix)).map((c) => accrued(c, from, until)),
  );
}

function distinctActors(activity: Facts['activity'], from: Date, until: Date): Set<string> {
  const out = new Set<string>();
  for (const a of activity) if (a.at >= from && a.at < until) out.add(a.actor);
  return out;
}

export const LABELS: Record<MetricId, string> = {
  mrr: 'Monthly recurring revenue',
  arr: 'Annual run rate',
  mrrGrowth: 'MRR growth, month on month',
  payingCustomers: 'Paying customers',
  arppu: 'Revenue per paying customer (monthly)',
  revenue: 'Revenue',
  nonRecurringRevenue: 'Non-recurring revenue',
  cogs: 'Cost of revenue',
  grossMargin: 'Gross margin',
  opex: 'Operating costs',
  netBurn: 'Net burn',
  runway: 'Runway',
  logoChurn: 'Customer churn (monthly)',
  grr: 'Gross revenue retention',
  nrr: 'Net revenue retention',
  quickRatio: 'SaaS quick ratio',
  cac: 'Customer acquisition cost',
  ltv: 'Customer lifetime value',
  ltvToCac: 'LTV to CAC',
  payback: 'CAC payback',
  signups: 'Sign-ups',
  conversion: 'Sign-up to paying within 30 days',
  dau: 'Daily active people',
  wau: 'Weekly active people',
  mau: 'Monthly active people',
  stickiness: 'Stickiness (average DAU / MAU)',
  ruleOf40: 'Rule of 40',
};

/**
 * The report for the `months` months up to `asOf`.
 *
 * `months` should be at least 4 so churn can rest on three complete months.
 */
/**
 * Average monthly net burn (costs − revenue, accrued) over the last three
 * complete months that recorded any money. Months before anything was
 * recorded are not months of zero burn: they would stretch the runway.
 * Shared by runway and the covenant tests.
 */
export function averageNetBurn(
  pnl: Report['pnl'],
  complete: readonly string[],
): { value: number | null; months: number } {
  const recent = complete
    .slice(-3)
    .map((m) => pnl.find((p) => p.month === m))
    .filter(
      (p): p is Report['pnl'][number] => !!p && (p.revenue !== 0 || p.cogs !== 0 || p.opex !== 0),
    );
  return {
    value: recent.length
      ? sum(recent.map((p) => p.cogs + p.opex - p.revenue)) / recent.length
      : null,
    months: recent.length,
  };
}

export function computeReport(given: Facts, asOf: Date, count = 12): Report {
  // One customer, however they pay: stated links are merged first (`identity.ts`).
  const facts = unified(given);
  const months = monthsUpTo(asOf, count);
  const complete = months.filter((m) => monthEnd(m) <= asOf);
  const last = complete.at(-1) ?? null;
  const moves = movements(facts.payments, months);
  const moveOf = (m: string | null) => moves.find((x) => x.month === m) ?? null;

  const pnl = months.map((month) => {
    const from = monthStart(month);
    const until = monthEnd(month);
    const byCategory: Partial<Record<CostCategory, number>> = {};
    for (const c of facts.costs) {
      const v = accrued(c, from, until);
      if (v) byCategory[c.category] = (byCategory[c.category] ?? 0) + v;
    }
    return {
      month,
      revenue: sum(facts.payments.map((p) => accrued(p, from, until))),
      cogs: costsIn(facts.costs, from, until, 'cogs.'),
      opex: costsIn(facts.costs, from, until, 'opex.'),
      byCategory,
    };
  });
  const pnlOf = (m: string | null) => pnl.find((x) => x.month === m) ?? null;

  const now = mrrByCustomer(facts.payments, asOf);
  const mrr = sum(now.values());
  const metric = (id: MetricId, m: Omit<Metric, 'id' | 'label'>): Metric => ({
    id,
    label: LABELS[id],
    ...m,
  });
  const nul = (
    id: MetricId,
    unit: Metric['unit'],
    formula: string,
    why: string,
    basis: Metric['basis'] = 'derived',
  ): Metric => metric(id, { unit, value: null, basis, formula, why });

  const metrics = {} as Record<MetricId, Metric>;
  const put = (m: Metric) => (metrics[m.id as MetricId] = m);

  // ── Revenue ──────────────────────────────────────────────────────────────
  put(
    metric('mrr', {
      unit: 'money',
      value: mrr,
      basis: 'measured',
      n: now.size,
      formula:
        'Sum, over customers, of recurring payments whose period holds today, each counted per month it pays for (a yearly plan as a twelfth).',
      series: moves.map((m) => ({ month: m.month, value: m.endMrr })),
    }),
  );
  put(
    metric('arr', {
      unit: 'money',
      value: mrr * 12,
      basis: 'derived',
      n: now.size,
      formula: 'MRR × 12.',
    }),
  );
  put(
    metric('payingCustomers', {
      unit: 'count',
      value: now.size,
      basis: 'measured',
      formula: 'Customers with a recurring payment covering today.',
    }),
  );
  put(
    now.size
      ? metric('arppu', {
          unit: 'money',
          value: mrr / now.size,
          basis: 'derived',
          n: now.size,
          formula: 'MRR ÷ paying customers.',
        })
      : nul('arppu', 'money', 'MRR ÷ paying customers.', 'No paying customers yet.'),
  );
  const lastMove = moveOf(last);
  put(
    lastMove && lastMove.startMrr > 0
      ? metric('mrrGrowth', {
          unit: 'percent',
          value: ((lastMove.endMrr - lastMove.startMrr) / lastMove.startMrr) * 100,
          basis: 'derived',
          formula: `(MRR at the end of ${last} − at its start) ÷ MRR at its start.`,
          series: moves.map((m) => ({
            month: m.month,
            value: m.startMrr > 0 ? ((m.endMrr - m.startMrr) / m.startMrr) * 100 : null,
          })),
        })
      : nul(
          'mrrGrowth',
          'percent',
          '(MRR at month end − at month start) ÷ MRR at month start.',
          'No recurring revenue at the start of the last complete month.',
        ),
  );
  const lastPnl = pnlOf(last);
  if (lastPnl && last) {
    const from = monthStart(last);
    const until = monthEnd(last);
    const oneTime = sum(
      facts.payments.filter((p) => p.kind === 'one-time').map((p) => accrued(p, from, until)),
    );
    put(
      metric('revenue', {
        unit: 'money',
        value: lastPnl.revenue,
        basis: 'measured',
        formula: `Every payment, spread over the time it pays for, falling in ${last}.`,
        series: pnl.map((p) => ({ month: p.month, value: p.revenue })),
      }),
    );
    put(
      metric('nonRecurringRevenue', {
        unit: 'money',
        value: oneTime,
        basis: 'measured',
        formula: `One-time payments (passes, gifts) accrued in ${last}.`,
      }),
    );
    put(
      metric('cogs', {
        unit: 'money',
        value: lastPnl.cogs,
        basis: 'measured',
        formula: `Costs of serving the product (AI, payments, hosting) accrued in ${last}.`,
        series: pnl.map((p) => ({ month: p.month, value: p.cogs })),
      }),
    );
    put(
      metric('opex', {
        unit: 'money',
        value: lastPnl.opex,
        basis: 'measured',
        formula: `Operating costs (marketing, tools, people) accrued in ${last}.`,
      }),
    );
    put(
      lastPnl.revenue > 0
        ? metric('grossMargin', {
            unit: 'percent',
            value: ((lastPnl.revenue - lastPnl.cogs) / lastPnl.revenue) * 100,
            basis: 'derived',
            formula: `(Revenue − cost of revenue) ÷ revenue, ${last}.`,
            series: pnl.map((p) => ({
              month: p.month,
              value: p.revenue > 0 ? ((p.revenue - p.cogs) / p.revenue) * 100 : null,
            })),
          })
        : nul(
            'grossMargin',
            'percent',
            '(Revenue − cost of revenue) ÷ revenue.',
            `No revenue in ${last}.`,
          ),
    );
    put(
      metric('netBurn', {
        unit: 'money',
        value: lastPnl.cogs + lastPnl.opex - lastPnl.revenue,
        basis: 'derived',
        formula: `Costs − revenue, ${last}. Positive: cash going out.`,
        series: pnl.map((p) => ({ month: p.month, value: p.cogs + p.opex - p.revenue })),
      }),
    );
  } else {
    for (const [id, unit] of [
      ['revenue', 'money'],
      ['nonRecurringRevenue', 'money'],
      ['cogs', 'money'],
      ['opex', 'money'],
      ['grossMargin', 'percent'],
      ['netBurn', 'money'],
    ] as const) {
      put(nul(id, unit, LABELS[id], 'No complete month yet.'));
    }
  }

  // ── Runway ───────────────────────────────────────────────────────────────
  // Months before anything was recorded are not months of zero burn: they would stretch the runway.
  const { value: avgBurn, months: recentMonths } = averageNetBurn(pnl, complete);
  const recent = { length: recentMonths };
  put(
    !facts.cash
      ? nul(
          'runway',
          'months',
          'Cash ÷ average net burn of the last three complete months.',
          'No cash balance entered.',
          'derived',
        )
      : avgBurn === null
        ? nul(
            'runway',
            'months',
            'Cash ÷ average net burn of the last three complete months.',
            'No complete month with any recorded money yet.',
          )
        : avgBurn <= 0
          ? nul(
              'runway',
              'months',
              'Cash ÷ average net burn of the last three complete months.',
              'Not burning cash: revenue covers costs.',
            )
          : metric('runway', {
              unit: 'months',
              value: facts.cash.balance / avgBurn,
              basis: 'derived',
              n: recent.length,
              formula: `Cash (${facts.cash.at.toISOString().slice(0, 10)}) ÷ average net burn of the last ${recent.length} complete month(s).`,
            }),
  );

  // ── Retention ────────────────────────────────────────────────────────────
  const churnMonths = complete.map((m) => moveOf(m)!).filter((m) => m.startMrr > 0);
  const startCustomers = (month: string) =>
    mrrByCustomer(facts.payments, new Date(monthStart(month).getTime() - 1));
  const endCustomers = (month: string) =>
    mrrByCustomer(facts.payments, new Date(monthEnd(month).getTime() - 1));
  const churnRates = churnMonths.map((m) => {
    const start = startCustomers(m.month);
    const end = endCustomers(m.month);
    let lost = 0;
    for (const c of start.keys()) if (!end.has(c)) lost++;
    return { month: m.month, base: start.size, rate: start.size ? lost / start.size : 0 };
  });
  const usable = churnRates
    .filter((r) => r.base >= MIN.customersForChurn)
    .slice(-MIN.monthsForChurn);
  const churn =
    usable.length >= MIN.monthsForChurn ? sum(usable.map((r) => r.rate)) / usable.length : null;
  put(
    churn === null
      ? nul(
          'logoChurn',
          'percent',
          "Customers paying at a month's start and not at its end ÷ those at its start, averaged over three complete months.",
          `Needs ${MIN.monthsForChurn} complete months starting with at least ${MIN.customersForChurn} paying customers; there are ${churnRates.filter((r) => r.base >= MIN.customersForChurn).length}.`,
          'measured',
        )
      : metric('logoChurn', {
          unit: 'percent',
          value: churn * 100,
          basis: 'measured',
          n: sum(usable.map((r) => r.base)),
          formula: `Average of monthly customer churn over ${usable.map((r) => r.month).join(', ')}.`,
          series: churnRates.map((r) => ({ month: r.month, value: r.rate * 100 })),
        }),
  );
  if (lastMove && lastMove.startMrr > 0) {
    put(
      metric('grr', {
        unit: 'percent',
        value:
          ((lastMove.startMrr - lastMove.contraction - lastMove.churned) / lastMove.startMrr) * 100,
        basis: 'derived',
        formula: `(Start MRR − contraction − churn) ÷ start MRR, ${last}.`,
      }),
    );
    put(
      metric('nrr', {
        unit: 'percent',
        value:
          ((lastMove.startMrr + lastMove.expansion - lastMove.contraction - lastMove.churned) /
            lastMove.startMrr) *
          100,
        basis: 'derived',
        formula: `(Start MRR + expansion − contraction − churn) ÷ start MRR, ${last}.`,
      }),
    );
  } else {
    put(
      nul(
        'grr',
        'percent',
        '(Start MRR − contraction − churn) ÷ start MRR.',
        'No recurring revenue at the start of the last complete month.',
      ),
    );
    put(
      nul(
        'nrr',
        'percent',
        '(Start MRR + expansion − contraction − churn) ÷ start MRR.',
        'No recurring revenue at the start of the last complete month.',
      ),
    );
  }
  const lost = lastMove ? lastMove.contraction + lastMove.churned : 0;
  put(
    lastMove && lost > 0
      ? metric('quickRatio', {
          unit: 'ratio',
          value: (lastMove.newMrr + lastMove.expansion + lastMove.reactivation) / lost,
          basis: 'derived',
          formula: `(New + expansion + reactivation MRR) ÷ (contraction + churned MRR), ${last}.`,
        })
      : nul(
          'quickRatio',
          'ratio',
          '(New + expansion + reactivation MRR) ÷ (contraction + churned MRR).',
          lastMove ? 'Nothing was lost in the last complete month.' : 'No complete month yet.',
        ),
  );

  // ── Acquisition and unit economics ───────────────────────────────────────
  const firstPaid = new Map<string, Date>();
  for (const p of facts.payments)
    if (p.amount > 0 && (!firstPaid.has(p.customer) || p.at < firstPaid.get(p.customer)!))
      firstPaid.set(p.customer, p.at);
  const newIn = (from: Date, until: Date) =>
    [...firstPaid.values()].filter((d) => d >= from && d < until).length;
  const marketing = last
    ? sum(
        facts.costs
          .filter((c) => c.category === 'opex.marketing')
          .map((c) => accrued(c, monthStart(last), monthEnd(last))),
      )
    : 0;
  const newCustomers = last ? newIn(monthStart(last), monthEnd(last)) : 0;
  const cac = last && marketing > 0 && newCustomers > 0 ? marketing / newCustomers : null;
  put(
    cac === null
      ? nul(
          'cac',
          'money',
          'Marketing cost ÷ new paying customers, last complete month.',
          !last
            ? 'No complete month yet.'
            : marketing <= 0
              ? `No marketing cost recorded for ${last}.`
              : `No new paying customer in ${last}.`,
        )
      : metric('cac', {
          unit: 'money',
          value: cac,
          basis: 'derived',
          n: newCustomers,
          formula: `Marketing cost ÷ new paying customers, ${last}.`,
        }),
  );
  const gm = metrics.grossMargin.value;
  const arppu = metrics.arppu.value;
  const ltv =
    churn && churn > 0 && gm !== null && arppu !== null ? (arppu * (gm / 100)) / churn : null;
  put(
    ltv === null
      ? nul(
          'ltv',
          'money',
          'Revenue per paying customer × gross margin ÷ monthly churn.',
          churn === null
            ? 'Churn is not measured yet (see customer churn).'
            : churn === 0
              ? 'No customer was lost in the months measured: lifetime is not bounded yet.'
              : 'Gross margin or revenue per customer is missing.',
        )
      : metric('ltv', {
          unit: 'money',
          value: ltv,
          basis: 'derived',
          formula: 'Revenue per paying customer × gross margin ÷ monthly customer churn.',
        }),
  );
  put(
    ltv !== null && cac !== null
      ? metric('ltvToCac', {
          unit: 'ratio',
          value: ltv / cac,
          basis: 'derived',
          formula: 'Lifetime value ÷ acquisition cost.',
        })
      : nul(
          'ltvToCac',
          'ratio',
          'Lifetime value ÷ acquisition cost.',
          'Needs both lifetime value and acquisition cost.',
        ),
  );
  put(
    cac !== null && arppu !== null && gm !== null && gm > 0
      ? metric('payback', {
          unit: 'months',
          value: cac / (arppu * (gm / 100)),
          basis: 'derived',
          formula: 'Acquisition cost ÷ (revenue per paying customer × gross margin).',
        })
      : nul(
          'payback',
          'months',
          'Acquisition cost ÷ (revenue per paying customer × gross margin).',
          'Needs acquisition cost, revenue per customer and a positive gross margin.',
        ),
  );

  // ── Sign-ups, conversion, engagement ─────────────────────────────────────
  const signupsLast = last
    ? facts.signups.filter((s) => s.at >= monthStart(last) && s.at < monthEnd(last)).length
    : 0;
  put(
    metric('signups', {
      unit: 'count',
      value: signupsLast,
      basis: 'measured',
      formula: last
        ? `Accounts created in ${last}.`
        : 'Accounts created in the last complete month.',
      series: months.map((m) => ({
        month: m,
        value: facts.signups.filter((s) => s.at >= monthStart(m) && s.at < monthEnd(m)).length,
      })),
    }),
  );
  // A cohort that has had its full 30 days: signed up 30–60 days before asOf.
  const cohort = facts.signups.filter(
    (s) =>
      s.at.getTime() <= asOf.getTime() - 30 * DAY && s.at.getTime() > asOf.getTime() - 60 * DAY,
  );
  const converted = cohort.filter((s) => {
    const paid = firstPaid.get(s.actor);
    return paid && paid.getTime() - s.at.getTime() <= 30 * DAY && paid >= s.at;
  }).length;
  put(
    cohort.length >= MIN.cohortForConversion
      ? metric('conversion', {
          unit: 'percent',
          value: (converted / cohort.length) * 100,
          basis: 'measured',
          n: cohort.length,
          formula:
            'People who signed up 30–60 days ago and paid within 30 days of signing up ÷ all of them.',
        })
      : nul(
          'conversion',
          'percent',
          'Sign-ups of 30–60 days ago who paid within 30 days ÷ all of them.',
          'Nobody signed up 30–60 days ago.',
          'measured',
        ),
  );
  const dayStart = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));
  const back = (days: number) => new Date(asOf.getTime() - days * DAY);
  const mau = distinctActors(facts.activity, back(30), asOf).size;
  put(
    metric('dau', {
      unit: 'count',
      value: distinctActors(facts.activity, dayStart, asOf).size,
      basis: 'measured',
      formula: 'Distinct people active today (UTC).',
    }),
  );
  put(
    metric('wau', {
      unit: 'count',
      value: distinctActors(facts.activity, back(7), asOf).size,
      basis: 'measured',
      formula: 'Distinct people active in the last 7 days.',
    }),
  );
  put(
    metric('mau', {
      unit: 'count',
      value: mau,
      basis: 'measured',
      formula: 'Distinct people active in the last 30 days.',
    }),
  );
  let daily = 0;
  for (let d = 0; d < 30; d++) daily += distinctActors(facts.activity, back(d + 1), back(d)).size;
  put(
    mau > 0
      ? metric('stickiness', {
          unit: 'percent',
          value: (daily / 30 / mau) * 100,
          basis: 'derived',
          n: mau,
          formula: 'Average daily active people over 30 days ÷ monthly active people.',
        })
      : nul(
          'stickiness',
          'percent',
          'Average daily active people ÷ monthly active people.',
          'Nobody was active in the last 30 days.',
          'measured',
        ),
  );

  // ── Rule of 40 ───────────────────────────────────────────────────────────
  // Year on year, never one month compounded: 46% in a month from a small base is not 9'000% a year.
  const yearEnd = last ? new Date(monthEnd(last).getTime() - 1) : null;
  const yearAgo = yearEnd
    ? new Date(Date.UTC(yearEnd.getUTCFullYear() - 1, yearEnd.getUTCMonth() + 1, 1) - 1)
    : null;
  const mrrThen = yearAgo ? sum(mrrByCustomer(facts.payments, yearAgo).values()) : 0;
  const mrrLast = yearEnd ? sum(mrrByCustomer(facts.payments, yearEnd).values()) : 0;
  put(
    mrrThen > 0 && lastPnl && lastPnl.revenue > 0
      ? metric('ruleOf40', {
          unit: 'percent',
          value:
            ((mrrLast - mrrThen) / mrrThen) * 100 +
            ((lastPnl.revenue - lastPnl.cogs - lastPnl.opex) / lastPnl.revenue) * 100,
          basis: 'derived',
          formula: `MRR growth over the year to the end of ${last} + profit margin in ${last}.`,
        })
      : nul(
          'ruleOf40',
          'percent',
          'MRR growth over a year + profit margin.',
          'Needs recurring revenue a full year before the last complete month.',
        ),
  );

  return {
    currency: facts.currency,
    asOf: asOf.toISOString(),
    months,
    metrics,
    movements: moves,
    cohorts: cohorts(facts, months),
    pnl,
  };
}

/** People by sign-up month, and how many were active in each month after. */
export function cohorts(facts: Facts, months: readonly string[]): CohortRow[] {
  const byMonth = new Map<string, Set<string>>();
  for (const a of facts.activity) {
    const k = monthKey(a.at);
    if (!byMonth.has(k)) byMonth.set(k, new Set());
    byMonth.get(k)!.add(a.actor);
  }
  return months.map((month, i) => {
    const people = facts.signups.filter((s) => monthKey(s.at) === month).map((s) => s.actor);
    const active = months.slice(i).map((m) => people.filter((p) => byMonth.get(m)?.has(p)).length);
    return { month, size: people.length, active };
  });
}
