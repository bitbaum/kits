import { CATALOG, type Definition } from './catalog.js';
import {
  accrued,
  averageNetBurn,
  computeReport,
  monthEnd,
  monthStart,
  mrrByCustomer,
} from './compute.js';
import { covenantTests, currentLoans, tightest, type CovenantTest } from './covenants.js';
import { unified } from './identity.js';
import type { Facts, Metric, Report, Stream } from './types.js';

/**
 * THE READOUT: every catalog figure, computed, with a status a reader can
 * trust at a glance.
 *
 *   - measured: a value, resting on enough cases.
 *   - few: a value, but a rate on fewer than `FEW` cases; shown, marked.
 *   - refused: the data is there, the figure cannot be computed yet; `why`
 *     says what is missing (time, a customer, a cost).
 *   - not-connected: a stream it needs is not supplied at all; `missing`
 *     names it. Never shown as a number.
 *
 * Pure, like `computeReport`: the same facts and `asOf` give the same readout.
 */

export type Status = 'measured' | 'few' | 'refused' | 'not-connected';
export type Reading = { def: Definition; metric: Metric; status: Status; missing: Stream[] };
export type Readout = {
  report: Report;
  readings: Record<string, Reading>;
  connected: Record<Stream, boolean>;
};

/** Below this many cases a rate is shown as "few". */
export const FEW = 20;
/** Percentages whose `n` counts something other than a sample (checks, customers): never "few". */
const NOT_A_SAMPLE = new Set(['covenantHeadroom', 'topCustomerShare']);

const DAY = 86_400_000;
const sum = (xs: Iterable<number>) => {
  let s = 0;
  for (const x of xs) s += x;
  return s;
};
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export function connectedStreams(facts: Facts): Record<Stream, boolean> {
  return {
    payments: true,
    costs: true,
    signups: true,
    activity: true,
    marketing: facts.costs.some((c) => c.category === 'opex.marketing'),
    cash: !!facts.cash,
    visits: facts.visits !== undefined,
    service: facts.service !== undefined,
    incidents: facts.incidents !== undefined,
    deploys: facts.deploys !== undefined,
    headcount: facts.headcount !== undefined && facts.headcount.length > 0,
    loans: facts.loans !== undefined,
    deals: facts.deals !== undefined,
    tickets: facts.tickets !== undefined,
    surveys: facts.surveys !== undefined,
  };
}

