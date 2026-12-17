import { formatValue } from './format.js';
import type { MetricId, Report } from './types.js';

/**
 * "EXPLAIN THIS MONTH": what happened, why, and what to do next, in words.
 *
 * Two layers, so there is always an answer and never an invented number:
 *
 *  1. THE BRIEFING (`briefing`): plain sentences built from the report by
 *     code, every figure formatted as the board shows it. Free, instant,
 *     always right.
 *  2. THE EXPLANATION (`explainMonth`): a model reads ONLY the briefing and
 *     writes what it means and what to do. Every number in its answer is then
 *     checked against the briefing (`unmatchedNumbers`); an answer with a
 *     number the briefing does not hold is thrown away and the next model is
 *     asked, up to `attempts`. If none passes, the briefing alone is shown.
 *
 * The kit calls no model itself: the app hands it `ask`, so the app decides
 * which models, at what cost, under whose limits.
 */

export type Ask = (
  messages: { role: 'system' | 'user'; content: string }[],
  attempt: number,
) => Promise<{ text: string; model: string }>;

export type Explanation =
  | { status: 'checked'; text: string; model: string; briefing: string[]; rejected: Rejected[] }
  | { status: 'facts-only'; briefing: string[]; rejected: Rejected[] };
export type Rejected = { model: string; numbers: string[] } | { model: null; error: string };

const pct = (v: number | null, locale: string) => formatValue(v, 'percent', '', locale);

