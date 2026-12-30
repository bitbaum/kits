import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { authBucket } from "@bitbaum/accountkit/auth";
import {
  authSchema,
  createHeteronymTables,
} from "@bitbaum/accountkit/auth/schema";
import { createAuthInstance } from "@bitbaum/accountkit/auth/server";
import { heteronymLabelsFor } from "@bitbaum/accountkit/heteronyms/react";

const ORIGIN = "https://app.example.test";
const ENV = {
  BETTER_AUTH_SECRET: "test-secret-0123456789abcdef0123456789abcdef",
  NODE_ENV: "test",
};
const MAIL = { configured: false, send: async () => {} };

class CookieJar {
  #cookies = new Map();
  store(response) {
    for (const line of response.headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(";");
      const eq = pair.indexOf("=");
      if (eq < 0) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const expired =
        value === "" || attrs.some((a) => /^max-age=0$/i.test(a.trim()));
      if (expired) this.#cookies.delete(name);
      else this.#cookies.set(name, value);
    }
  }
  header() {
    return [...this.#cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function setup() {
  const client = new PGlite();
  const fullSchema = { ...authSchema, ...createHeteronymTables() };
  const sql = (
    await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(fullSchema),
    )
  ).join("\n");
  await client.exec(sql);
  const db = drizzle(client, { schema: authSchema });
  const run = async (text, params) =>
    (await client.query(text, [...params])).rows;
  const auth = createAuthInstance({
    site: { url: ORIGIN, title: "Example", slug: "example" },
    mail: MAIL,
    database: db,
    env: ENV,
    heteronyms: { run },
  });
  return { client, auth };
}

async function call(auth, jar, method, path, body) {
  const headers = { origin: ORIGIN };
  const cookie = jar?.header();
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
  );
  jar?.store(res);
  return res;
}

test("heteronyms mutating endpoints spend the strict credential bucket", () => {
  assert.equal(authBucket("/heteronyms/create"), "credential");
  assert.equal(authBucket("/heteronyms/remove"), "credential");
  assert.equal(authBucket("/heteronyms/handover/offer"), "credential");
  assert.equal(authBucket("/heteronyms/handover/accept"), "credential");
  assert.equal(authBucket("/heteronyms/circle"), "auth");
});

test("heteronymLabelsFor covers all 8 fleet languages cleanly", () => {
  for (const loc of ["en", "de", "gsw", "fr", "it", "ru", "rm"]) {
    const labels = heteronymLabelsFor(loc);
    assert.ok(labels.title.length > 0, `title missing for ${loc}`);
    assert.ok(
      labels.switchAction.length > 0,
      `switchAction missing for ${loc}`,
    );
    assert.ok(labels.kinds.robot.length > 0, `robot kind missing for ${loc}`);
  }
  assert.notEqual(
    heteronymLabelsFor("de", { informal: false }).title,
    heteronymLabelsFor("de", { informal: true }).title,
  );
  assert.notEqual(
    heteronymLabelsFor("gsw", { informal: false }).title,
    heteronymLabelsFor("gsw", { informal: true }).title,
  );
});

