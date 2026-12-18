/**
 * CAN ANYTHING COST THE OWNER MONEY TODAY?
 *
 * Every way a deployment can run up a bill, read from the running server's
 * settings, with a verdict per way. Names, never values: a line says whether
 * a setting is there, never what it holds.
 *
 * The product says which ways it has (`SpendPathSpec`) and passes the paid
 * gate as `@bitbaum/ai-kit` reads it (`paidDisabled`, `paidOptedIn`, the daily
 * caps); this reads them and decides nothing. It touches no network and no
 * database, and calls no model.
 */

export type Env = Record<string, string | undefined>;

/**
 *   blocked   cannot cost anything today: a switch or a missing setting stops it
 *   capped    can cost money today, inside the daily caps
 *   account   costs only if the provider account is on a paid plan (not visible here)
 *   fees      a payment provider in live mode: a fee out of each payment received, never a bill
 *   never     cannot bill the owner at all
 */
export type SpendVerdict = 'blocked' | 'capped' | 'account' | 'fees' | 'never';

export type Switch = { name: string; on: boolean };

/**
 * One way the product can cost money, as the product declares it.
 *
 *   paid             a paid model row: costs only when the gate is open, one of
 *                    `models` is set and `key` is set
 *   paid-key         a paid service on one key (a server voice): gate open and key set
 *   account          a provider not marked paid (a free chat chain, mail): costs
 *                    exactly when that account is on a paid plan
 *   account-pattern  the same, for keys whose names follow `pattern` (one route's
 *                    own keys); `placeholder` is shown when none is set
 *   payments         a payment provider's secret key: live takes fees, test moves no money
 *   never            cannot bill the owner (a reader's own key bills the reader)
 */
export type SpendPathSpec<Id extends string = string> =
  | { id: Id; kind: 'paid'; models: readonly string[]; key: string }
  | { id: Id; kind: 'paid-key'; key: string }
  | { id: Id; kind: 'account'; keys: readonly string[] }
  | { id: Id; kind: 'account-pattern'; pattern: RegExp; placeholder: string }
  | { id: Id; kind: 'payments'; key: string; label?: string }
  | { id: Id; kind: 'never' };

/** The paid gate as the product's AI layer reads it. */
export type SpendGate = {
  /** The fleet's kill switch is on: no paid call at all. */
  killSwitch: boolean;
  /** The product has opted in to paid calls. */
  optedIn: boolean;
  /** How the two switches are named where they are set, for the lines (`AI_PAID_DISABLED=0`, `HEIDI_AI_PAID_OK=1`). */
  killSwitchName: string;
  optInName: string;
};

export type SpendPath<Id extends string = string> = {
  id: Id;
  verdict: SpendVerdict;
  switches: Switch[];
};

export type SpendSafety<Id extends string = string, Caps = unknown> = {
  killSwitch: boolean;
  optedIn: boolean;
  /** The daily paid allowances, as the product passes them. */
  caps: Caps;
  paths: SpendPath<Id>[];
  /** No path can run up a bill today (`account` paths aside, which depend on a plan). */
  safe: boolean;
};

function has(env: Env, name: string): boolean {
  return Boolean(env[name]?.trim());
}

function sw(env: Env, name: string): Switch {
  return { name, on: has(env, name) };
}

/** `test`, `live` or null, from a Stripe-style secret key (`sk_`/`rk_`). */
export function paymentKeyMode(key: string | null | undefined): 'test' | 'live' | null {
  const value = key?.trim() ?? '';
  if (/^(sk|rk)_test_/.test(value)) return 'test';
  if (/^(sk|rk)_live_/.test(value)) return 'live';
  return null;
}

