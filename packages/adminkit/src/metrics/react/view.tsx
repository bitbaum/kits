import type { CSSProperties, ReactNode } from 'react';
import { deltaOf, formatAmount, formatTick, formatValue, niceTicks } from '../index.js';
import type { CohortRow, Metric, MetricId, Movement, Report } from '../index.js';

/**
 * THE KIT'S VIEWS: server-rendered HTML and SVG, no client code.
 *
 * THEMING. Every colour is a `--mk-*` custom property with the reference
 * palette's light value as its fallback; an app maps them to its own tokens,
 * light and dark (Heidi: `app/globals.css`). Gain and loss are a validated
 * blue/red pair (both modes pass the colour-vision checks of the dataviz
 * method), the heatmap is one hue mixed into the surface, text never wears a
 * series colour, and up/down always carries an arrow and a sign, not colour
 * alone.
 *
 * READABLE WITHOUT HOVER. Every mark has a native tooltip (`<title>`) and is
 * focusable with the same text as its accessible name; every chart has its
 * table beside it (`<details>`), so no value hides behind a pointer.
 *
 * WORDS. English by default; an app passes its own (`words`, `labels`).
 */

export type Words = {
  measured: string;
  derived: string;
  assumed: string;
  how: string;
  basedOn: (n: number) => string;
  vsLastMonth: string;
  monthsUnit: string;
  gained: string;
  lost: string;
  net: string;
  month: string;
  table: string;
  movementsTitle: string;
  movementsLead: string;
  cohortsTitle: string;
  cohortsLead: string;
  cohort: string;
  people: string;
  monthN: (n: number) => string;
  /** "2026-11" as the reader reads it ("Nov 26"); no date formatter is built here. */
  monthName: (key: string) => string;
  pnlTitle: string;
  revenue: string;
  costOfRevenue: string;
  grossProfit: string;
  grossMargin: string;
  operatingCosts: string;
  netResult: string;
  categories: Record<string, string>;
};

export const ENGLISH: Words = {
  measured: 'measured',
  derived: 'derived',
  assumed: 'assumed',
  how: 'How it is computed',
  basedOn: (n) => `on ${n}`,
  vsLastMonth: 'vs. the month before',
  monthsUnit: 'months',
  gained: 'Gained MRR',
  lost: 'Lost MRR',
  net: 'Net change',
  month: 'Month',
  table: 'As a table',
  movementsTitle: 'Where MRR came from and went',
  movementsLead: 'Gained: new, expansion and returning customers. Lost: contraction and churn.',
  cohortsTitle: 'Who is still active',
  cohortsLead:
    'People by the month they started, and the share of them active in each month after.',
  cohort: 'Started',
  people: 'People',
  monthN: (n) => (n === 0 ? 'Month 0' : `+${n}`),
  monthName: (key) =>
    `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`,
  pnlTitle: 'Profit and loss, by month',
  revenue: 'Revenue',
  costOfRevenue: 'Cost of revenue',
  grossProfit: 'Gross profit',
  grossMargin: 'Gross margin',
  operatingCosts: 'Operating costs',
  netResult: 'Net result',
  categories: {
    'cogs.ai': 'AI models',
    'cogs.payments': 'Payment fees',
    'cogs.hosting': 'Hosting',
    'cogs.other': 'Other cost of revenue',
    'opex.marketing': 'Marketing',
    'opex.tools': 'Tools',
    'opex.people': 'People',
    'opex.other': 'Other operating costs',
  },
};

const C = {
  surface: 'var(--mk-surface, #ffffff)',
  ink: 'var(--mk-ink, #191919)',
  ink2: 'var(--mk-ink-2, #666666)',
  grid: 'var(--mk-grid, #e7e7e7)',
  axis: 'var(--mk-axis, #c2c2c2)',
  line: 'var(--mk-line, rgba(11,11,11,0.10))',
  gain: 'var(--mk-gain, #257de0)',
  loss: 'var(--mk-loss, #ec4647)',
  quiet: 'var(--mk-quiet, #a3a3a3)',
  good: 'var(--mk-good-ink, #006c10)',
  bad: 'var(--mk-bad-ink, #c62f30)',
  font: "var(--mk-font, system-ui, -apple-system, 'Segoe UI', sans-serif)",
};