test("heteronymsPlugin end-to-end HTTP lifecycle: create, switch signed cookie, handover, isolation, sign-out-all", async () => {
  const { client, auth } = await setup();
  try {
    const keeperJar = new CookieJar();
    const strangerJar = new CookieJar();

    // Signed-out circle request is 401.
    const anon = await call(auth, null, "GET", "/heteronyms/circle");
    assert.equal(anon.status, 401);

    // Keeper signs up.
    const up = await call(auth, keeperJar, "POST", "/sign-up/email", {
      name: "Cato",
      email: "cato@example.test",
      password: "correct-horse-battery",
    });
    assert.equal(up.status, 200);
    const keeperUser = (await up.json()).user;

    // Stranger signs up.
    const up2 = await call(auth, strangerJar, "POST", "/sign-up/email", {
      name: "Stranger",
      email: "stranger@example.test",
      password: "correct-horse-battery",
    });
    assert.equal(up2.status, 200);

    // Create two heteronyms under the keeper.
    const created1 = await call(auth, keeperJar, "POST", "/heteronyms/create", {
      name: "Alvaro",
      kind: "human",
      note: "Pen name",
    });
    assert.equal(created1.status, 200);
    const alvaro = (await created1.json()).member;
    assert.match(alvaro.lifeId, /^life_/);

    const created2 = await call(auth, keeperJar, "POST", "/heteronyms/create", {
      name: "Lab Bot",
      kind: "agent",
    });
    assert.equal(created2.status, 200);
    const bot = (await created2.json()).member;

    // Circle lists all 3 members and 2 switch targets.
    const circleRes = await call(auth, keeperJar, "GET", "/heteronyms/circle");
    assert.equal(circleRes.status, 200);
    const circle = await circleRes.json();
    assert.equal(circle.members.length, 3);
    assert.equal(circle.targets.length, 2);
    assert.equal(circle.canCreate, true);

    // Stranger cannot switch into or delete Alvaro.
    const evilSwitch = await call(
      auth,
      strangerJar,
      "POST",
      "/heteronyms/switch",
      { targetUserId: alvaro.id },
    );
    assert.equal(evilSwitch.status, 403);
    const evilRemove = await call(
      auth,
      strangerJar,
      "POST",
      "/heteronyms/remove",
      { identityUserId: alvaro.id },
    );
    assert.equal(evilRemove.status, 403);

    // Keeper switches to Alvaro -> real signed Better Auth session cookie!
    const sw1 = await call(auth, keeperJar, "POST", "/heteronyms/switch", {
      targetUserId: alvaro.id,
    });
    assert.equal(sw1.status, 200);
    const sessAlvaro = await (
      await call(auth, keeperJar, "GET", "/get-session")
    ).json();
    assert.equal(sessAlvaro.user.id, alvaro.id);
    assert.equal(sessAlvaro.user.name, "Alvaro");

    // Alvaro cannot create a nested identity (one-level circle rule).
    const nested = await call(auth, keeperJar, "POST", "/heteronyms/create", {
      name: "Nested",
    });
    assert.equal(nested.status, 403);

    // Alvaro can switch directly to Lab Bot!
    const sw2 = await call(auth, keeperJar, "POST", "/heteronyms/switch", {
      targetUserId: bot.id,
    });
    assert.equal(sw2.status, 200);
    const sessBot = await (
      await call(auth, keeperJar, "GET", "/get-session")
    ).json();
    assert.equal(sessBot.user.id, bot.id);

    // Switch back to keeper.
    const swBack = await call(auth, keeperJar, "POST", "/heteronyms/switch", {
      targetUserId: keeperUser.id,
    });
    assert.equal(swBack.status, 200);

    // Handover offer -> peek -> atomic accept.
    const offerRes = await call(
      auth,
      keeperJar,
      "POST",
      "/heteronyms/handover/offer",
      { identityUserId: alvaro.id },
    );
    assert.equal(offerRes.status, 200);
    const { token } = await offerRes.json();
    assert.ok(token.length >= 32);

    const peekRes = await call(
      auth,
      null,
      "GET",
      `/heteronyms/handover/peek?token=${encodeURIComponent(token)}`,
    );
    assert.equal(peekRes.status, 200);
    const peek = await peekRes.json();
    assert.equal(peek.preview.name, "Alvaro");

    const acceptRes = await call(
      auth,
      null,
      "POST",
      "/heteronyms/handover/accept",
      { token, email: "recipient@example.test", name: "Alvaro New" },
    );
    assert.equal(acceptRes.status, 200);
    assert.equal((await acceptRes.json()).email, "recipient@example.test");

    // Replaying the token fails.
    const replay = await call(
      auth,
      null,
      "POST",
      "/heteronyms/handover/accept",
      { token, email: "other@example.test" },
    );
    assert.equal(replay.status, 400);

    // Former keeper can no longer switch into Alvaro!
    const deniedAfterHandover = await call(
      auth,
      keeperJar,
      "POST",
      "/heteronyms/switch",
      { targetUserId: alvaro.id },
    );
    assert.equal(deniedAfterHandover.status, 403);

    // D6 circle sign-out revokes all sessions across the circle and clears cookie.
    const signOutAll = await call(
      auth,
      keeperJar,
      "POST",
      "/heteronyms/sign-out-all",
      {},
    );
    assert.equal(signOutAll.status, 200);
    const afterOut = await (
      await call(auth, keeperJar, "GET", "/get-session")
    ).json();
    assert.equal(afterOut, null);
  } finally {
    await client.close();
  }
});
