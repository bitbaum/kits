/**
 * `ask`: one answer read whole, through the turn's owner. Every call says who
 * is asking, what for, and whether a person is waiting; the order of the links
 * stays the product's own.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  ChainExhaustedError,
  LinkFailure,
  TurnUnanswered,
  ask,
  createTurnMemory,
  memorySpendLedger,
  planTurn,
  setSpendLedger,
  setUsageSink,
} from "@bitbaum/ai-kit";

afterEach(() => {
  setUsageSink(null);
  setSpendLedger(memorySpendLedger());
});

const ENV = { GROQ_API_KEY: "g", OPENROUTER_API_KEY: "o", AI_USAGE_DIR: "off" };
const groq = {
  id: "groq",
  baseUrl: "https://groq.invalid/v1",
  keyEnv: "GROQ_API_KEY",
  models: ["big", "small"],
  dailyTokens: 1000,
};
const openrouter = {
  id: "openrouter",
  baseUrl: "https://openrouter.invalid/v1",
  keyEnv: "OPENROUTER_API_KEY",
  models: ["other"],
  dailyTokens: 1000,
};
const big = { provider: groq, model: "big" };
const small = { provider: groq, model: "small" };
const other = { provider: openrouter, model: "other" };
const names = (links) => links.map((l) => l.model);
const MINUTE =
  "Rate limit reached on tokens per minute (TPM): Limit 12000, Used 11800, Requested 400. Please try again in 4s";

function clock(start = Date.UTC(2026, 11, 28, 12)) {
  let t = start;
  return { now: () => t, add: (ms) => (t += ms) };
}

/** A fetch that answers per model from a table of functions, recording which models were asked. */
function fakeFetch(table, calls = []) {
  return async (url, init) => {
    const model = JSON.parse(init.body).model;
    calls.push(model);
    return table[model](url, init);
  };
}
const ok = (text) => () =>
  new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const err = (status, body) => () => new Response(body, { status });

/** What every call here says: who, what for, and that somebody waits. */
const said = { app: "DEMO", feature: "reading", priority: "waiting", env: ENV };
const question = [{ role: "user", content: "hi" }];

test("the links are asked in the product's order, whichever served faster, and the answer says who wrote it", async () => {
  const m = createTurnMemory();
  m.served(small, 100);
  m.served(big, 9000);
  // A chat turn would ask the fast one first; a chain arranged by quality must not.
  assert.equal(names(planTurn([big, small, other], m))[0], "small");
  assert.deepEqual(names(planTurn([big, small, other], m, { keepOrder: true })), [
    "big",
    "small",
    "other",
  ]);

  const calls = [];
  const answer = await ask({
    ...said,
    chain: [big, small, other],
    memory: m,
    messages: question,
    fetchImpl: fakeFetch({ big: ok("hello") }, calls),
  });
  assert.equal(answer.text, "hello");
  assert.equal(answer.id, "groq/big");
  assert.deepEqual(answer.skipped, []);
  assert.deepEqual(calls, ["big"]);
});

test("a link that refused is left out by the next call, until the wait it named is over", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const calls = [];
  const fetchImpl = fakeFetch({ big: err(429, MINUTE), small: ok("from small") }, calls);
  const once = () =>
    ask({ ...said, chain: [big, small], memory: m, now: c.now, messages: question, fetchImpl });

  const first = await once();
  assert.equal(first.id, "groq/small");
  assert.deepEqual(
    first.skipped.map((s) => [s.link.model, s.kind]),
    [["big", "busy"]],
  );
  assert.deepEqual(calls, ["big", "small"]);

  c.add(1000);
  await once();
  assert.deepEqual(calls, ["big", "small", "small"], "the refusing link costs no second request");

  c.add(5000);
  await once();
  assert.deepEqual(calls, ["big", "small", "small", "big", "small"], "asked again once it is back");
});

