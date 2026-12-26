/** The other end of `answerMetrics`: every product's figures, read at once. */
import { PRODUCT_METRICS_SCHEMA } from './export.js';

export type ProductSource = {
  id: string;
  name: string;
  /** The product's origin: `https://fragheidi.ch`. */
  url: string;
  /** Its back office, for the link: a path or an address. */
  office?: string;
  /** Its `ADMIN_METRICS_TOKEN`. Without one the product counts as not connected. */
  token?: string;
};

export type ProductFigures = {
  accounts: number | null;
  joined: number | null;
  active: number | null;
  paying: number | null;
  mrrChf: number | null;
};

export type ProductRow = {
  id: string;
  name: string;
  /** Where the row leads: the product's back office, or its front page. */
  href: string;
  /** What its health check answers; null when it gave no answer in time. */
  up: boolean | null;
  /** `off`: no token here. `unreadable`: it refused, failed, or answered something else. */
  state: 'read' | 'off' | 'unreadable';
  figures: ProductFigures;
};

const NOTHING: ProductFigures = {
  accounts: null,
  joined: null,
  active: null,
  paying: null,
  mrrChf: null,
};

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
/** A count is a finite number from 0 up; anything else is missing. */
const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

/** The figures in an answer, or null when it is not this schema. */
export function figuresOf(answer: unknown): ProductFigures | null {
  const { schema, users, revenue } = record(answer);
  if (schema !== PRODUCT_METRICS_SCHEMA) return null;
  const u = record(users);
  const r = record(revenue);
  const plans =
    r.customers_by_plan && typeof r.customers_by_plan === 'object'
      ? Object.values(r.customers_by_plan).map(count)
      : null;
  return {
    accounts: count(u.total),
    joined: count(u.signups),
    active: count(u.active_30d),
    paying:
      plans && plans.every((n) => n !== null) ? plans.reduce<number>((a, n) => a + n!, 0) : null,
    mrrChf: count(r.mrr_gross),
  };
}

export type ReadOptions = { fetch?: typeof fetch; timeoutMs?: number };

/**
 * One row per product, in the order given. Never throws: a product that is
 * down or slow is a row that says so, and holds up no other. The token goes to
 * the product's own https address only; a redirect is refused, not followed.
 */
export function readProducts(
  products: readonly ProductSource[],
  { fetch: get = fetch, timeoutMs = 6_000 }: ReadOptions = {},
): Promise<ProductRow[]> {
  return Promise.all(
    products.map(async (product): Promise<ProductRow> => {
      const at = (path: string) => new URL(path, product.url);
      const ask = (path: string, headers: Record<string, string> = {}) =>
        get(at(path), {
          headers,
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(timeoutMs),
        });
      const token = at('/').protocol === 'https:' ? product.token?.trim() : undefined;
      const [up, figures] = await Promise.all([
        ask('/api/health').then(
          (answer) => answer.ok,
          () => null,
        ),
        token
          ? ask('/api/admin/metrics', { authorization: `Bearer ${token}` })
              .then(async (answer) => (answer.ok ? figuresOf(await answer.json()) : null))
              .catch(() => null)
          : null,
      ]);
      return {
        id: product.id,
        name: product.name,
        href: at(product.office ?? '/').href,
        up,
        state: !token ? 'off' : figures ? 'read' : 'unreadable',
        figures: figures ?? NOTHING,
      };
    }),
  );
}

/** A sum over the products that know the figure, and how many those are. */
export type Total = { sum: number; known: number };

export function totalsOf(rows: readonly ProductRow[]): Record<keyof ProductFigures, Total> {
  const total = (key: keyof ProductFigures): Total => {
    const known = rows.flatMap((row) => row.figures[key] ?? []);
    return { sum: known.reduce((a, n) => a + n, 0), known: known.length };
  };
  return {
    accounts: total('accounts'),
    joined: total('joined'),
    active: total('active'),
    paying: total('paying'),
    mrrChf: total('mrrChf'),
  };
}
