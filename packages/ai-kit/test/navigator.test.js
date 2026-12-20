import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatScreenNavigatorPrompt,
  inferModelTier,
  matchScreensForQuery,
  parseScreenSuggestions,
  tierPolicy,
} from "../dist/navigator/index.js";

const SCREENS = [
  {
    id: "terminal",
    label: "Terminal & Browser",
    href: "/terminal",
    whenToUse: "Watch live agents, terminals, and the browser pane",
    tabKind: "terminal",
    keywords: ["browser", "agent", "pty", "console"],
  },
  {
    id: "approvals",
    label: "Approvals",
    href: "/approvals",
    whenToUse: "Review and approve waiting actions or deployments",
    keywords: ["approve", "deploy", "waiting", "permission"],
  },
  {
    id: "machines",
    label: "Machines & Compute",
    href: "/compute",
    whenToUse: "Check laptop runner health and cloud servers",
    keywords: ["laptop", "server", "offline", "runner"],
  },
];

describe("ai-kit/navigator", () => {
  it("infers small vs frontier tiers and adapts policies", () => {
    assert.equal(inferModelTier("google/gemma-4-26b-a4b-it:free"), "small");
    assert.equal(inferModelTier("ollama/qwen2.5:14b"), "small");
    assert.equal(inferModelTier("claude-opus-5.5"), "frontier");
    assert.equal(inferModelTier("gpt-6.2-codex"), "frontier");
    assert.equal(tierPolicy("small").useClosedScreenMenu, true);
    assert.equal(tierPolicy("small").offerEscalation, true);
    assert.equal(tierPolicy("frontier").offerEscalation, false);
  });

  it("ranks screens deterministically and omits current route", () => {
    const ranked = matchScreensForQuery(SCREENS, "my laptop runner looks offline", "/terminal", 2);
    assert.equal(ranked[0].id, "machines");
    assert.ok(!ranked.some((s) => s.href === "/terminal"));
  });

  it("parses tolerant SCREEN: lines from weak models and rejects unknown ids", () => {
    const prompt = formatScreenNavigatorPrompt({
      registry: SCREENS,
      snapshot: { route: "/loki", title: "Loki Chat" },
      query: "approve my deployment",
      tier: "small",
    });
    assert.match(prompt, /SCREEN: <screen_id> \| <short reason why>/);
    assert.match(prompt, /approvals/);

    const reply = [
      "You have a deployment waiting for approval.",
      "- **SCREEN:** `approvals` | Review the waiting release",
      "SCREEN: hallucinated_route | Does not exist",
    ].join("\n");

    const parsed = parseScreenSuggestions(reply, SCREENS);
    assert.equal(parsed.cleanText, "You have a deployment waiting for approval.");
    assert.equal(parsed.suggestions.length, 1);
    assert.equal(parsed.suggestions[0].id, "approvals");
    assert.equal(parsed.suggestions[0].href, "/approvals");
    assert.equal(parsed.suggestions[0].reason, "Review the waiting release");
  });
});
