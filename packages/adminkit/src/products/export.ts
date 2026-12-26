/**
 * What one product tells its owner's overview of all products: counts, never
 * a name or an address. The product answers `GET /api/admin/metrics` with it
 * to whoever holds its token, and "not found" to everybody else.
 *
 * NULL IS MISSING, NEVER ZERO. A figure the product does not record is null,
 * so the overview says so and leaves it out of the totals.
 */
import type { UsageReport } from '../numbers/usage.js';

export const PRODUCT_METRICS_SCHEMA = 'bitbaum.admin-metrics/v1';

/** The part of the schema every product can answer. Loki's export carries more; a reader ignores what it does not know. */
export type ProductMetrics = {
  schema: typeof PRODUCT_METRICS_SCHEMA;
  app: string;
  generated_at: string;
  currency: 'CHF';
  users: {
    /** Everybody with an account, the owner and the team left out. */
    total: number | null;
    active_1d: number | null;
    active_7d: number | null;
    active_30d: number | null;
    /** Accounts made in the last 30 days. */
    signups: number | null;
  };
  revenue: {
    customers_by_plan: Record<string, number> | null;
    /** What those plans bring in per month, in francs. */
    mrr_gross: number | null;
  };
};

/** The figures of the Numbers screen, as the export. `report` null: they could not be read. */
export function productMetrics({
  app,
  report,
  customersByPlan = null,
  mrrChf = null,
  now = new Date(),
}: {
  app: string;
  report: UsageReport | null;
  /** Paying customers per plan; leave out when nothing is sold or it is not known. */
  customersByPlan?: Record<string, number> | null;
  mrrChf?: number | null;
  now?: Date;
}): ProductMetrics {
  return {
    schema: PRODUCT_METRICS_SCHEMA,
    app,
    generated_at: now.toISOString(),
    currency: 'CHF',
    users: {
      total: report?.people ?? null,
      active_1d: report?.active.today ?? null,
      active_7d: report?.active.week.now ?? null,
      active_30d: report?.active.month.now ?? null,
      signups: report?.joined.month.now ?? null,
    },
    revenue: { customers_by_plan: customersByPlan, mrr_gross: mrrChf },
  };
}

const digest = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Whether the request carries the token, compared in constant time. False while no token is set. */
async function holds(request: Request, token: string | undefined): Promise<boolean> {
  const expected = token?.trim();
  const header = request.headers.get('authorization') ?? '';
  if (!expected || !header.startsWith('Bearer ')) return false;
  const [a, b] = await Promise.all([digest(header.slice(7).trim()), digest(expected)]);
  return a.reduce((differs, byte, i) => differs | (byte ^ b[i]!), 0) === 0;
}

/**
 * The whole route:
 *
 *   export const GET = (request: Request) =>
 *     answerMetrics(request, process.env.ADMIN_METRICS_TOKEN, async () =>
 *       productMetrics({ app: 'heidi', report: usageReport(await usageFacts(), new Date()) }));
 *
 * Without the token, with a wrong one, or while none is set, the answer is
 * 404, the same as an address that does not exist, and nothing is read.
 */
export async function answerMetrics(
  request: Request,
  token: string | undefined,
  load: () => Promise<ProductMetrics>,
): Promise<Response> {
  const headers = { 'cache-control': 'no-store' };
  if (!(await holds(request, token)))
    return Response.json({ error: 'Not found' }, { status: 404, headers });
  try {
    return Response.json(await load(), { headers });
  } catch {
    return Response.json({ error: 'The figures could not be read' }, { status: 503, headers });
  }
}
