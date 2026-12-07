/**
 * The offline eval runner (src/eval, src/cli.ts): key handling, the hard
 * budget, the Anthropic call, the free arm, the shim, the clock, tool replay
 * and the blind A/B layout written into the apps' existing task folders.
 * No network and no real key: every fetch is a mock.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  ANTHROPIC_URL,
  AnthropicCallError,
  BudgetExceededError,
  EVAL_CAP_USD,
  EvalBudget,
  EvalKeyError,
  EvalUsageError,
  anthropicCall,
  createReplay,
  defineEvalTarget,
  directMessages,
  evalFreeLinks,
  freeArmEnv,
  isGrokLink,
  loadEvalKey,
  loadTasks,
  normaliseOutput,
  parseTasks,
  pessimisticCost,
  redact,
  runEval,
  taskAllows,
  taskFolder,
  taskMaxTokens,
  taskNow,
  toAnthropicBody,
  withClock,
} from "@bitbaum/ai-kit/eval";
import { freeChain } from "@bitbaum/ai-kit";
import { main } from "../dist/cli.js";

const FIXTURES = fileURLToPath(new URL("./fixtures/eval/", import.meta.url));
const FAKE_KEY = "sk-ant-api03-FAKEFAKEFAKE-not-a-real-key-0123456789";
const tmp = () => mkdtempSync(join(tmpdir(), "ai-kit-eval-"));
const noSleep = async () => {};

/** A copy of a fixture task set in a temp dir, so the run can write into it. */
function copySet(name) {
  const dir = join(tmp(), name);
  cpSync(join(FIXTURES, name), dir, { recursive: true });
  return dir;
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function claudeReply(text, usage = { input_tokens: 100, output_tokens: 50 }, stop = "end_turn") {
  return json(200, {
    type: "message",
    role: "assistant",
    content: [
      { type: "thinking", thinking: "", signature: "x" },
      { type: "text", text },
    ],
    stop_reason: stop,
    usage,
  });
}

/** Answers Anthropic with `anthropic(n, body)` and any OpenAI-shaped chat request with "stub answer". */
function mockFetch({ anthropic = () => claudeReply("deep answer"), other } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), init, body });
    if (String(url) === ANTHROPIC_URL) return anthropic(calls.length, body);
    if (other) return other(String(url), body);
    return json(200, {
      choices: [{ message: { role: "assistant", content: "stub answer" } }],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    });
  };
  fn.calls = calls;
  return fn;
}

const STUB = {
  id: "stubvendor",
  baseUrl: "https://stub.example/v1",
  keyEnv: "STUB_KEY",
  models: ["stub-model"],
  dailyTokens: 1000,
};
const stubLinks = [{ provider: STUB, model: "stub-model" }];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const readLines = (p) =>
  readFileSync(p, "utf8")
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));

// ── keys ────────────────────────────────────────────────────────────────────

test("the key comes from the environment first", () => {
  assert.equal(
    loadEvalKey({ app: "x", env: { AI_EVAL_ANTHROPIC_KEY: FAKE_KEY }, keyFile: "/nonexistent" }),
    FAKE_KEY,
  );
});

test("the key file is read for that one variable only, and must be chmod 600", () => {
  const dir = tmp();
  const file = join(dir, "app.env");
  writeFileSync(
    file,
    `# comment\nOTHER=$(touch ${dir}/pwned)\nexport AI_EVAL_ANTHROPIC_KEY="${FAKE_KEY}"\n`,
  );
  chmodSync(file, 0o600);
  assert.equal(loadEvalKey({ app: "app", env: {}, keyFile: file }), FAKE_KEY);
  assert.ok(!existsSync(join(dir, "pwned")), "nothing in the file is evaluated");
  chmodSync(file, 0o640);
  assert.throws(
    () => loadEvalKey({ app: "app", env: {}, keyFile: file }),
    (e) =>
      e instanceof EvalKeyError &&
      /group or others/.test(e.message) &&
      !e.message.includes(FAKE_KEY),
  );
  assert.throws(
    () => loadEvalKey({ app: "app", env: {}, keyFile: join(dir, "missing.env") }),
    EvalKeyError,
  );
  const empty = join(dir, "empty.env");
  writeFileSync(empty, "OTHER=1\n");
  chmodSync(empty, 0o600);
  assert.throws(
    () => loadEvalKey({ app: "app", env: {}, keyFile: empty }),
    /no AI_EVAL_ANTHROPIC_KEY= line/,
  );
});

test("redact removes sk-ant- keys and any loaded key", () => {
  loadEvalKey({ app: "x", env: { AI_EVAL_ANTHROPIC_KEY: "plain-secret-value-123" } });
  assert.equal(redact(`a ${FAKE_KEY} b plain-secret-value-123`), "a [redacted] b [redacted]");
});

// ── cost and budget ─────────────────────────────────────────────────────────

test("the pessimistic estimate is input high (chars/2.5) plus all of max_tokens at the output price", () => {
  // 250 chars → 100 tokens × $2 + 1000 × $10, per million.
  assert.equal(pessimisticCost("claude-sonnet-5-5", 250, 1000), 0.0102);
  assert.equal(pessimisticCost("claude-opus-5-5", 250, 1000), 0.0204);
  assert.throws(() => pessimisticCost("claude-unknown", 1, 1), /no price/);
});

test("the cap is $22 and may only be lowered", () => {
  assert.equal(EVAL_CAP_USD, 22);
  assert.throws(() => new EvalBudget(tmp(), "a", 23));
  assert.equal(new EvalBudget(tmp(), "a", 5).capUsd, 5);
  const dir = tmp();
  writeFileSync(join(dir, "spend.json"), JSON.stringify({ app: "a", cap_usd: 50, spent_usd: 0 }));
  assert.throws(() => new EvalBudget(dir, "a"), /at most 22/);
});

