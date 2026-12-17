import type { Metric, Unit } from './types.js';

/**
 * Figures as text. Money arrives in minor units and leaves in the currency's
 * own format; anything at or over ten thousand is compacted (12.9K), never a
 * bare long number that has to be counted.
 */
export function formatValue(
  value: number | null,
  unit: Unit,
  currency: string,
  locale = 'en',
): string {
  if (value === null || !Number.isFinite(value)) return '–';
  switch (unit) {
    case 'money': {
      const major = value / 100;
      const compact = Math.abs(major) >= 10_000;
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        notation: compact ? 'compact' : 'standard',
        maximumFractionDigits: compact ? 1 : Math.abs(major) >= 100 ? 0 : 2,
      }).format(major);
    }
    case 'percent':
      return `${new Intl.NumberFormat(locale, { maximumFractionDigits: Math.abs(value) >= 10 ? 0 : 1 }).format(value)}%`;
    case 'months':
      return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
    case 'ratio':
      return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}×`;
    case 'count':
      return new Intl.NumberFormat(locale, {
        notation: Math.abs(value) >= 10_000 ? 'compact' : 'standard',
        maximumFractionDigits: 1,
      }).format(value);
    case 'days':
    case 'hours':
      return new Intl.NumberFormat(locale, {
        maximumFractionDigits: Math.abs(value) >= 10 ? 0 : 1,
      }).format(value);
    case 'ms':
      return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value)} ms`;
    case 'score':
      return new Intl.NumberFormat(locale, {
        maximumFractionDigits: 0,
        signDisplay: 'exceptZero',
      }).format(value);
  }
}

/** An amount without its currency sign, for columns under a heading that names it; a true minus sign, never wrapped. */
export function formatAmount(
  value: number,
  locale = 'en',
  decimals = Math.abs(value) >= 10_000 ? 0 : 2,
): string {
  const major = value / 100;
  const text = new Intl.NumberFormat(locale, {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(Math.abs(major));
  return major < 0 ? `−${text}` : text;
}

/** An axis tick: whole units, the currency once in the axis title. */
export function formatTick(value: number, unit: 'money' | 'count', locale = 'en'): string {
  const v = unit === 'money' ? value / 100 : value;
  return new Intl.NumberFormat(locale, {
    notation: Math.abs(v) >= 10_000 ? 'compact' : 'standard',
    maximumFractionDigits: 0,
  }).format(v);
}

/** Figures where less is better: a rise is shown as bad. */
export const LOWER_IS_BETTER: ReadonlySet<string> = new Set([
  'cogs',
  'opex',
  'netBurn',
  'logoChurn',
  'cac',
  'payback',
]);

/** The change from the month before, from the figure's own history; null without two values. */
export function deltaOf(
  metric: Metric,
  better?: 'up' | 'down' | 'none',
): { change: number; good: boolean } | null {
  const values = (metric.series ?? [])
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));
  if (values.length < 2) return null;
  const change = values.at(-1)! - values.at(-2)!;
  if (change === 0) return { change, good: true };
  const way = better ?? (LOWER_IS_BETTER.has(metric.id) ? 'down' : 'up');
  return { change, good: way === 'none' ? true : way === 'down' ? change < 0 : change > 0 };
}

/** Round numbers for an axis: 0, 1, 2, 5 × 10ⁿ steps covering [min, max]. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (min === max) return [min];
  const raw = (max - min) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step)
    out.push(Math.round(v / step) * step);
  if (out.at(-1)! < max) out.push(out.at(-1)! + step);
  return out;
}
