"use client";

/**
 * Prepaid credit on screen: the balance, buying more, buying more
 * automatically, and what it was spent on.
 *
 * WHY IT IS HERE. Every product that charges by use needs these four, and
 * the shape people know from pay-as-you-go services (a balance with one
 * button to add to it, a few amounts to pick from, the fee written out before
 * paying, a threshold and an amount for automatic top-up, a list of what was
 * spent that can be narrowed to one key) is the same for all of them. The
 * app passes words and its own handlers; the layout, focus order and 320 px
 * behaviour are here, once, styled by `@bitbaum/paykit/styles.css`.
 *
 * WHAT IS COMPUTED, NOT TYPED. Amounts are `Money` in the smallest unit and
 * are written with `formatMoney`; the fee and the total are `topUpQuote` from
 * `@bitbaum/paykit/credits`, from the fee rule the app passes per way of
 * paying. A page cannot show a fee the rule does not charge.
 */

import { useId, useMemo, useState, type ReactNode } from "react";
import type { Money } from "../checkout/types.js";
import { activityOf, effectOf, type CreditEntry, type CreditKind } from "../credits/ledger.js";
import { parseAmount, topUpQuote, type FeeRule, type TopUpQuote, type TopUpQuoteResult } from "../credits/quote.js";
import { formatMoney } from "../plans/index.js";

type Format = (money: Money) => string;
const formatter = (locale: string | undefined, format: Format | undefined): Format => format ?? ((money) => formatMoney(money, locale));

export type CreditAction = { label: string; href?: string; onSelect?: () => void | Promise<void> };

