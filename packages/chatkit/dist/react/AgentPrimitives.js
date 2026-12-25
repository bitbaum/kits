"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { computeContextMeter, summarizeToolSteps, } from "../agent-ui.js";
/** Collapsible inline tool activity bar ("Auditing AI kit · Read 3 files"). */
export function ToolTimeline({ steps, defaultOpen = false, }) {
    const [open, setOpen] = useState(defaultOpen);
    if (steps.length === 0)
        return null;
    const anyRunning = steps.some((s) => s.status === "running");
    return (_jsxs("div", { className: "ck-tool-timeline", "data-running": anyRunning ? "true" : "false", children: [_jsxs("button", { type: "button", className: "ck-tool-timeline-toggle", "aria-expanded": open, onClick: () => setOpen((v) => !v), children: [_jsx("span", { className: "ck-tool-dot", "aria-hidden": "true" }), _jsx("span", { className: "ck-tool-summary", children: summarizeToolSteps(steps) }), _jsx("span", { className: "ck-tool-chevron", "aria-hidden": "true", children: open ? "▾" : "▸" })] }), open && (_jsx("ul", { className: "ck-tool-steps", children: steps.map((step) => (_jsxs("li", { className: "ck-tool-step", "data-status": step.status, children: [_jsx("span", { className: "ck-tool-step-label", children: step.label }), step.detail && _jsx("span", { className: "ck-tool-step-detail", children: step.detail })] }, step.id))) }))] }));
}
/** Collapsible reasoning / thinking trace accordion. */
export function ReasoningBlock({ text, durationLabel, defaultOpen = false, }) {
    const [open, setOpen] = useState(defaultOpen);
    if (!text.trim())
        return null;
    return (_jsxs("div", { className: "ck-reasoning", children: [_jsxs("button", { type: "button", className: "ck-reasoning-toggle", "aria-expanded": open, onClick: () => setOpen((v) => !v), children: [_jsx("span", { children: durationLabel ? `Thought for ${durationLabel}` : "Reasoning" }), _jsx("span", { "aria-hidden": "true", children: open ? "▾" : "▸" })] }), open && _jsx("div", { className: "ck-reasoning-body", children: text })] }));
}
/**
 * Proactive Screen Suggestion Card — lets chat guide a user straight to the
 * right screen or open the right workspace tab in one click.
 */
export function ScreenSuggestionCard({ suggestions, onNavigate, }) {
    if (suggestions.length === 0)
        return null;
    return (_jsx("div", { className: "ck-screen-suggestions", role: "group", "aria-label": "Suggested screens", children: suggestions.map((item) => onNavigate ? (_jsxs("button", { type: "button", className: "ck-screen-card", onClick: () => onNavigate(item), children: [_jsxs("span", { className: "ck-screen-card-head", children: [_jsx("span", { className: "ck-screen-card-label", children: item.label }), _jsx("span", { className: "ck-screen-card-arrow", "aria-hidden": "true", children: "\u2192" })] }), _jsx("span", { className: "ck-screen-card-reason", children: item.reason })] }, item.id)) : (_jsxs("a", { href: item.href, className: "ck-screen-card", children: [_jsxs("span", { className: "ck-screen-card-head", children: [_jsx("span", { className: "ck-screen-card-label", children: item.label }), _jsx("span", { className: "ck-screen-card-arrow", "aria-hidden": "true", children: "\u2192" })] }), _jsx("span", { className: "ck-screen-card-reason", children: item.reason })] }, item.id))) }));
}
/**
 * Inline human-in-the-loop approval card (e.g. per-domain browser permissions
 * or command approvals right inside the chat turn).
 */
