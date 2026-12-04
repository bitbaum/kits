"use client";

/**
 * Choosing a plan: one switch for the tier, what that tier gives, how often
 * to pay, one button, and the fine print under it.
 *
 * WHY IT IS HERE. Every product that sells a subscription needs this screen,
 * and the shape people already know (a segmented switch, two period cards
 * side by side with the yearly saving on one, a single primary button and the
 * renewal terms right under it) is the same for all of them. The app passes
 * words, prices, benefits and where each button goes; the layout, the focus
 * order, the selection and the 320 px behaviour are here, once.
 *
 * WHAT IS COMPUTED, NOT TYPED. A period card prints what it is given; the
 * numbers on it (the year per month, the saving in percent) come from
 * `subscriptionPricing` in `@bitbaum/paykit/plans`, so a page cannot promise
 * a saving the prices do not give.
 *
 * TIERS OF EVERY KIND have the same parts in the same place (name, one line,
 * price, what is in it, one action): a subscription with periods, a free
 * tier, "your own key" (the product's AI is paid by the person's own key,
 * at no charge from the product), "pay as you go" (prepaid credit, with
 * `rates`: what each use costs), or "contact us". Only a subscription has
 * period cards.
 *
 * STYLE comes from `@bitbaum/paykit/styles.css` (`pk-*` classes) and the
 * `--pk-*` variables, which fall back to `--sk-*` and then to the system's
 * own light or dark colours. An app maps them to its tokens once.
 */

import { useId, useState, type ReactNode } from "react";

export type PickerPeriod = {
  /** The app's id for it, handed back to `onSelect`: `month`, `year`. */
  id: string;
  /** «Monthly», «Yearly». */
  label: string;
  /** The price as written, «CHF 12». */
  price: string;
  /** What it is per, «/ month». */
  per: string;
  /** A prominent line, e.g. the intro: «First 3 months CHF 6». */
  highlight?: string;
  /** A quieter line under it, e.g. «CHF 8.25 / month, billed yearly». */
  detail?: string;
  /** A small mark on the card, e.g. «Save 31%». */
  badge?: string;
};

export type PickerRate = {
  /** What is paid for: «A question», «A minute of audio». */
  label: string;
  /** «CHF 0.01». */
  price: string;
  /** «each», «per minute». */
  per?: string;
};

export type PickerAction =
  /** Go somewhere: a sign-up, a settings page, a contact form. */
  | { kind: "link"; href: string; label: string }
  /** The app's handler; for a tier with periods it receives the chosen period's id. */
  | { kind: "button"; label: string; onSelect: (periodId: string | null) => void | Promise<void>; busyLabel?: string }
  /** What the app draws in the action's place (a waitlist form while nothing is on sale). */
  | { kind: "custom"; node: ReactNode }
  /** The person already has this one. */
  | { kind: "current"; label: string };

export type PickerTier = {
  id: string;
  /** In the switch and as the heading. */
  name: string;
  /** Who it is for, in one line. */
  tagline?: string;
  /** On the switch and over the heading: «Recommended». */
  badge?: string;
  /** Without periods: the price line, «CHF 0» or «Contact us». */
  price?: string;
  /** Under that price: «You pay your AI provider directly». */
  per?: string;
  /**
   * Pay as you go: what each use costs, drawn as a short price list under the
   * price line. «Question» «CHF 0.01» «each». The amounts are the app's,
   * written from its prices.
   */
  rates?: readonly PickerRate[];
  /** A heading over the rates: «What it costs». */
  ratesLabel?: string;
  /** How often to pay. Two or more draw period cards. */
  periods?: readonly PickerPeriod[];
  defaultPeriod?: string;
  /** A legend for the period cards, read by screen readers: «Billing period». */
  periodsLabel?: string;
  benefits: readonly string[];
  /** A heading over the benefits: «Included». */
  benefitsLabel?: string;
  action: PickerAction;
  /** Under the button: renewal and cancellation terms, taxes. */
  fine?: ReactNode;
};

