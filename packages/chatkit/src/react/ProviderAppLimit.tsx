"use client";

import { useId, useState } from "react";

export interface ProviderAppLimitProps {
  /** The limit across all shared connections for the app, in USD cents. */
  monthlyLimitCents: number | null;
  /** The app persists only the dollar limit. Saving never grants access. */
  onSave: (cents: number | null) => Promise<void>;
}

export function ProviderAppLimit({ monthlyLimitCents, onSave }: ProviderAppLimitProps) {
  const id = useId();
  const [state, setState] = useState<"ready" | "saving" | "saved" | "failed" | "invalid">("ready");

  return (
    <form
      className="ck-model-app-limit"
      onSubmit={async (event) => {
        event.preventDefault();
        const raw = String(new FormData(event.currentTarget).get("limit") ?? "").trim();
        const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(raw);
        if (raw && !match) {
          setState("invalid");
          return;
        }
        const cents = match
          ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
          : null;
        setState("saving");
        try {
          await onSave(cents);
          setState("saved");
        } catch {
          setState("failed");
        }
      }}
    >
      <label htmlFor={id}>Monthly app limit (USD)</label>
      <div>
        <input
          key={monthlyLimitCents ?? "none"}
          className="ck-model-input"
          id={id}
          name="limit"
          type="text"
          inputMode="decimal"
          maxLength={10}
          defaultValue={monthlyLimitCents === null ? "" : (monthlyLimitCents / 100).toFixed(2)}
          placeholder="No dollar limit"
          aria-describedby={`${id}-hint`}
          aria-invalid={state === "invalid" || undefined}
          onChange={() => setState("ready")}
          disabled={state === "saving"}
        />
        <button type="submit" className="ck-model-use" disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save limit"}
        </button>
      </div>
      <p id={`${id}-hint`} className="ck-model-hint">
        Covers calls through this app across its connected AI tools. Enter 0 to stop paid calls.
      </p>
      {state === "saved" && <p role="status">Monthly limit saved.</p>}
      {(state === "failed" || state === "invalid") && (
        <p role="alert" className="ck-model-error">
          {state === "invalid"
            ? "Enter an amount with no more than two decimal places."
            : "The limit couldn’t be saved. Try again."}
        </p>
      )}
    </form>
  );
}
