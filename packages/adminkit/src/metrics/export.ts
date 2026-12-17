import { formatValue } from './format.js';
import type { MetricId, Report } from './types.js';

/**
 * A REPORT AS AN INVESTOR UPDATE, in markdown: the figures an investor reads
 * first, each with how it was reached, the ones not computable yet with why,
 * and MRR movements and the P&L as tables. Paste it into an email, a doc or a
 * blog editor. Deterministic: the same report gives the same text, and every
 * number in it is the report's own.
 */

const HEADLINE: MetricId[] = [
  'mrr',
  'arr',
  'mrrGrowth',
  'payingCustomers',
  'grossMargin',
  'netBurn',
  'runway',
  'nrr',
  'logoChurn',
  'cac',
  'ltvToCac',
  'mau',
];

export function investorUpdate(
  report: Report,
  opts: { company: string; locale?: string; ids?: MetricId[] } = { company: '' },
): string {
  const locale = opts.locale ?? 'en';
  const v = (id: MetricId) => {
    const m = report.metrics[id];
    return (
      formatValue(m.value, m.unit, report.currency, locale) +
      (m.unit === 'months' && m.value !== null ? ' months' : '')
    );
  };
  const money = (n: number) => formatValue(n, 'money', report.currency, locale);
  const ids = opts.ids ?? HEADLINE;
  const shown = ids.filter((id) => report.metrics[id].value !== null);
  const refused = ids.filter((id) => report.metrics[id].value === null);
  const lines: string[] = [];
  lines.push(
    `# ${opts.company ? `${opts.company}: ` : ''}update as of ${report.asOf.slice(0, 10)}`,
    '',
  );
  lines.push('| Figure | Value | Basis | How |', '|---|---|---|---|');
  for (const id of shown) {
    const m = report.metrics[id];
    lines.push(
      `| ${m.label} | ${v(id)} | ${m.basis}${m.n !== undefined ? `, n = ${m.n}` : ''} | ${m.formula.replace(/\|/g, '/')} |`,
    );
  }
  if (refused.length) {
    lines.push('', '## Not computable yet', '');
    for (const id of refused)
      lines.push(`- **${report.metrics[id].label}**: ${report.metrics[id].why}`);
  }
  lines.push(
    '',
    '## MRR, month by month',
    '',
    '| Month | New | Expansion | Returning | Contraction | Churned | MRR at month end |',
    '|---|---:|---:|---:|---:|---:|---:|',
  );
  for (const m of report.movements)
    lines.push(
      `| ${m.month} | ${money(m.newMrr)} | ${money(m.expansion)} | ${money(m.reactivation)} | ${money(m.contraction)} | ${money(m.churned)} | ${money(m.endMrr)} |`,
    );
  lines.push(
    '',
    '## Profit and loss',
    '',
    '| Month | Revenue | Cost of revenue | Gross profit | Operating costs | Net result |',
    '|---|---:|---:|---:|---:|---:|',
  );
  for (const p of report.pnl)
    lines.push(
      `| ${p.month} | ${money(p.revenue)} | ${money(p.cogs)} | ${money(p.revenue - p.cogs)} | ${money(p.opex)} | ${money(p.revenue - p.cogs - p.opex)} |`,
    );
  lines.push(
    '',
    `_Months are calendar months in UTC. ${report.currency}, before card fees and VAT unless stated. Flows are for complete months; MRR is on ${report.asOf.slice(0, 10)}._`,
    '',
  );
  return lines.join('\n');
}
