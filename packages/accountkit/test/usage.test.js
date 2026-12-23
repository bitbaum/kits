import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { accountUsage } from "@bitbaum/accountkit/auth/usage";
import { createAuthTables } from "@bitbaum/accountkit/auth/schema";

async function database(prefix = "") {
  const db = new PGlite();
  const ddl = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson(createAuthTables(prefix)),
  );
  await db.exec(ddl.join("\n"));
  const asked = [];
  const run = async (text, params) => {
    asked.push(text);
    return (await db.query(text, [...params])).rows;
  };
  await db.exec(`
    insert into ${prefix}users (id, name, email, role, created_at) values
      ('boss', 'Boss', 'boss@example.org', 'admin', '2026-10-01T00:00:00Z'),
      ('help', 'Help', 'help@example.org', 'staff', '2026-10-02T00:00:00Z'),
      ('ada', 'Ada', 'ada@example.org', 'customer', '2026-11-01T00:00:00Z'),
      ('bo', '', 'bo@example.org', 'customer', '2026-12-01T00:00:00Z');
    insert into ${prefix}accounts (id, account_id, provider_id, user_id, created_at) values
      ('a1', 'g1', 'google', 'ada', '2026-11-01T00:00:00Z'),
      ('a2', 'o1', 'orangecat', 'ada', '2026-11-05T00:00:00Z');
    insert into ${prefix}sessions (id, token, user_id, expires_at, created_at, updated_at) values
      ('s1', 't1', 'ada', '2027-01-01', '2026-11-01T00:00:00Z', '2026-12-20T09:00:00Z'),
      ('s2', 't2', 'ada', '2027-01-01', '2026-11-02T00:00:00Z', '2026-12-22T09:00:00Z');
  `);
  return { run, asked };
}

for (const prefix of ["", "auth_"])
  test(`everybody, how they came and when they were last here (prefix "${prefix}")`, async () => {
    const { run } = await database(prefix);
    const { people, team } = await accountUsage(run, { prefix });
    assert.deepEqual(team, ["boss", "help"]);
    assert.deepEqual(people.slice(2), [
      {
        id: "ada",
        joined: new Date("2026-11-01T00:00:00Z"),
        lastSeen: new Date("2026-12-22T09:00:00Z"),
        via: "Google",
        name: "Ada",
        email: "ada@example.org",
      },
      {
        id: "bo",
        joined: new Date("2026-12-01T00:00:00Z"),
        lastSeen: null,
        via: "Email link",
        name: null,
        email: "bo@example.org",
      },
    ]);
  });

test("who: false never asks the database for a name or an address", async () => {
  const { run, asked } = await database();
  const { people } = await accountUsage(run, { who: false });
  assert.doesNotMatch(asked[0], /u\.name|u\.email/);
  assert.ok(people.every((p) => p.name === null && p.email === null));
});

test("a prefix that is not an identifier runs nothing", async () => {
  let ran = false;
  const run = async () => ((ran = true), []);
  await assert.rejects(
    accountUsage(run, { prefix: 'x"; drop table users; --' }),
    TypeError,
  );
  assert.equal(ran, false);
});
