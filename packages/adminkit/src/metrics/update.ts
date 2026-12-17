import { monthEnd } from './compute.js';
import { type Ask, numbersIn, unmatchedNumbers } from './explain.js';
import { formatValue, LOWER_IS_BETTER } from './format.js';
import type { MetricId, Report } from './types.js';

/**
 * THE MONTHLY UPDATE IN ONE STEP, in two versions.
 *
 * From docs/product/executive-portal-research-2026-12-14.md: investor
 * updates take "1-2 hours" (Neumann); readers who get them late "assume it's
 * not good" (SaaStr); one founder asks "do you run 2 update emails, the
 * insider one and outsider one?" (HN 28516089); "The biggest red flag is
 * anything hidden, missing, or omitted" (Bain Capital Ventures).
 *
 *  - INSIDER (board, investors, lenders): every headline figure including
 *    cash, burn and runway, what moved the wrong way, and what cannot be
 *    computed yet with why.
 *  - OUTSIDER (angels, friends, a wider list): growth and use only. It says
 *    in its last line that the money figures go to investors separately, so
 *    nothing is left out silently.
 *
 * THE FIGURES COME ONLY FROM THE REPORT (`updateFacts`): every number in the
 * update is the kit's, formatted as the board shows it. `updateText` turns
 * them into a complete update with no model at all. A model may then write
 * the prose around them (`draftUpdate`): it sees the facts and the owner's
 * own notes and asks, nothing else, and an answer with a number neither
 * holds is thrown away (the check `explain.ts` uses). The kit calls no
 * model itself and runs on no timer; the app asks, after showing the cost
 * (`costBound`), and the owner presses send.
 */

export type Audience = 'insider' | 'outsider';

export const AUDIENCE_FIGURES: Record<Audience, MetricId[]> = {
  insider: [
    'mrr',
    'arr',
    'mrrGrowth',
    'payingCustomers',
    'revenue',
    'grossMargin',
    'netBurn',
    'runway',
    'logoChurn',
    'nrr',
    'cac',
    'mau',
  ],
  outsider: ['mrr', 'mrrGrowth', 'payingCustomers', 'mau'],
};

export type UpdateInput = {
  company: string;
  audience: Audience;
  /** The owner's own words: what went well, what did not, what they ask for. One item per line. */
  highlights?: string;
  lowlights?: string;
  asks?: string;
};

export type UpdateFacts = {
  company: string;
  audience: Audience;
  /** The last complete month, `YYYY-MM`. */
  month: string;
  figures: {
    id: MetricId;
    label: string;
    value: string;
    change: string | null;
    good: boolean | null;
    basis: string;
    n?: number;
  }[];
  /** Figures that cannot be computed yet, with why (insider only). */
  refused: { label: string; why: string }[];
  highlights: string[];
  lowlights: string[];
  asks: string[];
};