const CHECK = (
  <svg className="pk-check" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function Action({ action, period }: { action: PickerAction; period: string | null }) {
  const [busy, setBusy] = useState(false);
  switch (action.kind) {
    case "link":
      return (
        <a className="pk-button" href={action.href} data-pk="action">
          {action.label}
        </a>
      );
    case "custom":
      return <div className="pk-custom">{action.node}</div>;
    case "current":
      return (
        <p className="pk-current" role="status" data-pk="current">
          {action.label}
        </p>
      );
    case "button":
      return (
        <button
          type="button"
          className="pk-button"
          data-pk="action"
          disabled={busy}
          aria-busy={busy || undefined}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            try {
              await action.onSelect(period);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy && action.busyLabel ? action.busyLabel : action.label}
        </button>
      );
  }
}

export function PlanPicker({
  tiers,
  defaultTier,
  label,
  className,
}: {
  tiers: readonly PickerTier[];
  /** The tier selected first; default the first one. */
  defaultTier?: string;
  /** What the switch chooses, for screen readers: «Plan». */
  label: string;
  className?: string;
}) {
  const id = useId();
  const [tierId, setTierId] = useState(() => tiers.find((t) => t.id === defaultTier)?.id ?? tiers[0]?.id ?? "");
  const tier = tiers.find((t) => t.id === tierId) ?? tiers[0];
  const [periods, setPeriods] = useState<Record<string, string>>(() =>
    Object.fromEntries(tiers.filter((t) => t.periods?.length).map((t) => [t.id, t.periods?.find((p) => p.id === t.defaultPeriod)?.id ?? t.periods?.[0]?.id ?? ""])),
  );
  if (!tier) return null;
  const period = tier.periods?.length ? (periods[tier.id] ?? tier.periods[0]?.id ?? null) : null;

  function move(delta: number) {
    const at = tiers.findIndex((t) => t.id === tier?.id);
    const next = tiers[(at + delta + tiers.length) % tiers.length];
    if (!next) return;
    setTierId(next.id);
    document.getElementById(`${id}-tab-${next.id}`)?.focus();
  }

  return (
    <div className={["pk-picker", className].filter(Boolean).join(" ")} data-pk="picker">
      {tiers.length > 1 && (
        <div
          className="pk-switch"
          role="tablist"
          aria-label={label}
          data-count={tiers.length}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") move(1);
            else if (event.key === "ArrowLeft") move(-1);
            else return;
            event.preventDefault();
          }}
        >
          {tiers.map((t) => (
            <button
              key={t.id}
              id={`${id}-tab-${t.id}`}
              type="button"
              role="tab"
              className="pk-switch-tab"
              aria-selected={t.id === tier.id}
              aria-controls={`${id}-panel`}
              tabIndex={t.id === tier.id ? 0 : -1}
              data-tier={t.id}
              onClick={() => setTierId(t.id)}
            >
              <span className="pk-switch-name">{t.name}</span>
              {t.badge && <span className="pk-switch-dot" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}

      <section
        id={`${id}-panel`}
        className="pk-panel"
        role={tiers.length > 1 ? "tabpanel" : undefined}
        aria-labelledby={tiers.length > 1 ? `${id}-tab-${tier.id}` : undefined}
        data-tier={tier.id}
      >
        <header className="pk-head">
          {tier.badge && (
            <p className="pk-badge" data-pk="badge">
              {tier.badge}
            </p>
          )}
          <h2 className="pk-name">{tier.name}</h2>
          {tier.tagline && <p className="pk-tagline">{tier.tagline}</p>}
        </header>

        {tier.periods && tier.periods.length > 0 ? (
          <fieldset className="pk-periods" data-count={tier.periods.length}>
            {tier.periodsLabel && <legend className="pk-visually-hidden">{tier.periodsLabel}</legend>}
            {tier.periods.map((p) => {
              const checked = p.id === period;
              return (
                <label key={p.id} className="pk-period" data-period={p.id} data-checked={checked || undefined}>
                  <input
                    className="pk-visually-hidden"
                    type="radio"
                    name={`${id}-${tier.id}-period`}
                    value={p.id}
                    checked={checked}
                    onChange={() => setPeriods((all) => ({ ...all, [tier.id]: p.id }))}
                  />
                  <span className="pk-period-top">
                    <span className="pk-period-label">{p.label}</span>
                    {p.badge && (
                      <span className="pk-period-badge" data-pk="save">
                        {p.badge}
                      </span>
                    )}
                  </span>
                  <span className="pk-period-price">
                    <span className="pk-amount">{p.price}</span> <span className="pk-per">{p.per}</span>
                  </span>
                  {p.highlight && (
                    <span className="pk-period-highlight" data-pk="intro">
                      {p.highlight}
                    </span>
                  )}
                  {p.detail && <span className="pk-period-detail">{p.detail}</span>}
                </label>
              );
            })}
          </fieldset>
        ) : (
          tier.price && (
            <p className="pk-price">
              <span className="pk-amount">{tier.price}</span>
              {tier.per && <span className="pk-price-per">{tier.per}</span>}
            </p>
          )
        )}

        {tier.rates && tier.rates.length > 0 && (
          <div className="pk-rates-wrap" data-pk="rates">
            {tier.ratesLabel && <h3 className="pk-benefits-label">{tier.ratesLabel}</h3>}
            <dl className="pk-rates">
              {tier.rates.map((rate) => (
                <div key={rate.label} className="pk-rate">
                  <dt>{rate.label}</dt>
                  <dd>
                    <span className="pk-rate-price">{rate.price}</span>
                    {rate.per && <span className="pk-per"> {rate.per}</span>}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {tier.benefits.length > 0 && (
          <div className="pk-benefits-wrap">
            {tier.benefitsLabel && <h3 className="pk-benefits-label">{tier.benefitsLabel}</h3>}
            <ul className="pk-benefits">
              {tier.benefits.map((benefit) => (
                <li key={benefit}>
                  {CHECK}
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="pk-action">
          <Action key={`${tier.id}:${period ?? ""}`} action={tier.action} period={period} />
        </div>
        {tier.fine && <div className="pk-fine">{tier.fine}</div>}
      </section>
    </div>
  );
}