test("a call whose worst case passes the cap is refused before any request", async () => {
  const out = tmp();
  const budget = new EvalBudget(out, "app", 0.01);
  const fetchImpl = mockFetch();
  await assert.rejects(
    anthropicCall({
      key: FAKE_KEY,
      model: "claude-sonnet-5-5",
      messages: [{ role: "user", content: "hi" }],
      budget,
      fetchImpl,
    }),
    BudgetExceededError,
  );
  assert.equal(fetchImpl.calls.length, 0);
  const spend = readJson(join(out, "spend.json"));
  assert.equal(spend.spent_usd, 0);
  assert.equal(spend.reservations.length, 0);
  assert.equal(spend.refusals.length, 1);
});

test("two runners at the edge of the cap: only one reservation fits", async () => {
  const out = tmp();
  const a = new EvalBudget(out, "app", 1);
  const b = new EvalBudget(out, "app", 1);
  const results = await Promise.allSettled([
    a.reserve(0.6, "m"),
    b.reserve(0.6, "m"),
    a.reserve(0.6, "m"),
    b.reserve(0.6, "m"),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.ok(
    results
      .filter((r) => r.status === "rejected")
      .every((r) => r.reason instanceof BudgetExceededError),
  );
  assert.equal(a.read().reservations.length, 1);
  assert.equal(a.read().reserved_usd, 0.6);
  assert.ok(!existsSync(join(out, "spend.json.lock")));
});

test("a settled call replaces its reservation with the cost from usage (cache tokens at input price)", async () => {
  const budget = new EvalBudget(tmp(), "app");
  const fetchImpl = mockFetch({
    anthropic: () =>
      claudeReply("ok", {
        input_tokens: 1000,
        cache_read_input_tokens: 500,
        cache_creation_input_tokens: 500,
        output_tokens: 1000,
      }),
  });
  const r = await anthropicCall({
    key: FAKE_KEY,
    model: "claude-sonnet-5-5",
    messages: [{ role: "user", content: "hi" }],
    budget,
    fetchImpl,
  });
  assert.equal(r.inputTokens, 2000);
  assert.equal(r.costUsd, (2000 * 2 + 1000 * 10) / 1e6);
  const spend = budget.read();
  assert.equal(spend.spent_usd, 0.014);
  assert.equal(spend.calls, 1);
  assert.equal(spend.reservations.length, 0);
});

test("an HTTP error releases the reservation; a dropped connection keeps the worst case as uncertain", async () => {
  const budget = new EvalBudget(tmp(), "app");
  const bad = mockFetch({
    anthropic: () =>
      json(400, { type: "error", error: { type: "invalid_request_error", message: "bad" } }),
  });
  await assert.rejects(
    anthropicCall({
      key: FAKE_KEY,
      model: "claude-sonnet-5-5",
      messages: [{ role: "user", content: "hi" }],
      budget,
      fetchImpl: bad,
    }),
    (e) =>
      e instanceof AnthropicCallError &&
      e.status === 400 &&
      e.errorType === "invalid_request_error" &&
      !e.message.includes(FAKE_KEY),
  );
  assert.equal(bad.calls.length, 1, "a 400 is not retried");
  assert.equal(budget.read().spent_usd, 0);

  const dropped = async () => {
    throw new Error(`socket hang up ${FAKE_KEY}`);
  };
  await assert.rejects(
    anthropicCall({
      key: FAKE_KEY,
      model: "claude-sonnet-5-5",
      messages: [{ role: "user", content: "hi" }],
      maxTokens: 1000,
      minMaxTokens: 1000,
      budget,
      fetchImpl: dropped,
    }),
    (e) => e instanceof AnthropicCallError && e.uncertain && !e.message.includes(FAKE_KEY),
  );
  const spend = budget.read();
  assert.ok(spend.spent_usd > 0.01);
  assert.equal(spend.uncertain_usd, spend.spent_usd);
  assert.equal(spend.reservations.length, 0);
});

test("429/529/5xx are retried twice, honouring retry-after, each retry reserved again", async () => {
  const waits = [];
  const sleep = async (ms) => void waits.push(ms);
  const budget = new EvalBudget(tmp(), "app");
  const overloaded = () =>
    json(
      529,
      { type: "error", error: { type: "overloaded_error", message: "busy" } },
      { "retry-after": "3" },
    );
  const flaky = mockFetch({ anthropic: (n) => (n < 3 ? overloaded() : claudeReply("fine")) });
  const r = await anthropicCall({
    key: FAKE_KEY,
    model: "claude-opus-5-5",
    messages: [{ role: "user", content: "hi" }],
    budget,
    fetchImpl: flaky,
    sleep,
  });
  assert.equal(r.text, "fine");
  assert.equal(r.retries, 2);
  assert.deepEqual(waits, [3000, 3000]);
  assert.equal(budget.read().entries.filter((e) => e.status === "released").length, 2);

  const always = mockFetch({
    anthropic: () =>
      json(429, { type: "error", error: { type: "rate_limit_error", message: "slow" } }),
  });
  await assert.rejects(
    anthropicCall({
      key: FAKE_KEY,
      model: "claude-opus-5-5",
      messages: [{ role: "user", content: "hi" }],
      budget,
      fetchImpl: always,
      sleep: noSleep,
    }),
    (e) => e.status === 429,
  );
  assert.equal(always.calls.length, 3);
});

test("the request is the native Messages API shape: no sampling parameters, max_tokens floor, effort", async () => {
  const fetchImpl = mockFetch();
  const r = await anthropicCall({
    key: FAKE_KEY,
    model: "claude-sonnet-5-5",
    messages: [
      { role: "system", content: "Be brief." },
      { role: "user", content: "Hello" },
    ],
    maxTokens: 80,
    effort: "low",
    budget: new EvalBudget(tmp(), "app"),
    fetchImpl,
  });
  const [call] = fetchImpl.calls;
  assert.equal(call.url, "https://api.anthropic.com/v1/messages");
  assert.equal(call.init.method, "POST");
  assert.equal(call.init.headers["x-api-key"], FAKE_KEY);
  assert.equal(call.init.headers["anthropic-version"], "2026-10-21");
  assert.equal(call.init.headers["content-type"], "application/json");
  assert.deepEqual(call.body, {
    model: "claude-sonnet-5-5",
    max_tokens: 2048,
    system: "Be brief.",
    messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
    output_config: { effort: "low" },
  });
  for (const k of ["temperature", "top_p", "top_k"]) assert.ok(!(k in call.body));
  assert.equal(r.maxTokensRequested, 80);
  assert.equal(r.maxTokensSent, 2048);
});

test("tools, tool calls and tool results translate to tool_use/tool_result", () => {
  const body = toAnthropicBody(
    "claude-sonnet-5-5",
    [
      { role: "user", content: "search" },
      {
        role: "assistant",
        content: null,
        tool_calls: [
          { id: "c1", type: "function", function: { name: "web_search", arguments: '{"q":"x"}' } },
        ],
      },
      { role: "tool", tool_call_id: "c1", content: "result" },
    ],
    100,
    {
      tools: [
        {
          type: "function",
          function: { name: "web_search", description: "d", parameters: { type: "object" } },
        },
      ],
      responseFormat: { type: "json_object" },
    },
  );
  assert.deepEqual(body.tools, [
    { name: "web_search", description: "d", input_schema: { type: "object" } },
  ]);
  assert.deepEqual(body.messages[1].content, [
    { type: "tool_use", id: "c1", name: "web_search", input: { q: "x" } },
  ]);
  assert.deepEqual(body.messages[2].content, [
    { type: "tool_result", tool_use_id: "c1", content: "result" },
  ]);
  assert.match(body.system, /JSON object only/);
});

test("stop_reason max_tokens is an error-flagged, still billed answer", async () => {
  const budget = new EvalBudget(tmp(), "app");
  const r = await anthropicCall({
    key: FAKE_KEY,
    model: "claude-sonnet-5-5",
    messages: [{ role: "user", content: "hi" }],
    budget,
    fetchImpl: mockFetch({ anthropic: () => claudeReply("partial", undefined, "max_tokens") }),
  });
  assert.match(r.error, /max_tokens/);
  assert.ok(budget.read().spent_usd > 0);
});

// ── free arm ────────────────────────────────────────────────────────────────

test("Grok/xAI is never a free-arm link", () => {
  const xai = {
    id: "xai",
    baseUrl: "https://api.x.ai/v1",
    keyEnv: "XAI_API_KEY",
    models: ["grok-4.7"],
    dailyTokens: 1,
    paid: false,
  };
  const sneaky = { ...STUB, id: "router" };
  const links = evalFreeLinks({}, "AI", [
    { provider: xai, model: "grok-4.7" },
    { provider: sneaky, model: "x-ai/grok-4.7:free" },
    ...stubLinks,
  ]);
  assert.deepEqual(
    links.map((l) => l.provider.id),
    ["stubvendor"],
  );
  const env = {
    GROQ_API_KEY: "g",
    OPENROUTER_API_KEY: "o",
    XAI_API_KEY: "x",
    AI_PAID_DISABLED: "1",
  };
  const chain = evalFreeLinks(env, "AI");
  assert.ok(chain.length > 0);
  assert.ok(chain.every((l) => !isGrokLink(l)));
  assert.ok(freeChain().every((p) => !/x\.ai|grok/i.test(p.baseUrl + p.models.join())));
});

test("the free arm writes usage events under <out>/_private, never the fleet log, and has no eval key", () => {
  const out = tmp();
  const env = freeArmEnv(
    { AI_USAGE_DIR: "/opt/fleet/ai-usage", AI_EVAL_ANTHROPIC_KEY: FAKE_KEY, STUB_KEY: "s" },
    out,
  );
  assert.equal(env.AI_USAGE_DIR, join(out, "_private", "usage"));
  assert.equal(env.AI_PAID_DISABLED, "1");
  assert.ok(!("AI_EVAL_ANTHROPIC_KEY" in env));
});

// ── tasks ───────────────────────────────────────────────────────────────────

test("the loose schema takes every app's real shape and keeps unknown fields", () => {
  const tasks = loadTasks(join(FIXTURES, "shapes.jsonl"));
  assert.equal(tasks.length, 7);
  const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));
  assert.deepEqual(byId["ss-01-synthetic"].pipeline.name, "ask");
  assert.equal(byId["dd-01-synthetic"].prompt_builder, "lib/analyze.ts#buildMessages");
  assert.equal(byId["oc-article-media-synthetic"].runner.calls.length, 2);
  assert.equal(taskFolder(byId["oc-article-media-synthetic"]), "oc-article-media-synthetic");
  assert.equal(taskFolder(byId["bl-08-synthetic"]), "bl-08-synthetic");
  assert.equal(taskMaxTokens(byId["heidi-synthetic"]), 260);
  assert.equal(taskMaxTokens(byId["T01-synthetic"]), 3500);
  // Solon: model_tiers is models; inputs passes through.
  const solon = byId["solon-02-synthetic"];
  assert.ok(taskAllows(solon, "claude-opus"));
  assert.equal(solon.inputs.fixture_provisions[0].anchor, "art_31");
  // Opus only where the task says so.
  assert.ok(taskAllows(byId["ss-01-synthetic"], "claude-opus"));
  assert.ok(!taskAllows(byId["dd-01-synthetic"], "claude-opus"));
  assert.ok(!taskAllows(byId["oc-article-media-synthetic"], "claude-opus"));
  assert.ok(taskAllows(byId["oc-article-media-synthetic"], "claude-sonnet"));
  for (const t of tasks) assert.ok(taskAllows(t, "free"));
});

