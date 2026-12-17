import type { Cost, CostCategory } from './types.js';

/**
 * COSTS AS AN OWNER THINKS OF THEM, TURNED INTO THE KIT'S FACTS.
 *
 * An owner knows "the server is 20 a month since March", not a ledger line
 * per month. A `CostLine` says that once; `expandCosts` makes the months.
 * Presets name costs in plain words and carry the accounting category, so
 * nobody has to know what COGS means to fill the form in.
 */

export type CostLine = {
  id: string;
  category: CostCategory;
  note: string;
  /** Minor units, per period for a recurring line. */
  amount: number;
  /** null: once, on `from`. A number: every that many months from `from`. */
  everyMonths: number | null;
  from: Date;
  /** A recurring line's end; null while it runs. */
  until: Date | null;
};

export type CostPreset = {
  key: string;
  category: CostCategory;
  label: string;
  hint: string;
  usually: 'monthly' | 'yearly' | 'once';
};

/** In the order an owner meets them; the category is the kit's, the words are the default English. */
export const COST_PRESETS: CostPreset[] = [
  {
    key: 'hosting',
    category: 'cogs.hosting',
    label: 'Server and hosting',
    hint: 'Servers, database, storage, bandwidth',
    usually: 'monthly',
  },
  {
    key: 'ai-other',
    category: 'cogs.ai',
    label: 'AI or voice services',
    hint: 'Only plans the app does not already count per call',
    usually: 'monthly',
  },
  {
    key: 'payment-fees',
    category: 'cogs.payments',
    label: 'Payment fees',
    hint: 'Card and payout fees, if the provider bills them apart',
    usually: 'monthly',
  },
  {
    key: 'tools',
    category: 'opex.tools',
    label: 'Software and tools',
    hint: 'Domains, email, design, accounting, any subscription',
    usually: 'monthly',
  },
  {
    key: 'marketing',
    category: 'opex.marketing',
    label: 'Marketing',
    hint: 'Ads, sponsored posts, events, print',
    usually: 'once',
  },
  {
    key: 'people',
    category: 'opex.people',
    label: 'Salaries and freelancers',
    hint: 'Pay, social charges, contractors',
    usually: 'monthly',
  },
  {
    key: 'other',
    category: 'opex.other',
    label: 'Other',
    hint: 'Insurance, fees, office, anything else',
    usually: 'once',
  },
];

/**
 * An amount as people type it, in minor units: "20", "20.50", "20,50",
 * "1'200", "1 200", "CHF 1,200.00", "€12". Null for anything that is not one
 * clear positive amount under ten million.
 */
export function parseAmount(text: string): number | null {
  let t = text
    .trim()
    .replace(/^[A-Za-z€$£]{1,3}\.?\s*/, '')
    .replace(/\s*[A-Za-z€$£.\-–—]{1,4}$/, '');
  t = t.replace(/['’\s\u00a0\u202f]/g, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const lastSep = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
  let whole = t;
  let cents = '';
  // A separator followed by one or two digits at the end is the decimal point; any other is grouping.
  if (lastSep >= 0 && t.length - lastSep - 1 <= 2) {
    whole = t.slice(0, lastSep);
    cents = t.slice(lastSep + 1);
  }
  // Grouping only in threes (1'200, 1.200.000): "1.2.3" is not an amount.
  if (/[.,]/.test(whole) && !/^\d{1,3}([.,]\d{3})+$/.test(whole)) return null;
  whole = whole.replace(/[.,]/g, '');
  if (!/^\d+$/.test(whole || '0')) return null;
  const minor = Number(whole || '0') * 100 + Number(cents.padEnd(2, '0') || '0');
  return minor > 0 && minor < 1_000_000_000 ? minor : null;
}

/** The first instant of the month `months` after `d`'s, keeping the day where the month has it. */
function addMonths(d: Date, months: number): Date {
  const out = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1, d.getUTCHours(), d.getUTCMinutes()),
  );
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(d.getUTCDate(), last));
  return out;
}

/**
 * The cost facts up to `now`: one per period of a recurring line, each over
 * the time it pays for, so a yearly plan counts a twelfth a month; a period
 * cut short by `until` counts only its part.
 */
export function expandCosts(lines: readonly CostLine[], now: Date): Cost[] {
  const out: Cost[] = [];
  for (const line of lines) {
    if (line.everyMonths === null) {
      if (line.from <= now)
        out.push({
          id: line.id,
          category: line.category,
          amount: line.amount,
          at: line.from,
          note: line.note,
        });
      continue;
    }
    const step = Math.max(1, Math.floor(line.everyMonths));
    const end = line.until && line.until < now ? line.until : now;
    for (
      let k = 0, from = line.from;
      from < end && k < 1200;
      k++, from = addMonths(line.from, k * step)
    ) {
      const until = addMonths(line.from, (k + 1) * step);
      const cut = line.until && line.until < until ? line.until : until;
      const amount =
        cut < until
          ? (line.amount * (cut.getTime() - from.getTime())) / (until.getTime() - from.getTime())
          : line.amount;
      out.push({
        id: `${line.id}:${k}`,
        category: line.category,
        amount,
        at: from,
        covers: { from, until: cut },
        note: line.note,
      });
    }
  }
  return out;
}

export type Missing = {
  need: 'cash' | 'cash-stale' | 'hosting' | 'marketing';
  unlocks: string[];
  daysOld?: number;
};

/** A cash balance older than this is asked for again. */
export const CASH_STALE_DAYS = 45;

/**
 * What the owner could enter next, and which figures it would make true:
 * the shortest path from a board full of "not computable yet" to a real one.
 */
export function missingCosts(
  facts: { costs: readonly Cost[]; cash?: { balance: number; at: Date } | null },
  now: Date,
): Missing[] {
  const out: Missing[] = [];
  if (!facts.cash) out.push({ need: 'cash', unlocks: ['runway'] });
  else {
    const daysOld = Math.floor((now.getTime() - facts.cash.at.getTime()) / 86_400_000);
    if (daysOld > CASH_STALE_DAYS) out.push({ need: 'cash-stale', unlocks: ['runway'], daysOld });
  }
  if (!facts.costs.some((c) => c.category === 'cogs.hosting'))
    out.push({ need: 'hosting', unlocks: ['grossMargin', 'cogs'] });
  const quarter = now.getTime() - 90 * 86_400_000;
  if (!facts.costs.some((c) => c.category === 'opex.marketing' && c.at.getTime() >= quarter))
    out.push({ need: 'marketing', unlocks: ['cac', 'ltvToCac', 'payback'] });
  return out;
}