/** The figures the catalog adds to the core report, from the same facts. */
export function extendedMetrics(
  facts: Facts,
  report: Report,
  asOf: Date,
): Record<string, Omit<Metric, 'id' | 'label' | 'unit'>> {
  const out: Record<string, Omit<Metric, 'id' | 'label' | 'unit'>> = {};
  const no = (formula: string, why: string, basis: Metric['basis'] = 'derived') => ({
    value: null,
    basis,
    formula,
    why,
  });
  const back = (days: number) => new Date(asOf.getTime() - days * DAY);
  const within = (d: Date, days: number) => d > back(days) && d <= asOf;

  const complete = report.months.filter((m) => monthEnd(m) <= asOf);
  const last = complete.at(-1) ?? null;
  const pnl = last ? report.pnl.find((p) => p.month === last)! : null;
  const moveAt = (m: string) => report.movements.find((x) => x.month === m) ?? null;
  const mv = last ? moveAt(last) : null;
  const M = report.metrics;
  const noMonth = 'No complete month yet.';

  // ── Growth ────────────────────────────────────────────────────────────────
  const idx = last ? report.months.indexOf(last) : -1;
  const ends = report.movements.map((m) => m.endMrr);
  const cmgr = (i: number) =>
    i >= 3 && ends[i - 3]! > 0 && ends[i]! > 0
      ? ((ends[i]! / ends[i - 3]!) ** (1 / 3) - 1) * 100
      : null;
  out.cmgr3 =
    idx >= 0 && cmgr(idx) !== null
      ? {
          value: cmgr(idx),
          basis: 'derived',
          formula: `(MRR at the end of ${last} ÷ MRR three months earlier)^(1/3) − 1.`,
          series: report.months.map((m, i) => ({ month: m, value: cmgr(i) })),
        }
      : no(
          '(MRR now ÷ MRR three months earlier)^(1/3) − 1.',
          'Needs recurring revenue at the end of the month three months before the last complete one.',
        );

  const yearEnd = last ? new Date(monthEnd(last).getTime() - 1) : null;
  const yearAgo = yearEnd
    ? new Date(Date.UTC(yearEnd.getUTCFullYear() - 1, yearEnd.getUTCMonth() + 1, 1) - 1)
    : null;
  const mrrThen = yearAgo ? sum(mrrByCustomer(facts.payments, yearAgo).values()) : 0;
  const mrrLast = yearEnd ? sum(mrrByCustomer(facts.payments, yearEnd).values()) : 0;
  out.yoyGrowth =
    mrrThen > 0
      ? {
          value: (mrrLast / mrrThen - 1) * 100,
          basis: 'derived',
          formula: `MRR at the end of ${last} ÷ MRR a year earlier − 1.`,
        }
      : no(
          'MRR at the last month end ÷ MRR a year earlier − 1.',
          'Needs recurring revenue a full year before the last complete month.',
        );

  const rev = pnl?.revenue ?? 0;
  const oneTime = M.nonRecurringRevenue.value ?? 0;
  out.recurringShare =
    pnl && rev > 0
      ? {
          value: ((rev - oneTime) / rev) * 100,
          basis: 'derived',
          formula: `(Revenue − one-time revenue) ÷ revenue, ${last}.`,
        }
      : no('Recurring revenue ÷ all revenue.', last ? `No revenue in ${last}.` : noMonth);

  const fromMoves = (pick: (m: NonNullable<typeof mv>) => number, formula: string) =>
    mv
      ? {
          value: pick(mv),
          basis: 'measured' as const,
          formula: `${formula}, ${last}.`,
          series: report.movements.map((m) => ({ month: m.month, value: pick(m) })),
        }
      : no(formula, noMonth);
  out.newMrr = fromMoves((m) => m.newMrr, 'MRR from customers who had never paid before');
  out.expansionMrr = fromMoves(
    (m) => m.expansion,
    'MRR added by customers paying more than the month before',
  );
  out.lostMrr = fromMoves(
    (m) => m.contraction + m.churned,
    'MRR lost to cancellations and downgrades',
  );

  const byCustomer = mrrByCustomer(facts.payments, asOf);
  const mrrNow = sum(byCustomer.values());
  out.topCustomerShare =
    mrrNow > 0
      ? {
          value: (Math.max(...byCustomer.values()) / mrrNow) * 100,
          basis: 'derived',
          n: byCustomer.size,
          formula: "The largest customer's MRR ÷ all MRR, today.",
        }
      : no("The largest customer's MRR ÷ all MRR.", 'No recurring revenue today.');

  // ── Margin and burn ───────────────────────────────────────────────────────
  out.grossProfit = pnl
    ? {
        value: pnl.revenue - pnl.cogs,
        basis: 'derived',
        formula: `Revenue − cost of revenue, ${last}.`,
        series: report.pnl.map((p) => ({ month: p.month, value: p.revenue - p.cogs })),
      }
    : no('Revenue − cost of revenue.', noMonth);
  out.operatingMargin =
    pnl && rev > 0
      ? {
          value: ((pnl.revenue - pnl.cogs - pnl.opex) / pnl.revenue) * 100,
          basis: 'derived',
          formula: `(Revenue − all costs) ÷ revenue, ${last}.`,
          series: report.pnl.map((p) => ({
            month: p.month,
            value: p.revenue > 0 ? ((p.revenue - p.cogs - p.opex) / p.revenue) * 100 : null,
          })),
        }
      : no('(Revenue − all costs) ÷ revenue.', last ? `No revenue in ${last}.` : noMonth);

  const lastThree = complete.slice(-3);
  const quarterBurn = sum(
    lastThree
      .map((m) => report.pnl.find((p) => p.month === m)!)
      .map((p) => p.cogs + p.opex - p.revenue),
  );
  const firstOfThree = lastThree[0] ? moveAt(lastThree[0]) : null;
  const netNewArr = mv && firstOfThree ? (mv.endMrr - firstOfThree.startMrr) * 12 : 0;
  out.burnMultiple =
    lastThree.length < 3
      ? no(
          'Net burn over three complete months ÷ net new ARR over them.',
          'Needs three complete months.',
        )
      : quarterBurn <= 0
        ? no(
            'Net burn over three complete months ÷ net new ARR over them.',
            'Not burning cash over the last three months.',
          )
        : netNewArr <= 0
          ? no(
              'Net burn over three complete months ÷ net new ARR over them.',
              'ARR did not grow over the last three months: the burn bought no new recurring revenue.',
            )
          : {
              value: quarterBurn / netNewArr,
              basis: 'derived',
              formula: `Net burn ${lastThree[0]}–${last} ÷ net new ARR over the same months.`,
            };

  const prevThree = complete.slice(-6, -3);
  const marketingIn = (months: string[]) =>
    sum(
      facts.costs
        .filter((c) => c.category === 'opex.marketing')
        .map((c) => sum(months.map((m) => accrued(c, monthStart(m), monthEnd(m))))),
    );
  const priorMarketing = marketingIn(prevThree);
  out.magicNumber =
    prevThree.length < 3 || lastThree.length < 3
      ? no(
          'Net new ARR over the last three complete months ÷ marketing cost over the three before.',
          'Needs six complete months.',
        )
      : priorMarketing <= 0
        ? no(
            'Net new ARR over the last three complete months ÷ marketing cost over the three before.',
            `No marketing cost recorded ${prevThree[0]}–${prevThree.at(-1)}.`,
          )
        : {
            value: netNewArr / priorMarketing,
            basis: 'derived',
            formula: `Net new ARR ${lastThree[0]}–${last} ÷ marketing cost ${prevThree[0]}–${prevThree.at(-1)}.`,
          };

  // ── Retention ─────────────────────────────────────────────────────────────
  out.revenueChurn =
    mv && mv.startMrr > 0
      ? {
          value: ((mv.churned + mv.contraction) / mv.startMrr) * 100,
          basis: 'derived',
          formula: `(Churned + contracted MRR) ÷ MRR at the start of ${last}.`,
        }
      : no(
          "(Churned + contracted MRR) ÷ MRR at the month's start.",
          'No recurring revenue at the start of the last complete month.',
        );
  const recentPay = facts.payments.filter((p) => within(p.at, 90));
  const paid = sum(recentPay.filter((p) => p.amount > 0).map((p) => p.amount));
  const refunded = sum(recentPay.filter((p) => p.amount < 0).map((p) => -p.amount));
  out.refundRate =
    paid > 0
      ? {
          value: (refunded / paid) * 100,
          basis: 'measured',
          n: recentPay.filter((p) => p.amount > 0).length,
          formula: 'Refunded ÷ paid, last 90 days.',
        }
      : no('Refunded ÷ paid, last 90 days.', 'Nothing was paid in the last 90 days.', 'measured');

  // ── Marketing and funnel ──────────────────────────────────────────────────
  const inLast = <T>(xs: readonly T[], at: (x: T) => Date) =>
    last ? xs.filter((x) => at(x) >= monthStart(last) && at(x) < monthEnd(last)) : [];
  const marketing = last ? marketingIn([last]) : 0;
  const signupsLast = inLast(facts.signups, (s) => s.at).length;
  out.marketingSpend = last
    ? {
        value: marketing,
        basis: 'measured',
        formula: `Marketing costs accrued in ${last}.`,
        series: report.months.map((m) => ({ month: m, value: marketingIn([m]) })),
      }
    : no('Marketing costs in the last complete month.', noMonth);
  out.costPerSignup =
    last && marketing > 0 && signupsLast > 0
      ? {
          value: marketing / signupsLast,
          basis: 'derived',
          n: signupsLast,
          formula: `Marketing cost ÷ sign-ups, ${last}.`,
        }
      : no(
          'Marketing cost ÷ sign-ups.',
          !last
            ? noMonth
            : marketing <= 0
              ? `No marketing cost recorded for ${last}.`
              : `No sign-up in ${last}.`,
        );
  const visits = facts.visits ?? [];
  const visitsLast = inLast(visits, (v) => v.at).length;
  out.visits = last
    ? {
        value: visitsLast,
        basis: 'measured',
        formula: `Visits in ${last}.`,
        series: report.months.map((m) => ({
          month: m,
          value: visits.filter((v) => v.at >= monthStart(m) && v.at < monthEnd(m)).length,
        })),
      }
    : no('Visits in the last complete month.', noMonth, 'measured');
  out.visitToSignup =
    visitsLast > 0
      ? {
          value: (signupsLast / visitsLast) * 100,
          basis: 'derived',
          n: visitsLast,
          formula: `Sign-ups ÷ visits, ${last}.`,
        }
      : no('Sign-ups ÷ visits.', last ? `No visit recorded in ${last}.` : noMonth);

  // ── Sales pipeline ────────────────────────────────────────────────────────
  const deals = facts.deals ?? [];
  const open = deals.filter((x) => !x.closed || x.closed > asOf);
  out.pipeline = {
    value: sum(open.map((x) => x.value)),
    basis: 'measured',
    n: open.length,
    formula: 'Yearly value of the deals open today.',
  };
  const closed = deals.filter((x) => x.closed && within(x.closed, 180));
  const won = closed.filter((x) => x.won);
  out.winRate = closed.length
    ? {
        value: (won.length / closed.length) * 100,
        basis: 'measured',
        n: closed.length,
        formula: 'Won ÷ closed, deals closed in the last 180 days.',
      }
    : no('Won ÷ closed, last 180 days.', 'No deal closed in the last 180 days.', 'measured');
  const cycle = median(won.map((x) => (x.closed!.getTime() - x.opened.getTime()) / DAY));
  out.salesCycle =
    cycle !== null
      ? {
          value: cycle,
          basis: 'measured',
          n: won.length,
          formula: 'Median days from opening to winning, deals won in the last 180 days.',
        }
      : no('Median days from opening to winning.', 'No deal won in the last 180 days.', 'measured');
  out.dealSize = won.length
    ? {
        value: sum(won.map((x) => x.value)) / won.length,
        basis: 'measured',
        n: won.length,
        formula: 'Average yearly value of deals won in the last 180 days.',
      }
    : no('Average yearly value of deals won.', 'No deal won in the last 180 days.', 'measured');

  // ── Engagement ───────────────────────────────────────────────────────────────
  const days = new Map<string, Set<string>>();
  for (const a of facts.activity) {
    if (!days.has(a.actor)) days.set(a.actor, new Set());
    days.get(a.actor)!.add(dayKey(a.at));
  }
  const fresh = facts.signups.filter((s) => s.at > back(37) && s.at <= back(7));
  const activated = fresh.filter((s) => {
    const seen = days.get(s.actor);
    if (!seen) return false;
    let n = 0;
    for (let i = 0; i < 7; i++) if (seen.has(dayKey(new Date(s.at.getTime() + i * DAY)))) n++;
    return n >= 2;
  }).length;
  out.activation = fresh.length
    ? {
        value: (activated / fresh.length) * 100,
        basis: 'measured',
        n: fresh.length,
        formula:
          'Sign-ups of 7–37 days ago active on two or more days of their first seven ÷ all of them.',
      }
    : no(
        'Sign-ups of 7–37 days ago active on 2+ days of their first week ÷ all of them.',
        'Nobody signed up 7–37 days ago.',
        'measured',
      );

  const prev = complete.at(-2) ?? null;
  const row = prev ? report.cohorts.find((c) => c.month === prev) : null;
  out.returnNextMonth =
    row && row.size > 0 && row.active[1] !== undefined
      ? {
          value: (row.active[1] / row.size) * 100,
          basis: 'measured',
          n: row.size,
          formula: `People who started in ${prev} and were active in ${last} ÷ all who started in ${prev}.`,
          series: report.cohorts.map((c) => ({
            month: c.month,
            value: c.size > 0 && c.active[1] !== undefined ? (c.active[1] / c.size) * 100 : null,
          })),
        }
      : no(
          'Started in the month before last and active last month ÷ all who started then.',
          prev ? `Nobody started in ${prev}.` : 'Needs two complete months.',
          'measured',
        );

  const served = new Set(facts.activity.filter((a) => within(a.at, 365)).map((a) => a.actor));
  out.peopleServed = {
    value: served.size,
    basis: 'measured',
    formula: 'Distinct people active in the last 365 days.',
  };

  // ── AI economics ──────────────────────────────────────────────────────────
  const ai = pnl?.byCategory['cogs.ai'] ?? 0;
  const activeLast = new Set(inLast(facts.activity, (a) => a.at).map((a) => a.actor)).size;
  out.aiCost = pnl
    ? {
        value: ai,
        basis: 'measured',
        formula: `AI model cost accrued in ${last}.`,
        series: report.pnl.map((p) => ({ month: p.month, value: p.byCategory['cogs.ai'] ?? 0 })),
      }
    : no('AI model cost in the last complete month.', noMonth, 'measured');
  out.aiCostPerActive =
    pnl && activeLast > 0
      ? {
          value: ai / activeLast,
          basis: 'derived',
          n: activeLast,
          formula: `AI model cost in ${last} ÷ the ${activeLast} people active in it.`,
        }
      : no(
          'AI model cost ÷ people active, last complete month.',
          last ? `Nobody was active in ${last}.` : noMonth,
        );
  out.aiCostShare =
    pnl && rev > 0
      ? { value: (ai / rev) * 100, basis: 'derived', formula: `AI model cost ÷ revenue, ${last}.` }
      : no('AI model cost ÷ revenue.', last ? `No revenue in ${last}.` : noMonth);

  // ── Reliability ───────────────────────────────────────────────────────────
  const svc = (facts.service ?? []).filter(
    (s) => s.day > dayKey(back(30)) && s.day <= dayKey(asOf),
  );
  const requests = sum(svc.map((s) => s.requests));
  const failed = sum(svc.map((s) => s.failed));
  out.availability =
    requests > 0
      ? {
          value: ((requests - failed) / requests) * 100,
          basis: 'measured',
          n: requests,
          formula: 'Requests served without error ÷ all requests, last 30 days.',
        }
      : no(
          'Requests served without error ÷ all requests.',
          'No request recorded in the last 30 days.',
          'measured',
        );
  out.errorRate =
    requests > 0
      ? {
          value: (failed / requests) * 100,
          basis: 'measured',
          n: requests,
          formula: 'Failed requests ÷ all requests, last 30 days.',
        }
      : no(
          'Failed requests ÷ all requests.',
          'No request recorded in the last 30 days.',
          'measured',
        );
  const p95s = svc.map((s) => s.p95Ms).filter((v): v is number => typeof v === 'number');
  out.p95 = p95s.length
    ? {
        value: Math.max(...p95s),
        basis: 'measured',
        n: p95s.length,
        formula: "The slowest day's 95th-percentile response time, last 30 days.",
      }
    : no(
        "The slowest day's 95th-percentile response time.",
        'No response time recorded in the last 30 days.',
        'measured',
      );
  const incidents = facts.incidents ?? [];
  out.incidents = {
    value: incidents.filter((i) => within(i.start, 30)).length,
    basis: 'measured',
    formula: 'Incidents that started in the last 30 days.',
  };
  const restore = median(
    incidents
      .filter((i) => within(i.start, 90) && i.end)
      .map((i) => (i.end!.getTime() - i.start.getTime()) / 3_600_000),
  );
  out.mttr =
    restore !== null
      ? {
          value: restore,
          basis: 'measured',
          n: incidents.filter((i) => within(i.start, 90) && i.end).length,
          formula: 'Median hours from start to end, incidents of the last 90 days.',
        }
      : no(
          "Median hours from an incident's start to its end.",
          'No incident ended in the last 90 days.',
          'measured',
        );
  const deploys = facts.deploys ?? [];
  out.deployFrequency = {
    value: deploys.filter((x) => within(x.at, 28)).length / 4,
    basis: 'measured',
    formula: 'Releases in the last 28 days ÷ 4.',
  };
  const recentDeploys = deploys.filter((x) => within(x.at, 90));
  out.changeFailure = recentDeploys.length
    ? {
        value: (recentDeploys.filter((x) => x.failed).length / recentDeploys.length) * 100,
        basis: 'measured',
        n: recentDeploys.length,
        formula: 'Releases undone or hot-fixed ÷ all releases, last 90 days.',
      }
    : no(
        'Releases undone or hot-fixed ÷ all releases.',
        'No release in the last 90 days.',
        'measured',
      );

  // ── Support and satisfaction ──────────────────────────────────────────────
  const answers = (facts.surveys ?? []).filter((s) => within(s.at, 90));
  out.nps = answers.length
    ? {
        value:
          ((answers.filter((s) => s.score >= 9).length -
            answers.filter((s) => s.score <= 6).length) /
            answers.length) *
          100,
        basis: 'measured',
        n: answers.length,
        formula: 'Share answering 9–10 − share answering 0–6, last 90 days.',
      }
    : no(
        'Share answering 9–10 − share answering 0–6.',
        'No answer in the last 90 days.',
        'measured',
      );
  const tickets = (facts.tickets ?? []).filter((t) => within(t.opened, 30));
  const reply = median(
    tickets
      .filter((t) => t.firstReply)
      .map((t) => (t.firstReply!.getTime() - t.opened.getTime()) / 3_600_000),
  );
  out.firstReply =
    reply !== null
      ? {
          value: reply,
          basis: 'measured',
          n: tickets.filter((t) => t.firstReply).length,
          formula: 'Median hours to the first answer, requests of the last 30 days.',
        }
      : no(
          'Median hours to the first answer.',
          'No answered request in the last 30 days.',
          'measured',
        );
  const mau = M.mau.value ?? 0;
  out.ticketsPerActive =
    mau > 0
      ? {
          value: (tickets.length / mau) * 100,
          basis: 'derived',
          n: mau,
          formula: 'Support requests in the last 30 days ÷ monthly active people × 100.',
        }
      : no(
          'Support requests ÷ monthly active people × 100.',
          'Nobody was active in the last 30 days.',
        );

  // ── Team ──────────────────────────────────────────────────────────────────
  const team = [...(facts.headcount ?? [])]
    .filter((h) => h.at <= asOf)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .at(-1);
  const fte = team?.fte ?? 0;
  out.headcount = team
    ? {
        value: fte,
        basis: 'assumed',
        formula: `Full-time equivalents entered for ${dayKey(team.at)}.`,
      }
    : no('Full-time equivalents.', 'No team size entered.', 'assumed');
  out.arrPerFte =
    fte > 0
      ? {
          value: (M.arr.value ?? 0) / fte,
          basis: 'derived',
          formula: 'Annual run rate ÷ full-time equivalents.',
        }
      : no('Annual run rate ÷ full-time equivalents.', 'No team size entered.');
  out.burnPerFte =
    fte > 0 && M.netBurn.value !== null
      ? {
          value: M.netBurn.value / fte,
          basis: 'derived',
          formula: `Net burn in ${last} ÷ full-time equivalents.`,
        }
      : no('Net burn ÷ full-time equivalents.', fte > 0 ? noMonth : 'No team size entered.');

  // ── Cash and debt ─────────────────────────────────────────────────────────
  out.cash = facts.cash
    ? {
        value: facts.cash.balance,
        basis: 'assumed',
        formula: `Bank balance entered for ${dayKey(facts.cash.at)}.`,
      }
    : no('The latest bank balance entered.', 'No bank balance entered.', 'assumed');
  const costsLast = pnl ? pnl.cogs + pnl.opex : 0;
  out.selfFunding =
    pnl && costsLast > 0
      ? {
          value: (pnl.revenue / costsLast) * 100,
          basis: 'derived',
          formula: `Revenue ÷ all costs, ${last}.`,
          series: report.pnl.map((p) => ({
            month: p.month,
            value: p.cogs + p.opex > 0 ? (p.revenue / (p.cogs + p.opex)) * 100 : null,
          })),
        }
      : no('Revenue ÷ all costs.', last ? `No cost recorded in ${last}.` : noMonth);
  const loans = currentLoans(facts.loans, asOf);
  const debt = sum(loans.map((l) => l.balance));
  const service = sum(loans.map((l) => l.service ?? 0));
  out.debt = {
    value: debt,
    basis: 'assumed',
    n: loans.length,
    formula: `Latest balances of ${loans.length} loan(s), as entered.`,
  };
  out.debtService = {
    value: service,
    basis: 'assumed',
    n: loans.length,
    formula: 'Monthly interest and principal of every loan, as entered.',
  };
  out.cashToDebt =
    facts.cash && debt > 0
      ? { value: facts.cash.balance / debt, basis: 'derived', formula: 'Cash ÷ debt outstanding.' }
      : no(
          'Cash ÷ debt outstanding.',
          !facts.cash ? 'No bank balance entered.' : 'No debt outstanding.',
        );
  out.dscr =
    pnl && service > 0
      ? {
          value: (pnl.revenue - pnl.cogs - pnl.opex) / service,
          basis: 'derived',
          formula: `(Revenue − all costs) in ${last} ÷ monthly debt service.`,
        }
      : no(
          '(Revenue − all costs) ÷ monthly debt service.',
          !pnl ? noMonth : 'No debt service entered.',
        );

  const tests = covenantTestsFor(facts, report, asOf);
  const what = (t: CovenantTest) =>
    `${t.lender}: ${t.kind === 'minCash' ? 'cash ≥ minimum' : t.kind === 'minRunwayMonths' ? `runway ≥ ${t.threshold} months` : 'MRR ≥ minimum'}`;
  const checked = tests
    .filter((t) => t.headroom !== null)
    .sort((a, b) => a.headroom! - b.headroom!);
  const worst = tightest(tests);
  out.covenantHeadroom = worst
    ? {
        value: worst.headroom! * 100,
        basis: 'derived',
        n: checked.length,
        formula: `Tightest of ${checked.length} covenant check(s): ${what(worst)}. Others: ${
          checked
            .slice(1)
            .map((c) => `${what(c)} ${Math.round(c.headroom! * 100)}%`)
            .join('; ') || 'none'
        }.`,
      }
    : no(
        "The smallest margin above any lender's minimum, as a share of it.",
        loans.length
          ? 'No covenant that can be checked with the figures entered.'
          : 'No loan entered.',
      );

  return out;
}

