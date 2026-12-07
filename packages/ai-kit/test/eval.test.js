/**
 * The offline eval runner (src/eval, src/cli.ts): key handling, the hard
 * budget, the Anthropic call, the free arm and the blind A/B layout. No
 * network and no real key: every fetch is a mock.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  ANTHROPIC_URL,
  AnthropicCallError,
  BudgetExceededError,
  EVAL_CAP_USD,
  EvalBudget,
  EvalKeyError,
  EvalUsageError,
  anthropicCall,
  defineEvalTarget,
  evalFreeLinks,
  freeArmEnv,
  isGrokLink,
  loadEvalKey,
  parseTasks,
  pessimisticCost,
  redact,
  runEval,
} from "@bitbaum/ai-kit/eval";
import { freeChain } from "@bitbaum/ai-kit";
import { main } from "../dist/cli.js";

const FAKE_KEY = "sk-ant-api03-FAKEFAKEFAKE-not-a-real-key-0123456789";
const tmp = () => mkdtempSync(join(tmpdir(), "ai-kit-eval-"));
const noSleep = async () => {};

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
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

/** A fetch that answers Anthropic with `anthropic` and OpenAI-shaped free links with "free-ish" text. */
function mockFetch({ anthropic = () => claudeReply("claude answer") } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    if (String(url) === ANTHROPIC_URL) return anthropic(calls.length);
    return json(200, {
      choices: [{ message: { role: "assistant", content: "stub answer" } }],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    });
  };
  fn.calls = calls;
  return fn;
}

const STUB = { id: "stubvendor", baseUrl: "https://stub.example/v1", keyEnv: "STUB_KEY", models: ["stub-model"], dailyTokens: 1000 };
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

// ── keys ────────────────────────────────────────────────────────────────────

test("the key comes from the environment first", () => {
  assert.equal(loadEvalKey({ app: "x", env: { AI_EVAL_ANTHROPIC_KEY: FAKE_KEY }, keyFile: "/nonexistent" }), FAKE_KEY);
});

test("the key file is read for that one variable only, and must be chmod 600", () => {
  const dir = tmp();
  const file = join(dir, "app.env");
  writeFileSync(file, `# comment\nOTHER=$(rm -rf /)\nexport AI_EVAL_ANTHROPIC_KEY="${FAKE_KEY}"\n`);
  chmodSync(file, 0o600);
  assert.equal(loadEvalKey({ app: "app", env: {}, keyFile: file }), FAKE_KEY);
  chmodSync(file, 0o640);
  assert.throws(
    () => loadEvalKey({ app: "app", env: {}, keyFile: file }),
    (e) => e instanceof EvalKeyError && /group or others/.test(e.message) && !e.message.includes(FAKE_KEY),
  );
  assert.throws(() => loadEvalKey({ app: "app", env: {}, keyFile: join(dir, "missing.env") }), EvalKeyError);
  const empty = join(dir, "empty.env");
  writeFileSync(empty, "OTHER=1\n");
  chmodSync(empty, 0o600);
  assert.throws(() => loadEvalKey({ app: "app", env: {}, keyFile: empty }), /no AI_EVAL_ANTHROPIC_KEY= line/);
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
});

test("a call whose worst case passes the cap is refused before any request", async () => {
  const out = tmp();
  const budget = new EvalBudget(out, "app", 0.01);
  const fetchImpl = mockFetch();
  await assert.rejects(
    anthropicCall({ key: FAKE_KEY, model: "claude-sonnet-5-5", messages: [{ role: "user", content: "x".repeat(250) }], maxTokens: 1000, budget, fetchImpl }),
    BudgetExceededError,
  );
  assert.equal(fetchImpl.calls.length, 0);
  const spend = JSON.parse(readFileSync(join(out, "spend.json"), "utf8"));
  assert.equal(spend.spentUsd, 0);
  assert.equal(spend.reservations.length, 0);
  assert.equal(spend.refusals.length, 1);
});

