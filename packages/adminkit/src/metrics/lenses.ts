import type { Domain } from './catalog.js';

/**
 * LENSES: one catalog, read by different people for different decisions.
 *
 * A lens says who is reading, the handful of figures they look at first
 * (`headline`, at most six), and the domains they read after, in order.
 * Domains a lens leaves out are not hidden from anyone: "everything" shows
 * them all. The choices follow what each kind of reader decides on:
 *
 *   - operate: the founder's week. Is money coming in, going out, and are
 *     people using it.
 *   - seed: pre-seed and seed investors. Little revenue yet; they look at
 *     whether people come back and pay, how fast it grows, how long the money
 *     lasts.
 *   - seriesA: a repeatable business. Growth, retention of revenue, margin,
 *     and how efficiently burn buys growth.
 *   - growth: later rounds. Scale, year-on-year growth, Rule of 40, net
 *     retention, profitability.
 *   - lender: venture debt and banks. They are repaid from cash, not from
 *     upside: cash, runway, burn, how steady the recurring revenue is, the
 *     debt, the covenants and whether operations cover the payments.
 *   - grantor: foundations and public funders. Reach and lasting use, what
 *     each person served costs, and how much the work already pays for itself.
 *
 * These are the kit's defaults; an app can pass its own.
 */

export type LensId =
  'operate' | 'seed' | 'seriesA' | 'growth' | 'lender' | 'grantor' | 'everything';

export type Lens = {
  id: LensId;
  title: string;
  reader: string;
  headline: readonly string[];
  domains: readonly Domain[];
};

const ALL: readonly Domain[] = [
  'growth',
  'efficiency',
  'retention',
  'unit',
  'acquisition',
  'sales',
  'product',
  'ai',
  'reliability',
  'customers',
  'team',
  'capital',
];

export const LENSES: readonly Lens[] = [
  {
    id: 'operate',
    title: 'Run the company',
    reader: "The founder's week: money in, money out, people using it.",
    headline: ['mrr', 'netBurn', 'runway', 'grossMargin', 'mau', 'conversion'],
    domains: [
      'growth',
      'efficiency',
      'capital',
      'acquisition',
      'product',
      'ai',
      'retention',
      'unit',
      'reliability',
      'customers',
      'sales',
      'team',
    ],
  },
  {
    id: 'seed',
    title: 'Seed investor',
    reader:
      'Pre-seed and seed: do people come back and pay, how fast it grows, how long the money lasts.',
    headline: ['mrr', 'mrrGrowth', 'returnNextMonth', 'conversion', 'mau', 'runway'],
    domains: ['product', 'growth', 'acquisition', 'retention', 'capital', 'efficiency', 'ai'],
  },
  {
    id: 'seriesA',
    title: 'Series A investor',
    reader: 'A repeatable business: growth, revenue retention, margin, and what burn buys.',
    headline: ['arr', 'cmgr3', 'nrr', 'grossMargin', 'burnMultiple', 'payback'],
    domains: [
      'growth',
      'retention',
      'unit',
      'efficiency',
      'acquisition',
      'sales',
      'product',
      'capital',
      'team',
    ],
  },
  {
    id: 'growth',
    title: 'Growth investor',
    reader: 'Later rounds: scale, growth year on year, Rule of 40, net retention, profit.',
    headline: ['arr', 'yoyGrowth', 'ruleOf40', 'nrr', 'grossMargin', 'operatingMargin'],
    domains: [
      'growth',
      'efficiency',
      'retention',
      'unit',
      'sales',
      'team',
      'capital',
      'reliability',
    ],
  },
  {
    id: 'lender',
    title: 'Lender',
    reader:
      'Venture debt and banks: cash, runway, steady recurring revenue, the debt and its covenants.',
    headline: ['cash', 'runway', 'netBurn', 'mrr', 'grr', 'covenantHeadroom'],
    domains: ['capital', 'growth', 'retention', 'efficiency', 'unit'],
  },
  {
    id: 'grantor',
    title: 'Foundation',
    reader:
      'Grants and foundations: people reached, lasting use, cost per person, how much it pays for itself.',
    headline: [
      'peopleServed',
      'mau',
      'returnNextMonth',
      'aiCostPerActive',
      'selfFunding',
      'runway',
    ],
    domains: ['product', 'ai', 'capital', 'efficiency', 'customers', 'growth'],
  },
  {
    id: 'everything',
    title: 'Everything',
    reader: 'Every figure the kit knows, by domain.',
    headline: ['mrr', 'grossMargin', 'netBurn', 'runway', 'nrr', 'mau'],
    domains: ALL,
  },
];

export const lensOf = (id: string | null | undefined): Lens =>
  LENSES.find((l) => l.id === id) ?? LENSES[0]!;
