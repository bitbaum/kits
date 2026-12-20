/**
 * Context engineering for every Bitbaum chat and agent loop.
 *
 * Keeps long conversations accurate, fast, and cache-friendly across both
 * small/free models and frontier models:
 *
 *   1. Static-prefix layout: standing instructions stay byte-identical at
 *      index 0 so provider KV prefix caches hit across turns; dynamic session
 *      state and summaries append after them.
 *   2. Observation masking: stale bulky tool outputs are collapsed to compact
 *      signatures before any dialogue is summarized.
 *   3. Reversible sliding compaction + pinned scratchpad: older turns distill
 *      into a structured summary while recent turns stay verbatim, paired with
 *      an explicit external scratchpad so smaller models never suffer
 *      "task complete" hallucination or constraint drift after compaction.
 */

export type ContextRole = "system" | "user" | "assistant" | "tool";

export interface ContextMessage {
  id?: string;
  role: ContextRole;
  content: string;
  /** Optional tool name for tool-result messages (used in observation masking). */
  toolName?: string;
  /** Optional exit status / outcome note for masked tool signatures. */
  toolStatus?: string;
  /** Pin this message so masking/compaction never drops or summarizes it. */
  pinned?: boolean;
}

export interface ScratchpadState {
  /** One sentence describing the current user objective. */
  activeGoal?: string;
  /** Hard rules / negative constraints that must survive every compaction. */
  constraints?: readonly string[];
  /** Remaining concrete steps not yet completed. */
  openSteps?: readonly string[];
  /** Files, projects, screens, or entities actively in play. */
  touchedEntities?: readonly string[];
}

export interface MaskOptions {
  /** How many most-recent tool outputs stay verbatim (default: 3). */
  keepRecentToolResults?: number;
  /** Tool outputs shorter than this char count are never masked (default: 400). */
  minCharsToMask?: number;
  /** Maximum characters kept in the compact head preview (default: 160). */
  previewChars?: number;
}

export interface MaskResult {
  messages: ContextMessage[];
  maskedCount: number;
  savedTokensEstimate: number;
}

export interface ContextBudgetInput {
  /** Model context window in tokens (e.g. 8192, 32768, 128000, 200000). */
  windowTokens: number;
  /** Tokens reserved for the assistant's reply (default: 2048). */
  reserveOutputTokens?: number;
  /** Static prefix system prompt (Zone 1 — kept byte-identical for KV cache). */
  staticPrefix: string;
  /** Semi-static workspace / screen / memory snapshot (Zone 2). */
  sessionContext?: string;
  /** Conversation messages (Zone 3). */
  messages: readonly ContextMessage[];
  /** Trigger observation masking above this fraction of input budget (default: 0.55). */
  maskAtRatio?: number;
  /** Trigger compaction above this fraction of input budget (default: 0.75). */
  compactAtRatio?: number;
  /** Minimum verbatim recent history tokens to preserve during compaction. */
  keepRecentTokens?: number;
}

export interface ContextBudgetPlan {
  windowTokens: number;
  inputBudgetTokens: number;
  staticTokens: number;
  sessionTokens: number;
  historyTokens: number;
  totalTokens: number;
  /** 0..1+ ratio of totalTokens / inputBudgetTokens. */
  usageRatio: number;
  /** True when observation masking should run first. */
  shouldMask: boolean;
  /** True when sliding compaction is recommended. */
  shouldCompact: boolean;
  /** Index into `messages` where verbatim tail begins (older items < splitIndex compact). */
  compactBeforeIndex: number;
}

export interface AssembleContextInput {
  /** Zone 1: static standing rules (never mutated turn-to-turn). */
  staticPrefix: string;
  /** Zone 2: semi-static workspace / screen / grounding block. */
  sessionContext?: string;
  /** Optional summary produced from compacted older turns. */
  compactedSummary?: string | null;
  /** Optional pinned external state scratchpad (anti-amnesia for small models). */
  scratchpad?: ScratchpadState | null;
  /** Verbatim recent turns to include after any compacted summary. */
  recentMessages: readonly ContextMessage[];
  /** When true, append explicit anti-premature-stop reminder for small models. */
  smallModelGuardrail?: boolean;
}

