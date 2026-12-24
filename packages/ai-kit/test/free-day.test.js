/**
 * OpenRouter counts refused requests against the account's free day, so a day
 * known to be spent must not be asked again: not by the next model, not by the
 * next call.
 */
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";

import { complete, freeDaySpent, resetFreeDay } from "@bitbaum/ai-kit";

const SPENT = JSON.stringify({
  error: { message: "Rate limit exceeded: free-models-per-day. Add 10 credits", code: 429 },
});
const groq = { id: "groq", baseUrl: "https://groq.invalid/v1", keyEnv: "G", models: ["big"] };
const router = {
  id: "openrouter",
  baseUrl: "https://or.invalid/v1",
  keyEnv: "O",
  models: ["a:free", "b:free"],
};
const chain = [
  { provider: router, model: "a:free" },
  { provider: router, model: "b:free" },
  { provider: groq, model: "big" },
];
const served = () =>
  new Response(JSON.stringify({ choices: [{ message: { content: "hello" } }] }), { status: 200 });

function ask({ body = SPENT, key = "o", links = chain, heard = [] } = {}) {
  const calls = [];
  const run = complete({
    chain: links,
    env: { G: "g", O: key },
    messages: [{ role: "user", content: "hi" }],
    onLinkFailure: (link, error) => heard.push([link.model, error.kind]),
    fetchImpl: async (_url, init) => {
      const { model } = JSON.parse(init.body);
      calls.push(model);
      return model === "big" ? served() : new Response(body, { status: 429 });
    },
  });
  return run.then((result) => ({ text: result.text, calls, heard }));
}

beforeEach(() => resetFreeDay());

test("a spent free day costs one request, however many calls follow", async () => {
  assert.deepEqual((await ask()).calls, ["a:free", "big"]);
  const next = await ask();
  assert.equal(next.text, "hello");
  assert.deepEqual(next.calls, ["big"]);
  assert.deepEqual(next.heard[0], ["a:free", "daily"], "the caller still hears why");
});

test("another key has its own day", async () => {
  await ask();
  assert.deepEqual((await ask({ key: "someone-else" })).calls, ["a:free", "big"]);
});

test("a busy model or a busy minute does not close the day", async () => {
  for (const body of ["a:free is temporarily rate-limited upstream", "free-models-per-min"]) {
    await ask({ body });
    assert.deepEqual((await ask({ body })).calls, ["a:free", "b:free", "big"], body);
  }
});

test("a brought key is never judged", async () => {
  const own = { provider: { ...router, byok: true }, model: "a:free" };
  await ask({ links: [own, chain[2]] });
  assert.deepEqual((await ask({ links: [own, chain[2]] })).calls, ["a:free", "big"]);
});

test("the day is new at UTC midnight", async () => {
  await ask();
  assert.equal(freeDaySpent(chain[0], "o"), true);
  assert.equal(freeDaySpent(chain[0], "o", Date.now() + 86_400_000), false);
});