test("bad task files are refused with the line", () => {
  assert.throws(() => parseTasks('{"id":"a"}\n{"id":"a"}'), /:2: duplicate id a/);
  assert.throws(() => parseTasks('{"prompt":"x"}'), /:1: missing "id"/);
  assert.throws(() => parseTasks('{"id":"../etc"}'), EvalUsageError);
  assert.throws(() => parseTasks('{"id":"a b"}'), EvalUsageError);
  assert.throws(() => parseTasks("{nope"), /not valid JSON/);
  assert.throws(() => parseTasks(""), /no tasks/);
  assert.equal(parseTasks('{"id":"t-1.a_b","anything":{"goes":1}}\n\n')[0].anything.goes, 1);
});

test("direct mode reads messages_file relative to the task folder or the set", () => {
  const dir = join(FIXTURES, "heidi");
  const [t] = loadTasks(join(dir, "tasks.jsonl"));
  const messages = directMessages(t, join(dir, "h-tone-rude"), dir);
  assert.equal(messages[0].role, "user");
  assert.match(messages[0].content, /never learn it/);
  assert.deepEqual(directMessages({ id: "q", input: { question: "Q?" } }, dir, dir), [
    { role: "user", content: "Q?" },
  ]);
  assert.throws(() => directMessages({ id: "none" }, dir, dir), EvalUsageError);
});

