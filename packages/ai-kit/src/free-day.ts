/**
 * A spent day of free OpenRouter requests, remembered between calls.
 *
 * OpenRouter gives an account a number of free REQUESTS a day (50, or 1,000
 * once it has bought credits) over all its `:free` models, and a REFUSED
 * request counts too (openrouter.ai/pricing, read 2026-12-24). One walk
 * already stops at such a refusal; the next call knew nothing of it and asked
 * again. Every message to every product on a full day therefore took one more
 * of the requests they all share. Found in Heidi, whose chat answered nobody.
 *
 * Once the vendor says the day is spent, its free models are not called with
 * that key until UTC midnight, when the allowance is new. Only the vendor's
 * own words close it: a busy model or a busy minute does not. A key somebody
 * brought is theirs, and is never judged here.
 *
 * On `globalThis`, because a bundler may load this module once per route.
 */
import type { Link } from "./chain.js";
import { nextUtcReset } from "./policy.js";

const KEY = Symbol.for("bitbaum.ai-kit.free-day");
type Store = Record<symbol, Map<string, number> | undefined>;
const spentUntil: Map<string, number> = ((globalThis as unknown as Store)[KEY] ??= new Map());

/** Asking this link costs one of the account's daily free requests, answered or not. */
export function countsFreeRequests(link: Link): boolean {
  return (
    link.provider.id === "openrouter" &&
    !link.provider.byok &&
    (link.model.endsWith(":free") || link.model === "openrouter/free")
  );
}

/** Read a refusal; true when it says the account's free day is spent. */
export function learnFreeDay(link: Link, key: string, message: string, now = Date.now()): boolean {
  if (!countsFreeRequests(link)) return false;
  if (!/free-models-per-day|free model requests per day/i.test(message)) return false;
  spentUntil.set(key, nextUtcReset(now));
  return true;
}

/** Is this link's free day already known to be spent? */
export function freeDaySpent(link: Link, key: string, now = Date.now()): boolean {
  return countsFreeRequests(link) && (spentUntil.get(key) ?? 0) > now;
}

/** Forget what was learned. For tests. */
export function resetFreeDay(): void {
  spentUntil.clear();
}