const lines = (text?: string) =>
  (text ?? '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 12);

/** The facts of the update: the last complete month's figures for this audience, each with its change on the month before. */
export function updateFacts(report: Report, input: UpdateInput, locale = 'en'): UpdateFacts {
  const asOf = new Date(report.asOf);
  const complete = report.months.filter((m) => monthEnd(m) <= asOf);
  const month = complete.at(-1) ?? report.months[0] ?? report.asOf.slice(0, 7);
  const before = complete.at(-2);
  const figures: UpdateFacts['figures'] = [];
  const refused: UpdateFacts['refused'] = [];
  for (const id of AUDIENCE_FIGURES[input.audience]) {
    const m = report.metrics[id];
    if (m.value === null) {
      refused.push({ label: m.label, why: m.why ?? '' });
      continue;
    }
    const at = (key?: string) =>
      key ? (m.series?.find((p) => p.month === key)?.value ?? null) : null;
    const now = at(month);
    const was = at(before);
    const delta = now !== null && was !== null ? now - was : null;
    // A rate's change is in percentage points, not a percent of itself.
    const amount = (v: number) =>
      m.unit === 'percent'
        ? `${formatValue(v, 'count', report.currency, locale)} pp`
        : formatValue(v, m.unit, report.currency, locale);
    const change =
      delta === null
        ? null
        : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${amount(Math.abs(delta))}`;
    const good =
      delta === null || delta === 0 ? null : LOWER_IS_BETTER.has(id) ? delta < 0 : delta > 0;
    figures.push({
      id,
      label: m.label,
      value:
        formatValue(m.value, m.unit, report.currency, locale) +
        (m.unit === 'months' ? ' months' : ''),
      change,
      good,
      basis: m.basis,
      ...(m.n !== undefined ? { n: m.n } : {}),
    });
  }
  return {
    company: input.company,
    audience: input.audience,
    month,
    figures,
    refused: input.audience === 'insider' ? refused : [],
    highlights: lines(input.highlights),
    lowlights: input.audience === 'insider' ? lines(input.lowlights) : [],
    asks: lines(input.asks),
  };
}

/** The whole update without a model: complete, correct, plain. Also what a model's draft is checked against. */
export function updateText(f: UpdateFacts): string {
  const out: string[] = [];
  out.push(`${f.company ? `${f.company}: ` : ''}update for ${f.month}`, '');
  out.push('Figures (last complete month; change on the month before):');
  for (const x of f.figures)
    out.push(`- ${x.label}: ${x.value}${x.change ? ` (${x.change})` : ''}`);
  const better = f.figures.filter((x) => x.good === true);
  const worse = f.figures.filter((x) => x.good === false);
  if (better.length || f.highlights.length) {
    out.push('', 'Went well:');
    for (const x of better) out.push(`- ${x.label} moved the right way: ${x.change}.`);
    for (const h of f.highlights) out.push(`- ${h}`);
  }
  if (f.audience === 'insider' && (worse.length || f.lowlights.length)) {
    out.push('', 'Did not go well:');
    for (const x of worse) out.push(`- ${x.label} moved the wrong way: ${x.change}.`);
    for (const l of f.lowlights) out.push(`- ${l}`);
  }
  if (f.refused.length) {
    out.push('', 'Not computable yet:');
    for (const r of f.refused) out.push(`- ${r.label}: ${r.why}`);
  }
  if (f.asks.length) {
    out.push('', 'Asks:');
    for (const a of f.asks) out.push(`- ${a}`);
  }
  if (f.audience === 'outsider')
    out.push(
      '',
      'This is the short version. Cash, burn and runway go to investors in the full update.',
    );
  return out.join('\n');
}

export function updateMessages(
  f: UpdateFacts,
  writeIn = 'English',
): { role: 'system' | 'user'; content: string }[] {
  return [
    {
      role: 'system',
      content: [
        "You write a founder's monthly update to " +
          (f.audience === 'insider'
            ? 'the board, investors and lenders'
            : 'friends of the company and small investors') +
          '.',
        "Use ONLY the facts and the founder's notes you are given. Every number you write must appear in them, written the same way.",
        'Do not compute new numbers, do not estimate, do not quote benchmarks, do not invent causes, people or plans.',
        'Keep every figure, every item that did not go well and every ask: leaving one out is worse than saying it plainly.',
      ].join(' '),
    },
    {
      role: 'user',
      content: `Facts and notes:\n${updateText(f)}\n\nWrite in ${writeIn}, plain text, at most 300 words, with these short headings:\nThe month in one line\nFigures\n${f.audience === 'insider' ? 'Went well\nDid not go well\n' : 'Went well\n'}Asks`,
    },
  ];
}

/**
 * The most a draft can use, before it is asked: every call sends the prompt
 * and gets at most `maxTokens` back. Input tokens are bounded by the
 * prompt's UTF-8 bytes (no tokenizer turns a byte into more than one
 * token), so this is a ceiling, not an estimate. `pricePerMillion` in the
 * app's money per million tokens; 0 for free models.
 */
export function costBound(
  messages: { content: string }[],
  opts: { maxTokens: number; attempts: number; pricePerMillion: number },
): { calls: number; tokensPerCall: number; tokens: number; cost: number } {
  const bytes = messages.reduce((s, m) => s + new TextEncoder().encode(m.content).length, 0);
  const tokensPerCall = bytes + opts.maxTokens;
  const tokens = tokensPerCall * opts.attempts;
  return {
    calls: opts.attempts,
    tokensPerCall,
    tokens,
    cost: (tokens / 1_000_000) * opts.pricePerMillion,
  };
}

export type Draft =
  | {
      status: 'checked';
      text: string;
      model: string;
      rejected: { model: string | null; numbers: string[] }[];
    }
  | { status: 'facts-only'; text: string; rejected: { model: string | null; numbers: string[] }[] };

/** Ask for prose, check every number against the facts and notes, ask the next, or fall back to `updateText`. */
export async function draftUpdate(
  f: UpdateFacts,
  ask: Ask,
  opts: { writeIn?: string; attempts?: number } = {},
): Promise<Draft> {
  const facts = updateText(f);
  const messages = updateMessages(f, opts.writeIn ?? 'English');
  const rejected: Draft['rejected'] = [];
  for (let attempt = 0; attempt < (opts.attempts ?? 3); attempt++) {
    let answer: { text: string; model: string };
    try {
      answer = await ask(messages, attempt);
    } catch {
      rejected.push({ model: null, numbers: [] });
      continue;
    }
    const text = answer.text.trim();
    if (!text || text.length > 6000) {
      rejected.push({ model: answer.model, numbers: [] });
      continue;
    }
    const bad = unmatchedNumbers(text, [facts]);
    // Every figure must survive the rewrite: a number of the facts that the draft dropped is an omission.
    const kept = numbersIn(text);
    const dropped = f.figures.filter(
      (x) =>
        !numbersIn(x.value).every((n) =>
          kept.some((k) => Math.abs(k.value - n.value) <= n.step / 2 + 1e-9),
        ),
    );
    if (bad.length === 0 && dropped.length === 0)
      return { status: 'checked', text, model: answer.model, rejected };
    rejected.push({
      model: answer.model,
      numbers: [...bad, ...dropped.map((x) => `${x.label} missing`)],
    });
  }
  return { status: 'facts-only', text: facts, rejected };
}
