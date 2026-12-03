"use client";

/**
 * The last step before the payment page: what is being bought, what to know
 * about it, which account it goes on, and the terms the buyer agrees to.
 *
 * WHY A STEP AT ALL. A subscription charges again by itself. Saying so on the
 * button's own screen, and asking for a tick that the buyer read it, is what
 * a buyer is owed before a renewing charge (and what the subscription pages
 * people trust already do). The button stays off until every required term
 * is ticked, and says why above it.
 *
 * NO SECOND PLAN BY MISTAKE. When the app says the person already holds a
 * plan that overlaps (`overlap`), the button to buy is replaced by the way to
 * manage the one they have.
 *
 * The app passes words, links and callbacks; it decides which terms exist
 * (never invented here) and what an opt-in switches on.
 */

import { useId, useState, type ReactNode } from "react";

export type ReviewNote = {
  id: string;
  /** One or two characters in the round mark, or an icon. */
  icon?: ReactNode;
  title: string;
  /** One line, always shown. */
  line: string;
  /** More, shown when the row is opened. Without it the row does not open. */
  more?: ReactNode;
};

export type ReviewTerm = {
  id: string;
  /** May hold a link to the terms. */
  label: ReactNode;
  required: boolean;
  defaultChecked?: boolean;
};

export type ReviewOverlap = {
  title: string;
  body: string;
  /** Where the plan they hold is managed. */
  manage?: { label: string; href?: string; onSelect?: () => void | Promise<void>; busyLabel?: string };
};

export function PlanReview({
  step,
  title,
  summary,
  notes = [],
  account,
  terms = [],
  requiredHint,
  confirm,
  back,
  overlap,
  error,
  className,
}: {
  /** «Step 2 of 2». */
  step?: string;
  /** «Review your plan». */
  title: string;
  summary: {
    name: string;
    /** «CHF 12». */
    price: string;
    /** «per month». */
    per: string;
    /** «First 3 months CHF 6, then CHF 12 a month». */
    detail?: string;
    /** «Prices in CHF. VAT is not charged.» — whatever is true for the seller. */
    tax?: string;
  };
  notes?: readonly ReviewNote[];
  account?: { label: string; value: string; hint?: string };
  terms?: readonly ReviewTerm[];
  /** Above the disabled button: «Tick the {n} required boxes to continue». `{n}` is replaced. */
  requiredHint?: string;
  confirm: {
    label: string;
    busyLabel?: string;
    /** Receives every term's state, the optional ones included. */
    onConfirm: (accepted: Record<string, boolean>) => void | Promise<void>;
  };
  back?: { label: string; href?: string; onSelect?: () => void };
  overlap?: ReviewOverlap | null;
  /** Shown when the last confirm did not go through. */
  error?: string | null;
  className?: string;
}) {
  const id = useId();
  const [accepted, setAccepted] = useState<Record<string, boolean>>(() => Object.fromEntries(terms.map((t) => [t.id, t.defaultChecked === true])));
  const [busy, setBusy] = useState(false);
  const missing = terms.filter((t) => t.required && !accepted[t.id]).length;
  const ready = missing === 0 && !busy;

  async function run(fn: () => void | Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={["pk-review", className].filter(Boolean).join(" ")} data-pk="review">
      <header className="pk-review-head">
        {step && <p className="pk-step">{step}</p>}
        <h2 className="pk-review-title">{title}</h2>
      </header>

      <div className="pk-summary" data-pk="summary">
        <p className="pk-summary-name">{summary.name}</p>
        <p className="pk-summary-price">
          <span className="pk-amount">{summary.price}</span> <span className="pk-per">{summary.per}</span>
        </p>
        {summary.detail && <p className="pk-summary-detail">{summary.detail}</p>}
        {summary.tax && <p className="pk-summary-tax">{summary.tax}</p>}
      </div>

      {notes.length > 0 && (
        <ul className="pk-notes">
          {notes.map((note) => {
            const body = (
              <>
                <span className="pk-note-icon" aria-hidden="true">
                  {note.icon ?? note.title.slice(0, 1)}
                </span>
                <span className="pk-note-text">
                  <span className="pk-note-title">{note.title}</span>
                  <span className="pk-note-line">{note.line}</span>
                </span>
              </>
            );
            return (
              <li key={note.id} data-note={note.id}>
                {note.more ? (
                  <details className="pk-note">
                    <summary className="pk-note-row">
                      {body}
                      <svg className="pk-note-chevron" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </summary>
                    <div className="pk-note-more">{note.more}</div>
                  </details>
                ) : (
                  <div className="pk-note pk-note-row">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {account && (
        <div className="pk-account" data-pk="account">
          <p className="pk-account-label">{account.label}</p>
          <p className="pk-account-value">{account.value}</p>
          {account.hint && <p className="pk-account-hint">{account.hint}</p>}
        </div>
      )}

      {overlap ? (
        <div className="pk-overlap" role="alert" data-pk="overlap">
          <p className="pk-overlap-title">{overlap.title}</p>
          <p className="pk-overlap-body">{overlap.body}</p>
          {overlap.manage &&
            (overlap.manage.href ? (
              <a className="pk-button" href={overlap.manage.href} data-pk="manage">
                {overlap.manage.label}
              </a>
            ) : (
              <button
                type="button"
                className="pk-button"
                data-pk="manage"
                disabled={busy}
                aria-busy={busy || undefined}
                onClick={() => overlap.manage?.onSelect && run(overlap.manage.onSelect)}
              >
                {busy && overlap.manage.busyLabel ? overlap.manage.busyLabel : overlap.manage.label}
              </button>
            ))}
        </div>
      ) : (
        <>
          {terms.length > 0 && (
            <fieldset className="pk-terms">
              {terms.map((term) => (
                <label key={term.id} className="pk-term" data-term={term.id} data-required={term.required || undefined}>
                  <input
                    className="pk-checkbox"
                    type="checkbox"
                    checked={accepted[term.id] === true}
                    aria-describedby={term.required && missing > 0 ? `${id}-hint` : undefined}
                    onChange={(event) => setAccepted((all) => ({ ...all, [term.id]: event.target.checked }))}
                  />
                  <span className="pk-term-label">{term.label}</span>
                </label>
              ))}
            </fieldset>
          )}
          {missing > 0 && requiredHint && (
            <p id={`${id}-hint`} className="pk-hint" data-pk="hint">
              {requiredHint.replace("{n}", String(missing))}
            </p>
          )}
          {error && (
            <p className="pk-error" role="alert">
              {error}
            </p>
          )}
          <button type="button" className="pk-button" data-pk="confirm" disabled={!ready} aria-busy={busy || undefined} onClick={() => run(() => confirm.onConfirm(accepted))}>
            {busy && confirm.busyLabel ? confirm.busyLabel : confirm.label}
          </button>
        </>
      )}

      {back &&
        (back.href ? (
          <a className="pk-quiet" href={back.href} data-pk="back">
            {back.label}
          </a>
        ) : (
          <button type="button" className="pk-quiet" data-pk="back" onClick={back.onSelect}>
            {back.label}
          </button>
        ))}
    </div>
  );
}
