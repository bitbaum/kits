'use client';

/**
 * What a product offers and at what price, as cards a visitor can act on:
 * use it now, buy it, write to the product, or leave an address to be told
 * when it can be bought.
 *
 * WHY IT IS HERE. Every product that charges needs this page, and before it
 * can charge it needs the same page with a waitlist in place of a checkout
 * (owner, 2026-11-30: "we can put the real prices there, what we will charge,
 * but we can say wait list"). The rules behind it (what a tier is, how a price
 * is written, what a waitlist request must be) are `@bitbaum/paykit/plans`;
 * this is the screen. A tier goes on sale by turning its `waitlist` action
 * into a `link` to the checkout: the card does not change shape.
 *
 * One shape per kind: every card has the same parts in the same place (name,
 * who it is for, price, what is in it, one action), so tiers can be compared
 * line by line.
 *
 * It ships its own classes (`sk-plan-*` in `styles.css`), like the chrome,
 * so a host needs no utility-class setup to use it. Colours come from the
 * `--sk-*` variables the chrome already reads.
 */

import { useId, useState, type FormEvent } from 'react';

export type PlanAction =
  /** Go somewhere: start using it, a checkout, a mail to the product. */
  | { kind: 'link'; href: string; label: string }
  /** Not on sale yet: the button opens a one-field form in the card. */
  | { kind: 'waitlist'; label: string }
  /** The visitor already has this one. */
  | { kind: 'current'; label: string };

export type PlanCard = {
  id: string;
  name: string;
  /** Who it is for, in one line. */
  tagline: string;
  /** The price as the visitor reads it (`formatMoney` from `@bitbaum/paykit/plans`), or words such as "By agreement". */
  price: string;
  /** What the price is per, e.g. "per month". */
  per?: string;
  /** A short word above the name: "Planned", "Most chosen". */
  badge?: string;
  /** What is in it, one line each. */
  features: readonly string[];
  /** A line under the features, e.g. what is not built yet. */
  note?: string;
  action: PlanAction;
};

export type WaitlistResult = 'added' | 'already' | 'failed';

export type PlanTableLabels = {
  email: string;
  emailPlaceholder: string;
  /** The button that sends the address. */
  join: string;
  joining: string;
  /** Said once the address is on the list. */
  joined: string;
  /** Said when it already was. */
  already: string;
  failed: string;
  invalid: string;
  /** Under the field: what the address is used for. */
  privacy: string;
  cancel: string;
};

export const DEFAULT_PLAN_TABLE_LABELS: PlanTableLabels = {
  email: 'Email',
  emailPlaceholder: 'you@example.com',
  join: 'Tell me when it opens',
  joining: 'Sending …',
  joined: 'You are on the list. We will write to you when it opens.',
  already: 'You are already on the list.',
  failed: 'That did not work. Please try again.',
  invalid: 'Please enter an email address.',
  privacy: 'Used only to tell you when this opens.',
  cancel: 'Cancel',
};

