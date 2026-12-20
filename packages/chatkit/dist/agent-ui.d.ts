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
export declare function summarizeToolSteps(steps: readonly ToolStep[]): string;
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
export declare function computeContextMeter(usedTokens: number, budgetTokens: number, showThreshold?: number): ContextMeterState;
//# sourceMappingURL=agent-ui.d.ts.map