test("by default only a link's limits are kept: one that answered empty or failed is asked again by the next call", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const calls = [];
  const table = { big: ok(""), small: ok("from small") };
  const fetchImpl = fakeFetch(table, calls);
  const once = () =>
    ask({ ...said, chain: [big, small], memory: m, now: c.now, messages: question, fetchImpl });

  // The answer still says what happened to the link, so the caller can report it.
  const first = await once();
  assert.deepEqual(
    first.skipped.map((s) => [s.link.model, s.kind]),
    [["big", "empty"]],
  );
  assert.equal(m.benchedUntil(big), 0, "an empty answer to this call is not held against the link");
  c.add(1000);
  table.big = err(500, "boom");
  await once();
  assert.equal(m.benchedUntil(big), 0, "nor is an error");
  c.add(1000);
  await once();
  assert.deepEqual(calls, ["big", "small", "big", "small", "big", "small"]);
});

test("a limit is kept whatever the call remembers: the day's free requests being spent", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const free = {
    provider: { ...openrouter, models: ["thinker:free"] },
    model: "thinker:free",
  };
  const calls = [];
  const fetchImpl = fakeFetch(
    {
      "thinker:free": err(429, "Rate limit exceeded: free-models-per-day. Add credits to go on."),
      small: ok("from small"),
    },
    calls,
  );
  const once = () =>
    ask({ ...said, chain: [free, small], memory: m, now: c.now, messages: question, fetchImpl });

  await once();
  assert.equal(m.freeDaySpent(free), true);
  c.add(60 * 60_000);
  await once();
  assert.deepEqual(
    calls,
    ["thinker:free", "small", "small"],
    "not asked again that day: there even a refusal costs a request",
  );
});

test("a call that keeps limits only forgives no bench either: that is for whoever set it", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  // A chat turn got an empty answer from the link and benched it.
  m.failed(big, new Error("200 with empty content: the model produced no output"));
  const until = m.benchedUntil(big);
  assert.ok(until > c.now());
  const fetchImpl = fakeFetch({ big: ok("from big") });
  const base = { ...said, chain: [big], memory: m, now: c.now, messages: question, fetchImpl };

  // Nothing else is left to ask, so somebody waiting is still given the link, and it answers.
  assert.equal((await ask(base)).text, "from big");
  assert.equal(m.benchedUntil(big), until);
  assert.equal((await ask({ ...base, remember: "faults" })).text, "from big");
  assert.equal(m.benchedUntil(big), 0, "whoever keeps faults also forgives them");
});

test('with remember: "faults" a link that answered empty sits out, and a long answer does not make a link read as slow', async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const calls = [];
  const fetchImpl = fakeFetch({ big: ok(""), small: ok("from small") }, calls);
  const once = () =>
    ask({
      ...said,
      remember: "faults",
      chain: [big, small],
      memory: m,
      now: c.now,
      messages: question,
      fetchImpl,
    });

  const first = await once();
  assert.deepEqual(
    first.skipped.map((s) => [s.link.model, s.kind]),
    [["big", "empty"]],
  );
  c.add(1000);
  await once();
  assert.deepEqual(calls, ["big", "small", "small"]);
  // The answer was read whole: how fast its first word came is not known, so nothing is recorded.
  assert.equal(m.latency(small), null);
});

test("a call nobody waits for steps back when every link is refusing and asks nobody; a person waiting is still tried", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const refused = (link, retryAfter) =>
    new LinkFailure(link, "429 try again", { status: 429, kind: "capacity", retryAfter });
  m.failed(big, refused(big, 60));
  m.failed(small, refused(small, 9));
  const calls = [];
  const fetchImpl = fakeFetch({ big: ok("from big"), small: ok("from small") }, calls);
  const base = { ...said, chain: [big, small], memory: m, now: c.now, messages: question };

  const job = await ask({ ...base, priority: "background", fetchImpl }).catch((e) => e);
  assert.ok(job instanceof TurnUnanswered);
  assert.equal(job.reason, "deferred");
  assert.equal(job.retryAt, c.now() + 9000, "it says when the first link is back");
  assert.deepEqual(calls, []);

  // Somebody waiting gets the refusing links asked again, the first one back first.
  const person = await ask({ ...base, fetchImpl });
  assert.equal(person.id, "groq/small");
  assert.deepEqual(calls, ["small"]);
});