// ── clock and tools ─────────────────────────────────────────────────────────

test("the clock starts at the task's now, advances, and is restored after an exception", async () => {
  const realNow = Date.now();
  const at = "2026-12-07T10:00:00+01:00";
  const start = Date.parse(at);
  await withClock(at, async () => {
    const a = Date.now();
    assert.ok(a >= start && a < start + 1000);
    assert.ok(new Date().getTime() >= start);
    assert.equal(new Date(0).getTime(), 0, "Date with arguments is untouched");
    assert.ok(new Date() instanceof Date);
    assert.match(Date(), /2026/);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(Date.now() >= a + 15, "time advances");
  });
  await assert.rejects(
    withClock(at, () => {
      throw new Error("boom");
    }),
    /boom/,
  );
  assert.ok(Date.now() >= realNow, "restored");
  assert.ok(Math.abs(Date.now() - realNow) < 60_000);
  // Sources: task.now, a clock file relative to the task folder or the set.
  const oc = join(FIXTURES, "orangecat");
  assert.equal(
    taskNow({ id: "x", runner: { clock: "fixtures/clock.json" } }, join(oc, "nope"), oc),
    at,
  );
  assert.equal(taskNow({ id: "x", inputs: { now: at } }, oc, oc), at);
  assert.equal(taskNow({ id: "x" }, oc, oc), undefined);
});

test("replayTool: first matching fixture wins, else default_result, else an error result; order recorded", () => {
  const r = createReplay({
    fixtures: [
      { tool: "web_search", when: "closing", result: "first" },
      { tool: "web_search", result: "second" },
    ],
    default_result: "default",
  });
  assert.equal(r.replay("web_search", { q: "account closing" }), "first");
  assert.equal(r.replay("web_search", '{"q":"other"}'), "second");
  assert.equal(r.replay("read_law", {}), "default");
  const none = createReplay({ fixtures: [] });
  assert.match(none.replay("x", {}).error, /no fixture/);
  assert.deepEqual(
    r.calls.map((c) => [c.name, c.result]),
    [
      ["web_search", "first"],
      ["web_search", "second"],
      ["read_law", "default"],
    ],
  );
  assert.deepEqual(r.calls[1].args, { q: "other" });
});

test("record normalisation: string, { answer, tool_calls, case }, { output: object }", () => {
  assert.deepEqual(normaliseOutput("hi", []), { answer: "hi", tool_calls: [] });
  const replayed = [{ name: "t", args: {}, result: "r" }];
  assert.deepEqual(normaliseOutput({ output: "x" }, replayed), {
    answer: "x",
    tool_calls: replayed,
  });
  const c = normaliseOutput(
    { answer: "a", tool_calls: [{ name: "own" }], case: { deadline: "2026-12-15" } },
    replayed,
  );
  assert.deepEqual(c, {
    answer: "a",
    tool_calls: [{ name: "own" }],
    case: { deadline: "2026-12-15" },
  });
  const o = normaliseOutput({ output: { title: "T" } }, []);
  assert.equal(o.answer, '{"title":"T"}');
  assert.deepEqual(o.value, { title: "T" });
});

// ── the run ─────────────────────────────────────────────────────────────────

const twoCalls = defineEvalTarget(async (task, ctx) => {
  const plan = await ctx.complete({
    label: "media_plan",
    messages: [{ role: "user", content: `plan for ${task.input.topic}` }],
    maxTokens: 300,
  });
  const queries = await ctx.complete({
    label: "image_queries",
    messages: [{ role: "user", content: `queries from: ${plan.text}` }],
  });
  return {
    output: `# ${task.input.topic}\n\n${queries.text}`,
    parts: { media_plan: plan.text, image_queries: { q: [queries.text] } },
    notes: { arm: ctx.model },
  };
});

function topicSet() {
  const dir = tmp();
  writeFileSync(
    join(dir, "tasks.jsonl"),
    [
      '{"id":"t1","input":{"topic":"bees"},"lang":"en","opus":true}',
      '{"id":"t2","input":{"topic":"rivers"},"models":["free","sonnet"]}',
    ].join("\n"),
  );
  return { dir, tasks: loadTasks(join(dir, "tasks.jsonl")) };
}

function baseOptions(out, fetchImpl, extra = {}) {
  return {
    app: "demo",
    out,
    target: twoCalls,
    pairs: [["free", "claude-sonnet"]],
    env: { STUB_KEY: "s" },
    freeLinks: stubLinks,
    anthropicKey: FAKE_KEY,
    fetchImpl,
    sleep: noSleep,
    ...extra,
  };
}

const MODEL_NAMES = /claude|sonnet|opus|anthropic|stubvendor|stub-model|"free"|groq|openrouter/i;

