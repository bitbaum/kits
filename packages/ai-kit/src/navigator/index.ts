/**
 * Screen & Action Navigator + Weak-to-Frontier Model Tier Policy.
 *
 * Ensures every Bitbaum chat — whether powered by a free 8B model or a
 * frontier model — can:
 *   1. Know which screen/entity the user is currently viewing.
 *   2. Proactively suggest the right screen or workspace tab when helpful,
 *      validated strictly against the app's real ScreenRegistry (zero
 *      hallucinated routes).
 *   3. Adapt tool count, compaction thresholds, and escalation hints to the
 *      model's actual capability tier.
 */

export type ModelTier = "small" | "standard" | "frontier";

export interface TierPolicy {
  tier: ModelTier;
  /** Maximum tools exposed at once so small models don't drown in schemas. */
  maxTools: number;
  /** Prefer deterministic server pre-fetched facts over multi-hop tool loops. */
  deterministicFactsFirst: boolean;
  /** Keep screen suggestions to a small closed-set numbered menu. */
  useClosedScreenMenu: boolean;
  /** Max candidate screens shown in prompt for this tier. */
  maxScreenCandidates: number;
  /** Fraction of context window at which sliding compaction triggers. */
  compactAtRatio: number;
  /** Verbatim tail tokens preserved during compaction. */
  keepRecentTokens: number;
  /** Append anti-amnesia reminder after compaction. */
  smallModelGuardrail: boolean;
  /** UI hint: offer a 1-click "Try Frontier" button on answers from this tier. */
  offerEscalation: boolean;
}

export interface ScreenDefinition {
  /** Stable id used by models when suggesting this screen (e.g. "approvals"). */
  id: string;
  /** Human-readable title shown on the suggestion card (e.g. "Approvals"). */
  label: string;
  /** Route or deep link template (e.g. "/approvals" or "/projects/:id/workbench"). */
  href: string;
  /** One clear sentence explaining when a person should go here. */
  whenToUse: string;
  /** Optional workspace right-pane tab kind if this can open beside chat. */
  tabKind?: "browser" | "terminal" | "diff" | "files" | "page" | "side-chat";
  /** Keywords & phrases used for deterministic candidate ranking. */
  keywords?: readonly string[];
}

export interface ScreenSnapshot {
  /** Current pathname (e.g. "/projects/loki"). */
  route: string;
  /** Human title of the screen currently open. */
  title?: string;
  /** Active entity/project name or id, if any. */
  entity?: string;
  /** Brief visible alerts, error banner, or summary facts on screen. */
  summary?: string;
}

export interface ScreenSuggestion {
  id: string;
  label: string;
  href: string;
  reason: string;
  tabKind?: ScreenDefinition["tabKind"];
}

const FRONTIER_PATTERNS = [
  /claude[-_ ]?(opus|sonnet)[-_ ]?(4|5|6)/i,
  /gpt[-_ ]?(5|6|o3|o4)/i,
  /codex/i,
  /gemini[-_ ]?(2\.5|3)[-_ ]?pro/i,
  /grok[-_ ]?(3|4)(?!.*mini)/i,
  /deepseek[-_ ]?r1\b/i,
];

const SMALL_PATTERNS = [
  /:free$/i,
  /\b([1-9]|1[0-4]|20|24|26|27|30|32)b\b/i,
  /\b(mini|nano|micro|lite|flash-lite|haiku|small|instant|fast)\b/i,
  /^ollama\//i,
];

/**
 * Infer a pragmatic capability tier from a model id.
 * Callers can always override explicitly when they know better.
 */
export function inferModelTier(modelId: string | null | undefined): ModelTier {
  if (!modelId) return "small";
  const id = modelId.trim();
  if (!id) return "small";
  for (const re of FRONTIER_PATTERNS) {
    if (re.test(id)) return "frontier";
  }
  for (const re of SMALL_PATTERNS) {
    if (re.test(id)) return "small";
  }
  return "standard";
}

