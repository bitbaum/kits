import { FEW, type Status } from './readout.js';

/**
 * USAGE ECONOMICS BY PLAN: what one person on a plan costs in model calls,
 * at the middle and at the heavy end, and what the plan leaves after its
 * variable costs. The question an owner asks before changing a cap or a price
 * ("measure plan economics before changing caps or pricing").
 *
 * Input is per person over ONE window (an app's adapter decides which), in
 * one currency's minor units, like every other fact here. The kit never
 * converts and never fills a gap:
 *
 *   - median: from one person up; marked `few` under `FEW` people;
 *   - p90: refused under 10 people, p99 under 100 (a percentile of fewer
 *     people than its rank needs is the maximum wearing a costume);
 *   - contribution: revenue minus model cost minus payment fees (shared out by
 *     revenue) minus support (shared out by people). Fees `undefined` is
 *     `not-connected`, never zero; support `undefined` is said in `why` and
 *     not taken off, because nothing is guessed.
 */
export type PersonUse = { plan: string; revenue: number; modelCost: number };

/** Totals over the same window, for every plan together. `undefined`: the app does not supply it. */
export type VariableCosts = { paymentFees?: number; support?: number };

export type EconomicsFigure = { value: number | null; status: Status; n: number; why?: string };

export type PlanEconomics = {
  plan: string;
  people: number;
  revenue: number;
  modelCost: number;
  medianCost: EconomicsFigure;
  p90Cost: EconomicsFigure;
  p99Cost: EconomicsFigure;
  /** Revenue minus variable costs, for the plan as a whole. */
  contribution: EconomicsFigure;
  /** The same, per person on the plan. */
  contributionPerPerson: EconomicsFigure;
};

/** Nearest-rank percentile of a sorted list; `p` in (0, 1]. */
export function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const rank = Math.ceil(p * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!;
}

function median(sorted: readonly number[]): number | null {
  if (!sorted.length) return null;
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m]! : (sorted[m - 1]! + sorted[m]!) / 2;
}

const NEEDS = { p90: 10, p99: 100 } as const;

function costFigure(sorted: readonly number[], which: 'median' | 'p90' | 'p99'): EconomicsFigure {
  const n = sorted.length;
  if (n === 0)
    return { value: null, status: 'refused', n, why: 'Nobody on this plan in the window.' };
  if (which !== 'median' && n < NEEDS[which])
    return {
      value: null,
      status: 'refused',
      n,
      why: `Needs ${NEEDS[which]} people on the plan; ${n} so far.`,
    };
  const value =
    which === 'median' ? median(sorted) : percentile(sorted, which === 'p90' ? 0.9 : 0.99);
  return { value, status: n < FEW ? 'few' : 'measured', n };
}

export function planEconomics(
  people: readonly PersonUse[],
  costs: VariableCosts = {},
): PlanEconomics[] {
  const plans = [...new Set(people.map((p) => p.plan))].sort();
  const totalRevenue = people.reduce((s, p) => s + p.revenue, 0);
  return plans.map((plan) => {
    const on = people.filter((p) => p.plan === plan);
    const sorted = on.map((p) => p.modelCost).sort((a, b) => a - b);
    const revenue = on.reduce((s, p) => s + p.revenue, 0);
    const modelCost = on.reduce((s, p) => s + p.modelCost, 0);
    const n = on.length;
    let contribution: EconomicsFigure;
    if (costs.paymentFees === undefined) {
      contribution = {
        value: null,
        status: 'not-connected',
        n,
        why: 'Needs payment fees (cost category cogs.payments).',
      };
    } else {
      const fees = totalRevenue > 0 ? costs.paymentFees * (revenue / totalRevenue) : 0;
      const support =
        costs.support === undefined ? 0 : costs.support * (n / Math.max(1, people.length));
      const value = Math.round(revenue - modelCost - fees - support);
      contribution = {
        value,
        status: n < FEW ? 'few' : 'measured',
        n,
        ...(costs.support === undefined
          ? { why: 'Support cost is not connected and is not taken off.' }
          : {}),
      };
    }
    const perPerson: EconomicsFigure =
      contribution.value === null || n === 0
        ? { ...contribution, value: null }
        : { ...contribution, value: Math.round(contribution.value / n) };
    return {
      plan,
      people: n,
      revenue,
      modelCost,
      medianCost: costFigure(sorted, 'median'),
      p90Cost: costFigure(sorted, 'p90'),
      p99Cost: costFigure(sorted, 'p99'),
      contribution,
      contributionPerPerson: perPerson,
    };
  });
}
