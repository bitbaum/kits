import type { Facts } from './types.js';

/**
 * REVENUE IDENTITY: one customer, however they pay.
 *
 * Founders fix churn by hand because "a changed payment method reads as a
 * cancellation" ("fake churn", HN 25666564, in
 * docs/product/executive-portal-research-2026-12-14.md). A customer who
 * moves from card to bank transfer, or from one provider to another, shows
 * up under a second id: the first id churns, the second is new, and both
 * churn and growth are overstated.
 *
 * An app states which ids are the same customer (`Facts.sameCustomer`:
 * pairs, from whatever it knows: one account, one verified e-mail, a
 * provider's own customer link). `unified` merges them before anything is
 * computed, so every figure counts that customer once. The kit never
 * guesses a link (no matching on names or amounts): an unstated pair stays
 * two customers.
 */

/** Every id mapped to its group's id: the smallest id of the group, so the result does not depend on order. */
export function customerGroups(pairs: readonly (readonly [string, string])[]): Map<string, string> {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let root = x;
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!;
    // Path compression.
    let at = x;
    while (parent.has(at) && parent.get(at) !== root) {
      const next = parent.get(at)!;
      parent.set(at, root);
      at = next;
    }
    return root;
  };
  for (const [a, b] of pairs) {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      if (ra < rb) parent.set(rb, ra);
      else parent.set(ra, rb);
    }
  }
  const out = new Map<string, string>();
  for (const id of parent.keys()) out.set(id, find(id));
  return out;
}

/** The facts with every linked id replaced by its group's id. The same object back when nothing is linked. */
export function unified(facts: Facts): Facts {
  if (!facts.sameCustomer?.length) return facts;
  const group = customerGroups(facts.sameCustomer);
  const id = (c: string) => group.get(c) ?? c;
  return {
    ...facts,
    payments: facts.payments.map((p) =>
      group.has(p.customer) ? { ...p, customer: id(p.customer) } : p,
    ),
    signups: facts.signups.map((s) => (group.has(s.actor) ? { ...s, actor: id(s.actor) } : s)),
    activity: facts.activity.map((a) => (group.has(a.actor) ? { ...a, actor: id(a.actor) } : a)),
    // Merged once: a second pass finds nothing left to merge.
    sameCustomer: [],
  };
}
