/**
 * WHO PAYS FOR THE MODELS, AND HOW MUCH THE OWNER MAY LOSE.
 *
 * The owner's rule (2026-12-23), the same in every product:
 *
 *   own key      the reader's key pays. We are the plumbing: no limit of ours.
 *   paying       models cost at most a share of what this person paid. What is
 *                kept covers fees, tax and the margin, so a subscriber never
 *                loses us money.
 *   everybody    free models only, and an offer to subscribe or bring a key.
 *   else
 *
 * Once there is money to spend, the owner may set a LOSS BUDGET: the most the
 * models of people who do not pay may cost in thirty days, and per person,
 * until a date. It is 0 until somebody sets it, and it ends by itself.
 *
 * Pure: the product stores the policy (`writePolicy` gives one line of text),
 * counts what was spent, and holds the money before a call. Amounts are in
 * millionths of one currency. Anything that cannot be read is `NO_LOSS`.
 */
export type MoneyPolicy = {
  /** Of every payment, the percent kept for fees, tax and margin. Models may cost the rest. */
  keepPercent: number;
  /** The most the owner may lose on people who do not pay, in any thirty days. 0: nothing. */
  lossMicro: number;
  /** Of that, the most for one person. */
  perPersonMicro: number;
  /** The last day the loss budget holds (`2027-06-30`). Without one there is no loss budget. */
  until: string | null;
};

/** The least that is kept: what card fees and tax take of a payment. Below it a subscriber costs money. */
export const FLOOR_PERCENT = 15;

/** Nothing can be lost: the policy until an owner decides otherwise, and whenever one cannot be read. */
export const NO_LOSS: MoneyPolicy = Object.freeze({
  keepPercent: 88,
  lossMicro: 0,
  perPersonMicro: 0,
  until: null,
});

