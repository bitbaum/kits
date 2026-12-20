/**
 * Framework-free types & pure helpers for modern agentic chat primitives:
 * collapsible tool timelines, proactive screen suggestions, inline approvals,
 * context usage meters, @-context pills, and conversation branching.
 */

export interface ToolStep {
  id: string;
  name: string;
  label: string;
  status: "running" | "done" | "error";
  detail?: string;
}

export interface ScreenSuggestionItem {
  id: string;
  label: string;
  href: string;
  reason: string;
  tabKind?: "browser" | "terminal" | "diff" | "files" | "page" | "side-chat";
}

export interface ApprovalChoice {
  id: string;
  label: string;
  tone?: "primary" | "secondary" | "danger";
}

export interface ApprovalRequestItem {
  id: string;
  kind: "browser_domain" | "command" | "action";
  title: string;
  detail?: string;
  target?: string;
  choices: readonly ApprovalChoice[];
  resolvedChoiceId?: string | null;
}

export interface ContextPillItem {
  id: string;
  kind: "page" | "tab" | "project" | "file" | "pr" | "memory";
  label: string;
  detail?: string;
}

export interface ScreenContextSnapshot {
  route: string;
  title?: string;
  entity?: string;
  summary?: string;
}

/**
 * Compact one-line summary for a collapsed ToolTimeline, matching the calm
 * scannability of Codex Desktop and Claude Code ("Read 3 files · Ran tests").
 */
export function summarizeToolSteps(steps: readonly ToolStep[]): string {
  if (steps.length === 0) return "";
  const running = steps.find((s) => s.status === "running");
  if (running) return running.label;
  if (steps.length === 1) return steps[0].label;
  const errored = steps.filter((s) => s.status === "error").length;
  const head = steps
    .slice(0, 2)
    .map((s) => s.label)
    .join(" · ");
  const rest = steps.length - 2;
  const tail = rest > 0 ? ` +${rest} more` : "";
  return errored > 0 ? `${head}${tail} (${errored} failed)` : `${head}${tail}`;
}

export interface ContextMeterState {
  percent: number;
  visible: boolean;
  tone: "calm" | "warn" | "critical";
  label: string;
}

/**
 * Compute calm visibility & tone for a ContextMeter.
 * Hidden below 60% so active work stays clutter-free.
 */
export function computeContextMeter(
  usedTokens: number,
  budgetTokens: number,
  showThreshold = 0.6,
): ContextMeterState {
  if (budgetTokens <= 0) {
    return { percent: 0, visible: false, tone: "calm", label: "" };
  }
  const ratio = Math.max(0, usedTokens / budgetTokens);
  const percent = Math.min(100, Math.round(ratio * 100));
  const tone: ContextMeterState["tone"] =
    ratio >= 0.85 ? "critical" : ratio >= 0.72 ? "warn" : "calm";
  return {
    percent,
    visible: ratio >= showThreshold,
    tone,
    label: `Context ${percent}%`,
  };
}
