import {
  CATALOG,
  DEFINITION_CHANGES,
  DEFINITIONS_VERSION,
  DEPARTURES,
  DOMAINS,
} from './catalog.js';
import type { CovenantTest } from './covenants.js';
import { ties } from './ties.js';
import { lensOf, type LensId } from './lenses.js';
import type { Readout } from './readout.js';
import { benchmarksFor, placeOf, type Benchmark } from './benchmarks.js';

/**
 * THE FEED: the readout as JSON for people outside the company (an
 * investor's model, a lender's covenant monitor, a funder's report, another
 * app). Versioned (`schema`), so a reader can rely on its shape.
 *
 * It carries every figure WITH its method: status, basis, the cases it rests
 * on, the formula in words and, when there is no value, why. A reader never
 * gets a bare number they cannot check. Money is in minor units of one
 * currency (`currency`), as everywhere in the kit.
 */

export const FEED_SCHEMA = 'metricskit.feed/1';

const round = (v: number | null) => (v === null ? null : Math.round(v * 10_000) / 10_000);

export type FeedMetric = {
  id: string;
  label: string;
  domain: string;
  tier: number;
  unit: string;
  value: number | null;
  status: string;
  basis: string;
  n: number | null;
  formula: string;
  why: string | null;
  about: string;
  /** Where this figure's definition departs from common usage, if it does. */
  departs: string | null;
  series: { month: string; value: number | null }[] | null;
  /** What published sources call good, for this reader first. `place` is set only where the source measures closely enough. */
  benchmarks: (Benchmark & {
    forReader: boolean;
    place: { meets: string | null; short: string | null } | null;
  })[];
};

function benchmarksOf(id: string, lens: LensId, value: number | null): FeedMetric['benchmarks'] {
  const { forReader, others } = benchmarksFor(id, lens);
  const one = (b: Benchmark, mine: boolean) => {
    const p = placeOf(value, b);
    return {
      ...b,
      forReader: mine,
      place: p ? { meets: p.meets?.label ?? null, short: p.short?.label ?? null } : null,
    };
  };
  return [...forReader.map((b) => one(b, true)), ...others.map((b) => one(b, false))];
}

export function toFeed(
  r: Readout,
  opts: { company: string; lens?: LensId; generatedAt?: Date; covenants?: readonly CovenantTest[] },
) {
  const lens = lensOf(opts.lens ?? 'everything');
  const shown = new Set(lens.domains);
  const metrics: FeedMetric[] = CATALOG.filter((d) => shown.has(d.domain)).map((d) => {
    const x = r.readings[d.id]!;
    return {
      id: d.id,
      label: d.label,
      domain: d.domain,
      tier: d.tier,
      unit: d.unit,
      value: round(x.metric.value),
      status: x.status,
      basis: x.metric.basis,
      n: x.metric.n ?? null,
      formula: x.metric.formula,
      why: x.metric.why ?? null,
      about: d.about,
      departs: DEPARTURES[d.id] ?? null,
      series: x.metric.series?.map((p) => ({ month: p.month, value: round(p.value) })) ?? null,
      benchmarks: benchmarksOf(d.id, lens.id, x.status === 'measured' ? x.metric.value : null),
    };
  });
  return {
    schema: FEED_SCHEMA,
    company: opts.company,
    currency: r.report.currency,
    moneyIn: 'minor units (cents)',
    asOf: r.report.asOf,
    generatedAt: (opts.generatedAt ?? new Date()).toISOString(),
    lens: { id: lens.id, title: lens.title, reader: lens.reader, headline: lens.headline },
    domains: lens.domains.map((id) => ({ id, ...DOMAINS[id] })),
    definitions: { version: DEFINITIONS_VERSION, changes: DEFINITION_CHANGES },
    /** Every figure stated twice, recomputed the other way and compared (`ties.ts`). */
    ties: ties(r),
    /** Every covenant with the working, for the lender and everything lenses; null where not passed or not shown. */
    covenants:
      opts.covenants && (lens.id === 'lender' || lens.id === 'everything') ? opts.covenants : null,
    metrics,
    statements: {
      profitAndLoss: r.report.pnl,
      mrrMovements: r.report.movements,
      cohorts: r.report.cohorts,
    },
    method: {
      statuses: {
        measured: 'A value resting on enough cases.',
        few: 'A value, but a rate on fewer than 20 cases: read with care.',
        refused:
          'The data exists but the figure cannot be computed yet; `why` says what is missing.',
        'not-connected':
          'The company does not supply the data this figure needs; it is never shown as zero.',
      },
      basis: {
        measured: 'Counted from records.',
        derived: 'Computed from measured figures by the stated formula.',
        assumed: 'Entered by the company (bank balance, team, loans).',
      },
      benchmarks:
        "Each benchmark is a published source's own figure, with its quote, date and sample. `fit` says how closely it measures the same thing: `same`, `close`, or `differs` (context only, never placed). `marks` are the source's thresholds in the figure's unit; `place` names the strictest one this figure meets and the next one, when the fit allows.",
      flows:
        'Flows (revenue, costs, burn, churn) are for the last complete calendar month; states (MRR, cash, active people) are at `asOf`.',
      accrual:
        'Payments and costs count over the period they pay for: a yearly plan is a twelfth a month.',
    },
  };
}

export type Feed = ReturnType<typeof toFeed>;