function judge<Id extends string>(
  env: Env,
  gate: SpendGate,
  spec: SpendPathSpec<Id>,
): SpendPath<Id> {
  const open = !gate.killSwitch && gate.optedIn;
  const gateSwitches: Switch[] = [
    { name: gate.killSwitchName, on: !gate.killSwitch },
    { name: gate.optInName, on: gate.optedIn },
  ];
  switch (spec.kind) {
    case 'paid': {
      const key = sw(env, spec.key);
      const named = spec.models.some((name) => has(env, name));
      return {
        id: spec.id,
        verdict: open && named && key.on ? 'capped' : 'blocked',
        switches: [...spec.models.map((name) => sw(env, name)), key, ...gateSwitches],
      };
    }
    case 'paid-key': {
      const key = sw(env, spec.key);
      return {
        id: spec.id,
        verdict: open && key.on ? 'capped' : 'blocked',
        switches: [key, ...gateSwitches],
      };
    }
    case 'account': {
      const switches = spec.keys.map((name) => sw(env, name));
      return { id: spec.id, verdict: switches.some((s) => s.on) ? 'account' : 'blocked', switches };
    }
    case 'account-pattern': {
      const names = Object.keys(env)
        .filter((name) => spec.pattern.test(name) && has(env, name))
        .sort();
      return {
        id: spec.id,
        verdict: names.length ? 'account' : 'blocked',
        switches: names.length ? names.map((name) => sw(env, name)) : [sw(env, spec.placeholder)],
      };
    }
    case 'payments': {
      const mode = paymentKeyMode(env[spec.key]);
      return {
        id: spec.id,
        verdict: mode === 'live' ? 'fees' : mode === 'test' ? 'never' : 'blocked',
        switches: [{ name: spec.label ?? `${spec.key} (live)`, on: mode === 'live' }],
      };
    }
    case 'never':
      return { id: spec.id, verdict: 'never', switches: [] };
  }
}

export function spendSafety<Id extends string, Caps>(
  env: Env,
  setup: { gate: SpendGate; caps: Caps; paths: readonly SpendPathSpec<Id>[] },
): SpendSafety<Id, Caps> {
  const paths = setup.paths.map((spec) => judge(env, setup.gate, spec));
  return {
    killSwitch: setup.gate.killSwitch,
    optedIn: setup.gate.optedIn,
    caps: setup.caps,
    paths,
    safe: paths.every((path) => path.verdict !== 'capped'),
  };
}

/**
 * WHAT CUSTOMERS' PAYMENTS ALLOW FOR AI ("spend customers' money, never the
 * owner's"). Each paying person's cap is what `capOf` gives for their tier and
 * what they paid in the window; the sum is the most paid models could cost in
 * that window without the owner paying for it. `spentMicro` is what paid calls
 * really cost in the window. Amounts in micro-units of one currency.
 */
export type Funded = {
  payers: number;
  revenueMicro: number;
  fundedMicro: number;
  spentMicro: number;
};

export function fundedBudget<Tier extends string>(
  people: readonly { tier: string | null; revenueMicro: number; costMicro: number }[],
  capOf: (tier: Tier, paidMicro: number) => number,
  tierOf: (tier: string | null) => Tier,
): Funded {
  let payers = 0;
  let revenueMicro = 0;
  let fundedMicro = 0;
  let spentMicro = 0;
  for (const p of people) {
    spentMicro += p.costMicro;
    if (p.revenueMicro <= 0) continue;
    payers += 1;
    revenueMicro += p.revenueMicro;
    fundedMicro += capOf(tierOf(p.tier), p.revenueMicro);
  }
  return { payers, revenueMicro, fundedMicro, spentMicro };
}

/**
 * What the Overview raises: the paths that can run up a bill today, and how
 * far paid model costs in the window went past what payers fund (null when
 * they did not, or the window could not be read).
 */
export type SpendAlarm<Id extends string = string> = { open: Id[]; overMicro: number | null };

export function spendAlarm<Id extends string>(
  s: SpendSafety<Id, unknown>,
  funded: Funded | null,
): SpendAlarm<Id> {
  const open = s.paths.filter((p) => p.verdict === 'capped').map((p) => p.id);
  const over = funded ? funded.spentMicro - funded.fundedMicro : 0;
  return { open, overMicro: over > 0 ? over : null };
}