export type PolicyRules = {
  /** The least that may be kept, percent. Default `FLOOR_PERCENT`. */
  floorPercent?: number;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const whole = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function realDay(v: unknown): v is string {
  if (typeof v !== 'string' || !DAY.test(v)) return false;
  const at = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === v;
}

/** The field of a policy that is not allowed, or null when all of it is. */
export function policyProblem(p: MoneyPolicy, rules: PolicyRules = {}): PolicyField | null {
  const floor = rules.floorPercent ?? FLOOR_PERCENT;
  if (!Number.isFinite(p.keepPercent) || p.keepPercent < floor || p.keepPercent > 100)
    return 'keep';
  if (!whole(p.lossMicro)) return 'loss';
  if (!whole(p.perPersonMicro) || p.perPersonMicro > p.lossMicro) return 'person';
  if (p.lossMicro > 0 && p.perPersonMicro === 0) return 'person';
  if (p.until !== null && !realDay(p.until)) return 'until';
  if (p.lossMicro > 0 && p.until === null) return 'until';
  return null;
}

/** The stored line back as a policy. Missing, damaged or not allowed: `NO_LOSS`. */
export function readPolicy(raw: string | null | undefined, rules: PolicyRules = {}): MoneyPolicy {
  if (!raw) return NO_LOSS;
  try {
    const v = JSON.parse(raw) as Partial<MoneyPolicy> | null;
    if (!v || typeof v !== 'object') return NO_LOSS;
    const policy: MoneyPolicy = {
      keepPercent: v.keepPercent as number,
      lossMicro: v.lossMicro as number,
      perPersonMicro: v.perPersonMicro as number,
      until: v.until ?? null,
    };
    return policyProblem(policy, rules) === null ? policy : NO_LOSS;
  } catch {
    return NO_LOSS;
  }
}

/** The policy as one line of text, for the product's settings. */
export function writePolicy(p: MoneyPolicy): string {
  const { keepPercent, lossMicro, perPersonMicro, until } = p;
  return JSON.stringify({ keepPercent, lossMicro, perPersonMicro, until });
}

/** The names of the fields `AiMoney` posts. */
export const POLICY_FIELDS = {
  keep: 'keep',
  loss: 'loss',
  person: 'person',
  until: 'until',
} as const;
export type PolicyField = keyof typeof POLICY_FIELDS;

export const isPolicyField = (v: unknown): v is PolicyField =>
  typeof v === 'string' && Object.hasOwn(POLICY_FIELDS, v);

/** `12`, `12.50`, `12,50`, `1'200`. NaN for anything else, and for less than nothing. */
function amount(form: FormData, name: string): number {
  const raw = form.get(name);
  const text =
    typeof raw === 'string'
      ? raw
          .trim()
          .replace(/['’\s]/g, '')
          .replace(',', '.')
      : '';
  if (text === '') return 0;
  return /^\d{1,9}(\.\d{1,2})?$/.test(text) ? Number(text) : NaN;
}

/** What the owner typed, checked. `field` names the one to correct. */
export function policyFromForm(
  form: FormData,
  rules: PolicyRules & { now?: Date } = {},
): { ok: true; policy: MoneyPolicy } | { ok: false; field: PolicyField } {
  const until = form.get(POLICY_FIELDS.until);
  const keep = form.get(POLICY_FIELDS.keep);
  const policy: MoneyPolicy = {
    keepPercent: typeof keep === 'string' && keep.trim() ? amount(form, POLICY_FIELDS.keep) : NaN,
    lossMicro: Math.round(amount(form, POLICY_FIELDS.loss) * 1_000_000),
    perPersonMicro: Math.round(amount(form, POLICY_FIELDS.person) * 1_000_000),
    until: typeof until === 'string' && until.trim() ? until.trim() : null,
  };
  const field = policyProblem(policy, rules);
  if (field) return { ok: false, field };
  // A loss budget that is already over is a mistake, not a decision.
  if (policy.lossMicro > 0 && lossBudget(policy, rules.now) === 0)
    return { ok: false, field: 'until' };
  return { ok: true, policy };
}

/** What the owner typed, as typed, for a form that has to be corrected. */
export type TypedPolicy = Partial<Record<PolicyField, string>>;

/** The query to come back with when `field` was refused: nobody types four numbers twice. */
export function policyQuery(form: FormData, field: PolicyField): string {
  const query = new URLSearchParams({ problem: field });
  for (const id of Object.keys(POLICY_FIELDS) as PolicyField[]) {
    const typed = form.get(POLICY_FIELDS[id]);
    if (typeof typed === 'string') query.set(id, typed.trim().slice(0, 24));
  }
  return query.toString();
}

/** `policyQuery` read back from the page's search params; nothing unless a field was refused. */
export function typedPolicy(params: Readonly<Record<string, string | string[] | undefined>>): {
  problem: PolicyField | null;
  typed: TypedPolicy;
} {
  if (!isPolicyField(params.problem)) return { problem: null, typed: {} };
  const typed: TypedPolicy = {};
  for (const id of Object.keys(POLICY_FIELDS) as PolicyField[]) {
    const value = params[id];
    if (typeof value === 'string') typed[id] = value.slice(0, 24);
  }
  return { problem: params.problem, typed };
}

/** The most the owner can lose in thirty days, as of `now`: 0 without a budget or after its last day (UTC). */
export function lossBudget(p: MoneyPolicy, now: Date = new Date()): number {
  if (p.lossMicro <= 0 || !p.until) return 0;
  return now.toISOString().slice(0, 10) <= p.until ? p.lossMicro : 0;
}

/** What models may cost for somebody who paid `paidMicro` in the window; `ceilingMicro` is the plan's own cap. */
export function paidBudget(p: MoneyPolicy, paidMicro: number, ceilingMicro = Infinity): number {
  const share = Math.floor((Math.max(0, paidMicro) * (100 - p.keepPercent)) / 100 + 1e-6);
  return Math.max(0, Math.min(share, ceilingMicro));
}

export type Asker = {
  /** They brought their own key. */
  ownKey: boolean;
  signedIn: boolean;
  /** What they paid, per window. 0: a free account, invited days, a gift nobody paid for. */
  paidMicro: number;
  /** What their billed calls cost in the window, holds included. */
  spentMicro: number;
  /** The plan's own cap, when it has one. */
  ceilingMicro?: number;
  /** What everybody who does not pay cost in the window, holds included. */
  lossSpentMicro: number;
};

/**
 *   own-key      their key, their bill
 *   paid         billed models, out of what they paid
 *   subsidised   billed models, out of the owner's loss budget
 *   free         models that bill nobody
 */
export type AiRoute = 'own-key' | 'paid' | 'subsidised' | 'free';
/** What to put in front of them: make an account, subscribe, or bring a key (their plan is used up). */
export type AiOffer = 'none' | 'account' | 'subscribe' | 'own-key';

export type AiDecision = {
  route: AiRoute;
  /** The most the next call may cost us. 0 on `free` and on `own-key`. */
  roomMicro: number;
  offer: AiOffer;
};

/** Which models answer this person now, and what they are offered. */
export function aiRoute(p: MoneyPolicy, who: Asker, now: Date = new Date()): AiDecision {
  if (who.ownKey) return { route: 'own-key', roomMicro: 0, offer: 'none' };
  if (!who.signedIn) return { route: 'free', roomMicro: 0, offer: 'account' };
  if (who.paidMicro > 0) {
    const room = paidBudget(p, who.paidMicro, who.ceilingMicro) - who.spentMicro;
    return room > 0
      ? { route: 'paid', roomMicro: room, offer: 'none' }
      : { route: 'free', roomMicro: 0, offer: 'own-key' };
  }
  const budget = lossBudget(p, now);
  const room = budget
    ? Math.min(budget - who.lossSpentMicro, p.perPersonMicro - who.spentMicro)
    : 0;
  return room > 0
    ? { route: 'subsidised', roomMicro: room, offer: 'subscribe' }
    : { route: 'free', roomMicro: 0, offer: 'subscribe' };
}
