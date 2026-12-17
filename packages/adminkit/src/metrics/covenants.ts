import type { Facts, Loan } from './types.js';

/**
 * COVENANT TESTS, with the working shown.
 *
 * A compliance certificate that only says "in compliance" tells a lender
 * little; what they want is the calculation: the figure tested, its inputs,
 * the threshold, the headroom and the date (Davis Polk on compliance
 * certificates, docs/product/executive-portal-research-2026-12-14.md). One
 * function computes the tests; the headline "covenant headroom" and the
 * lender pack both read it, so they cannot disagree.
 *
 * A test that cannot be computed (no bank balance entered, not burning so no
 * runway) is listed with why, never silently dropped: a lender reading the
 * pack sees every covenant in the agreement.
 *
 * The definitions are this kit's (cash = the bank balance entered; runway =
 * cash ÷ average net burn of the last three complete months; MRR as
 * computed). A loan agreement may define them otherwise; `definition` says
 * which one was used, so the two can be put side by side.
 */

export type CovenantKind = 'minCash' | 'minRunwayMonths' | 'minMrr';

export type CovenantTest = {
  loanId: string;
  lender: string;
  kind: CovenantKind;
  unit: 'money' | 'months';
  threshold: number;
  /** The tested figure, or null when it cannot be computed (see `why`). */
  actual: number | null;
  /** (actual − threshold) ÷ threshold. Below zero: breached. */
  headroom: number | null;
  passes: boolean | null;
  /** The definition of the tested figure this test used. */
  definition: string;
  /** The inputs, each with where it came from. */
  inputs: {
    label: string;
    value: number | null;
    unit: 'money' | 'months' | 'count';
    from: string;
  }[];
  why?: string;
};

export const COVENANT_DEFINITIONS: Record<CovenantKind, string> = {
  minCash: 'Cash: the latest bank balance entered.',
  minRunwayMonths:
    'Runway: cash ÷ average net burn (costs − revenue, accrued) of the last three complete months.',
  minMrr:
    'MRR: recurring payments whose period holds the test date, each counted per month it pays for.',
};

/** The latest entry of each loan up to `asOf`, with a balance left. */
export function currentLoans(loans: Facts['loans'], asOf: Date): Loan[] {
  const latest = new Map<string, Loan>();
  for (const l of loans ?? [])
    if (l.at <= asOf && (!latest.has(l.id) || l.at > latest.get(l.id)!.at)) latest.set(l.id, l);
  return [...latest.values()].filter((l) => l.balance > 0);
}

export function covenantTests(
  loans: readonly Loan[],
  figures: {
    cash: Facts['cash'];
    runway: number | null;
    runwayWhy?: string;
    burn3: number | null;
    mrr: number;
    payingCustomers: number;
  },
): CovenantTest[] {
  const out: CovenantTest[] = [];
  const day = (d: Date) => d.toISOString().slice(0, 10);
  for (const l of loans) {
    const c = l.covenants ?? {};
    const base = { loanId: l.id, lender: l.lender };
    if (c.minCash !== undefined && c.minCash > 0) {
      const actual = figures.cash ? figures.cash.balance : null;
      out.push({
        ...base,
        kind: 'minCash',
        unit: 'money',
        threshold: c.minCash,
        actual,
        headroom: actual === null ? null : (actual - c.minCash) / c.minCash,
        passes: actual === null ? null : actual >= c.minCash,
        definition: COVENANT_DEFINITIONS.minCash,
        inputs: [
          {
            label: 'Bank balance',
            value: actual,
            unit: 'money',
            from: figures.cash ? `entered for ${day(figures.cash.at)}` : 'not entered',
          },
        ],
        ...(actual === null ? { why: 'No bank balance entered.' } : {}),
      });
    }
    if (c.minRunwayMonths !== undefined && c.minRunwayMonths > 0) {
      const actual = figures.runway;
      out.push({
        ...base,
        kind: 'minRunwayMonths',
        unit: 'months',
        threshold: c.minRunwayMonths,
        actual,
        headroom: actual === null ? null : (actual - c.minRunwayMonths) / c.minRunwayMonths,
        passes: actual === null ? null : actual >= c.minRunwayMonths,
        definition: COVENANT_DEFINITIONS.minRunwayMonths,
        inputs: [
          {
            label: 'Bank balance',
            value: figures.cash?.balance ?? null,
            unit: 'money',
            from: figures.cash ? `entered for ${day(figures.cash.at)}` : 'not entered',
          },
          {
            label: 'Average monthly net burn, last three complete months',
            value: figures.burn3,
            unit: 'money',
            from: 'computed from payments and costs',
          },
        ],
        ...(actual === null ? { why: figures.runwayWhy ?? 'Runway cannot be computed.' } : {}),
      });
    }
    if (c.minMrr !== undefined && c.minMrr > 0) {
      out.push({
        ...base,
        kind: 'minMrr',
        unit: 'money',
        threshold: c.minMrr,
        actual: figures.mrr,
        headroom: (figures.mrr - c.minMrr) / c.minMrr,
        passes: figures.mrr >= c.minMrr,
        definition: COVENANT_DEFINITIONS.minMrr,
        inputs: [
          { label: 'MRR', value: figures.mrr, unit: 'money', from: 'computed from payments' },
          {
            label: 'Paying customers',
            value: figures.payingCustomers,
            unit: 'count',
            from: 'computed from payments',
          },
        ],
      });
    }
  }
  return out;
}

/** The tightest computable test, or null. */
export function tightest(tests: readonly CovenantTest[]): CovenantTest | null {
  return (
    [...tests].filter((t) => t.headroom !== null).sort((a, b) => a.headroom! - b.headroom!)[0] ??
    null
  );
}