test("a call nobody waits for leaves alone a link another app on this machine just saw refuse", async () => {
  const c = clock();
  const dir = mkdtempSync(join(tmpdir(), "ai-usage-ask-"));
  writeFileSync(
    join(dir, "2026-12-28.jsonl"),
    JSON.stringify({
      t: c.now() - 30_000,
      app: "OTHER",
      provider: "groq",
      model: "big",
      outcome: "failed",
      status: 429,
      paid: false,
      byok: false,
    }) + "\n",
  );
  // The sink keeps this test's own calls out of that file.
  setUsageSink(() => {});
  const env = { ...ENV, AI_USAGE_DIR: dir };
  const calls = [];
  const fetchImpl = fakeFetch({ big: ok("from big"), small: ok("from small") }, calls);
  const base = { ...said, env, chain: [big, small], now: c.now, messages: question, fetchImpl };

  const job = await ask({
    ...base,
    memory: createTurnMemory({ now: c.now }),
    priority: "background",
  });
  assert.equal(job.id, "groq/small");
  const person = await ask({ ...base, memory: createTurnMemory({ now: c.now }) });
  assert.equal(person.id, "groq/big");
  assert.deepEqual(calls, ["small", "big"]);
});

test("every link asked is written down with who asked, what for, and whether somebody waited", async () => {
  const seen = [];
  setUsageSink((e) => seen.push(e));
  const fetchImpl = fakeFetch({ big: ok("done") });
  const base = { ...said, chain: [big], messages: question, fetchImpl };
  await ask({ ...base, memory: createTurnMemory(), feature: "caption", priority: "background" });
  await ask({ ...base, memory: createTurnMemory() });
  assert.deepEqual(
    seen.map((e) => [e.app, e.feature, e.background ?? false, e.model, e.outcome]),
    [
      ["DEMO", "caption", true, "big", "served"],
      ["DEMO", "reading", false, "big", "served"],
    ],
  );
});

test("an error for a call that asked nobody says so, and does not send the reader looking for a key", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const refused = (link, retryAfter) =>
    new LinkFailure(link, "429 try again", { status: 429, kind: "capacity", retryAfter });
  m.failed(big, refused(big, 60));
  m.failed(small, refused(small, 9));
  const calls = [];
  const fetchImpl = fakeFetch({ big: ok("from big"), small: ok("from small") }, calls);
  const base = { ...said, memory: m, now: c.now, messages: question, fetchImpl };

  const job = await ask({ ...base, chain: [big, small], priority: "background" }).catch((e) => e);
  assert.equal(job.reason, "deferred");
  assert.equal(
    job.message,
    "No link was asked: nobody waits for this call, and the links are at their limit or were just refused elsewhere." +
      ` The first is back at ${new Date(c.now() + 9000).toISOString()}.`,
  );
  assert.deepEqual(calls, []);

  // A server without any link is the one case the inherited text is true of.
  const none = await ask({ ...base, chain: [] }).catch((e) => e);
  assert.equal(none.reason, "failed");
  assert.match(none.message, /every provider is missing its key/);

  // And links that were asked and failed are named, as before.
  const all = await ask({
    ...base,
    memory: createTurnMemory({ now: c.now }),
    chain: [big],
    fetchImpl: fakeFetch({ big: err(500, "boom") }),
  }).catch((e) => e);
  assert.equal(all.reason, "failed");
  assert.match(all.message, /^All 1 link\(s\) failed — groq\/big: /);
});