const LOOKS_LIKE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The one-field form: an address, and what becomes of it. */
export function WaitlistForm({
  tier,
  onJoin,
  defaultEmail = '',
  onCancel,
  labels: overrides,
}: {
  /** The tier asked about; handed back to `onJoin`. */
  tier: string;
  /** The product's call to its waitlist route (`joinWaitlist` in `@bitbaum/paykit/plans`). */
  onJoin: (tier: string, email: string) => Promise<WaitlistResult>;
  /** A signed-in visitor's address, so they only confirm it. */
  defaultEmail?: string;
  onCancel?: () => void;
  labels?: Partial<PlanTableLabels>;
}) {
  const t = { ...DEFAULT_PLAN_TABLE_LABELS, ...overrides };
  const id = useId();
  const [email, setEmail] = useState(defaultEmail);
  const [state, setState] = useState<'idle' | 'sending' | WaitlistResult | 'invalid'>('idle');

  async function send(event: FormEvent) {
    event.preventDefault();
    const address = email.trim();
    if (!LOOKS_LIKE_EMAIL.test(address)) {
      setState('invalid');
      return;
    }
    setState('sending');
    try {
      setState(await onJoin(tier, address));
    } catch {
      setState('failed');
    }
  }

  if (state === 'added' || state === 'already')
    return (
      <p className="sk-plan-done" role="status" data-waitlist={state}>
        {state === 'added' ? t.joined : t.already}
      </p>
    );

  return (
    <form className="sk-plan-form" onSubmit={send} noValidate data-waitlist="form">
      <label htmlFor={id} className="sk-plan-label">
        {t.email}
      </label>
      <input
        id={id}
        className="sk-plan-input"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={email}
        placeholder={t.emailPlaceholder}
        aria-invalid={state === 'invalid' || undefined}
        aria-describedby={`${id}-note`}
        onChange={(e) => {
          setEmail(e.target.value);
          if (state !== 'sending') setState('idle');
        }}
      />
      <p
        id={`${id}-note`}
        className="sk-plan-note" // Announced only when it says something went wrong, not while sending.
        role={state === 'invalid' || state === 'failed' ? 'alert' : undefined}
      >
        {state === 'invalid' ? t.invalid : state === 'failed' ? t.failed : t.privacy}
      </p>
      <div className="sk-plan-form-actions">
        <button type="submit" className="sk-plan-button" disabled={state === 'sending'}>
          {state === 'sending' ? t.joining : t.join}
        </button>
        {onCancel && (
          <button type="button" className="sk-plan-quiet" onClick={onCancel}>
            {t.cancel}
          </button>
        )}
      </div>
    </form>
  );
}

export function PlanTable({
  plans,
  onJoin,
  defaultEmail,
  labels,
  label,
}: {
  plans: readonly PlanCard[];
  /** Needed when any plan's action is `waitlist`. */
  onJoin?: (tier: string, email: string) => Promise<WaitlistResult>;
  defaultEmail?: string;
  labels?: Partial<PlanTableLabels>;
  /** The list's accessible name, e.g. "Plans". */
  label?: string;
}) {
  // One form open at a time: a row of open forms is a row of questions.
  const [asking, setAsking] = useState<string | null>(null);
  return (
    <ul className="sk-plans" aria-label={label} data-plans>
      {plans.map((plan) => {
        const nameId = `sk-plan-${plan.id}`;
        return (
          <li
            key={plan.id}
            className="sk-plan"
            data-plan={plan.id}
            data-plan-action={plan.action.kind}
            aria-labelledby={nameId}
          >
            <div className="sk-plan-head">
              {plan.badge && <p className="sk-plan-badge">{plan.badge}</p>}
              <h3 id={nameId} className="sk-plan-name">
                {plan.name}
              </h3>
              <p className="sk-plan-tagline">{plan.tagline}</p>
            </div>
            <p className="sk-plan-price">
              <span className="sk-plan-amount">{plan.price}</span>
              {plan.per && <span className="sk-plan-per"> {plan.per}</span>}
            </p>
            <ul className="sk-plan-features">
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            {plan.note && <p className="sk-plan-note">{plan.note}</p>}
            <div className="sk-plan-action">
              {plan.action.kind === 'link' && (
                <a className="sk-plan-button" href={plan.action.href}>
                  {plan.action.label}
                </a>
              )}
              {plan.action.kind === 'current' && (
                <p className="sk-plan-current">{plan.action.label}</p>
              )}
              {plan.action.kind === 'waitlist' &&
                (asking === plan.id && onJoin ? (
                  <WaitlistForm
                    tier={plan.id}
                    onJoin={onJoin}
                    defaultEmail={defaultEmail}
                    onCancel={() => setAsking(null)}
                    labels={labels}
                  />
                ) : (
                  <button
                    type="button"
                    className="sk-plan-button"
                    onClick={() => setAsking(plan.id)}
                    disabled={!onJoin}
                  >
                    {plan.action.label}
                  </button>
                ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
