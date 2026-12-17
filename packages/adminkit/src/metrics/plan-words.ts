import type { PlanFigure } from './plan.js';

/** The plan view's words (`plan-view.tsx`), apart from it so an app's dictionary can import them without React. */
export type PlanWords = {
  title: string;
  lead: string;
  plan: string;
  actual: string;
  variance: string;
  better: string;
  worse: string;
  running: string;
  derived: string;
  total: (months: number) => string;
  figures: Record<PlanFigure, string>;
};

export const PLAN_ENGLISH: PlanWords = {
  title: 'Plan against actual',
  lead: 'Complete months only; the month still running is not compared. Variance is actual minus plan.',
  plan: 'Plan',
  actual: 'Actual',
  variance: 'Variance',
  better: 'better than plan',
  worse: 'worse than plan',
  running: 'running',
  derived: 'plan derived: revenue − cost of revenue − operating costs',
  total: (months) => `Total of ${months} complete month${months === 1 ? '' : 's'} with a plan`,
  figures: {
    revenue: 'Revenue',
    cogs: 'Cost of revenue',
    opex: 'Operating costs',
    netResult: 'Net result',
    mrr: 'MRR at month end',
  },
};
