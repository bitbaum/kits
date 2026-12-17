import { monthEnd } from './compute.js';
import type { Report } from './types.js';

/**
 * PLAN AGAINST ACTUAL.
 *
 * Readers from Series A on, lenders and foundations ask for the figures
 * against a plan: "Actuals, change on last year and against target" (Bain
 * Capital Ventures), cash, burn and runway "against budget" (Runway Growth),
 * actuals "with a variance column" (Hewlett); see
 * docs/product/executive-portal-research-2026-12-14.md.
 *
 * The plan is entered once, in plain terms: "revenue 2'000 a month from
 * January to June". A later line wins where two cover the same month, so a
 * re-plan is a new line, and the old one stays visible. Actuals come only
 * from the report (`computeReport`): the P&L's complete months and the MRR
 * at each month's end. The month still running has no actual yet; it is
 * shown as running, never compared.
 *
 * The net result is planned directly, or derived from planned revenue, cost
 * of revenue and operating costs when all three are there; `planFrom` says
 * which. Money in minor units, like the report.
 */

export type PlanFigure = 'revenue' | 'cogs' | 'opex' | 'netResult' | 'mrr';
export const PLAN_FIGURES: readonly PlanFigure[] = ['revenue', 'cogs', 'opex', 'netResult', 'mrr'];
/** Which way is better for the business: more revenue, less cost. */
export const LOWER_IS_BETTER_PLAN: ReadonlySet<PlanFigure> = new Set(['cogs', 'opex']);

export type PlanLine = {
  id: string;
  figure: PlanFigure;
  /** Per month, minor units. Only the net result may be negative (a planned loss). */
  amount: number;
  /** First month, `YYYY-MM`. */
  from: string;
  /** Last month, inclusive; absent: open-ended. */
  until?: string | null;
};

export type PlanCell = {
  plan: number | null;
  /** `entered`: a plan line; `derived`: revenue − cost of revenue − operating costs, all planned. */
  planFrom: 'entered' | 'derived' | null;
  /** null while the month is running. */
  actual: number | null;
  /** actual − plan, when both exist. */
  variance: number | null;
  /** variance ÷ |plan|, when the plan is not zero. */
  ratio: number | null;
  /** Whether the variance is in the business's favour; null when there is none. */
  better: boolean | null;
};

export type PlanMonth = { month: string; complete: boolean; cells: Record<PlanFigure, PlanCell> };
export type PlanReport = {
  months: PlanMonth[];
  /** Flows summed over the complete months that have both a plan and an actual; MRR is a state and is left out. */
  total: Record<Exclude<PlanFigure, 'mrr'>, PlanCell & { months: number }>;
};

export const isMonth = (text: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

/** The plan for one figure in one month: the latest line covering it. */
export function planned(
  lines: readonly PlanLine[],
  figure: PlanFigure,
  month: string,
): number | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!;
    if (l.figure === figure && l.from <= month && (!l.until || month <= l.until)) return l.amount;
  }
  return null;
}

function cell(
  plan: number | null,
  planFrom: PlanCell['planFrom'],
  actual: number | null,
  figure: PlanFigure,
): PlanCell {
  const variance = plan !== null && actual !== null ? actual - plan : null;
  const ratio = variance !== null && plan ? variance / Math.abs(plan) : null;
  const better =
    variance === null || variance === 0
      ? null
      : LOWER_IS_BETTER_PLAN.has(figure)
        ? variance < 0
        : variance > 0;
  return { plan, planFrom: plan === null ? null : planFrom, actual, variance, ratio, better };
}

export function planAgainstActual(report: Report, lines: readonly PlanLine[]): PlanReport {
  const asOf = new Date(report.asOf);
  const months = report.months.map((month): PlanMonth => {
    const complete = monthEnd(month) <= asOf;
    const p = report.pnl.find((x) => x.month === month);
    const mv = report.movements.find((x) => x.month === month);
    const actual: Record<PlanFigure, number | null> =
      complete && p
        ? {
            revenue: p.revenue,
            cogs: p.cogs,
            opex: p.opex,
            netResult: p.revenue - p.cogs - p.opex,
            mrr: mv ? mv.endMrr : null,
          }
        : { revenue: null, cogs: null, opex: null, netResult: null, mrr: null };
    const plan = Object.fromEntries(
      PLAN_FIGURES.map((f) => [f, planned(lines, f, month)]),
    ) as Record<PlanFigure, number | null>;
    const derivedNet =
      plan.netResult === null && plan.revenue !== null && plan.cogs !== null && plan.opex !== null
        ? plan.revenue - plan.cogs - plan.opex
        : null;
    const cells = Object.fromEntries(
      PLAN_FIGURES.map((f) =>
        f === 'netResult' && derivedNet !== null
          ? [f, cell(derivedNet, 'derived', actual[f], f)]
          : [f, cell(plan[f], 'entered', actual[f], f)],
      ),
    ) as Record<PlanFigure, PlanCell>;
    return { month, complete, cells };
  });
  const flows = ['revenue', 'cogs', 'opex', 'netResult'] as const;
  const total = Object.fromEntries(
    flows.map((f) => {
      const both = months.filter((m) => m.cells[f].plan !== null && m.cells[f].actual !== null);
      const plan = both.length ? both.reduce((s, m) => s + m.cells[f].plan!, 0) : null;
      const actual = both.length ? both.reduce((s, m) => s + m.cells[f].actual!, 0) : null;
      const anyDerived = both.some((m) => m.cells[f].planFrom === 'derived');
      return [
        f,
        { ...cell(plan, anyDerived ? 'derived' : 'entered', actual, f), months: both.length },
      ];
    }),
  ) as PlanReport['total'];
  return { months, total };
}

/** Whether there is any plan to show. */
export const hasPlan = (r: PlanReport) =>
  r.months.some((m) => PLAN_FIGURES.some((f) => m.cells[f].plan !== null));