test("two runners at the edge of the cap: only one reservation fits", async () => {
  const out = tmp();
  const a = new EvalBudget(out, "app", 1);
  const b = new EvalBudget(out, "app", 1);
  const results = await Promise.allSettled([a.reserve(0.6, "m"), b.reserve(0.6, "m"), a.reserve(0.6, "m"), b.reserve(0.6, "m")]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.ok(results.filter((r) => r.status === "rejected").every((r) => r.reason instanceof BudgetExceededError));
  assert.equal(a.read().reservations.length, 1);
  assert.ok(!existsSync(join(out, "spend.json.lock")));
});

test("a settled call replaces its reservation with the cost from usage (cache tokens at input price)", async () => {
  const out = tmp();
  const budget = new EvalBudget(out, "app");
  const fetchImpl = mockFetch({
    anthropic: () => claudeReply("ok", { input_tokens: 1000, cache_read_input_tokens: 500, cache_creation_input_tokens: 500, output_tokens: 1000 }),
  });
  const r = await anthropicCall({ key: FAKE_KEY, model: "claude-sonnet-5-5", messages: [{ role: "user", content: "hi" }], budget, fetchImpl });
  assert.equal(r.inputTokens, 2000);
  assert.equal(r.costUsd, (2000 * 2 + 1000 * 10) / 1e6);
  const spend = budget.read();
  assert.equal(spend.spentUsd, 0.014);
  assert.equal(spend.calls, 1);
  assert.equal(spend.reservations.length, 0);
});

test("an HTTP error releases the reservation; a dropped connection keeps the worst case as uncertain", async () => {
  const out = tmp();
  const budget = new EvalBudget(out, "app");
  const bad = mockFetch({ anthropic: () => json(400, { type: "error", error: { type: "invalid_request_error", message: "bad" } }) });
  await assert.rejects(
    anthropicCall({ key: FAKE_KEY, model: "claude-sonnet-5-5", messages: [{ role: "user", content: "hi" }], budget, fetchImpl: bad }),
    (e) => e instanceof AnthropicCallError && e.status === 400 && e.errorType === "invalid_request_error" && !e.message.includes(FAKE_KEY),
  );
  assert.equal(bad.calls.length, 1, "a 400 is not retried");
  assert.equal(budget.read().spentUsd, 0);

  const dropped = async () => {
    throw new Error(`socket hang up ${FAKE_KEY}`);
  };
  await assert.rejects(
    anthropicCall({ key: FAKE_KEY, model: "claude-sonnet-5-5", messages: [{ role: "user", content: "x".repeat(250) }], maxTokens: 1000, budget, fetchImpl: dropped }),
    (e) => e instanceof AnthropicCallError && e.uncertain && !e.message.includes(FAKE_KEY),
  );
  const spend = budget.read();
  assert.equal(spend.spentUsd, 0.0102);
  assert.equal(spend.uncertainUsd, 0.0102);
  assert.equal(spend.reservations.length, 0);
});

test("429/529/5xx are retried twice, honouring retry-after, each retry reserved again", async () => {
  const waits = [];
  const sleep = async (ms) => void waits.push(ms);
  const budget = new EvalBudget(tmp(), "app");
  const flaky = mockFetch({ anthropic: (n) => (n < 3 ? json(529, { type: "error", error: { type: "overloaded_error", message: "busy" } }, { "retry-after": "3" }) : claudeReply("fine")) });
  const r = await anthropicCall({ key: FAKE_KEY, model: "claude-opus-5-5", messages: [{ role: "user", content: "hi" }], budget, fetchImpl: flaky, sleep });
  assert.equal(r.text, "fine");
  assert.equal(r.retries, 2);
  assert.deepEqual(waits, [3000, 3000]);
  assert.equal(budget.read().entries.filter((e) => e.status === "released").length, 2);

  const always = mockFetch({ anthropic: () => json(429, { type: "error", error: { type: "rate_limit_error", message: "slow" } }) });
  await assert.rejects(
    anthropicCall({ key: FAKE_KEY, model: "claude-opus-5-5", messages: [{ role: "user", content: "hi" }], budget, fetchImpl: always, sleep: noSleep }),
    (e) => e.status === 429,
  );
  assert.equal(always.calls.length, 3);
});

test("the request is the native Messages API shape, without sampling parameters", async () => {
  const fetchImpl = mockFetch();
  await anthropicCall({
    key: FAKE_KEY,
    model: "claude-sonnet-5-5",
    messages: [
      { role: "system", content: "Be brief." },
      { role: "user", content: "Hello" },
    ],
    budget: new EvalBudget(tmp(), "app"),
    fetchImpl,
  });
  const [call] = fetchImpl.calls;
  assert.equal(call.url, "https://api.anthropic.com/v1/messages");
  assert.equal(call.init.method, "POST");
  assert.equal(call.init.headers["x-api-key"], FAKE_KEY);
  assert.ok(call.init.headers["anthropic-version"]);
  assert.equal(call.init.headers["content-type"], "application/json");
  assert.deepEqual(call.body, { model: "claude-sonnet-5-5", max_tokens: 4096, system: "Be brief.", messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }] });
  for (const k of ["temperature", "top_p", "top_k"]) assert.ok(!(k in call.body));
});