test("a pair run with a two-call adapter writes blind folders, KEY.json, results.jsonl in the grader's shape", async () => {
  const { dir, tasks } = topicSet();
  const fetchImpl = mockFetch();
  const lines = [];
  const r = await runEval(baseOptions(dir, fetchImpl, { tasks, log: (l) => lines.push(l) }));
  assert.equal(r.exitCode, 0);
  assert.equal(r.ran, 4);
  assert.equal(fetchImpl.calls.filter((c) => c.url === ANTHROPIC_URL).length, 4);
  assert.equal(fetchImpl.calls.filter((c) => c.url !== ANTHROPIC_URL).length, 4);

  for (const id of ["t1", "t2"]) {
    const folder = join(dir, id);
    const files = readdirSync(folder).sort();
    for (const f of [
      "A.md",
      "A.json",
      "A.calls.json",
      "A.meta.json",
      "B.md",
      "B.json",
      "eval-prompt.json",
      "A.part.media_plan.md",
      "A.part.image_queries.json",
    ]) {
      assert.ok(files.includes(f), `${id}/${f}`);
    }
    const calls = readJson(join(folder, "A.calls.json"));
    assert.deepEqual(
      calls.map((c) => c.label),
      ["media_plan", "image_queries"],
    );
    const meta = readJson(join(folder, "A.meta.json"));
    for (const k of [
      "latencyMs",
      "costUsd",
      "inputTokens",
      "outputTokens",
      "errors",
      "retries",
      "backstops",
    ]) {
      assert.ok(k in meta, k);
    }
    for (const f of files) {
      assert.doesNotMatch(readFileSync(join(folder, f), "utf8"), MODEL_NAMES, `${id}/${f}`);
    }
  }
  const key = readJson(join(dir, "KEY.json"));
  assert.deepEqual(Object.keys(key).sort(), ["t1", "t2"]);
  for (const v of Object.values(key)) {
    assert.deepEqual([v.A, v.B].sort(), ["claude-sonnet", "free"]);
  }
  const claudeSlot = key.t1.A === "claude-sonnet" ? "A" : "B";
  assert.match(readFileSync(join(dir, "t1", `${claudeSlot}.md`), "utf8"), /deep answer/);

  // Causius' grader contract, key order included.
  const records = readLines(join(dir, "_private", "results.jsonl"));
  assert.equal(records.length, 4);
  assert.deepEqual(Object.keys(records[0]).slice(0, 15), [
    "task_id",
    "model",
    "output",
    "tokens_in",
    "tokens_out",
    "tokens",
    "cost_usd",
    "latency_ms",
    "errors",
    "retries",
    "backstops",
    "now",
    "calls",
    "model_id",
    "link",
  ]);
  const free = records.find((x) => x.model === "free");
  assert.equal(free.cost_usd, 0);
  assert.equal(free.model_id, null);
  assert.deepEqual(free.link, ["stubvendor/stub-model", "stubvendor/stub-model"]);
  assert.equal(free.tokens_in, 22);
  assert.deepEqual(free.output.tool_calls, []);
  const sonnet = records.find((x) => x.model === "claude-sonnet");
  assert.equal(sonnet.model_id, "claude-sonnet-5-5");
  assert.ok(sonnet.cost_usd > 0);
  assert.equal(readdirSync(join(dir, "_private", "runs")).length, 1);
  assert.ok(lines.some((l) => /total \$/.test(l)));

  const spend = readJson(join(dir, "spend.json"));
  assert.equal(spend.app, "demo");
  assert.equal(spend.cap_usd, 22);
  assert.equal(spend.runs.length, 1);
  assert.equal(spend.runs[0].status, "done");
  assert.equal(spend.runs[0].pair, "free-vs-sonnet");

  await new Promise((res) => setTimeout(res, 50));
  assert.ok(readdirSync(join(dir, "_private", "usage")).length >= 1, "usage events stay private");
  for (const f of walk(dir)) assert.ok(!readFileSync(f, "utf8").includes(FAKE_KEY), f);
});

test("a re-run reuses the A/B assignment and spends nothing on finished arms", async () => {
  const { dir, tasks } = topicSet();
  await runEval(baseOptions(dir, mockFetch(), { tasks }));
  const before = readFileSync(join(dir, "KEY.json"), "utf8");
  const spent = readJson(join(dir, "spend.json")).spent_usd;
  const again = mockFetch();
  const r = await runEval(baseOptions(dir, again, { tasks, coin: () => 1 }));
  assert.equal(r.skipped, 4);
  assert.equal(again.calls.length, 0);
  assert.equal(readFileSync(join(dir, "KEY.json"), "utf8"), before);
  assert.equal(readJson(join(dir, "spend.json")).spent_usd, spent);

  const forced = mockFetch();
  await runEval(baseOptions(dir, forced, { tasks, force: true, coin: () => 1 }));
  assert.equal(forced.calls.length, 8);
  assert.equal(readFileSync(join(dir, "KEY.json"), "utf8"), before, "--force does not flip A/B");
  assert.equal(
    readLines(join(dir, "_private", "results.jsonl")).length,
    8,
    "earlier lines are kept",
  );
});

test("A/B is random per task", async () => {
  const out = tmp();
  const many = parseTasks(
    Array.from({ length: 40 }, (_, i) => JSON.stringify({ id: `t${i}`, prompt: "hi" })).join("\n"),
  );
  await runEval({
    app: "demo",
    tasks: many,
    out,
    pairs: [["free", "claude-sonnet"]],
    env: {},
    freeLinks: stubLinks,
    anthropicKey: FAKE_KEY,
    fetchImpl: mockFetch(),
    sleep: noSleep,
  });
  const key = readJson(join(out, "KEY.json"));
  assert.equal(new Set(Object.values(key).map((v) => v.A)).size, 2);
});

test("sonnet-vs-opus runs only on opus tasks, under <out>/<pair>/<folder>", async () => {
  const { dir, tasks } = topicSet();
  const r = await runEval(
    baseOptions(dir, mockFetch(), {
      tasks,
      pairs: [
        ["free", "claude-sonnet"],
        ["claude-sonnet", "claude-opus"],
      ],
    }),
  );
  assert.equal(r.exitCode, 0);
  assert.deepEqual(r.notForTask, ["t2 (sonnet-vs-opus)"]);
  assert.ok(existsSync(join(dir, "sonnet-vs-opus", "t1", "B.md")));
  assert.ok(!existsSync(join(dir, "sonnet-vs-opus", "t2")));
  const key = readJson(join(dir, "KEY.json"));
  assert.deepEqual(Object.keys(key).sort(), ["sonnet-vs-opus/t1", "t1", "t2"]);
});

