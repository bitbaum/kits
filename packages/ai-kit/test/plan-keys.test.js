/**
 * A paid plan's model use on a key the VENDOR caps, and the wire rules a
 * vendor's own API needs. Each test pins one rule learned on Loki's first real
 * Anthropic key and its plans (2026-12-07).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  claudeCodeGatewayEnv,
  createPlanKey,
  OPENROUTER_ANTHROPIC_BASE,
  planChain,
  planFunding,
  planKeyPrefix,
  planKeyRemaining,
  PLAN_KEY_ENV,
  retirePlanKeys,
} from "@bitbaum/ai-kit/plan-keys";
import { refusesSampling, wireModelId } from "@bitbaum/ai-kit/wire";
import { complete, completeStream } from "@bitbaum/ai-kit";
import { byokChain } from "@bitbaum/ai-kit/byok";

function openRouter(reply) {
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    const s = {
      url: String(url),
      method: init.method ?? "GET",
      auth: new Headers(init.headers).get("authorization"),
      body: init.body ? JSON.parse(String(init.body)) : null,
    };
    sent.push(s);
    const r = reply(s);
    return new Response(JSON.stringify(r.json), { status: r.status });
  };
  return { fetchImpl, sent };
}

const USER = "11111111-1111-4111-8111-111111111111";
const END = new Date("2027-01-06T00:00:00Z");
const cfg = (fetchImpl) => ({ managementKey: "sk-or-mgmt", app: "loki", fetchImpl });

test("no management key: nothing created and no call", async () => {
  const { fetchImpl, sent } = openRouter(() => ({ status: 200, json: {} }));
  const r = await createPlanKey(
    { managementKey: undefined, app: "loki", fetchImpl },
    { userId: USER, grantId: "g", limitUsd: 15, expiresAt: END },
  );
  assert.equal(r.ok, false);
  assert.equal(r.reason, "not-configured");
  assert.equal(sent.length, 0);
});

test("no allowance: no key and no call", async () => {
  const { fetchImpl, sent } = openRouter(() => ({ status: 200, json: {} }));
  const r = await createPlanKey(cfg(fetchImpl), {
    userId: USER,
    grantId: "g",
    limitUsd: 0,
    expiresAt: END,
  });
  assert.equal(r.reason, "no-allowance");
  assert.equal(sent.length, 0);
});

test("a pass's key: its limit, NO calendar reset, its end date, own-key use counted", async () => {
  const { fetchImpl, sent } = openRouter(() => ({
    status: 201,
    json: { key: "sk-or-v1-reader", data: { hash: "h1", limit: 15 } },
  }));
  const r = await createPlanKey(cfg(fetchImpl), {
    userId: USER,
    grantId: "g1",
    limitUsd: 15,
    expiresAt: END,
  });
  assert.ok(r.ok);
  assert.equal(sent[0].url, "https://openrouter.ai/api/v1/keys");
  assert.equal(sent[0].auth, "Bearer sk-or-mgmt");
  assert.deepEqual(sent[0].body, {
    name: `${planKeyPrefix("loki", USER)}g1`,
    limit: 15,
    limit_reset: null,
    include_byok_in_limit: true,
    expires_at: END.toISOString(),
  });
});

test("retire: only this app's live keys of this reader, never the one kept", async () => {
  const { fetchImpl, sent } = openRouter((s) =>
    s.method === "GET"
      ? {
          status: 200,
          json: {
            data: [
              { name: `${planKeyPrefix("loki", USER)}old`, hash: "old" },
              { name: `${planKeyPrefix("loki", USER)}new`, hash: "new" },
              { name: `${planKeyPrefix("loki", USER)}off`, hash: "off", disabled: true },
              { name: `${planKeyPrefix("heidi", USER)}x`, hash: "heidi-key" },
            ],
          },
        }
      : { status: 200, json: { data: {} } },
  );
  assert.deepEqual(await retirePlanKeys(cfg(fetchImpl), USER, "new"), { retired: 1 });
  const patched = sent.filter((s) => s.method === "PATCH");
  assert.deepEqual(
    patched.map((s) => s.url),
    ["https://openrouter.ai/api/v1/keys/old"],
    "another app's key is never touched",
  );
});

test("what is left is read from OpenRouter on the reader's own key", async () => {
  const { fetchImpl, sent } = openRouter(() => ({
    status: 200,
    json: { data: { limit: 15, limit_remaining: 11.2, expires_at: END.toISOString() } },
  }));
  assert.deepEqual(await planKeyRemaining("sk-or-v1-reader", fetchImpl), {
    limitUsd: 15,
    remainingUsd: 11.2,
    expiresAt: END.toISOString(),
  });
  assert.equal(sent[0].auth, "Bearer sk-or-v1-reader");
});

test("funding: the prepaid balance against every live plan key, all apps", async () => {
  const { fetchImpl } = openRouter((s) =>
    s.url.endsWith("/credits")
      ? { status: 200, json: { data: { total_credits: 10, total_usage: 0.2 } } }
      : {
          status: 200,
          json: {
            data: [
              { name: `${planKeyPrefix("loki", USER)}a`, limit_remaining: 15 },
              { name: `${planKeyPrefix("heidi", USER)}b`, limit_remaining: 4 },
              { name: `${planKeyPrefix("loki", USER)}c`, limit_remaining: 5, disabled: true },
              { name: "shared app key", limit_remaining: 2 },
            ],
          },
        },
  );
  assert.deepEqual(await planFunding(cfg(fetchImpl)), {
    balanceUsd: 9.8,
    promisedUsd: 19,
    shortUsd: 9.2,
  });
});

test("planChain: the plan's models on the reader's key only, never the deployment's", () => {
  const built = planChain("sk-or-v1-reader", ["anthropic/claude-sonnet-x", "openai/gpt-y"]);
  assert.equal(built.chain.length, 2);
  for (const link of built.chain) {
    assert.equal(link.provider.keyEnv, PLAN_KEY_ENV);
    assert.equal(link.provider.byok, true);
  }
  assert.deepEqual(built.env, { [PLAN_KEY_ENV]: "sk-or-v1-reader" });
});

test("claudeCodeGatewayEnv: an OpenRouter key through the gateway, direct login emptied", () => {
  assert.deepEqual(claudeCodeGatewayEnv("sk-or-v1-reader"), {
    ANTHROPIC_BASE_URL: OPENROUTER_ANTHROPIC_BASE,
    ANTHROPIC_AUTH_TOKEN: "sk-or-v1-reader",
    ANTHROPIC_API_KEY: "",
  });
  assert.equal(OPENROUTER_ANTHROPIC_BASE.endsWith("/v1"), false, "Claude Code appends /v1");
  assert.deepEqual(claudeCodeGatewayEnv("sk-ant-x"), { ANTHROPIC_API_KEY: "sk-ant-x" });
  assert.deepEqual(claudeCodeGatewayEnv(""), {});
});

test("wire: Anthropic's own spelling; other vendors untouched", () => {
  assert.equal(wireModelId("anthropic", "claude-sonnet-5.5"), "claude-sonnet-5-5");
  assert.equal(wireModelId("anthropic", "claude-opus-4-5-20251101"), "claude-opus-4-5-20251101");
  assert.equal(wireModelId("xai", "grok-4.7"), "grok-4.7");
  assert.equal(
    wireModelId("openrouter", "anthropic/claude-sonnet-5.5"),
    "anthropic/claude-sonnet-5.5",
  );
  assert.equal(refusesSampling(400, "`temperature` is deprecated for this model."), true);
  assert.equal(refusesSampling(400, "bad request"), false);
  assert.equal(refusesSampling(429, "temperature"), false);
});

test("byokChain sends an Anthropic id in Anthropic's spelling", () => {
  const built = byokChain({
    vendor: "anthropic",
    apiKey: "sk-ant-test-key-1234",
    model: "claude-sonnet-5.5",
  });
  assert.equal(built.chain[0].model, "claude-sonnet-5-5");
});

function samplingPicky() {
  const bodies = [];
  const fetchImpl = async (_url, init) => {
    const body = JSON.parse(String(init.body));
    bodies.push(body);
    if ("temperature" in body) {
      return new Response(
        JSON.stringify({ error: { message: "`temperature` is deprecated for this model." } }),
        { status: 400 },
      );
    }
    if (body.stream) {
      const sse =
        'data: {"choices":[{"delta":{"content":"hi"}}]}\n\n' +
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
      return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
    }
    return new Response(
      JSON.stringify({ choices: [{ message: { role: "assistant", content: "hi" } }] }),
      { status: 200 },
    );
  };
  return { fetchImpl, bodies };
}

const ownChain = () =>
  byokChain({ vendor: "anthropic", apiKey: "sk-ant-test-key-1234", model: "claude-sonnet-5.5" });

test("complete(): a refused temperature is dropped and the same link asked again", async () => {
  const { fetchImpl, bodies } = samplingPicky();
  const built = ownChain();
  const r = await complete({
    chain: built.chain,
    env: built.env,
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.3,
    fetchImpl,
  });
  assert.equal(bodies.length, 2);
  assert.equal("temperature" in bodies[1], false);
  assert.match(JSON.stringify(r), /hi/);
});

test("completeStream(): the same, on the streaming path", async () => {
  const { fetchImpl, bodies } = samplingPicky();
  const built = ownChain();
  let text = "";
  for await (const d of completeStream({
    chain: built.chain,
    env: built.env,
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.3,
    fetchImpl,
  })) {
    if (d.type === "text" || typeof d.text === "string") text += d.text ?? "";
  }
  assert.equal(bodies.length, 2);
  assert.equal("temperature" in bodies[1], false);
  assert.match(text, /hi/);
});