test("stop_reason max_tokens is an error-flagged, still billed answer", async () => {
  const budget = new EvalBudget(tmp(), "app");
  const r = await anthropicCall({ key: FAKE_KEY, model: "claude-sonnet-5-5", messages: [{ role: "user", content: "hi" }], budget, fetchImpl: mockFetch({ anthropic: () => claudeReply("partial", undefined, "max_tokens") }) });
  assert.match(r.error, /max_tokens/);
  assert.ok(budget.read().spentUsd > 0);
});

// ── free arm ────────────────────────────────────────────────────────────────

test("Grok/xAI is never a free-arm link", () => {
  const xai = { id: "xai", baseUrl: "https://api.x.ai/v1", keyEnv: "XAI_API_KEY", models: ["grok-4.7"], dailyTokens: 1, paid: false };
  const sneaky = { ...STUB, id: "router" };
  const links = evalFreeLinks({}, "AI", [{ provider: xai, model: "grok-4.7" }, { provider: sneaky, model: "x-ai/grok-4.7:free" }, ...stubLinks]);
  assert.deepEqual(links.map((l) => l.provider.id), ["stubvendor"]);
  const env = { GROQ_API_KEY: "g", OPENROUTER_API_KEY: "o", XAI_API_KEY: "x", AI_PAID_DISABLED: "1" };
  const chain = evalFreeLinks(env, "AI");
  assert.ok(chain.length > 0);
  assert.ok(chain.every((l) => !isGrokLink(l)));
  assert.ok(freeChain().every((p) => !/x\.ai|grok/i.test(p.baseUrl + p.models.join())));
});

test("the free arm writes usage events under <out>/_private, never the fleet log, and has no eval key", () => {
  const out = tmp();
  const env = freeArmEnv({ AI_USAGE_DIR: "/opt/fleet/ai-usage", AI_EVAL_ANTHROPIC_KEY: FAKE_KEY, STUB_KEY: "s" }, out);
  assert.equal(env.AI_USAGE_DIR, join(out, "_private", "usage"));
  assert.equal(env.AI_PAID_DISABLED, "1");
  assert.ok(!("AI_EVAL_ANTHROPIC_KEY" in env));
});

// ── tasks ───────────────────────────────────────────────────────────────────

test("bad task files are refused with the line", () => {
  assert.throws(() => parseTasks('{"id":"a"}\n{"id":"a"}'), /:2: duplicate id a/);
  assert.throws(() => parseTasks('{"prompt":"x"}'), /:1: missing "id"/);
  assert.throws(() => parseTasks('{"id":"../etc"}'), EvalUsageError);
  assert.throws(() => parseTasks('{"id":"a b"}'), EvalUsageError);
  assert.throws(() => parseTasks("{nope"), /not valid JSON/);
  assert.throws(() => parseTasks(""), /no tasks/);
  assert.equal(parseTasks('{"id":"t-1.a_b","prompt":"x"}\n\n').length, 1);
});