test("the dev's own files in a task folder are never overwritten or deleted", async () => {
  const dir = copySet("causius");
  writeFileSync(join(dir, "C01-quick", "A.md"), "the dev's own A.md");
  const before = Object.fromEntries(walk(dir).map((f) => [f, readFileSync(f, "utf8")]));
  const tasks = loadTasks(join(dir, "tasks.jsonl"));
  const r = await runEval({
    app: "causius",
    tasks,
    out: dir,
    target: async (task) => ({ answer: task.id }),
    pairs: [["free", "claude-sonnet"]],
    env: {},
    freeLinks: stubLinks,
    anthropicKey: FAKE_KEY,
    fetchImpl: mockFetch(),
    sleep: noSleep,
    coin: () => 0,
  });
  for (const [f, text] of Object.entries(before)) {
    if (f.endsWith("spend.json")) continue;
    assert.equal(readFileSync(f, "utf8"), text, f);
  }
  assert.ok(r.failed.includes("C01-quick"), "the refused write is reported");
});

test("an existing spend.json keeps its shape, note and unknown keys, and continues from spent_usd", async () => {
  const dir = copySet("causius");
  const tasks = loadTasks(join(dir, "tasks.jsonl")).filter((t) => t.id === "C01-quick");
  await runEval({
    app: "causius",
    tasks,
    out: dir,
    pairs: [["claude-sonnet"]],
    target: async (task, ctx) =>
      (await ctx.complete({ messages: [{ role: "user", content: task.input.request.text }] })).text,
    anthropicKey: FAKE_KEY,
    fetchImpl: mockFetch(),
    sleep: noSleep,
  });
  const spend = readJson(join(dir, "spend.json"));
  assert.equal(spend.note, "Owned by the harness. Do not hand-edit.");
  assert.equal(spend.owner, "dev-causius");
  assert.equal(spend.currency, "USD");
  assert.equal(spend.cap_usd, 22);
  assert.equal(spend.spent_usd, Math.round((1.25 + (100 * 2 + 50 * 10) / 1e6) * 1e8) / 1e8);
  assert.equal(spend.runs.length, 1);
  for (const k of ["run_id", "started_at", "pair", "tasks", "cost_usd", "status"]) {
    assert.ok(k in spend.runs[0], k);
  }
  for (const k of ["uncertain_usd", "reserved_usd", "calls", "updated_at"])
    assert.ok(k in spend, k);
});

test("matter turn: toolLoop replays scripted tools, the last round goes without tools, under the task's clock", async () => {
  const dir = copySet("causius");
  const tasks = loadTasks(join(dir, "tasks.jsonl")).filter((t) => t.id === "C02-matter");
  const seenNow = [];
  const fetchImpl = mockFetch({
    anthropic: (n, body) =>
      body.tools
        ? json(200, {
            content: [
              {
                type: "tool_use",
                id: `tu${n}`,
                name: "web_search",
                input: { q: "account closing" },
              },
            ],
            stop_reason: "tool_use",
            usage: { input_tokens: 10, output_tokens: 5 },
          })
        : claudeReply("Not billable after closure."),
  });
  await runEval({
    app: "causius",
    tasks,
    out: dir,
    pairs: [["claude-sonnet"]],
    target: async (task, ctx) =>
      ctx.withClock(async () => {
        seenNow.push(new Date().toISOString());
        const r = await ctx.toolLoop({
          system: "You are a careful assistant.",
          messages: [{ role: "user", content: task.input.user_message }],
          tools: [
            { type: "function", function: { name: "web_search", parameters: { type: "object" } } },
          ],
        });
        return r.text;
      }),
    anthropicKey: FAKE_KEY,
    fetchImpl,
    sleep: noSleep,
  });
  assert.equal(seenNow[0].slice(0, 16), "2026-12-07T10:30");
  const sent = fetchImpl.calls.map((c) => c.body);
  assert.equal(sent.length, 3, "max_rounds 3");
  assert.ok(sent[0].tools && sent[1].tools && !sent[2].tools, "final round is tool-less");
  assert.deepEqual(sent[1].messages[2].content[0], {
    type: "tool_result",
    tool_use_id: "tu1",
    content: "[1] Example Cloud - closing an account - usage after closure is not billable",
  });
  const [rec] = readLines(join(dir, "_private", "results.jsonl"));
  assert.equal(rec.output.answer, "Not billable after closure.");
  assert.equal(rec.output.tool_calls.length, 2);
  assert.equal(rec.now, "2026-12-07T11:30:00+01:00");
});

test("a task's own cost cap (limits.max_cost_usd) refuses the call, records it and the run goes on", async () => {
  const dir = copySet("causius");
  const tasks = loadTasks(join(dir, "tasks.jsonl")).filter((t) => t.id !== "C02-matter");
  const fetchImpl = mockFetch();
  const r = await runEval({
    app: "causius",
    tasks,
    out: dir,
    pairs: [["claude-opus"]],
    target: async (task, ctx) =>
      (await ctx.complete({ messages: [{ role: "user", content: task.id }] })).text,
    anthropicKey: FAKE_KEY,
    fetchImpl,
    sleep: noSleep,
  });
  assert.equal(r.exitCode, 4);
  assert.deepEqual(r.notForTask, ["C01-quick (only-opus)"]);
  assert.deepEqual(r.failed, ["C03-matter-opus"]);
  assert.equal(fetchImpl.calls.length, 0, "refused before sending");
  const [rec] = readLines(join(dir, "_private", "results.jsonl"));
  assert.equal(rec.errors[0].kind, "task_cap");
  assert.equal(readJson(join(dir, "spend.json")).refusals[0].scope, "task");
});

test("stages (raw, after_code) are written blind per slot", async () => {
  const { dir, tasks } = topicSet();
  await runEval(
    baseOptions(dir, mockFetch(), {
      tasks: tasks.slice(0, 1),
      target: async (task, ctx) => {
        const raw = (await ctx.complete({ messages: [{ role: "user", content: "x" }] })).text;
        return {
          output: { report: raw },
          stages: { raw, after_code: { report: raw, fixed: true } },
        };
      },
    }),
  );
  for (const f of [
    "A.stage.raw.md",
    "A.stage.after_code.json",
    "B.stage.raw.md",
    "B.stage.after_code.json",
    "A.json",
  ]) {
    assert.ok(existsSync(join(dir, "t1", f)), f);
  }
  const rec = readLines(join(dir, "_private", "results.jsonl"))[0];
  assert.deepEqual(Object.keys(rec.output.stages), ["raw", "after_code"]);
  assert.deepEqual(rec.output.value.report, rec.output.stages.raw);
});