/** Concrete runtime knobs for each tier. */
export function tierPolicy(tier: ModelTier): TierPolicy {
  if (tier === "small") {
    return {
      tier: "small",
      maxTools: 5,
      deterministicFactsFirst: true,
      useClosedScreenMenu: true,
      maxScreenCandidates: 6,
      compactAtRatio: 0.65,
      keepRecentTokens: 2_400,
      smallModelGuardrail: true,
      offerEscalation: true,
    };
  }
  if (tier === "standard") {
    return {
      tier: "standard",
      maxTools: 12,
      deterministicFactsFirst: false,
      useClosedScreenMenu: true,
      maxScreenCandidates: 10,
      compactAtRatio: 0.75,
      keepRecentTokens: 6_000,
      smallModelGuardrail: false,
      offerEscalation: true,
    };
  }
  return {
    tier: "frontier",
    maxTools: 32,
    deterministicFactsFirst: false,
    useClosedScreenMenu: false,
    maxScreenCandidates: 16,
    compactAtRatio: 0.82,
    keepRecentTokens: 14_000,
    smallModelGuardrail: false,
    offerEscalation: false,
  };
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

/**
 * Deterministically rank candidate screens for a user message so weak models
 * only choose from relevant screens (and deterministic fallbacks can suggest
 * the right screen even if the LLM fails to emit a tag).
 */
export function matchScreensForQuery(
  registry: readonly ScreenDefinition[],
  query: string,
  currentRoute?: string,
  limit = 6,
): ScreenDefinition[] {
  const words = new Set(tokenize(query));
  const scored = registry
    .filter((s) => !currentRoute || s.href !== currentRoute)
    .map((screen) => {
      let score = 0;
      const haystack = [screen.id, screen.label, screen.whenToUse, ...(screen.keywords ?? [])]
        .join(" ")
        .toLowerCase();
      for (const w of words) {
        if (screen.id.toLowerCase() === w) score += 6;
        else if (screen.label.toLowerCase().includes(w)) score += 4;
        else if (screen.keywords?.some((k) => k.toLowerCase().includes(w))) score += 3;
        else if (haystack.includes(w)) score += 1;
      }
      return { screen, score };
    });

  scored.sort((a, b) => b.score - a.score);
  const positive = scored.filter((x) => x.score > 0).slice(0, limit);
  if (positive.length > 0) return positive.map((x) => x.screen);
  return registry.filter((s) => !currentRoute || s.href !== currentRoute).slice(0, limit);
}

/**
 * Format current screen snapshot + candidate navigation menu for any model.
 * Uses a flat one-line `SCREEN: <id> | <reason>` convention that even 8B
 * models emit reliably without broken JSON.
 */
export function formatScreenNavigatorPrompt(input: {
  registry: readonly ScreenDefinition[];
  snapshot?: ScreenSnapshot | null;
  query?: string;
  tier?: ModelTier;
}): string {
  const policy = tierPolicy(input.tier ?? "standard");
  const candidates = input.query
    ? matchScreensForQuery(
        input.registry,
        input.query,
        input.snapshot?.route,
        policy.maxScreenCandidates,
      )
    : input.registry.slice(0, policy.maxScreenCandidates);

  const lines: string[] = [];
  if (input.snapshot) {
    lines.push("## Current Screen");
    lines.push(`Route: ${input.snapshot.route}`);
    if (input.snapshot.title) lines.push(`Title: ${input.snapshot.title}`);
    if (input.snapshot.entity) lines.push(`Active item: ${input.snapshot.entity}`);
    if (input.snapshot.summary) lines.push(`On screen: ${input.snapshot.summary}`);
  }

  if (candidates.length > 0) {
    lines.push(
      "",
      "## App Screens You May Suggest",
      "Only when another screen genuinely helps the user act on their question, emit one line at the end of your reply:",
      "SCREEN: <screen_id> | <short reason why>",
      "Legal screen_ids:",
    );
    for (const s of candidates) {
      lines.push(`- ${s.id} (${s.label}, ${s.href}): ${s.whenToUse}`);
    }
  }

  return lines.join("\n");
}

// Tolerates bullets, markdown bolding (before or after colon), or backticks around SCREEN: lines emitted by small models.
const SCREEN_LINE_RE =
  /^\s*(?:[-*•]\s*)?(?:\*{1,2})?SCREEN(?:\*{1,2})?\s*[:=]\s*(?:\*{1,2})?\s*`?([a-z0-9_-]+)`?(?:\s*[|—–-]\s*(.+))?$/i;

export interface ParsedScreenReply {
  /** Clean reply prose with raw SCREEN: protocol lines stripped. */
  cleanText: string;
  /** Validated suggestions that exist in `registry` (deduplicated). */
  suggestions: ScreenSuggestion[];
}

/**
 * Extract validated ScreenSuggestions from a model reply and strip raw
 * `SCREEN:` directives from the visible prose.
 */
export function parseScreenSuggestions(
  replyText: string,
  registry: readonly ScreenDefinition[],
): ParsedScreenReply {
  const byId = new Map(registry.map((s) => [s.id.toLowerCase(), s]));
  const seen = new Set<string>();
  const suggestions: ScreenSuggestion[] = [];
  const keptLines: string[] = [];

  for (const line of replyText.split(/\r?\n/)) {
    const match = SCREEN_LINE_RE.exec(line);
    if (!match) {
      keptLines.push(line);
      continue;
    }
    const rawId = match[1]?.toLowerCase() ?? "";
    const def = byId.get(rawId);
    if (!def || seen.has(def.id)) continue;
    seen.add(def.id);
    const reason = (match[2] ?? "").replace(/^\*{1,2}|\*{1,2}$/g, "").trim() || def.whenToUse;
    suggestions.push({
      id: def.id,
      label: def.label,
      href: def.href,
      reason,
      ...(def.tabKind ? { tabKind: def.tabKind } : {}),
    });
  }

  return {
    cleanText: keptLines
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    suggestions,
  };
}