/** The facts of the last complete month, as sentences, with the board's own formatting. */
export function briefing(report: Report, locale = 'en'): string[] {
  const money = (v: number) => formatValue(v, 'money', report.currency, locale);
  const m = report.metrics;
  const val = (id: MetricId) => formatValue(m[id].value, m[id].unit, report.currency, locale);
  const known = (id: MetricId) => m[id].value !== null;
  // The last complete month is the one before the current; the current month is still running.
  const last = report.pnl.at(-2);
  const before = report.pnl.at(-3);
  const move = report.movements.at(-2);
  const out: string[] = [];
  const updown = (delta: number) =>
    delta > 0 ? `up ${money(delta)}` : delta < 0 ? `down ${money(-delta)}` : 'unchanged';
  if (!last) return ['There is no complete month yet.'];
  out.push(
    `The month explained is ${last.month}; figures marked "now" are on ${report.asOf.slice(0, 10)}.`,
  );
  if (known('mrr'))
    out.push(
      `MRR now: ${val('mrr')}, from ${val('payingCustomers')} paying customers (${val('arppu')} each on average).`,
    );
  if (move) {
    // Totals and directions are computed here, so the model never has to add, subtract or guess which month moved.
    const gained = move.newMrr + move.expansion + move.reactivation;
    const lost = move.contraction + move.churned;
    out.push(
      `MRR at the end of ${move.month}: ${money(move.endMrr)}; at its start: ${money(move.startMrr)}; ${updown(move.endMrr - move.startMrr)} over the month.`,
    );
    out.push(
      `MRR gained in ${move.month}: ${money(gained)} in all (new ${money(move.newMrr)}, expansion ${money(move.expansion)}, returning ${money(move.reactivation)}). Lost: ${money(lost)} in all (contraction ${money(move.contraction)}, churned ${money(move.churned)}). ${gained >= lost ? 'More was gained than lost.' : 'More was lost than gained.'}`,
    );
    if (known('mrr'))
      out.push(
        `Since the end of ${move.month}, in the month still running: MRR ${updown(m.mrr.value! - move.endMrr)}, to ${val('mrr')} now.`,
      );
  }
  if (known('mrrGrowth')) out.push(`MRR growth in ${last.month}: ${val('mrrGrowth')}.`);
  out.push(
    `Revenue in ${last.month}: ${money(last.revenue)}${before ? ` (${before.month}: ${money(before.revenue)})` : ''}.`,
  );
  const costs = Object.entries(last.byCategory)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} ${money(v!)}`);
  out.push(
    `Costs in ${last.month}: ${money(last.cogs + last.opex)} in all; cost of revenue ${money(last.cogs)}, operating costs ${money(last.opex)}${costs.length ? ` (by kind: ${costs.join(', ')})` : ''}.`,
  );
  if (last.revenue > 0) {
    const margin = ((last.revenue - last.cogs) / last.revenue) * 100;
    const was =
      before && before.revenue > 0 ? ((before.revenue - before.cogs) / before.revenue) * 100 : null;
    out.push(
      `Gross margin in ${last.month}: ${pct(margin, locale)}${was !== null ? ` (${before!.month}: ${pct(was, locale)})` : ''}.`,
    );
  }
  const net = last.revenue - last.cogs - last.opex;
  out.push(
    net >= 0
      ? `Net result in ${last.month}: a profit of ${money(net)}.`
      : `Net result in ${last.month}: a loss of ${money(-net)}.`,
  );
  for (const id of [
    'runway',
    'logoChurn',
    'nrr',
    'grr',
    'quickRatio',
    'cac',
    'ltv',
    'ltvToCac',
    'payback',
    'ruleOf40',
  ] as MetricId[]) {
    if (known(id))
      out.push(`${m[id].label}: ${val(id)}${m[id].unit === 'months' ? ' months' : ''}.`);
  }
  const signups = m.signups.series ?? [];
  const s1 = signups.at(-2);
  const s0 = signups.at(-3);
  if (s1)
    out.push(
      `Sign-ups in ${s1.month}: ${s1.value ?? 0}${s0 ? ` (${s0.month}: ${s0.value ?? 0})` : ''}.`,
    );
  if (known('conversion'))
    out.push(`${m.conversion.label}: ${val('conversion')} of ${m.conversion.n} people.`);
  out.push(
    `Active people now: ${val('dau')} today, ${val('wau')} in 7 days, ${val('mau')} in 30 days${known('stickiness') ? `; stickiness ${val('stickiness')}` : ''}.`,
  );
  // A runway that is empty because nothing is being burned is good news, not missing data: say so, or a reader asks for a cash balance it already has.
  const unlimited = !known('runway') && /^Not burning cash/.test(m.runway.why ?? '');
  if (unlimited)
    out.push(
      'Runway: not limited, because revenue covers costs, so no cash is being used up. A cash balance is entered.',
    );
  const refused = (Object.keys(m) as MetricId[]).filter(
    (id) => !known(id) && !(id === 'runway' && unlimited),
  );
  if (refused.length)
    out.push(
      `Not computable yet: ${refused.map((id) => `${m[id].label} (${m[id].why})`).join('; ')}.`,
    );
  return out;
}

/** The prompt: the briefing and nothing else, with the rule that every number must come from it. */
export function explainMessages(
  facts: string[],
  writeIn = 'English',
): { role: 'system' | 'user'; content: string }[] {
  return [
    {
      role: 'system',
      content: [
        'You advise the founder of a small software company like a careful finance lead.',
        'Use ONLY the facts you are given. Every number you write must appear in the facts, written the same way.',
        'Do not compute new numbers, do not estimate, do not quote benchmarks or other companies, do not invent causes.',
        'Where the facts cannot settle something, say which data would.',
      ].join(' '),
    },
    {
      role: 'user',
      content: `Facts:\n${facts.map((f) => `- ${f}`).join('\n')}\n\nWrite in ${writeIn}, plain text, at most 220 words, with these four short headings:\nWhat happened\nWhy, from the facts\nWhat to do next (three actions, each tied to a fact)\nWhat to measure or enter next`,
    },
  ];
}

/**
 * Every number in a text, unsigned, with how precisely it is written: "1'200",
 * "1’200.50", "1,200", "1.200.000", "12.5%", "12,5" (a decimal comma), "12.9K",
 * "1.2M". Signs are left off on purpose: "fell by 58" and "−58" are one fact.
 */
export function numbersIn(text: string): { value: number; step: number; raw: string }[] {
  const out: { value: number; step: number; raw: string }[] = [];
  for (const match of text.matchAll(/(\d+(?:[’',.]\d+)*)(\s?[KkMm](?![A-Za-z]))?%?/g)) {
    let t = match[1]!.replace(/[’']/g, '');
    const commas = (t.match(/,/g) ?? []).length;
    const dots = (t.match(/\./g) ?? []).length;
    if (commas && dots) {
      // Both: the last one is the decimal point, the other groups thousands.
      const decimal = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.';
      t = t.replace(new RegExp(`\\${decimal === ',' ? '.' : ','}`, 'g'), '').replace(',', '.');
    } else if (commas) t = /^\d{1,3}(,\d{3})+$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
    else if (dots > 1) t = t.replace(/\./g, '');
    if (!/^\d+(\.\d+)?$/.test(t)) continue;
    const decimals = t.includes('.') ? t.length - t.indexOf('.') - 1 : 0;
    const suffix = match[2]?.trim().toLowerCase();
    const scale = suffix === 'k' ? 1_000 : suffix === 'm' ? 1_000_000 : 1;
    out.push({ value: Number(t) * scale, step: 10 ** -decimals * scale, raw: match[0].trim() });
  }
  return out;
}

/** The numbers in `answer` that the facts do not hold, at the precision the answer writes them. Small counts (0 to 12) are free: headings, "three actions". */
export function unmatchedNumbers(answer: string, facts: string[]): string[] {
  const allowed = numbersIn(facts.join('\n'));
  return numbersIn(answer)
    .filter((n) => !(Number.isInteger(n.value) && n.value <= 12 && n.step === 1))
    .filter((n) => !allowed.some((a) => Math.abs(a.value - n.value) <= n.step / 2 + 1e-9))
    .map((n) => n.raw);
}

/** Ask, check, ask the next, or fall back to the briefing. */
export async function explainMonth(
  report: Report,
  ask: Ask,
  opts: { writeIn?: string; locale?: string; attempts?: number } = {},
): Promise<Explanation> {
  const facts = briefing(report, opts.locale ?? 'en');
  const messages = explainMessages(facts, opts.writeIn ?? 'English');
  const rejected: Rejected[] = [];
  for (let attempt = 0; attempt < (opts.attempts ?? 3); attempt++) {
    let answer: { text: string; model: string };
    try {
      answer = await ask(messages, attempt);
    } catch (error) {
      rejected.push({
        model: null,
        error: error instanceof Error ? error.message.slice(0, 200) : 'failed',
      });
      continue;
    }
    const text = answer.text.trim();
    if (!text || text.length > 4000) {
      rejected.push({ model: answer.model, numbers: [] });
      continue;
    }
    const bad = unmatchedNumbers(text, facts);
    if (bad.length === 0)
      return { status: 'checked', text, model: answer.model, briefing: facts, rejected };
    rejected.push({ model: answer.model, numbers: bad });
  }
  return { status: 'facts-only', briefing: facts, rejected };
}
