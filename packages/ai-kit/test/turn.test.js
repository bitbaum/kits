/**
 * The turn: which link is asked first, for how long, what is remembered, and
 * who steps back. Taken from Heidi's chat, whose tests these were.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  ChainExhaustedError,
  LinkFailure,
  TurnUnanswered,
  createTurnMemory,
  fleetBusy,
  planTurn,
  runTurn,
  walkWithBudget,
} from "@bitbaum/ai-kit";

const link = (id, model, extra = {}) => ({
  provider: { id, baseUrl: "https://x.invalid", keyEnv: "K", models: [model], ...extra },
  model,
});
const big = link("groq", "big");
const small = link("groq", "small");
const slow = link("openrouter", "thinker:free");
const other = link("openrouter", "other:free");
const paid = link("vendor", "bought", { paid: true });
const names = (links) => links.map((l) => l.model);
const busy = (l, retryAfter = 60) =>
  new LinkFailure(l, "429 try again", { status: 429, kind: "capacity", retryAfter });
const empty = (l) => new LinkFailure(l, "200 with empty content");

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, add: (ms) => (t += ms) };
}

test("with no history the chain keeps its order, and each link is asked once", () => {
  const m = createTurnMemory();
  assert.deepEqual(names(planTurn([big, small, big, slow], m)), ["big", "small", "thinker:free"]);
});

test("the link that serves fastest goes first; the rating decides before speed", () => {
  const m = createTurnMemory();
  m.served(small, 800);
  m.served(big, 9000);
  assert.deepEqual(names(planTurn([big, small], m)), ["small", "big"]);
  const standing = (model) => (model === "big" ? 0 : 1);
  assert.deepEqual(names(planTurn([big, small], m, { standing })), ["big", "small"]);
});

test("a link that answered empty sits out, longer with each strike, and is forgiven when it serves", () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  assert.equal(m.failed(slow, empty(slow)), "empty");
  assert.deepEqual(names(planTurn([slow, big], m, { now: c.now() })), ["big"]);
  const first = m.benchedUntil(slow) - c.now();
  m.failed(slow, empty(slow));
  assert.equal(m.benchedUntil(slow) - c.now(), first * 2);
  m.served(slow, 500);
  assert.equal(m.benchedUntil(slow), 0);
});

test("a refusing link stays out for the wait it named; when all refuse, the free ones are asked again, soonest first", () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  assert.equal(m.failed(big, busy(big, 9)), "busy");
  assert.deepEqual(names(planTurn([big, small], m, { now: c.now() })), ["small"]);
  m.failed(small, busy(small, 4));
  assert.deepEqual(names(planTurn([big, small], m, { now: c.now() })), ["small", "big"]);
  c.add(10_000);
  assert.deepEqual(names(planTurn([big, small], m, { now: c.now() })), ["big", "small"]);
});

test("a link whose refusal costs a request of the day is never asked just in case", () => {
  const c = clock();
  const m = createTurnMemory({ now: c.now });
  for (const l of [big, slow, other]) m.failed(l, busy(l));
  assert.deepEqual(names(planTurn([big, slow, other], m, { now: c.now() })), ["big"]);
  assert.deepEqual(names(planTurn([slow, other], m, { now: c.now() })), []);
});

test("free before paid before the last resort; quick before thinkers when a line is waited for; the pick first", () => {
  const m = createTurnMemory();
  const lastResort = (l) => l.model === "other:free";
  assert.deepEqual(names(planTurn([other, paid, slow, big], m, { lastResort })), [
    "thinker:free",
    "big",
    "bought",
    "other:free",
  ]);
  assert.deepEqual(names(planTurn([slow, big, small], m, { quickFirst: true })), [
    "big",
    "small",
    "thinker:free",
  ]);
  assert.deepEqual(names(planTurn([big, small, slow], m, { pin: "small" }))[0], "small");
});

test("an output limit a refusal named is remembered for that link only", () => {
  const m = createTurnMemory();
  m.failed(
    small,
    new LinkFailure(
      small,
      "429 size: output tokens per minute (OTPM): Limit 1000, Requested 1400",
      {
        status: 429,
        kind: "size",
      },
    ),
  );
  assert.equal(m.cap(small, 1400), 1000);
  assert.equal(m.cap(small, 600), 600);
  assert.equal(m.cap(big, 1400), 1400);
  assert.equal(m.cap(small, undefined), undefined);
});

test("a brought key's failure is not remembered against the deployment's link", () => {
  const m = createTurnMemory();
  const own = link("groq", "big", { byok: true });
  m.failed(own, busy(own));
  assert.deepEqual(names(planTurn([big], m)), ["big"]);
  assert.equal(m.cooldown.cooling().length, 0);
});

test("the walk gives each link its limit, the last one what is left, and stops at the budget", async () => {
  const c = clock();
  const given = [];
  const attempt = async (l, timeoutMs) => {
    given.push([l.model, timeoutMs]);
    c.add(timeoutMs);
    throw new Error("no response within the limit");
  };
  await assert.rejects(
    walkWithBudget({ links: [big, slow, small], budgetMs: 40_000, attempt, now: c.now }),
    ChainExhaustedError,
  );
  assert.deepEqual(given, [
    ["big", 10_000],
    ["thinker:free", 20_000],
    ["small", 10_000],
  ]);
  given.length = 0;
  const c2 = clock();
  const hang = async (l, timeoutMs) => {
    given.push(l.model);
    c2.add(timeoutMs);
    throw new Error("timeout");
  };
  await assert.rejects(
    walkWithBudget({
      links: [big, small, slow, other],
      budgetMs: 12_000,
      attempt: hang,
      now: c2.now,
    }),
  );
  assert.deepEqual(given, ["big", "small"], "nothing is started with under two seconds left");
});

test("a turn is answered by the next link, says who wrote it, and remembers the one that failed", async () => {
  const m = createTurnMemory();
  const asked = [];
  const ask = (opts = {}) =>
    runTurn({
      chain: [big, small],
      memory: m,
      maxTokens: 600,
      ...opts,
      attempt: async (l, { maxTokens }, turn) => {
        asked.push([l.model, maxTokens]);
        if (l.model === "big") {
          const e = busy(l);
          turn.failed(l, e);
          throw e;
        }
        return "hello";
      },
    });
  const r = await ask();
  assert.equal(r.value, "hello");
  assert.equal(r.link.model, "small");
  assert.deepEqual(
    r.skipped.map((s) => [s.link.model, s.kind]),
    [["big", "busy"]],
  );
  asked.length = 0;
  await ask();
  assert.deepEqual(asked, [["small", 600]], "the refusing link is not asked again");
});

test("a turn nobody could answer says whether it was crowded or broken", async () => {
  const fail = (make) => async (l, _ask, turn) => {
    const e = make(l);
    turn.failed(l, e);
    throw e;
  };
  const crowded = await runTurn({
    chain: [big, small],
    memory: createTurnMemory(),
    attempt: fail(busy),
  }).catch((e) => e);
  assert.ok(crowded instanceof TurnUnanswered);
  assert.equal(crowded.reason, "crowded");
  assert.ok(crowded.retryAt > Date.now());
  const broken = await runTurn({
    chain: [big],
    memory: createTurnMemory(),
    attempt: fail(empty),
  }).catch((e) => e);
  assert.equal(broken.reason, "failed");
  assert.equal(broken.failures.length, 1);
});

test("the pick is never replaced when the caller says stay; a fatal error ends the turn at once", async () => {
  const asked = [];
  const attempt = async (l) => {
    asked.push(l.model);
    throw new Error("down");
  };
  await runTurn({
    chain: [big, small, slow],
    memory: createTurnMemory(),
    pin: "small",
    within: "link",
    attempt,
  }).catch(() => {});
  assert.deepEqual(asked, ["small"]);
  asked.length = 0;
  await runTurn({
    chain: [slow, big, small],
    memory: createTurnMemory(),
    pin: "small",
    within: "provider",
    attempt,
  }).catch(() => {});
  assert.deepEqual(asked.sort(), ["big", "small"]);
  asked.length = 0;
  const ran = new Error("a tool already ran");
  const out = await runTurn({
    chain: [big, small],
    memory: createTurnMemory(),
    fatal: (e) => e === ran,
    attempt: async (l) => {
      asked.push(l.model);
      throw ran;
    },
  }).catch((e) => e);
  assert.equal(out, ran);
  assert.deepEqual(asked, ["big"]);
});

test("a background call steps back when a link is refusing, here or in another app on the machine", async () => {
  const c = clock(Date.UTC(2026, 11, 25, 12));
  const m = createTurnMemory({ now: c.now });
  m.failed(big, busy(big));
  let asked = 0;
  const attempt = async () => {
    asked++;
    return "caption";
  };
  const here = await runTurn({
    chain: [big],
    memory: m,
    priority: "background",
    now: c.now,
    env: { AI_USAGE_DIR: "off" },
    attempt,
  }).catch((e) => e);
  assert.equal(here.reason, "deferred");
  assert.equal(asked, 0);

  const dir = mkdtempSync(join(tmpdir(), "ai-usage-"));
  const line = (o) =>
    JSON.stringify({ app: "OTHER", provider: "groq", paid: false, byok: false, ...o });
  writeFileSync(
    join(dir, "2026-12-25.jsonl"),
    [
      line({ t: c.now() - 30_000, model: "small", outcome: "failed", status: 429 }),
      line({ t: c.now() - 90_000, model: "big", outcome: "failed", status: 429 }),
      line({ t: c.now() - 20_000, model: "big", outcome: "served" }),
      line({ t: c.now() - 10 * 60_000, model: "old", outcome: "failed", status: 429 }),
    ].join("\n") + "\n",
  );
  const env = { AI_USAGE_DIR: dir };
  assert.deepEqual([...fleetBusy(env, c.now())], ["groq/small"]);
  const fresh = createTurnMemory({ now: c.now });
  const there = await runTurn({
    chain: [small],
    memory: fresh,
    priority: "background",
    now: c.now,
    env,
    attempt,
  }).catch((e) => e);
  assert.equal(there.reason, "deferred");
  const waiting = await runTurn({ chain: [small], memory: fresh, now: c.now, env, attempt });
  assert.equal(waiting.value, "caption", "somebody waiting is still served");
});

test("told to stay with a pick that is not there, the turn ends as gone and asks nobody", async () => {
  let asked = 0;
  const attempt = async () => {
    asked++;
    return "online";
  };
  const local = link("ollama", "mine");
  for (const opts of [
    { chain: [big, small], pin: "mine", within: "link" },
    { chain: [big, small], pin: "mine", within: "provider" },
    { chain: [local, big], within: "link" },
  ]) {
    const out = await runTurn({ ...opts, memory: createTurnMemory(), attempt }).catch((e) => e);
    assert.ok(out instanceof TurnUnanswered);
    assert.equal(out.reason, "gone");
    // Nobody was asked, and the log says why: not that a key is missing.
    assert.equal(
      out.message,
      "No link was asked: the model this turn was to stay with is not in the chain.",
    );
  }
  assert.equal(asked, 0);
});

test("a pick written as provider/model is that vendor's, not another's model of the same name", async () => {
  const mine = link("ollama", "big");
  const asked = [];
  await runTurn({
    chain: [big, mine],
    memory: createTurnMemory(),
    pin: "ollama/big",
    within: "link",
    attempt: async (l) => asked.push(l.provider.id),
  });
  assert.deepEqual(asked, ["ollama"]);
});

test("a limit the caller set holds for a single link; speed is remembered from the first word", async () => {
  const c = clock();
  const local = link("ollama", "mine");
  let given = 0;
  const m = createTurnMemory({ now: c.now });
  const r = await runTurn({
    chain: [local],
    memory: m,
    now: c.now,
    budgetMs: 120_000,
    linkMs: () => 90_000,
    attempt: async (_l, { timeoutMs }, turn) => {
      given = timeoutMs;
      c.add(800);
      turn.alive();
      c.add(60_000);
      return "after tools";
    },
  });
  assert.equal(given, 90_000);
  assert.equal(r.ms, 800);
  assert.equal(m.latency(local), 800);
});

test("an error the attempt only threw is still learned from; one the caller calls fatal is not", async () => {
  const m = createTurnMemory();
  const refused = Object.assign(new Error("HTTP 429 rate limit"), { status: 429 });
  const out = await runTurn({
    chain: [big],
    memory: m,
    attempt: async () => {
      throw refused;
    },
  }).catch((e) => e);
  assert.equal(out.reason, "crowded");
  assert.ok(m.benchedUntil(big) > Date.now(), "it sits out although nobody reported it");

  const m2 = createTurnMemory();
  const stopped = new Error("This operation was aborted");
  await runTurn({
    chain: [big],
    memory: m2,
    fatal: (e) => e === stopped,
    attempt: async () => {
      throw stopped;
    },
  }).catch(() => {});
  assert.equal(m2.benchedUntil(big), 0, "pressing Stop is not the model's fault");
});

test("once the free day is spent, no link drawing on it is asked until the next day; known limits can be handed in", () => {
  const c = clock(Date.UTC(2026, 11, 25, 12));
  const m = createTurnMemory({ now: c.now, caps: { "groq/small": 1000 } });
  assert.equal(m.cap(small, 1400), 1000);
  m.failed(
    slow,
    new LinkFailure(slow, "429 Rate limit exceeded: free-models-per-day", {
      status: 429,
      kind: "daily",
    }),
  );
  assert.equal(m.freeDaySpent(other), true);
  assert.equal(m.freeDaySpent(big), false);
  assert.deepEqual(names(planTurn([slow, other, big], m, { now: c.now() })), ["big"]);
  c.add(13 * 3600_000);
  assert.equal(m.freeDaySpent(other), false);
});

// ---------------------------------------------------------------------------
// Hedging (`hedgeMs`). Live 2026-12-31 (Heidi): two free links that never spoke
// cost 20 s each before a third was asked. A silent link now gets company.
// ---------------------------------------------------------------------------

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new Error("aborted"));
    });
  });

test("hedge: a silent first link gets company, and the one that speaks first wins", async () => {
  const asked = [];
  let aborted = false;
  const started = Date.now();
  const done = await walkWithBudget({
    links: [slow, big, small],
    budgetMs: 10_000,
    hedgeMs: 30,
    attempt: async (link, _ms, alive, signal) => {
      asked.push(link.model);
      if (link === slow) {
        signal.addEventListener("abort", () => (aborted = true));
        await sleep(5_000, signal);
        return "late";
      }
      await sleep(10, signal);
      alive();
      await sleep(10, signal);
      return `from ${link.model}`;
    },
  });
  assert.equal(done.value, "from big");
  assert.equal(done.link, big);
  assert.deepEqual(asked, ["thinker:free", "big"], "the third link is never started");
  assert.equal(aborted, true, "the silent link is told to stop");
  assert.ok(Date.now() - started < 1_000, "not the silent link's whole limit");
});

test("hedge: a first link that speaks in time is never raced", async () => {
  const asked = [];
  const done = await walkWithBudget({
    links: [big, small],
    budgetMs: 10_000,
    hedgeMs: 50,
    attempt: async (link, _ms, alive, signal) => {
      asked.push(link.model);
      alive();
      await sleep(120, signal);
      return link.model;
    },
  });
  assert.equal(done.value, "big");
  assert.deepEqual(asked, ["big"], "speaking stops the hedge, however long the answer takes");
});

test("hedge: a failure moves on at once, and all failing is still ChainExhausted", async () => {
  const asked = [];
  const done = await walkWithBudget({
    links: [big, small],
    budgetMs: 10_000,
    hedgeMs: 5_000,
    attempt: async (link) => {
      asked.push(link.model);
      if (link === big) throw new Error("503");
      return "ok";
    },
  });
  assert.equal(done.value, "ok");
  assert.deepEqual(asked, ["big", "small"]);
  await assert.rejects(
    walkWithBudget({
      links: [big, small],
      budgetMs: 10_000,
      hedgeMs: 20,
      attempt: async () => {
        throw new Error("down");
      },
    }),
    (e) => e instanceof ChainExhaustedError && e.failures.length === 2,
  );
});

test("hedge: a link that lost the race is not held against it (runTurn)", async () => {
  const memory = createTurnMemory();
  const result = await runTurn({
    chain: [slow, big],
    keepOrder: true,
    memory,
    hedgeMs: 30,
    attempt: async (link, ask, turn) => {
      if (link === slow) {
        await sleep(5_000, ask.signal);
        return "late";
      }
      turn.alive();
      return "quick";
    },
  });
  assert.equal(result.value, "quick");
  assert.equal(memory.benchedUntil(slow), 0, "stopped, not slow: no bench");
  assert.deepEqual(result.skipped, []);
});