// ── the run ─────────────────────────────────────────────────────────────────

const twoCalls = defineEvalTarget(async (input, ctx) => {
  const first = await ctx.complete({ messages: [{ role: "user", content: `outline ${input.topic}` }], maxTokens: 300 });
  const second = await ctx.complete({ messages: [{ role: "user", content: `write from: ${first.text}` }] });
  return { output: `# ${input.topic}\n\n${second.text}`, notes: { calls: 2, arm: ctx.model } };
});

const TASKS = parseTasks(['{"id":"t1","input":{"topic":"bees"},"lang":"en"}', '{"id":"t2","input":{"topic":"rivers"}}'].join("\n"));

function baseOptions(out, fetchImpl, extra = {}) {
  return { app: "demo", tasks: TASKS, out, target: twoCalls, pairs: [["free", "claude-sonnet"]], env: { STUB_KEY: "s" }, freeLinks: stubLinks, anthropicKey: FAKE_KEY, fetchImpl, sleep: noSleep, ...extra };
}

test("a pair run writes blind task folders, a separate KEY.json and a private JSONL log", async () => {
  const out = tmp();
  const fetchImpl = mockFetch();
  const lines = [];
  const r = await runEval(baseOptions(out, fetchImpl, { log: (l) => lines.push(l) }));
  assert.equal(r.exitCode, 0);
  assert.equal(r.ran, 4);
  // Two ctx.complete calls per task per arm, all metered.
  assert.equal(fetchImpl.calls.filter((c) => c.url === ANTHROPIC_URL).length, 4);
  assert.equal(fetchImpl.calls.filter((c) => c.url !== ANTHROPIC_URL).length, 4);

  for (const id of ["t1", "t2"]) {
    const dir = join(out, id);
    assert.deepEqual(readdirSync(dir).sort(), ["A.md", "A.meta.json", "B.md", "B.meta.json", "task.json"]);
    const task = JSON.parse(readFileSync(join(dir, "task.json"), "utf8"));
    assert.equal(task.sent.A.length, 2);
    assert.equal(task.sent.B[1].messages[0].role, "user");
    const meta = JSON.parse(readFileSync(join(dir, "A.meta.json"), "utf8"));
    for (const k of ["latencyMs", "costUsd", "inputTokens", "outputTokens", "errors", "retries"]) assert.ok(k in meta, k);
    // Nothing in a task folder names a model, a provider or a link.
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), "utf8");
      assert.doesNotMatch(text, /claude|sonnet|opus|anthropic|stubvendor|stub-model|"free"|groq|openrouter/i, `${id}/${f}`);
    }
  }
  const key = JSON.parse(readFileSync(join(out, "KEY.json"), "utf8"));
  assert.deepEqual(Object.keys(key).sort(), ["t1", "t2"]);
  for (const v of Object.values(key)) assert.deepEqual([v.A, v.B].sort(), ["claude-sonnet", "free"]);
  // The B/A text matches the KEY.
  const t1 = key.t1;
  const claudeSlot = t1.A === "claude-sonnet" ? "A" : "B";
  assert.match(readFileSync(join(out, "t1", `${claudeSlot}.md`), "utf8"), /claude answer/);

  const runs = readdirSync(join(out, "_private", "runs"));
  assert.equal(runs.length, 1);
  assert.match(runs[0], /-free-vs-sonnet\.jsonl$/);
  const rows = readFileSync(join(out, "_private", "runs", runs[0]), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(rows.length, 4);
  for (const k of ["taskId", "app", "model", "links", "output", "inputTokens", "outputTokens", "costUsd", "latencyMs", "retries", "errors", "startedAt"]) {
    assert.ok(k in rows[0], k);
  }
  const free = rows.find((x) => x.model === "free");
  assert.equal(free.costUsd, 0);
  assert.deepEqual(free.links, ["stubvendor/stub-model", "stubvendor/stub-model"]);
  assert.equal(free.inputTokens, 22);
  assert.ok(lines.some((l) => /run total \$/.test(l)));
  assert.ok(lines.some((l) => /total spent for demo/.test(l)));

  // Usage events of the free arm stay private.
  await new Promise((res) => setTimeout(res, 50));
  assert.ok(readdirSync(join(out, "_private", "usage")).length >= 1);

  // The fake key is in no file the run wrote.
  for (const f of walk(out)) assert.ok(!readFileSync(f, "utf8").includes(FAKE_KEY), f);
});

