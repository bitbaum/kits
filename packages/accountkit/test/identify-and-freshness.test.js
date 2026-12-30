import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import {
  DEFAULT_FRESH_AUTH_MS,
  FreshAuthRequiredError,
  authBucket,
  isFreshSession,
  requireFreshSession,
  sessionAgeMs,
} from "@bitbaum/accountkit/auth";
import { authSchema } from "@bitbaum/accountkit/auth/schema";
import { createAuthInstance } from "@bitbaum/accountkit/auth/server";

const ORIGIN = "https://app.example.test";
const ENV = {
  BETTER_AUTH_SECRET: "test-secret-0123456789abcdef0123456789abcdef",
  NODE_ENV: "test",
};
const MAIL = { configured: false, send: async () => {} };

async function freshAuth(identify) {
  const client = new PGlite();
  const sql = (
    await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(authSchema),
    )
  ).join("\n");
  await client.exec(sql);
  const db = drizzle(client, { schema: authSchema });
  const auth = createAuthInstance({
    site: { url: ORIGIN, title: "Example", slug: "example" },
    mail: MAIL,
    database: db,
    env: ENV,
    ...(identify ? { identify } : {}),
  });
  return { client, auth };
}

function post(auth, path, body) {
  return auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: ORIGIN,
      },
      body: JSON.stringify(body),
    }),
  );
}

test("session freshness helpers gate sensitive actions cleanly", () => {
  const now = new Date("2026-12-30T15:00:00Z");
  const fresh = {
    session: { createdAt: new Date(now.getTime() - 5 * 60_000) },
  };
  const stale = {
    session: {
      createdAt: new Date(now.getTime() - DEFAULT_FRESH_AUTH_MS - 1_000),
    },
  };

  assert.equal(sessionAgeMs(fresh, now), 5 * 60_000);
  assert.equal(isFreshSession(fresh, DEFAULT_FRESH_AUTH_MS, now), true);
  assert.equal(isFreshSession(stale, DEFAULT_FRESH_AUTH_MS, now), false);
  assert.equal(isFreshSession(null, DEFAULT_FRESH_AUTH_MS, now), false);

  requireFreshSession(fresh, DEFAULT_FRESH_AUTH_MS, now);
  assert.throws(
    () => requireFreshSession(stale, DEFAULT_FRESH_AUTH_MS, now),
    (e) =>
      e instanceof FreshAuthRequiredError &&
      e.code === "FRESH_AUTH_REQUIRED" &&
      e.ageMs > e.maxAgeMs,
  );
});

test("/account/identify spends the strict credential rate-limit bucket", () => {
  assert.equal(authBucket("/account/identify"), "credential");
});

test("identify defaults to strict (404) and returns booleans only when clear", async () => {
  const strict = await freshAuth();
  try {
    const res = await post(strict.auth, "/account/identify", {
      email: "nobody@example.test",
    });
    assert.equal(res.status, 404);
  } finally {
    await strict.client.close();
  }

  const clear = await freshAuth("clear");
  try {
    const missing = await post(clear.auth, "/account/identify", {
      email: "nobody@example.test",
    });
    assert.equal(missing.status, 200);
    assert.deepEqual(await missing.json(), {
      exists: false,
      hasPassword: false,
      hasProvider: false,
    });

    const signUp = await post(clear.auth, "/sign-up/email", {
      name: "Anna",
      email: "anna@example.test",
      password: "correct-horse-battery",
    });
    assert.equal(signUp.status, 200);

    const found = await post(clear.auth, "/account/identify", {
      email: "ANNA@example.test",
    });
    assert.equal(found.status, 200);
    const body = await found.json();
    assert.deepEqual(body, {
      exists: true,
      hasPassword: true,
      hasProvider: false,
    });
    assert.equal("name" in body, false);
    assert.equal("id" in body, false);
  } finally {
    await clear.client.close();
  }
});