test("backstops off is passed to the adapter and written under nobackstops/, leaving the on pass alone", async () => {
  const { dir, tasks } = topicSet();
  const seen = [];
  const target = async (task, ctx) => {
    seen.push(ctx.backstops);
    return (await ctx.complete({ messages: [{ role: "user", content: "x" }] })).text;
  };
  await runEval(baseOptions(dir, mockFetch(), { tasks, target }));
  const onPass = Object.fromEntries(walk(join(dir, "t1")).map((f) => [f, readFileSync(f, "utf8")]));
  await runEval(baseOptions(dir, mockFetch(), { tasks, target, backstops: false }));
  assert.deepEqual([...new Set(seen)], [true, false]);
  assert.ok(existsSync(join(dir, "nobackstops", "t1", "A.md")));
  for (const [f, text] of Object.entries(onPass)) assert.equal(readFileSync(f, "utf8"), text);
  const key = readJson(join(dir, "KEY.json"));
  assert.ok(key["nobackstops/t1"] && key.t1);
  const records = readLines(join(dir, "_private", "results.jsonl"));
  assert.deepEqual(
    records.map((x) => x.backstops),
    [true, true, true, true, false, false, false, false],
  );
});

test("heidi direct mode: messages_file, tiny maxTokens raised to 2048 on Claude, temperature never sent", async () => {
  const dir = copySet("heidi");
  const tasks = loadTasks(join(dir, "tasks.jsonl"));
  const fetchImpl = mockFetch({
    anthropic: () => claudeReply('{"rude":true}', { input_tokens: 40, output_tokens: 900 }),
  });
  const r = await runEval({
    app: "heidi",
    tasks,
    out: dir,
    pairs: [["free", "claude-sonnet"]],
    env: { STUB_KEY: "s" },
    freeLinks: stubLinks,
    anthropicKey: FAKE_KEY,
    fetchImpl,
    sleep: noSleep,
  });
  assert.equal(r.exitCode, 0);
  const claude = fetchImpl.calls.filter((c) => c.url === ANTHROPIC_URL);
  assert.equal(claude.length, 3);
  for (const c of claude) {
    assert.equal(c.body.max_tokens, 2048);
    assert.deepEqual(c.body.output_config, { effort: "low" });
    assert.ok(!("temperature" in c.body));
  }
  const free = fetchImpl.calls.filter((c) => c.url !== ANTHROPIC_URL);
  assert.equal(free[0].body.max_tokens, 260);
  assert.equal(free[0].body.temperature, 0.3);
  const sonnet = readLines(join(dir, "_private", "results.jsonl")).find(
    (x) => x.model === "claude-sonnet" && x.task_id === "h-host",
  );
  assert.equal(sonnet.max_tokens_requested, 80);
  assert.equal(sonnet.max_tokens_sent, 2048);
  assert.equal(sonnet.temperature_ignored, true);
  assert.equal(sonnet.cost_usd, (40 * 2 + 900 * 10) / 1e6, "billed from usage, thinking included");
  const slot = readJson(join(dir, "KEY.json"))["h-host"].A === "claude-sonnet" ? "A" : "B";
  assert.equal(readJson(join(dir, "h-host", `${slot}.meta.json`)).max_tokens_sent, 2048);
  assert.ok(existsSync(join(dir, "h-host", "task.md")));
});

test("shim: the app's own chat-completions requests pass through on free and are translated on Claude, tool calls included", async () => {
  const { dir, tasks } = topicSet();
  const network = mockFetch({
    anthropic: (n, body) => {
      const last = body.messages[body.messages.length - 1];
      if (last.content.some((b) => b.type === "tool_result")) return claudeReply("final with tool");
      return json(200, {
        content: [{ type: "tool_use", id: "tu1", name: "lookup", input: { q: "bees" } }],
        stop_reason: "tool_use",
        usage: { input_tokens: 10, output_tokens: 5 },
      });
    },
    other: (url, body) => {
      if (url.includes("search.example")) return json(200, { hits: 1 });
      const toolTurn = body.messages.some((m) => m.role === "tool");
      const toolCall = {
        id: "f1",
        type: "function",
        function: { name: "lookup", arguments: '{"q":"bees"}' },
      };
      return json(200, {
        choices: [
          {
            message: toolTurn
              ? { role: "assistant", content: "free final" }
              : { role: "assistant", content: null, tool_calls: [toolCall] },
          },
        ],
        usage: { prompt_tokens: 3, completion_tokens: 2 },
      });
    },
  });
  // The "app": its own client and its own tool loop.
  async function appChat(topic, runTool) {
    const messages = [{ role: "user", content: `about ${topic}` }];
    const tools = [
      { type: "function", function: { name: "lookup", parameters: { type: "object" } } },
    ];
    await fetch("https://search.example/api", { method: "POST", body: "{}" });
    for (let i = 0; i < 3; i++) {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b",
          messages,
          tools,
          temperature: 0.7,
          max_tokens: 500,
        }),
      });
      const j = await res.json();
      const m = j.choices[0].message;
      if (!m.tool_calls) return m.content;
      messages.push(m);
      for (const c of m.tool_calls) {
        const result = await runTool(c.function.name, c.function.arguments);
        messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(result) });
      }
    }
  }
  const realFetch = globalThis.fetch;
  globalThis.fetch = network;
  try {
    const r = await runEval(
      baseOptions(dir, network, {
        tasks: tasks.slice(0, 1),
        target: async (task, ctx) => ({
          answer: await ctx.shim(() => appChat(task.input.topic, ctx.replayTool)),
        }),
      }),
    );
    assert.equal(r.exitCode, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
  const records = readLines(join(dir, "_private", "results.jsonl"));
  const free = records.find((x) => x.model === "free");
  const sonnet = records.find((x) => x.model === "claude-sonnet");
  assert.equal(free.output.answer, "free final");
  assert.equal(sonnet.output.answer, "final with tool");
  assert.equal(sonnet.output.tool_calls[0].name, "lookup");
  assert.deepEqual(sonnet.output.tool_calls[0].args, { q: "bees" });
  assert.equal(sonnet.calls.length, 2);
  assert.equal(free.calls.length, 2);
  assert.equal(free.tokens_in, 6);
  const claudeBodies = network.calls.filter((c) => c.url === ANTHROPIC_URL).map((c) => c.body);
  assert.ok(!("temperature" in claudeBodies[0]));
  assert.equal(claudeBodies[0].tools[0].name, "lookup");
  assert.deepEqual(claudeBodies[1].messages[1].content[0], {
    type: "tool_use",
    id: "tu1",
    name: "lookup",
    input: { q: "bees" },
  });
  assert.equal(
    network.calls.filter((c) => c.url.includes("search.example")).length,
    2,
    "other fetches pass through",
  );
});