const CHARS_PER_TOKEN = 3.8;
const MESSAGE_OVERHEAD_TOKENS = 6;

/** Fast, deterministic token count approximation (no tokenizer dependency). */
export function estimateTokens(text: string | null | undefined): number {
  if (!text) return 0;
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

/** Estimate token footprint of one message including role/framing overhead. */
export function estimateMessageTokens(msg: Pick<ContextMessage, "content" | "toolName">): number {
  return (
    MESSAGE_OVERHEAD_TOKENS +
    estimateTokens(msg.content) +
    (msg.toolName ? estimateTokens(msg.toolName) + 2 : 0)
  );
}

function firstNonEmptyLine(text: string, maxChars: number): string {
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    return line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line;
  }
  return "";
}

/**
 * Observation masking: collapse stale bulky tool outputs to compact signatures
 * while leaving recent tool outputs and all dialogue verbatim.
 */
export function maskStaleToolOutputs(
  messages: readonly ContextMessage[],
  opts: MaskOptions = {},
): MaskResult {
  const keepRecent = Math.max(0, opts.keepRecentToolResults ?? 3);
  const minChars = Math.max(0, opts.minCharsToMask ?? 400);
  const previewChars = Math.max(40, opts.previewChars ?? 160);

  const toolIndices: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m && m.role === "tool" && !m.pinned) toolIndices.push(i);
  }
  const protectedSet = new Set(toolIndices.slice(Math.max(0, toolIndices.length - keepRecent)));

  let maskedCount = 0;
  let savedTokensEstimate = 0;
  const out: ContextMessage[] = messages.map((m, idx) => {
    if (m.role !== "tool" || m.pinned || protectedSet.has(idx) || m.content.length < minChars) {
      return m;
    }
    const lines = m.content.split(/\r?\n/).length;
    const head = firstNonEmptyLine(m.content, previewChars);
    const label = m.toolName ? `tool:${m.toolName}` : "tool";
    const status = m.toolStatus ? ` (${m.toolStatus})` : "";
    const summary =
      `[Masked ${label}${status} — ${m.content.length} chars, ${lines} lines omitted` +
      (head ? `; head: "${head}"` : "") +
      `]`;
    const before = estimateTokens(m.content);
    const after = estimateTokens(summary);
    if (after >= before) return m;
    maskedCount++;
    savedTokensEstimate += before - after;
    return { ...m, content: summary };
  });

  return { messages: out, maskedCount, savedTokensEstimate };
}

/**
 * Measure context pressure and compute the exact split index for reversible
 * sliding compaction.
 */
export function planContextBudget(input: ContextBudgetInput): ContextBudgetPlan {
  const windowTokens = Math.max(1024, input.windowTokens);
  const reserve = Math.min(Math.floor(windowTokens * 0.4), input.reserveOutputTokens ?? 2048);
  const inputBudgetTokens = Math.max(512, windowTokens - reserve);

  const staticTokens = estimateTokens(input.staticPrefix) + MESSAGE_OVERHEAD_TOKENS;
  const sessionTokens = input.sessionContext
    ? estimateTokens(input.sessionContext) + MESSAGE_OVERHEAD_TOKENS
    : 0;

  let historyTokens = 0;
  for (const m of input.messages) historyTokens += estimateMessageTokens(m);

  const totalTokens = staticTokens + sessionTokens + historyTokens;
  const usageRatio = totalTokens / inputBudgetTokens;
  const maskAtRatio = input.maskAtRatio ?? 0.55;
  const compactAtRatio = input.compactAtRatio ?? 0.75;

  const defaultKeep = Math.min(14_000, Math.max(1_200, Math.floor(inputBudgetTokens * 0.35)));
  const keepRecentTokens = input.keepRecentTokens ?? defaultKeep;

  // Walk backwards from newest message to keep at least `keepRecentTokens` verbatim,
  // never splitting away the very last user turn.
  let kept = 0;
  let splitIndex = input.messages.length;
  for (let i = input.messages.length - 1; i >= 0; i--) {
    const msg = input.messages[i];
    if (!msg) continue;
    const cost = estimateMessageTokens(msg);
    if (splitIndex < input.messages.length && kept + cost > keepRecentTokens) break;
    kept += cost;
    splitIndex = i;
  }

  return {
    windowTokens,
    inputBudgetTokens,
    staticTokens,
    sessionTokens,
    historyTokens,
    totalTokens,
    usageRatio,
    shouldMask: usageRatio >= maskAtRatio,
    shouldCompact: usageRatio >= compactAtRatio && splitIndex > 0,
    compactBeforeIndex: splitIndex,
  };
}

