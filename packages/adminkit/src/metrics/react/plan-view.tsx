import { Fragment, type CSSProperties } from 'react';
import { formatAmount, formatValue } from '../index.js';
import { PLAN_FIGURES, type PlanCell, type PlanFigure, type PlanReport } from '../index.js';
import { PLAN_ENGLISH, type PlanWords } from '../index.js';
import { ENGLISH, type Words } from './view.js';

export { PLAN_ENGLISH, type PlanWords };

/**
 * PLAN AGAINST ACTUAL as a statement: per figure three rows (plan, actual,
 * variance) by month, then the total of the complete months. A variance
 * carries its sign, an arrow and a word, never colour alone. Only months
 * with a plan are shown. Server-rendered, no client code.
 */

const C = {
  ink: 'var(--mk-ink, inherit)',
  ink2: 'var(--mk-ink-2, inherit)',
  grid: 'var(--mk-grid, currentColor)',
  good: 'var(--mk-good-ink, inherit)',
  bad: 'var(--mk-bad-ink, inherit)',
};
const th: CSSProperties = {
  textAlign: 'left',
  fontWeight: 500,
  color: C.ink2,
  padding: '4px 8px',
  borderBottom: `1px solid ${C.grid}`,
  whiteSpace: 'nowrap',
};
const td: CSSProperties = {
  textAlign: 'right',
  padding: '4px 8px',
  borderBottom: `1px solid ${C.grid}`,
  whiteSpace: 'nowrap',
  fontVariantNumeric: 'tabular-nums',
};

export function PlanTable({
  plan,
  currency,
  locale = 'en',
  p = PLAN_ENGLISH,
  words = ENGLISH,
}: {
  plan: PlanReport;
  currency: string;
  locale?: string;
  p?: PlanWords;
  words?: Words;
}) {
  const months = plan.months.filter((m) => PLAN_FIGURES.some((f) => m.cells[f].plan !== null));
  const figures = PLAN_FIGURES.filter((f) => months.some((m) => m.cells[f].plan !== null));
  const amount = (v: number | null) => (v === null ? '–' : formatAmount(v, locale, 0));
  const varianceText = (c: PlanCell) => {
    if (c.variance === null) return '–';
    const sign = c.variance > 0 ? '+' : c.variance < 0 ? '−' : '±';
    const pct =
      c.ratio === null
        ? ''
        : ` (${sign}${formatValue(Math.abs(c.ratio) * 100, 'percent', currency, locale)})`;
    return `${sign}${formatAmount(Math.abs(c.variance), locale, 0)}${pct}`;
  };
  const varianceCell = (c: PlanCell, key: string) => (
    <td
      key={key}
      style={{ ...td, color: c.better === null ? C.ink : c.better ? C.good : C.bad }}
      title={c.better === null ? undefined : c.better ? p.better : p.worse}
    >
      {c.better === null ? null : <span aria-hidden="true">{c.better ? '▲ ' : '▼ '}</span>}
      {varianceText(c)}
      {c.better === null ? null : (
        <span
          style={{
            position: 'absolute',
            width: 1,
            height: 1,
            overflow: 'hidden',
            clip: 'rect(0 0 0 0)',
          }}
        >
          {' '}
          {c.better ? p.better : p.worse}
        </span>
      )}
    </td>
  );
  const total = (f: PlanFigure) => (f === 'mrr' ? null : plan.total[f]);
  return (
    <figure style={{ margin: 0, overflowX: 'auto', color: C.ink }}>
      <figcaption style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
        {p.title} <span style={{ fontSize: 12, fontWeight: 400, color: C.ink2 }}>({currency})</span>
      </figcaption>
      <p style={{ margin: '0 0 8px', fontSize: 12, color: C.ink2 }}>{p.lead}</p>
      <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}>
        <thead>
          <tr>
            <th style={th} />
            <th style={th} />
            {months.map((m) => (
              <th key={m.month} style={{ ...th, textAlign: 'right' }}>
                {words.monthName(m.month)}
                {m.complete ? '' : ` (${p.running})`}
              </th>
            ))}
            <th style={{ ...th, textAlign: 'right' }}>Σ</th>
          </tr>
        </thead>
        <tbody>{figures.map((f) => rows(f))}</tbody>
      </table>
      {figures.some((f) => months.some((m) => m.cells[f].planFrom === 'derived')) ? (
        <p style={{ margin: '6px 0 0', fontSize: 12, color: C.ink2 }}>* {p.derived}</p>
      ) : null}
      {figures.some((f) => (total(f)?.months ?? 0) > 0) ? (
        <p style={{ margin: '2px 0 0', fontSize: 12, color: C.ink2 }}>
          Σ:{' '}
          {p.total(
            plan.total.revenue.months ||
              plan.total.netResult.months ||
              plan.total.opex.months ||
              plan.total.cogs.months,
          )}
        </p>
      ) : null}
    </figure>
  );

  function rows(f: PlanFigure) {
    const t = total(f);
    return (
      <Fragment key={f}>
        <tr>
          <th
            scope="rowgroup"
            rowSpan={3}
            style={{ ...th, color: C.ink, fontWeight: 600, verticalAlign: 'top' }}
          >
            {p.figures[f]}
          </th>
          <th scope="row" style={th}>
            {p.plan}
          </th>
          {months.map((m) => (
            <td key={m.month} style={td}>
              {amount(m.cells[f].plan)}
              {m.cells[f].planFrom === 'derived' ? '*' : ''}
            </td>
          ))}
          <td style={td}>{t ? amount(t.plan) : ''}</td>
        </tr>
        <tr>
          <th scope="row" style={th}>
            {p.actual}
          </th>
          {months.map((m) => (
            <td key={m.month} style={td}>
              {m.complete ? amount(m.cells[f].actual) : p.running}
            </td>
          ))}
          <td style={td}>{t ? amount(t.actual) : ''}</td>
        </tr>
        <tr>
          <th scope="row" style={th}>
            {p.variance}
          </th>
          {months.map((m) => varianceCell(m.cells[f], m.month))}
          {t ? varianceCell(t, 'total') : <td style={td} />}
        </tr>
      </Fragment>
    );
  }
}
