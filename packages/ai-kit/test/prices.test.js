/**
 * What a paid call cost (src/prices.ts), and the summary's money (usage-log).
 * The owner's ask, 2026-11-15: see how much each provider has been used for.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PRICE_LIST,
  priceOf,
  costOf,
  priceOfModel,
  costOfUsage,
  summariseUsage,
} from "@bitbaum/ai-kit";

test("every price names the vendor page it was read from, and when", () => {
  for (const p of PRICE_LIST) {
    assert.match(p.source, /^https:\/\//, `${p.provider}/${p.model}`);
    assert.match(p.read, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(p.input >= 0 && p.output >= 0);
  }
});

test("a price is found by the bare id and by a vendor-prefixed id", () => {
  assert.equal(priceOf("openai", "text-embedding-3-small")?.input, 0.02);
  assert.equal(priceOf("xai", "x-ai/grok-4.7")?.output, 6);
  assert.equal(priceOf("groq", "openai/gpt-oss-120b"), null, "a free vendor has no price here");
});

test("cost is tokens times the published price; an unknown model is null, not zero", () => {
  assert.equal(costOf("openai", "text-embedding-3-small", 1_000_000), 0.02);
  assert.equal(costOf("xai", "grok-4.7", 1000, 1000), (1000 * 2 + 1000 * 6) / 1_000_000);
  assert.equal(costOf("openai", "gpt-9-imaginary", 100, 100), null);
});

// Loki priced an agent's transcript from a table of its own until 2026-12-31:
// "claude-sonnet-5" anywhere in the id was $3 and $15, and a cache read a tenth
// of the input for every model. The page said $2 and $10, and a twentieth.
test("a model is priced by its id alone, however a tool wrote it", () => {
  for (const id of [
    "claude-opus-5-6",
    "claude-opus-5-6-20261201",
    "anthropic/claude-opus-5.6",
    "claude-opus-5-6[1m]",
    "Claude-Opus-5-6",
  ])
    assert.equal(priceOfModel(id), priceOf("anthropic", "claude-opus-5-6"), id);
  assert.equal(priceOfModel("claude-haiku-4-5-20251001")?.input, 1);
  assert.equal(priceOfModel("openai/gpt-6.3-astra")?.input, 8);
  assert.equal(priceOfModel("gpt-6.3-astra-2026-12-01")?.output, 40);
  for (const p of PRICE_LIST) assert.equal(priceOfModel(p.model), p, `${p.model} finds itself`);
});

test("a longer id, a variant and a retired model are not priced by a neighbour", () => {
  assert.equal(priceOfModel("claude-opus-5")?.input, 5, "Opus 5 is not Opus 5.6");
  assert.equal(priceOfModel("claude-sonnet-5")?.input, 2);
  for (const id of [
    "claude-opus-5-7",
    "claude-opus-5-6-fast",
    "x-ai/grok-4.7:free",
    "claude-opus-4-1-20250805",
    "",
  ])
    assert.equal(priceOfModel(id), null, id);
});

test("Claude's cache prices are the page's table, and agree with the shares it states", () => {
  const claude = PRICE_LIST.filter((p) => p.provider === "anthropic");
  assert.ok(claude.length >= 13);
  for (const p of claude) {
    assert.equal(
      p.cacheWrite,
      Math.round(p.input * 1.25 * 1e6) / 1e6,
      `${p.model}: 5-minute write`,
    );
    assert.equal(p.cacheWrite1h, p.input * 2, `${p.model}: 1-hour write`);
  }
  const share = (model) => {
    const p = priceOfModel(model);
    return Math.round((p.cacheRead / p.input) * 1000) / 1000;
  };
  assert.equal(share("claude-fable-5-2"), 0.025);
  for (const m of ["claude-opus-5-6", "claude-opus-5-5", "claude-sonnet-5-6", "claude-sonnet-5-5"])
    assert.equal(share(m), 0.05, m);
  for (const m of ["claude-opus-5", "claude-sonnet-5", "claude-sonnet-4-6", "claude-haiku-5-5"])
    assert.equal(share(m), 0.1, m);
});

test("tokens of every kind are priced, and a kind without a price makes the whole sum unknown", () => {
  // 1,000 in at $4, 500 out at $20, 200,000 read at $0.20, 4,000 written at $5.
  const used = { input: 1000, output: 500, cacheRead: 200_000, cacheWrite: 4000 };
  assert.equal(costOfUsage("claude-opus-5-6-20261201", used), 0.074);
  assert.equal(costOfUsage("claude-opus-5-6", { cacheWrite1h: 1_000_000 }), 8);
  assert.equal(costOfUsage("gpt-6.3-astra", { input: 1000, output: 1000 }), 0.048);
  assert.equal(
    costOfUsage("gpt-6.3-astra", { input: 1000, cacheRead: 5 }),
    null,
    "no cache price read",
  );
  assert.equal(costOfUsage("future-model", { input: 1 }), null);
  assert.equal(
    costOfUsage("claude-opus-5-6", {}),
    0,
    "a priced model that used nothing cost nothing",
  );
});

test("the summary adds up paid calls, counts what it could not price, and ignores free and own-key calls", () => {
  const base = { t: 1, app: "ORANGECAT", outcome: "served", byok: false };
  const s = summariseUsage([
    {
      ...base,
      provider: "openai",
      model: "text-embedding-3-small",
      paid: true,
      inputTokens: 500_000,
    },
    { ...base, provider: "openai", model: "text-embedding-3-small", paid: true },
    { ...base, provider: "openai", model: "mystery", paid: true, inputTokens: 10 },
    { ...base, provider: "groq", model: "openai/gpt-oss-20b", paid: false, inputTokens: 9999 },
    { ...base, provider: "xai", model: "grok-4.7", paid: false, byok: true, inputTokens: 9999 },
    {
      ...base,
      provider: "openai",
      model: "text-embedding-3-small",
      paid: true,
      outcome: "failed",
      inputTokens: 1e6,
    },
  ]);
  const openai = s.providers.find((p) => p.provider === "openai");
  assert.equal(openai.costUSD, 0.01);
  assert.equal(openai.unpriced, 2, "no tokens, and no price: both said, neither counted as zero");
  assert.equal(s.providers.find((p) => p.provider === "groq").costUSD, 0);
  assert.equal(s.total.costUSD, 0.01);
  assert.equal(s.apps[0].costUSD, 0.01);
});
