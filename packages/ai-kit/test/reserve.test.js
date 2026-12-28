/**
 * A free model kept for the app that needs it (src/reserve.ts).
 *
 * One free key serves every app on a machine and the vendor counts its day per
 * model, so the app with the longest prompts spends the strongest model's day
 * for all of them. Where one app needs that model and the others only ask it
 * first, the deployment keeps it: AI_RESERVED_MODELS. Pinned here: nothing
 * changes until the line is set; once it is, no other app asks the kept link,
 * by `usableChain` or by handing it to the walk; the owner, a reader's own key
 * and a paid link are never bound; and a typing mistake keeps nothing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ChainExhaustedError,
  RESERVED_MODELS_ENV,
  complete,
  freeChain,
  mayAsk,
  reservations,
  reservedFor,
  usableChain,
} from "@bitbaum/ai-kit";

const KEYS = { GROQ_API_KEY: "g", OPENROUTER_API_KEY: "o" };
const groqOf = (app) => freeChain(app).find((p) => p.id === "groq");
// Whatever every chain starts with today: the test follows the list, it does not pin an id.
const BEST = groqOf("ANY").models[0];
const KEPT_LINK = `groq/${BEST}`;
const KEPT = { ...KEYS, [RESERVED_MODELS_ENV]: `${KEPT_LINK}=HEIDI` };

const ids = (app, env) =>
  usableChain(freeChain(app), env).map((l) => `${l.provider.id}/${l.model}`);
const ok = (text) =>
  new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const recorder = (calls) => async (_url, init) => {
  calls.push(JSON.parse(init.body).model);
  return ok("served");
};
const ask = [{ role: "user", content: "hi" }];

test("the setting is AI_RESERVED_MODELS, and unset it keeps nothing: no chain changes", () => {
  assert.equal(RESERVED_MODELS_ENV, "AI_RESERVED_MODELS");
  assert.deepEqual(reservations(KEYS), []);
  assert.equal(ids("BIASLENS", KEYS)[0], KEPT_LINK);
  assert.deepEqual(ids("BIASLENS", KEYS), ids("HEIDI", KEYS));
  assert.equal(reservedFor({ provider: groqOf("LOKI"), model: BEST }, KEYS), null);
  assert.equal(mayAsk({ provider: groqOf("LOKI"), model: BEST }, "LOKI", KEYS), true);
});

test("the owner's chain is untouched; every other app's lacks exactly that link", () => {
  const before = ids("BIASLENS", KEYS);
  const without = before.filter((id) => id !== KEPT_LINK);
  assert.equal(without.length, before.length - 1);

  assert.deepEqual(ids("HEIDI", KEPT), before);
  assert.deepEqual(ids("BIASLENS", KEPT), without, "the rest keeps its order");
  assert.deepEqual(ids("AI", KEPT), without, "an app nobody named is not the owner");
});

test("apps are named as everywhere else: any case, an alias, several with +", () => {
  const env = { ...KEYS, [RESERVED_MODELS_ENV]: `${KEPT_LINK}=heidi+aoz-wohnen` };
  assert.deepEqual(reservations(env), [{ link: KEPT_LINK, apps: ["HEIDI", "AOZ"] }]);
  assert.equal(ids("HEIDI", env)[0], KEPT_LINK);
  assert.equal(ids("AOZ_BEGLEITUNG", env)[0], KEPT_LINK, "an alias is its app");
  assert.ok(!ids("LOKI", env).includes(KEPT_LINK));
});

test("a provider row built without a prefix is known by AI_APP_ID", () => {
  const bare = [
    {
      id: "groq",
      baseUrl: "https://groq.invalid/v1",
      keyEnv: "GROQ_API_KEY",
      models: [BEST, "the/next"],
      dailyTokens: 1000,
    },
  ];
  const models = (env) => usableChain(bare, env).map((l) => l.model);
  assert.deepEqual(models(KEPT), ["the/next"]);
  assert.deepEqual(models({ ...KEPT, AI_APP_ID: "heidi" }), [BEST, "the/next"]);
});

test("`provider/model` binds one vendor; a bare model id binds it wherever it is served", () => {
  const row = (id, keyEnv) => ({
    id,
    baseUrl: `https://${id}.invalid/v1`,
    keyEnv,
    models: ["shared/model"],
    dailyTokens: 1000,
    envPrefix: "LOKI",
  });
  const both = [row("groq", "GROQ_API_KEY"), row("elsewhere", "OPENROUTER_API_KEY")];
  const served = (spec) =>
    usableChain(both, { ...KEYS, [RESERVED_MODELS_ENV]: spec }).map((l) => l.provider.id);
  assert.deepEqual(served("groq/shared/model=HEIDI"), ["elsewhere"]);
  assert.deepEqual(served("shared/model=HEIDI"), []);
  assert.deepEqual(
    served("shared/model=HEIDI groq/shared/model=LOKI"),
    ["groq"],
    "the exact link decides before the bare id",
  );
});

test("several entries, by commas, spaces or lines; a link named twice collects its apps", () => {
  const env = { ...KEYS, [RESERVED_MODELS_ENV]: "groq/a=HEIDI, groq/b=LOKI\n groq/a=SOLON" };
  assert.deepEqual(reservations(env), [
    { link: "groq/a", apps: ["HEIDI", "SOLON"] },
    { link: "groq/b", apps: ["LOKI"] },
  ]);
});

test("an entry without both sides keeps nothing and locks nobody out", () => {
  for (const spec of ["", "   ", KEPT_LINK, `${KEPT_LINK}=`, "=HEIDI", `${KEPT_LINK}=+`, ",,"]) {
    const env = { ...KEYS, [RESERVED_MODELS_ENV]: spec };
    assert.deepEqual(reservations(env), [], JSON.stringify(spec));
    assert.equal(ids("BIASLENS", env)[0], KEPT_LINK, JSON.stringify(spec));
  }
});

test("a reader's own key and a paid link are never kept: neither draws on the shared free day", () => {
  const groq = groqOf("LOKI");
  assert.deepEqual(reservedFor({ provider: groq, model: BEST }, KEPT), ["HEIDI"]);
  assert.equal(mayAsk({ provider: groq, model: BEST }, "LOKI", KEPT), false);

  for (const provider of [
    { ...groq, byok: true },
    { ...groq, paid: true },
  ]) {
    assert.equal(reservedFor({ provider, model: BEST }, KEPT), null);
    assert.equal(mayAsk({ provider, model: BEST }, "LOKI", KEPT), true);
  }
});

test("the owner is the owner under any of its names; nobody is one without a name", () => {
  const link = { provider: groqOf("SHARED"), model: BEST };
  assert.equal(mayAsk(link, ["SHARED", "heidi"], KEPT), true);
  assert.equal(mayAsk(link, ["SHARED", undefined, null, ""], KEPT), false);
  assert.equal(mayAsk(link, undefined, KEPT), false);
});

test("a kept model pinned in front of the chain is never requested; the next link answers", async () => {
  const calls = [];
  const result = await complete({
    providers: freeChain("LOKI"),
    // "Use this model": a starting point (`chainFrom`), which puts it back in front.
    model: BEST,
    env: KEPT,
    messages: ask,
    fetchImpl: recorder(calls),
  });
  assert.deepEqual(calls, [ids("LOKI", KEPT)[0].replace(/^groq\//, "")]);
  assert.ok(!calls.includes(BEST));
  assert.equal(result.text, "served");
});

test("the owner's call asks it first, as before", async () => {
  const calls = [];
  await complete({
    providers: freeChain("HEIDI"),
    env: KEPT,
    messages: ask,
    fetchImpl: recorder(calls),
  });
  assert.deepEqual(calls, [BEST]);
});

test("a call made for the owner may ask it, whatever prefix its chain carries", async () => {
  const calls = [];
  await complete({
    chain: [{ provider: groqOf("SHARED"), model: BEST }],
    app: "heidi",
    env: KEPT,
    messages: ask,
    fetchImpl: recorder(calls),
  });
  assert.deepEqual(calls, [BEST]);
});

test("a hand-built chain of only the kept link makes no request and says whose it is", async () => {
  const calls = [];
  await assert.rejects(
    complete({
      chain: [{ provider: groqOf("LOKI"), model: BEST }],
      env: KEPT,
      messages: ask,
      fetchImpl: recorder(calls),
    }),
    (error) => {
      assert.ok(error instanceof ChainExhaustedError);
      assert.equal(error.failures.length, 1);
      assert.match(error.failures[0].message, /kept for HEIDI on this key \(AI_RESERVED_MODELS\)/);
      return true;
    },
  );
  assert.deepEqual(calls, []);
});