/** Render an external state scratchpad as a compact, model-readable block. */
export function formatScratchpad(state: ScratchpadState | null | undefined): string {
  if (!state) return "";
  const lines: string[] = [];
  if (state.activeGoal?.trim()) {
    lines.push(`Active goal: ${state.activeGoal.trim()}`);
  }
  if (state.constraints && state.constraints.length > 0) {
    lines.push("Non-negotiable constraints:");
    for (const c of state.constraints) {
      if (c.trim()) lines.push(`- ${c.trim()}`);
    }
  }
  if (state.openSteps && state.openSteps.length > 0) {
    lines.push("Open steps remaining:");
    for (const s of state.openSteps) {
      if (s.trim()) lines.push(`- [ ] ${s.trim()}`);
    }
  }
  if (state.touchedEntities && state.touchedEntities.length > 0) {
    lines.push(`In play: ${state.touchedEntities.filter(Boolean).join(", ")}`);
  }
  return lines.length > 0 ? `## Pinned State\n${lines.join("\n")}` : "";
}

/**
 * Build the summarization prompt for older turns being compacted.
 * Structured headings prevent narrative wrap-ups that fool small models into
 * thinking the task is already finished.
 */
export function buildCompactionPrompt(
  olderMessages: readonly ContextMessage[],
  existingSummary?: string | null,
  scratchpad?: ScratchpadState | null,
): string {
  const parts: string[] = [
    "Summarize the conversation history below into a compact, factual handoff note.",
    "Use these exact sections (omit only if empty): Decisions, Facts & Entities, Unfinished Work, Constraints.",
    "Preserve exact file paths, URLs, error codes, and user constraints verbatim.",
    "Do NOT write a closing remark or imply the work is finished.",
  ];
  if (existingSummary?.trim()) {
    parts.push("", "## Prior Summary", existingSummary.trim());
  }
  const pad = formatScratchpad(scratchpad);
  if (pad) parts.push("", pad);
  parts.push("", "## Turns To Compact");
  for (const m of olderMessages) {
    const tag = m.toolName ? `${m.role}:${m.toolName}` : m.role;
    parts.push(`[${tag}] ${m.content}`);
  }
  return parts.join("\n");
}

/**
 * Assemble the final KV-cache-safe message array:
 *   [0] staticPrefix (never mutates across turns -> hits KV prefix cache)
 *   [1] dynamic tail context (sessionContext + compactedSummary + scratchpad)
 *   [2..] recentMessages verbatim
 */
export function assembleCompactedContext(input: AssembleContextInput): ContextMessage[] {
  const out: ContextMessage[] = [{ role: "system", content: input.staticPrefix, pinned: true }];

  const dynamicBlocks: string[] = [];
  if (input.sessionContext?.trim()) {
    dynamicBlocks.push(input.sessionContext.trim());
  }
  if (input.compactedSummary?.trim()) {
    dynamicBlocks.push(`## Earlier Conversation Summary\n${input.compactedSummary.trim()}`);
  }
  const pad = formatScratchpad(input.scratchpad);
  if (pad) {
    dynamicBlocks.push(pad);
  }
  if (input.smallModelGuardrail && (input.compactedSummary?.trim() || pad)) {
    dynamicBlocks.push(
      "Note: Earlier turns were compacted above. Check Pinned State and the latest user message; do not assume open steps are complete unless explicitly confirmed.",
    );
  }

  if (dynamicBlocks.length > 0) {
    out.push({ role: "system", content: dynamicBlocks.join("\n\n") });
  }

  for (const m of input.recentMessages) {
    out.push(m);
  }
  return out;
}