export function ApprovalCard({ request, onChoose, }) {
    const resolved = request.resolvedChoiceId
        ? request.choices.find((c) => c.id === request.resolvedChoiceId)
        : null;
    return (_jsxs("div", { className: "ck-approval-card", "data-kind": request.kind, children: [_jsxs("div", { className: "ck-approval-head", children: [_jsx("span", { className: "ck-approval-title", children: request.title }), request.target && _jsx("code", { className: "ck-approval-target", children: request.target })] }), request.detail && _jsx("p", { className: "ck-approval-detail", children: request.detail }), resolved ? (_jsxs("p", { className: "ck-approval-resolved", children: ["Selected: ", resolved.label] })) : (_jsx("div", { className: "ck-approval-actions", children: request.choices.map((choice) => (_jsx("button", { type: "button", className: "ck-approval-btn", "data-tone": choice.tone ?? "secondary", onClick: () => onChoose(request.id, choice.id), children: choice.label }, choice.id))) }))] }));
}
/** Calm context budget gauge (hidden until >= 60% full) with 1-click Compact. */
export function ContextMeter({ usedTokens, budgetTokens, onCompact, onStartFresh, alwaysShow = false, }) {
    const state = computeContextMeter(usedTokens, budgetTokens, alwaysShow ? 0 : 0.6);
    if (!state.visible && !alwaysShow)
        return null;
    return (_jsxs("div", { className: "ck-context-meter", "data-tone": state.tone, role: "status", children: [_jsx("span", { className: "ck-context-meter-label", children: state.label }), _jsx("span", { className: "ck-context-meter-track", "aria-hidden": "true", children: _jsx("span", { className: "ck-context-meter-fill", style: { width: `${state.percent}%` } }) }), onCompact && (_jsx("button", { type: "button", className: "ck-context-meter-btn", onClick: onCompact, children: "Compact" })), onStartFresh && (_jsx("button", { type: "button", className: "ck-context-meter-btn", onClick: onStartFresh, children: "New w/ summary" }))] }));
}
/**
 * Subtle tier indicator + 1-click "Try Frontier" retry button for answers
 * generated by a fast/free/weak model.
 */
export function ModelEscalationBar({ modelLabel, tier, onEscalate, escalating = false, }) {
    return (_jsxs("div", { className: "ck-escalation-bar", "data-tier": tier, children: [_jsx("span", { className: "ck-escalation-model", children: modelLabel }), tier !== "frontier" && onEscalate && (_jsx("button", { type: "button", className: "ck-escalation-btn", disabled: escalating, onClick: onEscalate, children: escalating ? "Retrying…" : "Try Frontier ↗" }))] }));
}
/** Visible @-attached context chips above the composer so context is never invisible. */
export function ContextPills({ items, onRemove, onAdd, }) {
    if (items.length === 0 && !onAdd)
        return null;
    return (_jsxs("div", { className: "ck-context-pills", role: "list", "aria-label": "Attached context", children: [items.map((item) => (_jsxs("span", { className: "ck-context-pill", role: "listitem", title: item.detail, children: [_jsxs("span", { className: "ck-context-pill-kind", children: ["@", item.kind] }), _jsx("span", { className: "ck-context-pill-label", children: item.label }), onRemove && (_jsx("button", { type: "button", className: "ck-context-pill-remove", "aria-label": `Remove ${item.label}`, onClick: () => onRemove(item.id), children: "\u00D7" }))] }, item.id))), onAdd && (_jsx("button", { type: "button", className: "ck-context-pill-add", onClick: onAdd, children: "+ @context" }))] }));
}
/** Conversation branch navigator ("‹ 2 / 3 ›") for edited or regenerated turns. */
export function BranchNavigator({ index, total, onChange, labels = { versions: "Response variants", previous: "Previous variant", next: "Next variant" }, }) {
    if (total <= 1)
        return null;
    return (_jsxs("div", { className: "ck-branch-nav", role: "group", "aria-label": labels.versions, children: [_jsx("button", { type: "button", className: "ck-branch-btn", "aria-label": labels.previous, disabled: index <= 0, onClick: () => onChange(Math.max(0, index - 1)), children: "\u2039" }), _jsxs("span", { className: "ck-branch-count", children: [index + 1, " / ", total] }), _jsx("button", { type: "button", className: "ck-branch-btn", "aria-label": labels.next, disabled: index >= total - 1, onClick: () => onChange(Math.min(total - 1, index + 1)), children: "\u203A" })] }));
}
//# sourceMappingURL=AgentPrimitives.js.map