test("a re-run reuses the A/B assignment and spends nothing on finished arms", async () => {
  const out = tmp();
  await runEval(baseOptions(out, mockFetch()));
  const before = readFileSync(join(out, "KEY.json"), "utf8");
  const spent = JSON.parse(readFileSync(join(out, "spend.json"), "utf8")).spentUsd;
  const again = mockFetch();
  const r = await runEval(baseOptions(out, again, { coin: () => 1 }));
  assert.equal(r.skipped, 4);
  assert.equal(again.calls.length, 0);
  assert.equal(readFileSync(join(out, "KEY.json"), "utf8"), before);
  assert.equal(JSON.parse(readFileSync(join(out, "spend.json"), "utf8")).spentUsd, spent);

  const forced = mockFetch();
  await runEval(baseOptions(out, forced, { force: true, coin: () => 1 }));
  assert.equal(forced.calls.length, 8);
  assert.equal(readFileSync(join(out, "KEY.json"), "utf8"), before, "--force does not flip A/B");
});

test("A/B is random per task", async () => {
  const out = tmp();
  const many = parseTasks(Array.from({ length: 40 }, (_, i) => JSON.stringify({ id: `t${i}`, prompt: "hi" })).join("\n"));
  await runEval({ app: "demo", tasks: many, out, pairs: [["free", "claude-sonnet"]], env: {}, freeLinks: stubLinks, anthropicKey: FAKE_KEY, fetchImpl: mockFetch(), sleep: noSleep });
  const key = JSON.parse(readFileSync(join(out, "KEY.json"), "utf8"));
  const firsts = new Set(Object.values(key).map((v) => v.A));
  assert.equal(firsts.size, 2);
});

test("a second pair goes to <out>/<pair>/<task> and merges into KEY.json", async () => {
  const out = tmp();
  const r = await runEval(baseOptions(out, mockFetch(), { pairs: [["free", "claude-sonnet"], ["claude-sonnet", "claude-opus"]] }));
  assert.equal(r.exitCode, 0);
  assert.ok(existsSync(join(out, "t1", "A.md")));
  assert.ok(existsSync(join(out, "sonnet-vs-opus", "t1", "B.md")));
  const key = JSON.parse(readFileSync(join(out, "KEY.json"), "utf8"));
  assert.deepEqual(Object.keys(key).sort(), ["sonnet-vs-opus/t1", "sonnet-vs-opus/t2", "t1", "t2"]);
  assert.deepEqual([key["sonnet-vs-opus/t1"].A, key["sonnet-vs-opus/t1"].B].sort(), ["claude-opus", "claude-sonnet"]);
});

test("a failing arm is recorded, the run goes on, exit code 4", async () => {
  const out = tmp();
  const fetchImpl = mockFetch({ anthropic: () => json(400, { type: "error", error: { type: "invalid_request_error", message: "nope" } }) });
  const r = await runEval(baseOptions(out, fetchImpl));
  assert.equal(r.exitCode, 4);
  assert.deepEqual(r.failed, ["t1", "t2"]);
  const errors = JSON.parse(readFileSync(join(out, "t1", "errors.json"), "utf8"));
  assert.doesNotMatch(JSON.stringify(errors), /claude|anthropic|sonnet/i);
});

