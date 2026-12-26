/**
 * What `/api/health` answers, the same in every product.
 *
 * Every product had its own copy of these forty lines, written into it by the
 * product template: what "ok" means, how the build's commit is read, how long
 * a probe may take and what the response looks like. A change to any of them
 * (the deploy's smoke check reads `commit`, the reconciler reads `ok`) then
 * had to be made once per product. The part that is truly a product's own is
 * the probe: which table proves that the app can read its own data.
 *
 * Booleans and states only: never a key, a hint of a key, a host or a
 * connection string.
 */

/** `unconfigured`: there is no database to ask, which is not the same as one that does not answer. */
export type DbState = 'up' | 'down' | 'unconfigured';

export interface Health {
  ok: boolean;
  commit: string | null;
  db: DbState;
  accounts: boolean;
  mail: boolean;
  ai: boolean;
  /** Everything built here that people cannot use yet, by name. Empty is the goal. */
  off: string[];
}

/**
 * Healthy means the database answers AND people can sign in. Mail and AI are
 * reported and do not decide it: a product without them still serves.
 * A product may report more parts of its own (which sign-in methods are set
 * up, say): they are carried through and decide nothing.
 */
export function summariseHealth<T extends Omit<Health, 'ok' | 'off'>>(
  input: T,
): T & { ok: boolean; off: string[] } {
  const off = Object.entries(input)
    .filter(([, value]) => value === false)
    .map(([part]) => part);
  return { ok: input.db === 'up' && input.accounts, ...input, off };
}

// Read through `globalThis`: this package is typed for the browser too.
function stampedCommit(): string | undefined {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  return env?.BUILD_COMMIT;
}

/** The commit stamped into this build, or null when it is not a full commit id. */
export function buildCommit(value: string | undefined = stampedCommit()): string | null {
  return value && /^[0-9a-f]{40}$/.test(value) ? value : null;
}

/**
 * Run a product's own database probe with a time limit.
 *
 * "Up" has to mean more than "the server answered": pass a query that reads
 * one of the app's own tables. A migration once created a table the app could
 * not read, and `select 1` was green throughout.
 */
export async function probeWithin(
  configured: boolean,
  probe: () => Promise<unknown>,
  timeoutMs = 2_000,
): Promise<DbState> {
  if (!configured) return 'unconfigured';
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    });
    await Promise.race([probe(), timeout]);
    return 'up';
  } catch {
    return 'down';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** 200 when healthy, 503 otherwise, with the same body saying which part is missing. Never cached. */
export function healthResponse(health: Health): Response {
  return Response.json(health, {
    status: health.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
