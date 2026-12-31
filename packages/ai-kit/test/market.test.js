/**
 * The market (src/market.ts). The sign-in answers have the shape Claude Code
 * 2.1.357 and Codex 0.171 write; names and addresses are made up.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AI_COMPANIES,
  AI_OFFERS,
  aiAccounts,
  aiOffer,
  alternatives,
  claudePlanWord,
  codexPlanWord,
  costOfWork,
  plansOf,
  priceWords,
  readBalance,
  staleOffers,
  typicalCost,
  usableIn,
} from "@bitbaum/ai-kit/market";
import { PRICE_LIST } from "@bitbaum/ai-kit";

const ids = (l) => l.map((o) => o.id);

test("every offer names the page it was read on and the day, and belongs to a company", () => {
  assert.equal(new Set(ids(AI_OFFERS)).size, AI_OFFERS.length);
  for (const o of AI_OFFERS) {
    assert.match(o.source, /^https:\/\//, o.id);
    assert.match(o.url, /^https:\/\//, o.id);
    assert.match(o.read, /^\d{4}-\d{2}-\d{2}$/, o.id);
    assert.ok(
      AI_COMPANIES.some((c) => c.id === o.company),
      o.id,
    );
  }
  for (const c of AI_COMPANIES)
    for (const url of [...Object.values(c.pages), c.claim?.url].filter(Boolean))
      assert.equal(new URL(url).protocol, "https:", c.id);
});

test("API money with a plan always says how it is claimed", () => {
  const withMoney = AI_OFFERS.filter((o) => o.credits);
  assert.ok(withMoney.length >= 5);
  for (const o of withMoney) assert.ok(AI_COMPANIES.find((c) => c.id === o.company).claim, o.id);
});

test("an old reading is named, a new one is not", () => {
  const day = Date.parse(AI_OFFERS[0].read);
  assert.equal(staleOffers(day + 10 * 86_400_000).length, 0);
  assert.equal(staleOffers(day + 60 * 86_400_000).length, AI_OFFERS.length);
});

// On 2026-12-28 two pages were opened for their new models and the rows already
// there kept their day of 2026-11-15, compared with nothing. A day says the
// page was read: then it says so for everything that names the page.
test("a page has one day: reading it again means comparing every row that names it", () => {
  const days = new Map();
  for (const r of [...AI_OFFERS, ...PRICE_LIST])
    days.set(r.source, (days.get(r.source) ?? new Set()).add(r.read));
  for (const [source, read] of days) assert.equal(read.size, 1, `${source}: ${[...read]}`);
});

test("a price is said as its page says it, and one that was not read is not guessed", () => {
  assert.equal(priceWords(aiOffer("claude-ultra")), "$200 a month");
  assert.equal(priceWords(aiOffer("chatgpt-plus")), "CHF 20 a month");
  assert.equal(priceWords(aiOffer("openrouter-free")), "free");
  assert.equal(priceWords(aiOffer("openai-key")), "paid for what is used");
  assert.equal(priceWords(aiOffer("chatgpt-pro-200")), null);
});

test("the plan is read as one word; whoever is signed in stays out of it", () => {
  const said = JSON.stringify({
    loggedIn: true,
    email: "anna@example.com",
    subscriptionType: "max",
    planTier: "max_20x",
  });
  assert.equal(claudePlanWord(`note\n${said}\n`), "max_20x");
  assert.equal(claudePlanWord('{"loggedIn":true,"subscriptionType":"pro"}'), "pro");
  assert.equal(claudePlanWord('{"planTier":"anna@example.com"}'), null);
  assert.equal(claudePlanWord("not signed in"), null);
  const claims = { "https://api.openai.com/auth": { chatgpt_plan_type: "plus" }, name: "Änna" };
  const token = `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;
  assert.equal(codexPlanWord(JSON.stringify({ tokens: { id_token: token } })), "plus");
  assert.equal(codexPlanWord("{}"), null);
  assert.equal(ids(plansOf("anthropic", "MAX_20X")).join(), "claude-ultra");
  assert.deepEqual(plansOf("anthropic", "max_99x"), [], "a new word is not forced into a plan");
});

test("a balance is the company's own answer, and the key goes to that company only", async () => {
  const asked = [];
  const answers =
    (body, ok = true) =>
    async (url, init) => {
      asked.push([url, init.headers.Authorization]);
      return new Response(JSON.stringify(body), { status: ok ? 200 : 401 });
    };
  const or = {
    data: {
      limit_remaining: null,
      usage_monthly: 1.5,
      free_model_daily_requests: { remaining: 48 },
    },
  };
  assert.deepEqual(await readBalance("openrouter", " k1 ", { fetchImpl: answers(or) }), {
    state: "told",
    left: [],
    spentThisMonth: 1.5,
    freeLeftToday: 48,
  });
  const ds = { balance_infos: [{ currency: "USD", total_balance: "110.50" }, { currency: "CNY" }] };
  assert.deepEqual((await readBalance("deepseek", "k2", { fetchImpl: answers(ds) })).left, [
    { amount: 110.5, currency: "USD" },
  ]);
  assert.deepEqual(asked, [
    ["https://openrouter.ai/api/v1/key", "Bearer k1"],
    ["https://api.deepseek.com/user/balance", "Bearer k2"],
  ]);
  assert.equal(
    (await readBalance("deepseek", "k", { fetchImpl: answers({}, false) })).state,
    "no-answer",
  );
  const none = await readBalance("anthropic", "k", { fetchImpl: () => assert.fail("asked") });
  assert.equal(none.state, "not-told");
  assert.match(none.page, /^https:\/\/platform\.claude\.com\//);
});

const have = aiAccounts({
  plans: [
    { company: "anthropic", word: null, saidBy: "Claude Code on a server" },
    { company: "anthropic", word: "max_20x", saidBy: "Claude Code on Anna's laptop" },
    { company: "openai", word: "plus", saidBy: "Codex on Anna's laptop" },
    { company: "cursor", word: "team_of_ten", saidBy: "Cursor on Anna's laptop" },
  ],
  keys: ["deepseek"],
  balances: { deepseek: { state: "told", left: [{ amount: 2, currency: "USD" }] } },
});
const at = (id) => have.find((a) => a.company.id === id);

test("what a person has: the plan, its API money, and who said so", () => {
  assert.deepEqual(have.map((a) => a.company.id).sort(), [
    "anthropic",
    "cursor",
    "deepseek",
    "openai",
  ]);
  assert.equal(at("anthropic").plan.name, "Claude Ultra (Max 20x)");
  assert.equal(at("anthropic").saidBy, "Claude Code on Anna's laptop");
  assert.equal(at("anthropic").credits.usd, 200);
  const [pro] = aiAccounts({ plans: [{ company: "openai", word: "pro", saidBy: "Codex" }] });
  assert.equal(pro.plan, null, "three plans answer to this word: none is claimed");
  assert.equal(pro.couldBe.length, 3);
  assert.deepEqual([pro.credits.usd, pro.credits.atLeast], [100, true]);
  assert.equal(at("openai").credits, null, "Plus brings no API money");
  assert.deepEqual([at("cursor").plan, at("cursor").planWord], [null, "team_of_ten"]);
  assert.equal(at("deepseek").balance.state, "told");
});

test("alternatives: only what the product may use, by cost, and not what is there already", () => {
  const here = alternatives(have, "computer");
  assert.equal(here[0].id, "openrouter-free");
  assert.ok(!ids(here).includes("deepseek-key") && !ids(here).includes("claude-pro"));
  assert.ok(!ids(here).includes("grok-super"), "xAI let only named programs in");
  const cost = here.map((o) =>
    o.price === null ? (o.typical?.from.usd ?? 0.99) : (o.price?.amount ?? Infinity),
  );
  assert.deepEqual(
    cost,
    cost.toSorted((a, b) => a - b),
    "nothing but the cost decides the order",
  );
  const key = (id) => here.find((o) => o.id === id);
  assert.equal(key("google-key").typical.from.usd <= key("google-key").typical.to.usd, true);
  assert.equal(key("mistral-key").typical, undefined, "a price nobody read is not guessed");
  assert.ok(ids(here).indexOf("mistral-key") > ids(here).indexOf("google-key"));
  const unknown = aiAccounts({ plans: [{ company: "openai", word: null, saidBy: "ChatGPT" }] });
  assert.ok(
    alternatives(unknown, "computer").every((o) => o.company !== "openai" || o.kind === "key"),
    "signed in on a plan nobody named: no second one is offered",
  );
  // A hosted app may use no plan of the person's: keys and free models are left.
  assert.ok(alternatives([], "hosted").every((o) => o.kind !== "plan"));
  assert.ok(alternatives([], "computer").some((o) => o.id === "chatgpt-plus"));
  assert.equal(usableIn(aiOffer("google-ultra"), "computer"), false);
});

test("the same work at every priced model, the cheapest first", () => {
  const all = costOfWork(100_000, 25_000);
  assert.ok(all.length > 5);
  assert.deepEqual(
    all.map((m) => m.usd),
    all.map((m) => m.usd).toSorted((a, b) => a - b),
  );
  const one = [
    { provider: "x", model: "m", input: 4, output: 20, source: "https://x", read: "2026-12-28" },
  ];
  assert.equal(costOfWork(100_000, 25_000, one)[0].usd, 0.9);
});

test("one question at one company, from its cheapest model to its dearest", () => {
  const t = typicalCost("openai");
  assert.deepEqual(t.from, { model: "gpt-6-luna", usd: 0.001 });
  assert.ok(t.to.usd > t.from.usd);
  assert.equal(typicalCost("groq"), null);
});
