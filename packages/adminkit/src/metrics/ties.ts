import { averageNetBurn, monthEnd } from './compute.js';
import type { Readout } from './readout.js';

/**
 * TIES: does the pack agree with itself?
 *
 * Investors' and lenders' most named diligence fault is numbers that do not
 * tie: "your deck says $2M in ARR, but your model shows $1.5M" (a16z), a
 * covenant figure that does not reconcile to the reported results (Davis
 * Polk). Before a pack goes out, every figure that is stated twice, or that
 * one statement implies from another, is recomputed the other way and
 * compared. A tie that fails says by how much and where.
 *
 * Each check recomputes from the statements (P&L, MRR movements), not from
 * the figure it checks, so a slip in either place shows. Money is compared
 * to the minor unit (rounding to one cent); ratios to a hundredth of a
 * point.
 */

export type Tie = {
  id: string;
  /** What should be equal, in words. */
  claim: string;
  left: number;
  right: number;
  unit: 'money' | 'percent' | 'months';
  ok: boolean;
  /** Where to look when it fails. */
  where: string;
};

const MONEY = 1;
const PCT = 0.01;

export function ties(r: Readout): Tie[] {
  const rep = r.report;
  const M = rep.metrics;
  const out: Tie[] = [];
  const add = (t: Omit<Tie, 'ok'>, tolerance: number) =>
    out.push({ ...t, ok: Math.abs(t.left - t.right) <= tolerance });

  // ARR is MRR × 12, everywhere it is stated.
  if (M.arr.value !== null && M.mrr.value !== null)
    add(
      {
        id: 'arr',
        claim: 'Annual run rate = MRR × 12',
        left: M.arr.value,
        right: M.mrr.value * 12,
        unit: 'money',
        where: 'Headline ARR against MRR',
      },
      MONEY,
    );

  // Each month's MRR bridge adds up, and each month starts where the last ended.
  rep.movements.forEach((m, i) => {
    add(
      {
        id: `bridge-${m.month}`,
        claim: `MRR ${m.month}: start + new + expansion + returning − contraction − churn = end`,
        left: m.startMrr + m.newMrr + m.expansion + m.reactivation - m.contraction - m.churned,
        right: m.endMrr,
        unit: 'money',
        where: `MRR movements, ${m.month}`,
      },
      MONEY,
    );
    const prev = rep.movements[i - 1];
    if (prev)
      add(
        {
          id: `carry-${m.month}`,
          claim: `MRR at the start of ${m.month} = MRR at the end of ${prev.month}`,
          left: m.startMrr,
          right: prev.endMrr,
          unit: 'money',
          where: `MRR movements, ${prev.month} → ${m.month}`,
        },
        MONEY,
      );
  });

  // Headline figures for the last complete month = the P&L's line for it.
  const asOf = new Date(rep.asOf);
  const complete = rep.months.filter((m) => monthEnd(m) <= asOf);
  const last = complete.at(-1);
  const pl = last ? rep.pnl.find((p) => p.month === last) : undefined;
  if (pl) {
    if (M.revenue.value !== null)
      add(
        {
          id: 'revenue',
          claim: `Revenue ${last} = the P&L's revenue for ${last}`,
          left: M.revenue.value,
          right: pl.revenue,
          unit: 'money',
          where: 'Headline revenue against the P&L',
        },
        MONEY,
      );
    if (M.netBurn.value !== null)
      add(
        {
          id: 'burn',
          claim: `Net burn ${last} = P&L costs − revenue`,
          left: M.netBurn.value,
          right: pl.cogs + pl.opex - pl.revenue,
          unit: 'money',
          where: 'Headline net burn against the P&L',
        },
        MONEY,
      );
    if (M.grossMargin.value !== null && pl.revenue > 0)
      add(
        {
          id: 'margin',
          claim: `Gross margin ${last} = (P&L revenue − cost of revenue) ÷ revenue`,
          left: M.grossMargin.value,
          right: ((pl.revenue - pl.cogs) / pl.revenue) * 100,
          unit: 'percent',
          where: 'Headline gross margin against the P&L',
        },
        PCT,
      );
    const byCat = Object.values(pl.byCategory).reduce((a, b) => a + (b ?? 0), 0);
    add(
      {
        id: 'costs',
        claim: `P&L ${last}: cost lines add up to cost of revenue + operating costs`,
        left: byCat,
        right: pl.cogs + pl.opex,
        unit: 'money',
        where: `P&L cost lines, ${last}`,
      },
      MONEY,
    );
  }

  // Runway = cash ÷ the average burn the P&L shows.
  const burn = averageNetBurn(rep.pnl, complete).value;
  const cash = r.readings.cash?.metric.value ?? null;
  if (M.runway.value !== null && burn && cash !== null)
    add(
      {
        id: 'runway',
        claim: 'Runway = cash ÷ average net burn of the last three complete months (from the P&L)',
        left: M.runway.value,
        right: cash / burn,
        unit: 'months',
        where: 'Runway against cash and the P&L',
      },
      PCT,
    );

  return out;
}

export const tiesOk = (ts: readonly Tie[]) => ts.every((t) => t.ok);
