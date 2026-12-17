import { CASH_STALE_DAYS } from './costs.js';
import type { CovenantTest } from './covenants.js';
import type { Tie } from './ties.js';
import type { Cash } from './types.js';

/**
 * THE MONEY WATCH: what the owner must hear about before a lender, an investor
 * or the bank account does. Each finding comes from a rule stated here and the
 * kit's own figures; nothing is estimated beyond the arithmetic shown. It runs
 * when a page asks, never on a timer, and calls no model.
 *
 * The rules:
 * - A covenant that fails is urgent. A covenant that is not tested (an input is
 *   missing) is said as such, never read as passing.
 * - A minimum-cash covenant still passing is flagged when cash minus the
 *   threshold is less than SOON_MONTHS of the average net burn of the last
 *   three complete months: at that burn it breaks within that time. A
 *   minimum-runway covenant likewise when runway minus the minimum is under
 *   SOON_MONTHS (runway falls by one month a month at a steady burn).
 *   SOON_MONTHS is our choice, so the lender hears it a quarter ahead
 *   ("Lenders really don't like surprises", TechCrunch, 2020, in the research
 *   doc).
 * - A figure that does not tie is urgent: a pack must not go out with it.
 * - Cash never entered, or older than CASH_STALE_DAYS (the kit's existing rule
 *   in `costs.ts`), makes runway and every cash covenant stale.
 * - Runway under 12 months is CRV's "start raising" line; under 2 months is
 *   Y Combinator's "point of no return" (both cited in `benchmarks.ts`).
 */

export const SOON_MONTHS = 3;
export const RAISE_LINE_MONTHS = 12;
export const NO_RETURN_MONTHS = 2;

export type Finding =
  | { kind: 'covenant-broken'; test: CovenantTest }
  | { kind: 'covenant-soon'; test: CovenantTest; months: number; burn: number | null }
  | { kind: 'covenant-untested'; test: CovenantTest }
  | { kind: 'ties-broken'; broken: Tie[] }
  | { kind: 'cash-missing' }
  | { kind: 'cash-stale'; days: number }
  | { kind: 'runway-short'; months: number; line: 'no-return' | 'raise' };

export type WatchInput = {
  tests: readonly CovenantTest[];
  tieList: readonly Tie[];
  cash: Cash | null | undefined;
  /** Average monthly net burn of the last three complete months (minor units); null when not computable. */
  burn: number | null;
  runway: number | null;
  now: Date;
};

const DAY = 86_400_000;
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Months until a still-passing covenant breaks at the current burn; null when it is not heading there. */
export function monthsToBreach(test: CovenantTest, burn: number | null): number | null {
  if (test.passes !== true || test.actual === null) return null;
  const room = test.actual - test.threshold;
  if (test.kind === 'minCash') return burn && burn > 0 ? room / burn : null;
  if (test.kind === 'minRunwayMonths') return room;
  return null;
}

/** Every finding, the urgent first. `urgent` says which must be seen today. */
export function watch(input: WatchInput): Finding[] {
  const out: Finding[] = [];
  for (const test of input.tests) {
    if (test.passes === false) out.push({ kind: 'covenant-broken', test });
    else if (test.passes === null) out.push({ kind: 'covenant-untested', test });
    else {
      const months = monthsToBreach(test, input.burn);
      if (months !== null && months < SOON_MONTHS)
        out.push({
          kind: 'covenant-soon',
          test,
          months: round1(Math.max(0, months)),
          burn: test.kind === 'minCash' ? input.burn : null,
        });
    }
  }
  const broken = input.tieList.filter((t) => !t.ok);
  if (broken.length) out.push({ kind: 'ties-broken', broken });
  if (!input.cash) out.push({ kind: 'cash-missing' });
  else {
    const days = Math.floor((input.now.getTime() - input.cash.at.getTime()) / DAY);
    if (days > CASH_STALE_DAYS) out.push({ kind: 'cash-stale', days });
  }
  if (input.runway !== null && input.runway < RAISE_LINE_MONTHS) {
    out.push({
      kind: 'runway-short',
      months: round1(input.runway),
      line: input.runway < NO_RETURN_MONTHS ? 'no-return' : 'raise',
    });
  }
  return out.sort((a, b) => Number(urgent(b)) - Number(urgent(a)));
}

export function urgent(f: Finding): boolean {
  return (
    f.kind === 'covenant-broken' ||
    f.kind === 'ties-broken' ||
    (f.kind === 'runway-short' && f.line === 'no-return') ||
    (f.kind === 'covenant-soon' && f.months < 1)
  );
}

/**
 * The note to a lender about a covenant that broke or is about to, in plain
 * English, with the working. Deterministic: the same test gives the same text,
 * and every number is the test's own. The owner reads it, adds what they are
 * doing about it, and sends it themselves.
 */
export function lenderNote(
  f: Extract<Finding, { kind: 'covenant-broken' | 'covenant-soon' }>,
  opts: { company: string; money: (minor: number) => string; asOf: string },
): { subject: string; body: string } {
  const t = f.test;
  const fmt = (v: number | null, unit: 'money' | 'months' | 'count') =>
    v === null
      ? 'not available'
      : unit === 'money'
        ? opts.money(v)
        : unit === 'months'
          ? `${round1(v)} months`
          : String(v);
  const what =
    t.kind === 'minCash'
      ? 'minimum cash'
      : t.kind === 'minRunwayMonths'
        ? 'minimum runway'
        : 'minimum MRR';
  const subject =
    f.kind === 'covenant-broken'
      ? `${opts.company}: ${what} covenant not met as of ${opts.asOf}`
      : `${opts.company}: ${what} covenant, early notice`;
  const lines = [
    `Dear ${t.lender} team,`,
    '',
    f.kind === 'covenant-broken'
      ? `As of ${opts.asOf}, ${opts.company} does not meet the ${what} covenant. We are telling you now rather than with the next report.`
      : `As of ${opts.asOf}, ${opts.company} meets the ${what} covenant, but at the average net burn of the last three months it would fall below the threshold in about ${f.months} months. We are telling you early.`,
    '',
    `Threshold: ${fmt(t.threshold, t.unit)}`,
    `Actual: ${fmt(t.actual, t.unit)}`,
    `Definition used: ${t.definition}`,
    'Inputs:',
    ...t.inputs.map((i) => `- ${i.label}: ${fmt(i.value, i.unit)} (${i.from})`),
    ...(f.kind === 'covenant-soon' && f.burn !== null
      ? [`- Average monthly net burn, last three complete months: ${fmt(f.burn, 'money')}`]
      : []),
    '',
    'What we are doing about it: [write this before sending]',
    '',
    'Kind regards,',
  ];
  return { subject, body: lines.join('\n') };
}
