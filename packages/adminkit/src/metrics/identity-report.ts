import { monthEnd, monthsUpTo, movements } from './compute.js';
import { customerGroups, unified } from './identity.js';
import type { Facts } from './types.js';

/**
 * WHAT COUNTING A CUSTOMER ONCE CHANGES (`identity.ts`): how many customers
 * paid, by which methods, who paid by more than one, and the churn and new
 * MRR a count per payer id would have shown against the count per customer.
 * The difference is the "fake churn" the research found founders correcting
 * by hand. Complete months only.
 */
export type IdentityReport = {
  /** Distinct customers who paid in the window, counted once. */
  customers: number;
  /** Distinct (customer, method) payers: what a count per payment method sees. */
  payers: number;
  /** Customers per method; a customer paying two ways is in both. */
  byMethod: { method: string; customers: number }[];
  /** Customers who paid by more than one method. */
  multiMethod: number;
  /** Groups of ids merged by stated links (`Facts.sameCustomer`) that paid. */
  linked: number;
  /** Over the complete months: churned and new MRR counted per payer, and per customer. Minor units. */
  perPayer: { churned: number; newMrr: number };
  perCustomer: { churned: number; newMrr: number };
  months: number;
};

const UNKNOWN = 'unknown';

export function identityReport(facts: Facts, asOf: Date, count = 12): IdentityReport {
  const one = unified(facts);
  const months = monthsUpTo(asOf, count).filter((m) => monthEnd(m) <= asOf);
  const first = months[0] ? new Date(`${months[0]}-01T00:00:00.000Z`) : asOf;
  const inWindow = one.payments.filter((p) => (p.covers?.until ?? p.at) > first && p.at <= asOf);
  const methodsOf = new Map<string, Set<string>>();
  for (const p of inWindow)
    methodsOf.set(p.customer, (methodsOf.get(p.customer) ?? new Set()).add(p.method ?? UNKNOWN));
  const byMethod = new Map<string, number>();
  for (const set of methodsOf.values())
    for (const m of set) byMethod.set(m, (byMethod.get(m) ?? 0) + 1);
  // The same payments, keyed the way a per-provider count keys them: the payer id and the method.
  const raw = facts.payments.map((p) => ({
    ...p,
    customer: `${p.customer}\u0000${p.method ?? UNKNOWN}`,
  }));
  const sum = (ms: ReturnType<typeof movements>) => ({
    churned: ms.reduce((s, m) => s + m.churned, 0),
    newMrr: ms.reduce((s, m) => s + m.newMrr + m.reactivation, 0),
  });
  const groups = new Map<string, Set<string>>();
  for (const [id, root] of customerGroups(facts.sameCustomer ?? []))
    groups.set(root, (groups.get(root) ?? new Set()).add(id));
  return {
    customers: methodsOf.size,
    payers: [...methodsOf.values()].reduce((s, set) => s + set.size, 0),
    byMethod: [...byMethod]
      .map(([method, customers]) => ({ method, customers }))
      .sort((a, b) => b.customers - a.customers || a.method.localeCompare(b.method)),
    multiMethod: [...methodsOf.values()].filter((set) => set.size > 1).length,
    linked: [...groups.entries()].filter(([root, ids]) => ids.size > 1 && methodsOf.has(root))
      .length,
    perPayer: sum(movements(raw, months)),
    perCustomer: sum(movements(one.payments, months)),
    months: months.length,
  };
}
