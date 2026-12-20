import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  assembleCompactedContext,
  buildCompactionPrompt,
  estimateTokens,
  formatScratchpad,
  maskStaleToolOutputs,
  planContextBudget,
} from "../dist/context/index.js";

describe("ai-kit/context", () => {
  it("masks only stale bulky tool outputs while keeping recent ones verbatim", () => {
    const big = "line\n".repeat(200);
    const msgs = [
      { role: "user", content: "Check the logs" },
      { role: "tool", toolName: "read_log", toolStatus: "ok", content: big },
      { role: "tool", toolName: "grep", toolStatus: "ok", content: "short result" },
      { role: "tool", toolName: "test_run", toolStatus: "passed", content: big },
      { role: "assistant", content: "All green" },
    ];
    const res = maskStaleToolOutputs(msgs, { keepRecentToolResults: 1, minCharsToMask: 200 });
    assert.equal(res.maskedCount, 1);
    assert.ok(res.savedTokensEstimate > 100);
    assert.match(res.messages[1].content, /^\[Masked tool:read_log \(ok\)/);
    assert.equal(res.messages[2].content, "short result");
    assert.equal(res.messages[3].content, big);
  });

  it("plans context budget and computes a clean compaction split index", () => {
    const messages = Array.from({ length: 12 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      content: `Turn ${i}: ` + "x".repeat(900),
    }));
    const plan = planContextBudget({
      windowTokens: 4096,
      reserveOutputTokens: 1024,
      staticPrefix: "You are Loki.",
      messages,
      keepRecentTokens: 800,
    });
    assert.equal(plan.shouldMask, true);
    assert.equal(plan.shouldCompact, true);
    assert.ok(plan.compactBeforeIndex > 0 && plan.compactBeforeIndex < messages.length);
  });

  it("assembles KV-cache-safe messages with static prefix at index 0 and anti-amnesia guardrail", () => {
    const scratchpad = {
      activeGoal: "Build native desktop browser tabs",
      constraints: ["Never weaken CSP on public sites"],
      openSteps: ["Add per-domain permissions"],
      touchedEntities: ["desktop/src/main/tab-views.ts"],
    };
    const prompt = buildCompactionPrompt([{ role: "user", content: "Start" }], null, scratchpad);
    assert.match(prompt, /Do NOT write a closing remark/);
    assert.match(formatScratchpad(scratchpad), /Never weaken CSP/);

    const assembled = assembleCompactedContext({
      staticPrefix: "STATIC_RULES_V1",
      sessionContext: "Current route: /terminal",
      compactedSummary: "Decisions: use WebContentsView.",
      scratchpad,
      recentMessages: [{ role: "user", content: "Continue" }],
      smallModelGuardrail: true,
    });
    assert.equal(assembled[0].content, "STATIC_RULES_V1");
    assert.match(assembled[1].content, /Earlier Conversation Summary/);
    assert.match(assembled[1].content, /Pinned State/);
    assert.match(assembled[1].content, /do not assume open steps are complete/);
    assert.equal(assembled[2].content, "Continue");
    assert.ok(estimateTokens("hello world") > 0);
  });
});
