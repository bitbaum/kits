"use client";

import { useState } from "react";

import { isRewrite, wordDiff, type Suggestion } from "../suggest.js";

export interface SuggestionCardLabels {
  heading: (label: string) => string;
  accept: string;
  reject: string;
  pick: string;
  replaces: string;
  added: string;
  removed: string;
}

export const DEFAULT_SUGGESTION_LABELS: SuggestionCardLabels = {
  heading: (label) => `Suggestion: ${label}`,
  accept: "Use this",
  reject: "Keep mine",
  pick: "Pick one",
  replaces: "Replaces your text:",
  added: "added",
  removed: "removed",
};

/**
 * A proposal from writing help, shown as what changes (or, when most of the
 * text changes, as the new text whole). Both buttons are equal cells: the
 * screen's one primary action stays Publish. Nothing reaches the
 * text until the writer taps "Use this"; "Keep mine" drops it. Options (a few
 * titles) are one list of equal rows, the first chosen. The host applies the
 * choice with `applySuggestion`, which refuses when the text moved on.
 */
export function SuggestionCard({
  suggestion,
  onAccept,
  onReject,
  busy = false,
  labels: overrides,
}: {
  suggestion: Suggestion;
  onAccept: (chosen: string) => void;
  onReject: () => void;
  busy?: boolean;
  labels?: Partial<SuggestionCardLabels>;
}) {
  const labels = { ...DEFAULT_SUGGESTION_LABELS, ...overrides };
  const options = suggestion.options?.length
    ? suggestion.options
    : [suggestion.after];
  const [chosen, setChosen] = useState(0);
  const after = options[chosen] ?? suggestion.after;
  const parts = wordDiff(suggestion.before, after);
  const whole = suggestion.before === "" || isRewrite(parts);
  return (
    <section className="wk-suggestion" aria-label={labels.heading(suggestion.label)}>
      <h2 className="wk-panel-title">{labels.heading(suggestion.label)}</h2>
      {options.length > 1 ? (
        <fieldset className="wk-options">
          <legend className="wk-meta">{labels.pick}</legend>
          {options.map((option, i) => (
            <label key={`${i}-${option}`} className="wk-option">
              <input
                type="radio"
                name={`wk-suggestion-${suggestion.id}`}
                checked={chosen === i}
                onChange={() => setChosen(i)}
              />
              <span>{option}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <div className="wk-diff">
          {whole ? (
            <>
              {suggestion.before !== "" && (
                <span className="wk-meta wk-replaces">{labels.replaces} </span>
              )}
              <ins>{after}</ins>
            </>
          ) : (
            parts.map((part, i) =>
              part.kind === "same" ? (
                <span key={i}>{part.text}</span>
              ) : part.kind === "added" ? (
                <ins key={i} title={labels.added}>
                  {part.text}
                </ins>
              ) : (
                <del key={i} title={labels.removed}>
                  {part.text}
                </del>
              ),
            )
          )}
        </div>
      )}
      <div className="wk-actions-row">
        <button
          type="button"
          className="wk-btn"
          disabled={busy}
          onClick={() => onAccept(after)}
        >
          {labels.accept}
        </button>
        <button type="button" className="wk-btn" disabled={busy} onClick={onReject}>
          {labels.reject}
        </button>
      </div>
    </section>
  );
}
