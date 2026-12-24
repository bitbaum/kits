"use client";

import { useState } from "react";
import {
  computeContextMeter,
  summarizeToolSteps,
  type ApprovalRequestItem,
  type ContextPillItem,
  type ScreenSuggestionItem,
  type ToolStep,
} from "../agent-ui.js";

/** Collapsible inline tool activity bar ("Auditing AI kit · Read 3 files"). */
export function ToolTimeline({
  steps,
  defaultOpen = false,
}: {
  steps: readonly ToolStep[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (steps.length === 0) return null;
  const anyRunning = steps.some((s) => s.status === "running");
  return (
    <div className="ck-tool-timeline" data-running={anyRunning ? "true" : "false"}>
      <button
        type="button"
        className="ck-tool-timeline-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="ck-tool-dot" aria-hidden="true" />
        <span className="ck-tool-summary">{summarizeToolSteps(steps)}</span>
        <span className="ck-tool-chevron" aria-hidden="true">
          {open ? "▾" : "▸"}
        </span>
      </button>
      {open && (
        <ul className="ck-tool-steps">
          {steps.map((step) => (
            <li key={step.id} className="ck-tool-step" data-status={step.status}>
              <span className="ck-tool-step-label">{step.label}</span>
              {step.detail && <span className="ck-tool-step-detail">{step.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Collapsible reasoning / thinking trace accordion. */
export function ReasoningBlock({
  text,
  durationLabel,
  defaultOpen = false,
}: {
  text: string;
  durationLabel?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (!text.trim()) return null;
  return (
    <div className="ck-reasoning">
      <button
        type="button"
        className="ck-reasoning-toggle"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{durationLabel ? `Thought for ${durationLabel}` : "Reasoning"}</span>
        <span aria-hidden="true">{open ? "▾" : "▸"}</span>
      </button>
      {open && <div className="ck-reasoning-body">{text}</div>}
    </div>
  );
}

/**
 * Proactive Screen Suggestion Card — lets chat guide a user straight to the
 * right screen or open the right workspace tab in one click.
 */
export function ScreenSuggestionCard({
  suggestions,
  onNavigate,
}: {
  suggestions: readonly ScreenSuggestionItem[];
  onNavigate?: (item: ScreenSuggestionItem) => void;
}) {
  if (suggestions.length === 0) return null;
  return (
    <div className="ck-screen-suggestions" role="group" aria-label="Suggested screens">
      {suggestions.map((item) =>
        onNavigate ? (
          <button
            key={item.id}
            type="button"
            className="ck-screen-card"
            onClick={() => onNavigate(item)}
          >
            <span className="ck-screen-card-head">
              <span className="ck-screen-card-label">{item.label}</span>
              <span className="ck-screen-card-arrow" aria-hidden="true">
                →
              </span>
            </span>
            <span className="ck-screen-card-reason">{item.reason}</span>
          </button>
        ) : (
          <a key={item.id} href={item.href} className="ck-screen-card">
            <span className="ck-screen-card-head">
              <span className="ck-screen-card-label">{item.label}</span>
              <span className="ck-screen-card-arrow" aria-hidden="true">
                →
              </span>
            </span>
            <span className="ck-screen-card-reason">{item.reason}</span>
          </a>
        ),
      )}
    </div>
  );
}

/**
 * Inline human-in-the-loop approval card (e.g. per-domain browser permissions
 * or command approvals right inside the chat turn).
 */
export function ApprovalCard({
  request,
  onChoose,
}: {
  request: ApprovalRequestItem;
  onChoose: (requestId: string, choiceId: string) => void;
}) {
  const resolved = request.resolvedChoiceId
    ? request.choices.find((c) => c.id === request.resolvedChoiceId)
    : null;
  return (
    <div className="ck-approval-card" data-kind={request.kind}>
      <div className="ck-approval-head">
        <span className="ck-approval-title">{request.title}</span>
        {request.target && <code className="ck-approval-target">{request.target}</code>}
      </div>
      {request.detail && <p className="ck-approval-detail">{request.detail}</p>}
      {resolved ? (
        <p className="ck-approval-resolved">Selected: {resolved.label}</p>
      ) : (
        <div className="ck-approval-actions">
          {request.choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              className="ck-approval-btn"
              data-tone={choice.tone ?? "secondary"}
              onClick={() => onChoose(request.id, choice.id)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Calm context budget gauge (hidden until >= 60% full) with 1-click Compact. */
export function ContextMeter({
  usedTokens,
  budgetTokens,
  onCompact,
  onStartFresh,
  alwaysShow = false,
}: {
  usedTokens: number;
  budgetTokens: number;
  onCompact?: () => void;
  onStartFresh?: () => void;
  alwaysShow?: boolean;
}) {
  const state = computeContextMeter(usedTokens, budgetTokens, alwaysShow ? 0 : 0.6);
  if (!state.visible && !alwaysShow) return null;
  return (
    <div className="ck-context-meter" data-tone={state.tone} role="status">
      <span className="ck-context-meter-label">{state.label}</span>
      <span className="ck-context-meter-track" aria-hidden="true">
        <span className="ck-context-meter-fill" style={{ width: `${state.percent}%` }} />
      </span>
      {onCompact && (
        <button type="button" className="ck-context-meter-btn" onClick={onCompact}>
          Compact
        </button>
      )}
      {onStartFresh && (
        <button type="button" className="ck-context-meter-btn" onClick={onStartFresh}>
          New w/ summary
        </button>
      )}
    </div>
  );
}

/**
 * Subtle tier indicator + 1-click "Try Frontier" retry button for answers
 * generated by a fast/free/weak model.
 */
export function ModelEscalationBar({
  modelLabel,
  tier,
  onEscalate,
  escalating = false,
}: {
  modelLabel: string;
  tier: "small" | "standard" | "frontier";
  onEscalate?: () => void;
  escalating?: boolean;
}) {
  return (
    <div className="ck-escalation-bar" data-tier={tier}>
      <span className="ck-escalation-model">{modelLabel}</span>
      {tier !== "frontier" && onEscalate && (
        <button
          type="button"
          className="ck-escalation-btn"
          disabled={escalating}
          onClick={onEscalate}
        >
          {escalating ? "Retrying…" : "Try Frontier ↗"}
        </button>
      )}
    </div>
  );
}

/** Visible @-attached context chips above the composer so context is never invisible. */
export function ContextPills({
  items,
  onRemove,
  onAdd,
}: {
  items: readonly ContextPillItem[];
  onRemove?: (id: string) => void;
  onAdd?: () => void;
}) {
  if (items.length === 0 && !onAdd) return null;
  return (
    <div className="ck-context-pills" role="list" aria-label="Attached context">
      {items.map((item) => (
        <span key={item.id} className="ck-context-pill" role="listitem" title={item.detail}>
          <span className="ck-context-pill-kind">@{item.kind}</span>
          <span className="ck-context-pill-label">{item.label}</span>
          {onRemove && (
            <button
              type="button"
              className="ck-context-pill-remove"
              aria-label={`Remove ${item.label}`}
              onClick={() => onRemove(item.id)}
            >
              ×
            </button>
          )}
        </span>
      ))}
      {onAdd && (
        <button type="button" className="ck-context-pill-add" onClick={onAdd}>
          + @context
        </button>
      )}
    </div>
  );
}

/** Conversation branch navigator ("‹ 2 / 3 ›") for edited or regenerated turns. */
export function BranchNavigator({
  index,
  total,
  onChange,
  labels = { versions: "Response variants", previous: "Previous variant", next: "Next variant" },
}: {
  index: number;
  total: number;
  onChange: (nextIndex: number) => void;
  /** For a screen reader, in the product's language. */
  labels?: { versions: string; previous: string; next: string };
}) {
  if (total <= 1) return null;
  return (
    <div className="ck-branch-nav" role="group" aria-label={labels.versions}>
      <button
        type="button"
        className="ck-branch-btn"
        aria-label={labels.previous}
        disabled={index <= 0}
        onClick={() => onChange(Math.max(0, index - 1))}
      >
        ‹
      </button>
      <span className="ck-branch-count">
        {index + 1} / {total}
      </span>
      <button
        type="button"
        className="ck-branch-btn"
        aria-label={labels.next}
        disabled={index >= total - 1}
        onClick={() => onChange(Math.min(total - 1, index + 1))}
      >
        ›
      </button>
    </div>
  );
}