test("a budget refusal stops the run cleanly with exit code 3", async () => {
  const out = tmp();
  const fetchImpl = mockFetch();
  const r = await runEval(baseOptions(out, fetchImpl, { capUsd: 0.001 }));
  assert.equal(r.exitCode, 3);
  assert.match(r.refused, /budget refused/);
  assert.equal(fetchImpl.calls.filter((c) => c.url === ANTHROPIC_URL).length, 0);
});

test("--dry-run calls nothing and needs no key", async () => {
  const out = tmp();
  const fetchImpl = mockFetch();
  const r = await runEval({ ...baseOptions(out, fetchImpl), anthropicKey: undefined, dryRun: true });
  assert.equal(r.exitCode, 0);
  assert.ok(r.worstCaseUsd > 0);
  assert.equal(fetchImpl.calls.length, 0);
  assert.ok(!existsSync(join(out, "KEY.json")));
});

test("with no target, the task's prompt and system are sent as one call", async () => {
  const out = tmp();
  const fetchImpl = mockFetch();
  const tasks = parseTasks('{"id":"p1","system":"S","prompt":"P"}');
  await runEval({ app: "demo", tasks, out, pairs: [["claude-opus"]], anthropicKey: FAKE_KEY, fetchImpl, sleep: noSleep });
  assert.equal(fetchImpl.calls.length, 1);
  assert.equal(fetchImpl.calls[0].body.system, "S");
  assert.equal(fetchImpl.calls[0].body.model, "claude-opus-5-5");
  assert.ok(existsSync(join(out, "p1", "A.md")));
});

// ── CLI ─────────────────────────────────────────────────────────────────────

function capture() {
  const out = [];
  const err = [];
  return { io: { out: (l) => out.push(l), err: (l) => err.push(l) }, out, err };
}

test("the CLI: --help, usage errors exit 2, a dry run exits 0", async () => {
  let c = capture();
  assert.equal(await main(["eval", "--help"], c.io), 0);
  assert.match(c.out.join("\n"), /ai-kit eval --app/);
  c = capture();
  assert.equal(await main(["eval", "--tasks", "x.jsonl", "--model", "free"], c.io), 2);
  c = capture();
  assert.equal(await main(["eval", "--app", "a", "--tasks", "x", "--pair", "free:gpt"], c.io), 2);
  c = capture();
  assert.equal(await main(["eval", "--app", "a", "--tasks", "x", "--model", "free", "--cap-usd", "50"], c.io), 2);
  c = capture();
  assert.equal(await main(["eval", "--bogus"], c.io), 2);

  const dir = tmp();
  const tasks = join(dir, "tasks.jsonl");
  writeFileSync(tasks, '{"id":"a","prompt":"hello"}\n');
  c = capture();
  const code = await main(["eval", "--app", "demo", "--tasks", tasks, "--pair", "free:claude-sonnet", "--out", join(dir, "out"), "--dry-run"], c.io);
  assert.equal(code, 0, c.err.join("\n"));
  assert.match(c.out.join("\n"), /worst case/);
});

test("the CLI refuses a group-readable key file with exit 2 and never prints the key", async () => {
  const dir = tmp();
  const tasks = join(dir, "tasks.jsonl");
  writeFileSync(tasks, '{"id":"a","prompt":"hello"}\n');
  const keyFile = join(dir, "k.env");
  writeFileSync(keyFile, `AI_EVAL_ANTHROPIC_KEY=${FAKE_KEY}\n`);
  chmodSync(keyFile, 0o644);
  const saved = process.env.AI_EVAL_ANTHROPIC_KEY;
  delete process.env.AI_EVAL_ANTHROPIC_KEY;
  const c = capture();
  const code = await main(["eval", "--app", "demo", "--tasks", tasks, "--model", "claude-sonnet", "--out", join(dir, "out"), "--key-file", keyFile], c.io);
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
