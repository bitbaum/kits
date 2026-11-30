/**
 * Whose model answers, and whose money a call spends. Each test pins one rule
 * that was Heidi's own before it was here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  checkOwnKey,
  chooseChain,
  pickableModels,
  preferFirst,
  readOwnKey,
  redactKeys,
} from "@bitbaum/ai-kit/choice";

const provider = (id, extra = {}) => ({
  id,
  baseUrl: `https://${id}.example/v1`,
  keyEnv: `${id.toUpperCase()}_KEY`,
  models: [],
  dailyTokens: 1000,
  ...extra,
});
const free = [
  { provider: provider("one"), model: "free/a" },
  { provider: provider("two"), model: "free/b" },
];
const paid = { provider: provider("shop", { paid: true }), model: "paid/strong" };
const env = { ONE_KEY: "ours" };
const own = { vendor: "groq", key: "gsk_EXAMPLENOTREAL", model: "their/model" };

test("a reader's key is read in the sheet's shape and in ai-kit's", () => {
  assert.deepEqual(readOwnKey(own), {
    vendor: "groq",
    apiKey: "gsk_EXAMPLENOTREAL",
    model: "their/model",
  });
  assert.equal(readOwnKey({ vendor: "groq", apiKey: own.key, model: "m" })?.model, "m");
});

test("a vendor outside the closed list is not a key, whatever it names", () => {
  for (const vendor of ["http://169.254.169.254/latest", "localhost", "evil.example", ""])
    assert.equal(readOwnKey({ ...own, vendor }), null, vendor);
});

test("a key with a line break or a space, an absurd length, or no model is refused", () => {
  assert.equal(readOwnKey({ ...own, key: "gsk_EXAMPLE\r\nX-Evil: 1" }), null);
  assert.equal(readOwnKey({ ...own, key: "gsk_EXAMPLE more" }), null);
  assert.equal(readOwnKey({ ...own, key: "s".repeat(401) }), null);
  assert.equal(readOwnKey({ ...own, key: "short" }), null);
  assert.equal(readOwnKey({ ...own, model: "" }), null);
  assert.equal(readOwnKey({ ...own, model: "m".repeat(201) }), null);
  assert.equal(readOwnKey(undefined), null);
  assert.equal(readOwnKey("gsk_EXAMPLENOTREAL"), null);
});

test("a reader's own key replaces the chain: one link, theirs, and nothing of ours behind it", () => {
  const chosen = chooseChain({ free, env, own, plan: [paid], entitled: true, prefer: "free/b" });
  assert.equal(chosen.by, "own");
  assert.equal(chosen.chain.length, 1);
  assert.equal(chosen.chain[0].model, "their/model");
  assert.equal(chosen.chain[0].provider.byok, true);
  assert.equal(chosen.env[chosen.chain[0].provider.keyEnv], "gsk_EXAMPLENOTREAL");
});

test("the reader's key never reaches the deployment's env", () => {
  chooseChain({ free, env, own });
  assert.deepEqual(env, { ONE_KEY: "ours" });
});

test("the plan's model answers a reader who holds the plan, with the free chain behind it", () => {
  const chosen = chooseChain({ free, env, plan: [paid], entitled: true });
  assert.equal(chosen.by, "plan");
  assert.deepEqual(
    chosen.chain.map((l) => l.model),
    ["paid/strong", "free/a", "free/b"],
  );
});

test("a request cannot give itself the plan: without `entitled` the paid link is not in the chain", () => {
  const chosen = chooseChain({ free, env, plan: [paid], prefer: "paid/strong" });
  assert.equal(chosen.by, "free");
  assert.ok(!chosen.chain.some((l) => l.provider.paid));
});

test("a pick is tried first and the rest stays behind it", () => {
  assert.deepEqual(
    chooseChain({ free, env, prefer: "free/b" }).chain.map((l) => l.model),
    ["free/b", "free/a"],
  );
});

test("a pick the deployment does not run changes nothing, and a paid link is never moved up", () => {
  assert.deepEqual(
    preferFirst(free, "not/ours").map((l) => l.model),
    ["free/a", "free/b"],
  );
  assert.deepEqual(
    preferFirst([...free, paid], "paid/strong").map((l) => l.model),
    ["free/a", "free/b", "paid/strong"],
  );
});

test("only free models are offered as a pick, each once", () => {
  assert.deepEqual(pickableModels([...free, paid, free[0]]), ["free/a", "free/b"]);
});

test("key-shaped text is removed", () => {
  const said = redactKeys("Incorrect API key provided: sk-proj-abcdefgh1234, gsk_abcdefgh1234.");
  assert.ok(!said.includes("abcdefgh1234"));
  assert.match(said, /<key>/);
});

test("the check refuses what is not a vendor and a key, without asking anybody", async () => {
  let asked = 0;
  const fetchImpl = async () => {
    asked++;
    return new Response("{}", { status: 200 });
  };
  for (const body of [
    null,
    {},
    { vendor: "evil.example", key: own.key },
    { vendor: "groq", key: "x" },
  ]) {
    const res = await checkOwnKey(body, { fetchImpl });
    assert.equal(res.status, 400);
    assert.equal(res.body.ok, false);
  }
  assert.equal(asked, 0);
});

test("the check passes on a vendor's refusal in its words, without the key", async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ error: { message: "Invalid API Key gsk_EXAMPLENOTREAL" } }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  const res = await checkOwnKey({ vendor: "groq", key: "gsk_EXAMPLENOTREAL" }, { fetchImpl });
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, false);
  assert.equal(res.body.reachable, true);
  assert.ok(!res.body.message.includes("EXAMPLENOTREAL"));
});

test("a vendor that cannot be reached is not a bad key", async () => {
  const fetchImpl = async () => {
    throw new Error("network");
  };
  const res = await checkOwnKey({ vendor: "groq", key: "gsk_EXAMPLENOTREAL" }, { fetchImpl });
  assert.equal(res.body.ok, false);
  assert.equal(res.body.reachable, false);
});