test("shim: a Grok request is refused and never sent", async () => {
  const { dir, tasks } = topicSet();
  const network = mockFetch();
  const realFetch = globalThis.fetch;
  globalThis.fetch = network;
  try {
    await runEval(
      baseOptions(dir, network, {
        tasks: tasks.slice(0, 1),
        pairs: [["free"]],
        target: async (task, ctx) =>
          ctx.shim(async () => {
            const res = await fetch("https://api.x.ai/v1/chat/completions", {
              method: "POST",
              body: '{"model":"grok-4.7","messages":[]}',
            });
            return `status ${res.status}`;
          }),
      }),
    );
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(network.calls.length, 0);
  const [rec] = readLines(join(dir, "_private", "results.jsonl"));
  assert.equal(rec.output.answer, "status 403");
  assert.equal(rec.errors[0].kind, "grok_refused");
});

test("a failing arm is recorded, the run goes on, exit code 4", async () => {
  const { dir, tasks } = topicSet();
  const fetchImpl = mockFetch({
    anthropic: () =>
      json(400, { type: "error", error: { type: "invalid_request_error", message: "nope" } }),
  });
  const r = await runEval(baseOptions(dir, fetchImpl, { tasks }));
  assert.equal(r.exitCode, 4);
  assert.deepEqual(r.failed, ["t1", "t2"]);
  assert.doesNotMatch(readFileSync(join(dir, "t1", "errors.json"), "utf8"), MODEL_NAMES);
});

test("a budget refusal stops the run cleanly with exit code 3", async () => {
  const { dir, tasks } = topicSet();
  const fetchImpl = mockFetch();
  const r = await runEval(baseOptions(dir, fetchImpl, { tasks, capUsd: 0.001 }));
  assert.equal(r.exitCode, 3);
  assert.match(r.refused, /budget refused/);
  assert.equal(fetchImpl.calls.filter((c) => c.url === ANTHROPIC_URL).length, 0);
  assert.equal(readJson(join(dir, "spend.json")).runs[0].status, "refused");
});

test("--dry-run calls nothing and needs no key", async () => {
  const { dir, tasks } = topicSet();
  const fetchImpl = mockFetch();
  const r = await runEval({
    ...baseOptions(dir, fetchImpl, { tasks }),
    anthropicKey: undefined,
    dryRun: true,
  });
  assert.equal(r.exitCode, 0);
  assert.ok(r.worstCaseUsd > 0);
  assert.equal(fetchImpl.calls.length, 0);
  assert.ok(!existsSync(join(dir, "KEY.json")));
});

// ── CLI ─────────────────────────────────────────────────────────────────────

function capture() {
  const out = [];
  const err = [];
  return { io: { out: (l) => out.push(l), err: (l) => err.push(l) }, out, err };
}

test("the CLI: --help, usage errors exit 2, a dry run on a task set exits 0", async () => {
  let c = capture();
  assert.equal(await main(["eval", "--help"], c.io), 0);
  assert.match(c.out.join("\n"), /ai-kit eval --app/);
  for (const args of [
    ["eval", "--tasks", "x.jsonl", "--model", "free"],
    ["eval", "--app", "a", "--tasks", "x", "--pair", "free:gpt"],
    ["eval", "--app", "a", "--tasks", "x", "--model", "free", "--cap-usd", "50"],
    ["eval", "--app", "a", "--tasks", "x", "--model", "free", "--backstops", "maybe"],
    ["eval", "--bogus"],
  ]) {
    c = capture();
    assert.equal(await main(args, c.io), 2, args.join(" "));
  }
  const dir = copySet("heidi");
  c = capture();
  const code = await main(
    ["eval", "--app", "heidi", "--out", dir, "--pair", "free:sonnet", "--dry-run"],
    c.io,
  );
  assert.equal(code, 0, c.err.join("\n"));
  assert.match(c.out.join("\n"), /worst case/);
});

test("the CLI refuses a group-readable key file with exit 2 and never prints the key", async () => {
  const dir = copySet("heidi");
  const keyFile = join(tmp(), "k.env");
  writeFileSync(keyFile, `AI_EVAL_ANTHROPIC_KEY=${FAKE_KEY}\n`);
  chmodSync(keyFile, 0o644);
  const saved = process.env.AI_EVAL_ANTHROPIC_KEY;
  delete process.env.AI_EVAL_ANTHROPIC_KEY;
  const c = capture();
  const code = await main(
    [
      "eval",
      "--app",
      "heidi",
      "--tasks",
      join(dir, "tasks.jsonl"),
      "--model",
      "sonnet",
      "--key-file",
      keyFile,
    ],
    c.io,
  );
  if (saved !== undefined) process.env.AI_EVAL_ANTHROPIC_KEY = saved;
  assert.equal(code, 2);
  assert.match(c.err.join("\n"), /chmod 600/);
  assert.ok(![...c.out, ...c.err].join("\n").includes(FAKE_KEY));
});

test("the bin is dist/cli.js with a shebang, executable", () => {
  const cli = new URL("../dist/cli.js", import.meta.url);
  assert.match(readFileSync(cli, "utf8"), /^#!\/usr\/bin\/env node\n/);
  assert.ok(statSync(cli).mode & 0o111);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.bin["ai-kit"], "./dist/cli.js");
});