test("when every link refuses, the error says the allowance is taken and when the first is back", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const calls = [];
  const error = await ask({
    ...said,
    chain: [big, small],
    memory: m,
    now: c.now,
    messages: question,
    fetchImpl: fakeFetch({ big: err(429, MINUTE), small: err(429, MINUTE) }, calls),
  }).catch((e) => e);
  assert.ok(error instanceof TurnUnanswered);
  assert.ok(error instanceof ChainExhaustedError, "code that caught the old error still does");
  assert.equal(error.reason, "crowded");
  assert.equal(error.failures.length, 2);
  assert.equal(error.retryAt, c.now() + 4000);
  assert.deepEqual(calls, ["big", "small"]);
});

test("links that fail for another reason end as failed, and so does a server without any link", async () => {
  const broken = await ask({
    ...said,
    chain: [big, small],
    memory: createTurnMemory(),
    messages: question,
    fetchImpl: fakeFetch({ big: err(500, "boom"), small: err(500, "boom") }),
  }).catch((e) => e);
  assert.ok(broken instanceof TurnUnanswered);
  assert.equal(broken.reason, "failed");
  assert.equal(broken.failures.length, 2);

  let asked = 0;
  const none = await ask({
    ...said,
    chain: [],
    memory: createTurnMemory(),
    messages: question,
    fetchImpl: async () => {
      asked++;
      return ok("never")();
    },
  }).catch((e) => e);
  assert.ok(none instanceof TurnUnanswered);
  assert.equal(none.reason, "failed");
  assert.equal(asked, 0);
});

test("a caller who left is not held against the link", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  const controller = new AbortController();
  const calls = [];
  const error = await ask({
    ...said,
    chain: [big, small],
    memory: m,
    now: c.now,
    messages: question,
    signal: controller.signal,
    fetchImpl: async (url, init) => {
      calls.push(JSON.parse(init.body).model);
      controller.abort();
      throw new Error("This operation was aborted");
    },
  }).catch((e) => e);
  assert.ok(error instanceof TurnUnanswered);
  assert.deepEqual(calls, ["big"], "the walk stops: nobody is waiting any more");
  assert.equal(m.benchedUntil(big), 0);
  assert.deepEqual(names(planTurn([big, small], m, { now: c.now(), keepOrder: true })), [
    "big",
    "small",
  ]);
});

test("a reader's own key is asked whatever the deployment's link of the same name just did", async () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  m.failed(
    big,
    new LinkFailure(big, "429 try again", { status: 429, kind: "capacity", retryAfter: 60 }),
  );
  const own = { provider: { ...groq, keyEnv: "READER_KEY", byok: true }, model: "big" };
  const calls = [];
  const fetchImpl = fakeFetch({ big: ok("from the reader's key") }, calls);
  const base = {
    ...said,
    env: { ...ENV, READER_KEY: "r" },
    chain: [own],
    memory: m,
    now: c.now,
    messages: question,
    fetchImpl,
  };

  // Even a job nobody waits for: the key is the reader's, the shared allowance is not touched.
  const answer = await ask({ ...base, priority: "background" });
  assert.equal(answer.text, "from the reader's key");
  assert.deepEqual(calls, ["big"]);
  // And its answer forgives nothing on the deployment's own link.
  assert.deepEqual(names(planTurn([big], m, { now: c.now(), priority: "background" })), []);
});

test("what complete() refuses for its own reasons passes through unchanged: the spend rules", async () => {
  const bought = {
    provider: { ...groq, id: "vendor", keyEnv: "VENDOR_KEY", paid: true },
    model: "big",
  };
  let asked = 0;
  const error = await ask({
    ...said,
    env: { ...ENV, VENDOR_KEY: "v" },
    chain: [bought],
    memory: createTurnMemory(),
    messages: question,
    fetchImpl: async () => {
      asked++;
      return ok("never")();
    },
  }).catch((e) => e);
  assert.equal(error.name, "SpendLimitError");
  assert.equal(error instanceof TurnUnanswered, false);
  assert.equal(asked, 0);
});