const card: CSSProperties = {
  background: C.surface,
  color: C.ink,
  border: `1px solid ${C.line}`,
  borderRadius: 12,
  padding: 16,
  fontFamily: C.font,
};
const small: CSSProperties = { fontSize: 12, color: C.ink2 };
const tableStyle: CSSProperties = {
  borderCollapse: 'collapse',
  fontSize: 13,
  fontVariantNumeric: 'tabular-nums',
  width: '100%',
};
const th: CSSProperties = {
  textAlign: 'left',
  fontWeight: 500,
  color: C.ink2,
  padding: '4px 8px',
  borderBottom: `1px solid ${C.grid}`,
};
const td: CSSProperties = {
  textAlign: 'right',
  padding: '4px 8px',
  borderBottom: `1px solid ${C.grid}`,
};

/** 12 points in the quiet ink, the latest in the accent, on a 2px surface ring. */
function Sparkline({ values }: { values: (number | null)[] }) {
  const pts = values.slice(-12);
  const known = pts.filter((v): v is number => v !== null);
  if (known.length < 2) return null;
  const W = 96;
  const H = 28;
  const lo = Math.min(...known);
  const hi = Math.max(...known);
  const x = (i: number) => 4 + (i * (W - 8)) / (pts.length - 1);
  const y = (v: number) => (hi === lo ? H / 2 : 4 + (1 - (v - lo) / (hi - lo)) * (H - 8));
  let d = '';
  pts.forEach((v, i) => {
    if (v === null) return;
    d += `${d && pts[i - 1] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  const lastIndex = pts.length - 1 - [...pts].reverse().findIndex((v) => v !== null);
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path
        d={d}
        fill="none"
        stroke={C.quiet}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={x(lastIndex)}
        cy={y(pts[lastIndex]!)}
        r={4}
        fill={C.gain}
        stroke={C.surface}
        strokeWidth={2}
      />
    </svg>
  );
}

/** One figure: value, change against the month before, its trend, and how it was reached; or why it is missing. */
export function KpiTile({
  metric,
  currency,
  locale = 'en',
  words = ENGLISH,
  label,
}: {
  metric: Metric;
  currency: string;
  locale?: string;
  words?: Words;
  label?: string;
}) {
  const delta = deltaOf(metric);
  const shown = formatValue(metric.value, metric.unit, currency, locale);
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <div style={{ ...small, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <span>{label ?? metric.label}</span>
        <span title={metric.n !== undefined ? words.basedOn(metric.n) : undefined}>
          {words[metric.basis]}
        </span>
      </div>
      <div
        style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}
      >
        <span
          style={{
            fontSize: 28,
            fontWeight: 600,
            lineHeight: 1.1,
            color: metric.value === null ? C.ink2 : C.ink,
          }}
        >
          {shown}
          {metric.unit === 'months' && metric.value !== null ? (
            <span style={{ fontSize: 14, fontWeight: 400, color: C.ink2 }}>
              {' '}
              {words.monthsUnit}
            </span>
          ) : null}
        </span>
        {metric.series ? <Sparkline values={metric.series.map((p) => p.value)} /> : null}
      </div>
      {metric.value === null ? (
        <div style={small}>{metric.why}</div>
      ) : delta && delta.change !== 0 ? (
        <div style={{ fontSize: 12, color: delta.good ? C.good : C.bad }}>
          <span aria-hidden="true">{delta.change > 0 ? '▲' : '▼'}</span>{' '}
          {delta.change > 0 ? '+' : '−'}
          {formatValue(
            Math.abs(delta.change),
            metric.unit === 'percent' ? 'count' : metric.unit,
            currency,
            locale,
          )}
          {metric.unit === 'percent' ? ' pt' : ''}{' '}
          <span style={{ color: C.ink2 }}>{words.vsLastMonth}</span>
        </div>
      ) : null}
      <details style={small}>
        <summary style={{ cursor: 'pointer' }}>{words.how}</summary>
        <p style={{ margin: '4px 0 0' }}>
          {metric.formula}
          {metric.n !== undefined ? ` (${words.basedOn(metric.n)})` : ''}
        </p>
      </details>
    </div>
  );
}

/** A row of tiles under a heading. */
export function KpiRow({
  title,
  ids,
  report,
  locale = 'en',
  words = ENGLISH,
  labels = {},
}: {
  title: string;
  ids: MetricId[];
  report: Report;
  locale?: string;
  words?: Words;
  labels?: Partial<Record<MetricId, string>>;
}) {
  return (
    <section style={{ display: 'grid', gap: 8 }}>
      <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600, fontFamily: C.font }}>{title}</h3>
      <div
        style={{
          display: 'grid',
          gap: 8,
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
        }}
      >
        {ids.map((id) => (
          <KpiTile
            key={id}
            metric={report.metrics[id]}
            currency={report.currency}
            locale={locale}
            words={words}
            label={labels[id]}
          />
        ))}
      </div>
    </section>
  );
}

const gainedOf = (m: Movement) => m.newMrr + m.expansion + m.reactivation;
const lostOf = (m: Movement) => m.contraction + m.churned;

/** A column with a 4px rounded data end and a square end on the baseline, growing up or down. */
function column(x: number, w: number, base: number, end: number): string {
  const r = Math.min(4, Math.abs(end - base), w / 2);
  if (end < base)
    return `M${x},${base}V${end + r}Q${x},${end} ${x + r},${end}H${x + w - r}Q${x + w},${end} ${x + w},${end + r}V${base}Z`;
  return `M${x},${base}V${end - r}Q${x},${end} ${x + r},${end}H${x + w - r}Q${x + w},${end} ${x + w},${end - r}V${base}Z`;
}

/** Gained MRR above the line, lost MRR below it, month by month, with the table beside it. */
export function MrrMovements({
  report,
  locale = 'en',
  words = ENGLISH,
}: {
  report: Report;
  locale?: string;
  words?: Words;
}) {
  const moves = report.movements;
  const money = (v: number) => formatValue(v, 'money', report.currency, locale);
  const hi = Math.max(0, ...moves.map(gainedOf));
  const lo = -Math.max(0, ...moves.map(lostOf));
  const ticks = niceTicks(lo === 0 && hi === 0 ? 0 : lo, hi === 0 ? 1 : hi);
  const top = ticks.at(-1)!;
  const bottom = Math.min(0, ticks[0]!);
  const W = 960;
  const PLOT_H = 200;
  const LEFT = 48;
  const RIGHT = 8;
  const TOP = 8;
  const AXIS = 24;
  const y = (v: number) => TOP + ((top - v) / (top - bottom || 1)) * PLOT_H;
  const band = (W - LEFT - RIGHT) / Math.max(1, moves.length);
  const bar = Math.min(24, band * 0.6);
  const zero = y(0);
  const last = moves.at(-1);
  return (
    <figure style={{ ...card, margin: 0 }}>
      <figcaption style={{ marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{words.movementsTitle}</div>
        <div style={small}>{words.movementsLead}</div>
      </figcaption>
      <div style={{ ...small, display: 'flex', gap: 16, marginBottom: 4 }} aria-hidden="true">
        <span>
          <svg width={10} height={10}>
            <rect width={10} height={10} rx={2} fill={C.gain} />
          </svg>{' '}
          {words.gained}
        </span>
        <span>
          <svg width={10} height={10}>
            <rect width={10} height={10} rx={2} fill={C.loss} />
          </svg>{' '}
          {words.lost}
        </span>
      </div>
      <div style={{ ...small, marginBottom: 2 }}>{report.currency}</div>
      <svg
        viewBox={`0 0 ${W} ${TOP + PLOT_H + AXIS}`}
        style={{ width: '100%', maxWidth: W, height: 'auto', display: 'block' }}
        role="group"
        aria-label={words.movementsTitle}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={LEFT}
              x2={W - RIGHT}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? C.axis : C.grid}
              strokeWidth={1}
            />
            <text
              x={LEFT - 8}
              y={y(t)}
              dy="0.32em"
              textAnchor="end"
              fontSize={11}
              fill={C.ink2}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatTick(t, 'money', locale)}
            </text>
          </g>
        ))}
        {moves.map((m, i) => {
          const cx = LEFT + band * i + band / 2;
          const g = gainedOf(m);
          const l = lostOf(m);
          const says = `${words.monthName(m.month)}: ${words.gained} ${money(g)}, ${words.lost} ${money(l)}, ${words.net} ${money(g - l)}`;
          return (
            <g key={m.month} tabIndex={0} aria-label={says}>
              <title>{says}</title>
              {/* The hit target is the whole band, not the painted bar. */}
              <rect x={LEFT + band * i} y={TOP} width={band} height={PLOT_H} fill="transparent" />
              {g > 0 ? <path d={column(cx - bar / 2, bar, zero - 1, y(g))} fill={C.gain} /> : null}
              {l > 0 ? <path d={column(cx - bar / 2, bar, zero + 1, y(-l))} fill={C.loss} /> : null}
              <text x={cx} y={TOP + PLOT_H + 16} textAnchor="middle" fontSize={11} fill={C.ink2}>
                {words.monthName(m.month)}
              </text>
            </g>
          );
        })}
        {last && gainedOf(last) > 0 ? (
          <text
            x={LEFT + band * (moves.length - 1) + band / 2}
            y={y(gainedOf(last)) - 6}
            textAnchor="middle"
            fontSize={11}
            fill={C.ink}
          >
            {money(gainedOf(last))}
          </text>
        ) : null}
      </svg>
      <details style={{ ...small, marginTop: 8 }}>
        <summary style={{ cursor: 'pointer' }}>{words.table}</summary>
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={th}>{words.month}</th>
              {['New', 'Expansion', 'Returning', 'Contraction', 'Churned', 'MRR at month end'].map(
                (h) => (
                  <th key={h} style={{ ...th, textAlign: 'right' }}>
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {moves.map((m) => (
              <tr key={m.month}>
                <td style={{ ...td, textAlign: 'left' }}>{words.monthName(m.month)}</td>
                {[m.newMrr, m.expansion, m.reactivation, m.contraction, m.churned, m.endMrr].map(
                  (v, k) => (
                    <td key={k} style={td}>
                      {money(v)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** A cohort grid: one hue mixed into the surface by share, the share printed in the ink that reads on it. */
export function CohortGrid({
  cohorts,
  words = ENGLISH,
}: {
  cohorts: CohortRow[];
  locale?: string;
  words?: Words;
}) {
  const rows = cohorts.filter((c) => c.size > 0);
  const width = Math.max(0, ...rows.map((r) => r.active.length));
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <figure style={{ ...card, margin: 0, overflowX: 'auto' }}>
      <figcaption style={{ marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>{words.cohortsTitle}</div>
        <div style={small}>{words.cohortsLead}</div>
      </figcaption>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={th}>{words.cohort}</th>
            <th style={{ ...th, textAlign: 'right' }}>{words.people}</th>
            {Array.from({ length: width }, (_, k) => (
              <th key={k} style={{ ...th, textAlign: 'center' }}>
                {words.monthN(k)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month}>
              <td style={{ ...td, textAlign: 'left' }}>{words.monthName(r.month)}</td>
              <td style={td}>{r.size}</td>
              {Array.from({ length: width }, (_, k) => {
                const v = r.active[k];
                if (v === undefined) return <td key={k} style={{ ...td, borderBottom: 'none' }} />;
                const share = v / r.size;
                const mix = Math.round(8 + share * 82);
                return (
                  <td
                    key={k}
                    title={`${words.monthName(r.month)}, ${words.monthN(k)}: ${v} / ${r.size} (${pct(share)})`}
                    style={{
                      textAlign: 'center',
                      padding: '6px 4px',
                      border: `2px solid ${C.surface}`,
                      borderRadius: 4,
                      background: `color-mix(in oklab, ${C.gain} ${mix}%, ${C.surface})`,
                      color: mix >= 55 ? '#ffffff' : C.ink,
                    }}
                  >
                    {pct(share)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Profit and loss month by month: revenue, cost of revenue by kind, gross profit and margin, operating costs, the result. */
export function PnlTable({
  report,
  locale = 'en',
  words = ENGLISH,
}: {
  report: Report;
  locale?: string;
  words?: Words;
}) {
  const categories = [...new Set(report.pnl.flatMap((p) => Object.keys(p.byCategory)))].sort();
  // One precision for the whole table: centimes only while every amount is under a hundred.
  const decimals = report.pnl.some((m) => Math.max(m.revenue, m.cogs + m.opex) >= 10_000) ? 0 : 2;
  const cogsKinds = categories.filter((c) => c.startsWith('cogs.'));
  const opexKinds = categories.filter((c) => c.startsWith('opex.'));
  const row = (
    key: string,
    label: ReactNode,
    values: (string | number)[],
    strong = false,
    indent = false,
  ) => (
    <tr key={key}>
      <th
        scope="row"
        style={{
          ...th,
          fontWeight: strong ? 600 : 400,
          color: strong ? C.ink : C.ink2,
          paddingLeft: indent ? 20 : 8,
          whiteSpace: 'nowrap',
        }}
      >
        {label}
      </th>
      {values.map((v, i) => (
        <td key={i} style={{ ...td, fontWeight: strong ? 600 : 400, whiteSpace: 'nowrap' }}>
          {typeof v === 'number' ? formatAmount(v, locale, decimals) : v}
        </td>
      ))}
    </tr>
  );
  const p = report.pnl;
  return (
    <figure style={{ ...card, margin: 0, overflowX: 'auto' }}>
      <figcaption style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
        {words.pnlTitle} <span style={{ ...small, fontWeight: 400 }}>({report.currency})</span>
      </figcaption>
      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={th} />
            {p.map((m) => (
              <th key={m.month} style={{ ...th, textAlign: 'right' }}>
                {words.monthName(m.month)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row(
            'revenue',
            words.revenue,
            p.map((m) => m.revenue),
            true,
          )}
          {cogsKinds.map((c) =>
            row(
              c,
              words.categories[c] ?? c,
              p.map((m) => -(m.byCategory[c as keyof typeof m.byCategory] ?? 0)),
              false,
              true,
            ),
          )}
          {row(
            'gross',
            words.grossProfit,
            p.map((m) => m.revenue - m.cogs),
            true,
          )}
          {row(
            'margin',
            words.grossMargin,
            p.map((m) =>
              m.revenue > 0
                ? formatValue(
                    ((m.revenue - m.cogs) / m.revenue) * 100,
                    'percent',
                    report.currency,
                    locale,
                  )
                : '–',
            ),
          )}
          {opexKinds.map((c) =>
            row(
              c,
              words.categories[c] ?? c,
              p.map((m) => -(m.byCategory[c as keyof typeof m.byCategory] ?? 0)),
              false,
              true,
            ),
          )}
          {row(
            'net',
            words.netResult,
            p.map((m) => m.revenue - m.cogs - m.opex),
            true,
          )}
        </tbody>
      </table>
    </figure>
  );
}

/** The groups an investor reads in this order: growth, unit economics, retention, efficiency, use. */
export const GROUPS: { key: string; title: string; ids: MetricId[] }[] = [
  {
    key: 'growth',
    title: 'Revenue and growth',
    ids: ['mrr', 'arr', 'mrrGrowth', 'payingCustomers', 'arppu', 'nonRecurringRevenue'],
  },
  {
    key: 'margin',
    title: 'Margin and burn',
    ids: ['revenue', 'cogs', 'grossMargin', 'opex', 'netBurn', 'runway'],
  },
  { key: 'retention', title: 'Retention', ids: ['logoChurn', 'grr', 'nrr', 'quickRatio'] },
  { key: 'unit', title: 'Unit economics', ids: ['cac', 'ltv', 'ltvToCac', 'payback', 'ruleOf40'] },
  {
    key: 'activity',
    title: 'Activity',
    ids: ['signups', 'conversion', 'dau', 'wau', 'mau', 'stickiness'],
  },
];

/** The whole board: every group of tiles, the MRR movements, the P&L and the cohorts. */
export function MetricsBoard({
  report,
  locale = 'en',
  words = ENGLISH,
  labels = {},
  groupTitles = {},
  notes = [],
}: {
  report: Report;
  locale?: string;
  words?: Words;
  labels?: Partial<Record<MetricId, string>>;
  groupTitles?: Record<string, string>;
  /** What the app's facts leave out, shown above the figures. */
  notes?: readonly string[];
}) {
  return (
    <div style={{ display: 'grid', gap: 24, fontFamily: C.font, color: C.ink }}>
      {notes.length ? (
        <ul style={{ ...small, margin: 0, paddingLeft: 18 }}>
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}
      {GROUPS.map((g) => (
        <KpiRow
          key={g.key}
          title={groupTitles[g.key] ?? g.title}
          ids={g.ids}
          report={report}
          locale={locale}
          words={words}
          labels={labels}
        />
      ))}
      <MrrMovements report={report} locale={locale} words={words} />
      <PnlTable report={report} locale={locale} words={words} />
      <CohortGrid cohorts={report.cohorts} locale={locale} words={words} />
    </div>
  );
}