/** Every covenant in the loans entered, tested with the working shown (`covenants.ts`). */
export function covenantTestsFor(facts: Facts, report: Report, asOf: Date): CovenantTest[] {
  const complete = report.months.filter((m) => monthEnd(m) <= asOf);
  const burn = averageNetBurn(report.pnl, complete).value;
  const M = report.metrics;
  return covenantTests(currentLoans(facts.loans, asOf), {
    cash: facts.cash,
    runway: M.runway.value,
    runwayWhy: M.runway.why,
    burn3: burn,
    mrr: M.mrr.value ?? 0,
    payingCustomers: M.payingCustomers.value ?? 0,
  });
}

/** Every catalog figure for `facts` at `asOf`, with its status. */
export function readout(given: Facts, asOf: Date, count = 12): Readout {
  const facts = unified(given);
  const report = computeReport(facts, asOf, count);
  const extra = extendedMetrics(facts, report, asOf);
  const connected = connectedStreams(facts);
  const readings: Record<string, Reading> = {};
  for (const def of CATALOG) {
    const core = (report.metrics as Record<string, Metric | undefined>)[def.id];
    const got =
      core ??
      (extra[def.id] ? { id: def.id, label: def.label, unit: def.unit, ...extra[def.id]! } : null);
    const missing = def.needs.filter((s) => !connected[s]);
    const base: Metric = got
      ? { ...got, id: def.id, label: def.label, unit: def.unit }
      : {
          id: def.id,
          label: def.label,
          unit: def.unit,
          value: null,
          basis: 'derived',
          formula: def.formula,
          why: 'Not computed.',
        };
    if (missing.length) {
      readings[def.id] = {
        def,
        metric: { ...base, value: null, series: undefined, why: `Needs: ${missing.join(', ')}.` },
        status: 'not-connected',
        missing,
      };
      continue;
    }
    const value = base.value;
    const status: Status =
      value === null || !Number.isFinite(value)
        ? 'refused'
        : base.unit === 'percent' &&
            base.n !== undefined &&
            base.n < FEW &&
            !NOT_A_SAMPLE.has(def.id)
          ? 'few'
          : 'measured';
    readings[def.id] = {
      def,
      metric: status === 'refused' ? { ...base, value: null } : base,
      status,
      missing,
    };
  }
  return { report, readings, connected };
}