function ActionButton({ action, primary = true }: { action: CreditAction; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const className = primary ? "pk-button" : "pk-button pk-quiet";
  if (action.href) {
    return (
      <a className={className} href={action.href} data-pk="action">
        {action.label}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={className}
      data-pk="action"
      disabled={busy}
      aria-busy={busy || undefined}
      onClick={async () => {
        if (busy) return;
        setBusy(true);
        try {
          await action.onSelect?.();
        } finally {
          setBusy(false);
        }
      }}
    >
      {action.label}
    </button>
  );
}

/** The balance, what is reserved, a word when it is low or below zero, and the way to add to it. */
export function CreditBalance({
  label,
  balance,
  held,
  heldLabel,
  low,
  negative,
  action,
  locale,
  format,
  className,
}: {
  /** «Credits». */
  label: string;
  balance: Money;
  /** Reserved by uses still running. */
  held?: Money;
  /** «reserved». */
  heldLabel?: string;
  /** Below `below` (smallest unit) the balance is marked low and `message` shown. */
  low?: { below: number; message: ReactNode };
  /** Shown when the balance is below zero: uses are refused until it is topped up. */
  negative?: ReactNode;
  /** «Add credits». */
  action?: CreditAction;
  locale?: string;
  format?: Format;
  className?: string;
}) {
  const write = formatter(locale, format);
  const state = balance.amount < 0 ? "negative" : low && balance.amount < low.below ? "low" : "ok";
  const note = state === "negative" ? negative : state === "low" ? low?.message : null;
  return (
    <section className={["pk-credits", "pk-balance", className].filter(Boolean).join(" ")} data-pk="balance" data-state={state}>
      <p className="pk-balance-label">{label}</p>
      <p className="pk-balance-amount" data-pk="balance-amount">
        {write(balance)}
      </p>
      {held && held.amount > 0 && (
        <p className="pk-balance-held" data-pk="held">
          {write(held)} {heldLabel}
        </p>
      )}
      {note && (
        <p className="pk-balance-note" role="status" data-pk="balance-note">
          {note}
        </p>
      )}
      {action && (
        <div className="pk-action">
          <ActionButton action={action} />
        </div>
      )}
    </section>
  );
}

function Chips<T extends string | number>({
  legend,
  name,
  options,
  value,
  onChange,
  render,
}: {
  legend: string;
  name: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T) => void;
  render: (value: T) => ReactNode;
}) {
  return (
    <fieldset className="pk-chips" data-count={options.length}>
      <legend className="pk-field-label">{legend}</legend>
      {options.map((option) => {
        const checked = option === value;
        return (
          <label key={String(option)} className="pk-chip" data-checked={checked || undefined} data-value={String(option)}>
            <input className="pk-visually-hidden" type="radio" name={name} value={String(option)} checked={checked} onChange={() => onChange(option)} />
            <span>{render(option)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}

export type TopUpRail = {
  /** The app's id for it, handed back in the quote: `card`, `bitcoin`. */
  id: string;
  /** «Card or TWINT», «Bitcoin». */
  label: string;
  /** The purchase fee on this rail. Null: none. */
  fee?: FeeRule | null;
  /** One quiet line under the choice: «Not refundable». */
  note?: string;
};

export type TopUpChoice = { amount: number; rail: string; quote: TopUpQuote; saveForAutoTopUp: boolean };

/** Buying credit: an amount (a few choices and, optionally, one typed), a way to pay, the fee and total, one button. */
export function TopUp({
  title,
  currency,
  amounts,
  defaultAmount,
  amountLabel,
  custom,
  rails,
  railLabel,
  defaultRail,
  mode,
  minimum,
  maximum,
  words,
  save,
  onPay,
  fine,
  error,
  locale,
  format,
  className,
}: {
  title?: string;
  /** The credit currency. */
  currency: string;
  /** The choices, in the smallest unit. */
  amounts: readonly number[];
  defaultAmount?: number;
  /** «Amount». */
  amountLabel: string;
  /** A field for another amount: «Other amount». */
  custom?: { label: string; placeholder?: string };
  rails: readonly TopUpRail[];
  /** «Pay with». */
  railLabel: string;
  defaultRail?: string;
  /** `added` (default): the fee is on top; `included`: it comes out of the credit. */
  mode?: "added" | "included";
  minimum?: number;
  maximum?: number;
  words: {
    /** «Credit». */
    credit: string;
    /** «Purchase fee». */
    fee: string;
    /** «Total». */
    total: string;
    /** The button. `{total}` is replaced with the total. «Pay {total}». */
    pay: string;
    busy?: string;
    /** Why the amount cannot be bought; `{limit}` is replaced. */
    belowMinimum?: string;
    aboveMaximum?: string;
    invalid?: string;
  };
  /** A box to save the method for automatic top-up. */
  save?: { label: ReactNode; defaultChecked?: boolean };
  onPay: (choice: TopUpChoice) => void | Promise<void>;
  fine?: ReactNode;
  error?: ReactNode;
  locale?: string;
  format?: Format;
  className?: string;
}) {
  const id = useId();
  const write = formatter(locale, format);
  const [amount, setAmount] = useState<number | null>(() => (defaultAmount !== undefined && amounts.includes(defaultAmount) ? defaultAmount : (amounts[0] ?? null)));
  const [typed, setTyped] = useState("");
  const [rail, setRail] = useState(() => rails.find((r) => r.id === defaultRail)?.id ?? rails[0]?.id ?? "");
  const [saveIt, setSaveIt] = useState(save?.defaultChecked ?? false);
  const [busy, setBusy] = useState(false);
  const chosenRail = rails.find((r) => r.id === rail) ?? rails[0];
  const typedAmount = typed.trim() ? parseAmount(typed, currency) : null;
  const wanted = typed.trim() ? typedAmount : amount;

  const quote: TopUpQuoteResult | null = useMemo(() => {
    if (!wanted || !chosenRail) return null;
    return topUpQuote({ amount: wanted, currency, rail: chosenRail.id, fee: chosenRail.fee ?? null, mode, minimum, maximum });
  }, [wanted, chosenRail, currency, mode, minimum, maximum]);

  const problem =
    typed.trim() && typedAmount === null
      ? words.invalid
      : quote && !quote.ok
        ? quote.reason === "below_minimum"
          ? words.belowMinimum?.replace("{limit}", write(quote.limit))
          : quote.reason === "above_maximum"
            ? words.aboveMaximum?.replace("{limit}", write(quote.limit))
            : words.invalid
        : null;
  const ready = quote?.ok ? quote : null;

  return (
    <section className={["pk-credits", "pk-topup", className].filter(Boolean).join(" ")} data-pk="topup">
      {title && <h2 className="pk-name">{title}</h2>}
      <Chips
        legend={amountLabel}
        name={`${id}-amount`}
        options={amounts}
        value={typed.trim() ? null : amount}
        onChange={(value) => {
          setAmount(value);
          setTyped("");
        }}
        render={(value) => write({ amount: value, currency })}
      />
      {custom && (
        <label className="pk-field">
          <span className="pk-field-label">{custom.label}</span>
          <input
            className="pk-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder={custom.placeholder}
            value={typed}
            aria-invalid={problem ? true : undefined}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
      )}
      {rails.length > 1 ? (
        <fieldset className="pk-rails">
          <legend className="pk-field-label">{railLabel}</legend>
          {rails.map((r) => (
            <label key={r.id} className="pk-rail" data-rail={r.id} data-checked={r.id === chosenRail?.id || undefined}>
              <input type="radio" className="pk-checkbox" name={`${id}-rail`} value={r.id} checked={r.id === chosenRail?.id} onChange={() => setRail(r.id)} />
              <span className="pk-rail-text">
                <span className="pk-rail-label">{r.label}</span>
                {r.note && <span className="pk-rail-note">{r.note}</span>}
              </span>
            </label>
          ))}
        </fieldset>
      ) : null}

      {ready && (
        <dl className="pk-quote" data-pk="quote">
          <div className="pk-quote-row">
            <dt>{words.credit}</dt>
            <dd data-pk="quote-credit">{write(ready.credit)}</dd>
          </div>
          <div className="pk-quote-row">
            <dt>{words.fee}</dt>
            <dd data-pk="quote-fee">{write(ready.fee)}</dd>
          </div>
          <div className="pk-quote-row pk-quote-total">
            <dt>{words.total}</dt>
            <dd data-pk="quote-total">{write(ready.total)}</dd>
          </div>
        </dl>
      )}
      {problem && (
        <p className="pk-hint" role="status">
          {problem}
        </p>
      )}

      {save && (
        <label className="pk-term">
          <input type="checkbox" className="pk-checkbox" checked={saveIt} onChange={(event) => setSaveIt(event.target.checked)} />
          <span className="pk-term-label">{save.label}</span>
        </label>
      )}
      {error && (
        <p className="pk-error" role="alert">
          {error}
        </p>
      )}
      <div className="pk-action">
        <button
          type="button"
          className="pk-button"
          data-pk="pay"
          disabled={!ready || busy}
          aria-busy={busy || undefined}
          onClick={async () => {
            if (!ready || busy || !wanted) return;
            setBusy(true);
            try {
              await onPay({ amount: wanted, rail: ready.rail, quote: { rail: ready.rail, credit: ready.credit, fee: ready.fee, total: ready.total }, saveForAutoTopUp: saveIt });
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy && words.busy ? words.busy : words.pay.replace("{total}", ready ? write(ready.total) : "")}
        </button>
      </div>
      {fine && <div className="pk-fine">{fine}</div>}
    </section>
  );
}

export type AutoTopUpSettings = { enabled: boolean; threshold: number; amount: number };

/** Automatic top-up: on or off, below which balance, how much, with which saved method. */
export function AutoTopUp({
  title,
  currency,
  enabled,
  threshold,
  amount,
  thresholds,
  amounts,
  words,
  method,
  fee,
  status,
  onSave,
  locale,
  format,
  className,
}: {
  title?: string;
  currency: string;
  enabled: boolean;
  threshold: number;
  amount: number;
  /** Choices, smallest unit. */
  thresholds: readonly number[];
  amounts: readonly number[];
  words: {
    /** «Top up automatically». */
    enable: string;
    /** «When the balance falls below». */
    threshold: string;
    /** «Add». */
    amount: string;
    /** «Save». */
    save: string;
    busy?: string;
    /** The rule in a sentence; {threshold}, {amount} and {total} are replaced. «Below {threshold} we add {amount} and charge {total}.» */
    summary?: string;
    /** Shown instead of the settings when no method is saved: «Top up once by card and tick "save" to turn this on.» */
    noMethod?: ReactNode;
  };
  /** The saved method: «Visa ending 4242», and where to change it. Null: none saved. */
  method: { label: string; change?: CreditAction } | null;
  /** The fee rule of the saved method's rail, for the total in the summary. */
  fee?: FeeRule | null;
  /** The last attempt, in the app's words: «The last top-up was declined». */
  status?: { tone: "ok" | "warning"; text: ReactNode };
  onSave: (settings: AutoTopUpSettings) => void | Promise<void>;
  locale?: string;
  format?: Format;
  className?: string;
}) {
  const id = useId();
  const write = formatter(locale, format);
  const [on, setOn] = useState(enabled);
  const [below, setBelow] = useState(threshold);
  const [add, setAdd] = useState(amount);
  const [busy, setBusy] = useState(false);
  const quote = add > 0 ? topUpQuote({ amount: add, currency, rail: "saved", fee: fee ?? null }) : null;
  const summary =
    words.summary && quote?.ok
      ? words.summary
          .replace("{threshold}", write({ amount: below, currency }))
          .replace("{amount}", write(quote.credit))
          .replace("{total}", write(quote.total))
      : null;

  return (
    <section className={["pk-credits", "pk-auto", className].filter(Boolean).join(" ")} data-pk="auto-topup" data-enabled={on || undefined}>
      {title && <h2 className="pk-name">{title}</h2>}
      {status && (
        <p className={status.tone === "warning" ? "pk-error" : "pk-hint"} role="status" data-pk="auto-status">
          {status.text}
        </p>
      )}
      {!method ? (
        <p className="pk-hint" data-pk="no-method">
          {words.noMethod}
        </p>
      ) : (
        <>
          <label className="pk-term">
            <input type="checkbox" role="switch" className="pk-checkbox" checked={on} onChange={(event) => setOn(event.target.checked)} />
            <span className="pk-term-label">{words.enable}</span>
          </label>
          {on && (
            <>
              <Chips legend={words.threshold} name={`${id}-threshold`} options={thresholds} value={below} onChange={setBelow} render={(v) => write({ amount: v, currency })} />
              <Chips legend={words.amount} name={`${id}-amount`} options={amounts} value={add} onChange={setAdd} render={(v) => write({ amount: v, currency })} />
              {summary && (
                <p className="pk-auto-summary" data-pk="auto-summary">
                  {summary}
                </p>
              )}
            </>
          )}
          <div className="pk-account">
            <span className="pk-account-value">{method.label}</span>
            {method.change && <ActionButton action={method.change} primary={false} />}
          </div>
          <div className="pk-action">
            <button
              type="button"
              className="pk-button"
              data-pk="save"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                try {
                  await onSave({ enabled: on, threshold: below, amount: add });
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && words.busy ? words.busy : words.save}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** What credit was bought and spent on, newest first, narrowed to one key or one kind. */
export function CreditActivity({
  title,
  entries,
  kinds,
  keys,
  words,
  describe,
  locale,
  format,
  dateFormat,
  limit,
  className,
}: {
  title?: string;
  /** The account's entries, in any order the ledger gives (oldest first). */
  entries: readonly CreditEntry[];
  /** A word for each kind shown: { top_up: «Top-up», charge: «Use», … }. Kinds without a word are not offered as a filter. */
  kinds: Partial<Record<CreditKind, string>>;
  /** The spending keys to filter by, with their names. */
  keys?: readonly { id: string; label: string }[];
  words: { kind: string; key?: string; all: string; empty: ReactNode };
  /** What one row was for (the model, the feature). Default: nothing beyond the kind. */
  describe?: (entry: CreditEntry) => ReactNode;
  locale?: string;
  format?: Format;
  dateFormat?: Intl.DateTimeFormatOptions;
  limit?: number;
  className?: string;
}) {
  const id = useId();
  const write = formatter(locale, format);
  const [kind, setKind] = useState<CreditKind | "">("");
  const [key, setKey] = useState("");
  const offered = (Object.keys(kinds) as CreditKind[]).filter((k) => kinds[k]);
  const rows = activityOf(entries, { kinds: kind ? [kind] : offered, ...(key ? { key } : {}), ...(limit !== undefined ? { limit } : {}) });
  const when = new Intl.DateTimeFormat(locale, dateFormat ?? { dateStyle: "medium", timeStyle: "short" });
  const keyName = (k: string | null) => (k ? (keys?.find((x) => x.id === k)?.label ?? k) : null);

  return (
    <section className={["pk-credits", "pk-activity", className].filter(Boolean).join(" ")} data-pk="activity">
      {title && <h2 className="pk-name">{title}</h2>}
      <div className="pk-filters">
        <label className="pk-field">
          <span className="pk-field-label">{words.kind}</span>
          <select className="pk-input" id={`${id}-kind`} value={kind} onChange={(event) => setKind(event.target.value as CreditKind | "")}>
            <option value="">{words.all}</option>
            {offered.map((k) => (
              <option key={k} value={k}>
                {kinds[k]}
              </option>
            ))}
          </select>
        </label>
        {keys && keys.length > 0 && words.key && (
          <label className="pk-field">
            <span className="pk-field-label">{words.key}</span>
            <select className="pk-input" id={`${id}-key`} value={key} onChange={(event) => setKey(event.target.value)}>
              <option value="">{words.all}</option>
              {keys.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="pk-hint" data-pk="empty">
          {words.empty}
        </p>
      ) : (
        <ul className="pk-rows">
          {rows.map((entry) => {
            const effect = effectOf(entry);
            const detail = describe?.(entry);
            const by = keyName(entry.key);
            return (
              <li key={entry.idempotencyKey} className="pk-row" data-kind={entry.kind}>
                <span className="pk-row-main">
                  <span className="pk-row-kind">{kinds[entry.kind] ?? entry.kind}</span>
                  {detail && <span className="pk-row-detail">{detail}</span>}
                  <span className="pk-row-meta">
                    <time dateTime={entry.at}>{when.format(new Date(entry.at))}</time>
                    {by && <> · {by}</>}
                  </span>
                </span>
                <span className="pk-row-amount" data-sign={effect > 0 ? "plus" : effect < 0 ? "minus" : "zero"}>
                  {effect > 0 ? "+" : effect < 0 ? "−" : ""}
                  {write({ amount: Math.abs(effect || entry.amount), currency: entry.currency })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
