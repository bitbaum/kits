import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { getTableName } from "drizzle-orm";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import {
  INVITE_TTL_MS,
  MANAGER_ROLES,
  ManagerRefusal,
  createManagers,
  isManagerRole,
  managerRefusal,
  managerTableNames,
  mayRemove,
  requireManager,
} from "@bitbaum/accountkit/auth/managers";
import { ROLES, isStaff } from "@bitbaum/accountkit/auth/roles";
import {
  authSchema,
  createAuthTables,
  createManagerTables,
} from "@bitbaum/accountkit/auth/schema";

const ddl = async (schema) =>
  (
    await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(schema),
    )
  ).join("\n");

/** An in-process Postgres with the account tables and the two back-office tables. */
async function database(prefix = "") {
  const db = new PGlite();
  await db.exec(
    await ddl({ ...createAuthTables(prefix), ...createManagerTables(prefix) }),
  );
  const names = managerTableNames(prefix);
  const run = async (text, params) => (await db.query(text, [...params])).rows;
  const person = (id, role = "customer", name = id, email) =>
    run(
      `insert into ${names.users} (id, name, email, role) values ($1, $2, $3, $4)`,
      [id, name, email ?? `${id}@example.org`, role],
    );
  const role = async (id) =>
    (await run(`select role from ${names.users} where id = $1`, [id]))[0]?.role;
  /** The history written since the last look: [action, actor, target, detail]. */
  let known = [];
  const written = async () => {
    const rows = await run(
      `select id, action, actor, target, detail from ${names.events}`,
      [],
    );
    const fresh = rows.filter((r) => !known.includes(r.id));
    known = rows.map((r) => r.id);
    return fresh.map((r) => [r.action, r.actor, r.target, r.detail]);
  };
  return { db, run, names, person, role, written };
}

const NOW = new Date("2026-11-30T08:00:00Z");
const boss = { userId: "boss", role: "admin" };

test("the two tables are the ones heidi already has, column for column", async () => {
  const tables = createManagerTables();
  assert.deepEqual(Object.values(tables).map(getTableName), [
    "admin_invites",
    "admin_events",
  ]);
  // heidi drizzle/0028_back_office.sql and 0030_access_history.sql, verbatim.
  const heidi = [
    `CREATE TABLE "admin_invites" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"invited_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_by" text,
	"used_at" timestamp with time zone
);
`,
    `CREATE TABLE "admin_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target" text,
	"detail" text
);
`,
  ];
  assert.equal(await ddl({ adminInvites: tables.adminInvites }), heidi[0]);
  assert.equal(await ddl({ adminEvents: tables.adminEvents }), heidi[1]);
  // A prefix changes the names and nothing else.
  const prefixed = await ddl(createManagerTables("auth_"));
  assert.equal(prefixed.replaceAll("auth_", ""), await ddl(tables));
  // Not in the set the runtime hands to better-auth, and not picked up by
  // `export * from ".../auth/schema"` (drizzle-kit reads exported tables).
  assert.deepEqual(Object.keys(authSchema), [
    "user",
    "session",
    "account",
    "verification",
    "passkey",
    "twoFactor",
  ]);
  const schema = await import("@bitbaum/accountkit/auth/schema");
  assert.equal("adminInvites" in schema, false);
  assert.equal("adminEvents" in schema, false);
});

test("the manager roles are the ones isStaff accepts, from the one list of roles", () => {
  assert.deepEqual([...MANAGER_ROLES].sort(), ["admin", "staff"]);
  assert.deepEqual(
    ROLES.filter((r) => isStaff(r)),
    [...MANAGER_ROLES],
  );
  assert.equal(isManagerRole("staff"), true);
  assert.equal(isManagerRole("customer"), false);
  assert.equal(isManagerRole(undefined), false);
});

test("the module needs neither React nor Next nor Drizzle", () => {
  const built = readFileSync(
    new URL("../dist/auth/managers.js", import.meta.url),
    "utf8",
  );
  const imports = [...built.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ["./owner.js", "./roles.js", "node:crypto"]);
});

test("requireManager: one call that says who may, and a typed refusal for who may not", () => {
  assert.deepEqual(requireManager({ userId: "s", role: "staff" }, "staff"), {
    userId: "s",
    role: "staff",
  });
  assert.deepEqual(requireManager({ userId: "a", role: "admin" }), {
    userId: "a",
    role: "admin",
  });
  assert.equal(requireManager(boss, "admin").role, "admin");
  const refused = (actor, min) => {
    try {
      requireManager(actor, min);
    } catch (error) {
      assert.ok(error instanceof ManagerRefusal);
      assert.equal(error.code, managerRefusal(actor, min));
      return error.code;
    }
    return null;
  };
  assert.equal(refused(null, "staff"), "signed-out");
  assert.equal(refused(undefined, "admin"), "signed-out");
  assert.equal(refused({ userId: "", role: "admin" }, "staff"), "signed-out");
  assert.equal(
    refused({ userId: "c", role: "customer" }, "staff"),
    "not-a-manager",
  );
  assert.equal(refused({ userId: "c", role: undefined }), "not-a-manager");
  assert.equal(
    refused({ userId: "p", role: "professional" }, "admin"),
    "not-a-manager",
  );
  assert.equal(refused({ userId: "s", role: "staff" }, "admin"), "admin-only");
  assert.equal(managerRefusal(boss, "admin"), null);
});

test("mayRemove: an admin removes anybody but themselves, and the last admin stays", () => {
  const m = (userId, role) => ({ userId, name: null, email: null, role });
  const a = m("a", "admin");
  const b = m("b", "admin");
  const s = m("s", "staff");
  assert.equal(mayRemove(a, s, [a, s]), true);
  assert.equal(mayRemove(a, a, [a, b]), false, "not yourself");
  assert.equal(mayRemove(a, b, [a, b]), true);
  assert.equal(mayRemove(s, a, [a, b, s]), false, "staff remove nobody");
  assert.equal(mayRemove(a, a, [a, s]), false);
});

test("a table name is one plain identifier, or nothing is built", () => {
  const run = async () => [];
  for (const bad of [
    "users; drop table users",
    'users"',
    "Users",
    "public.users",
    "1users",
    "",
    "a".repeat(64),
    "users --",
    "users where 1=1",
  ]) {
    for (const key of ["users", "invites", "events"]) {
      assert.throws(
        () => createManagers({ run, tables: { [key]: bad } }),
        TypeError,
        `${key}: ${bad}`,
      );
    }
  }
  assert.throws(() => createManagers({ run, inviteTtlMs: 0 }), TypeError);
  assert.doesNotThrow(() =>
    createManagers({ run, tables: managerTableNames("auth_") }),
  );
});

describe("invitations", () => {
  let d, people;
  before(async () => {
    d = await database();
    people = createManagers({ run: d.run });
    await d.person("boss", "admin");
    for (const id of ["new", "second", "late", "worker"]) await d.person(id);
  });
  after(async () => d.db.close());

  test("a link works once, for the role it carries, and only its hash is stored", async () => {
    const token = await people.invite(boss, "staff", NOW);
    assert.match(token, /^[A-Za-z0-9_-]{32}$/);
    assert.notEqual(await people.invite(boss, "staff", NOW), token);
    const stored = await d.run(`select * from admin_invites`, []);
    assert.ok(!JSON.stringify(stored).includes(token));
    assert.ok(stored.every((r) => /^[0-9a-f]{64}$/.test(r.token_hash)));
    assert.equal((await people.pendingInvites(NOW)).length, 2);
    assert.equal(await people.accept(token, "new", { now: NOW }), "staff");
    assert.equal(await d.role("new"), "staff");
    assert.equal(await people.accept(token, "second", { now: NOW }), null);
    assert.equal(await d.role("second"), "customer");
    const [used] = await d.run(
      `select used_by, used_at from admin_invites where used_at is not null`,
      [],
    );
    assert.equal(used.used_by, "new");
    assert.equal((await people.pendingInvites(NOW)).length, 1);
  });

  test("two people opening one link at the same moment: one gets in", async () => {
    const token = await people.invite(boss, "staff", NOW);
    const results = await Promise.all([
      people.accept(token, "second", { now: NOW }),
      people.accept(token, "late", { now: NOW }),
    ]);
    assert.deepEqual(results.filter(Boolean), ["staff"]);
    const roles = [await d.role("second"), await d.role("late")].sort();
    assert.deepEqual(roles, ["customer", "staff"]);
    // Back to where the next tests expect them.
    await d.run(
      `update users set role = 'customer' where id in ('second','late')`,
      [],
    );
  });

  test("a link past its time, one nobody made, and one for nobody open nothing", async () => {
    const token = await people.invite(boss, "admin", NOW);
    const [open] = await people.pendingInvites(NOW);
    assert.equal(
      new Date(open.expiresAt) - new Date(open.createdAt),
      INVITE_TTL_MS,
    );
    const late = new Date(NOW.getTime() + INVITE_TTL_MS);
    assert.equal(await people.peek(token, late), null);
    assert.equal(await people.accept(token, "late", { now: late }), null);
    assert.equal(await people.accept("made-up", "late", { now: NOW }), null);
    assert.equal(await people.accept("", "late", { now: NOW }), null);
    assert.equal(await d.role("late"), "customer");
    // An account that does not exist does not use the link up.
    assert.equal(await people.accept(token, "nobody", { now: NOW }), null);
    assert.equal(await people.peek(token, NOW), "admin");
    assert.equal(await people.accept(token, "late", { now: NOW }), "admin");
    await d.run(`update users set role = 'customer' where id = 'late'`, []);
  });

  test("how long a link lasts is the product's choice", async () => {
    const short = createManagers({ run: d.run, inviteTtlMs: 60_000 });
    const token = await short.invite(boss, "staff", NOW);
    assert.equal(await short.peek(token, new Date(NOW.getTime() + 59_999)), "staff"); // prettier-ignore
    assert.equal(await short.peek(token, new Date(NOW.getTime() + 60_000)), null); // prettier-ignore
  });

  test("a staff link never lowers an admin", async () => {
    const token = await people.invite(boss, "staff", NOW);
    assert.equal(await people.accept(token, "boss", { now: NOW }), "staff");
    assert.equal(await d.role("boss"), "admin");
  });

  test("a role that does not manage cannot ride in on an invitation", async () => {
    await assert.rejects(people.invite(boss, "customer", NOW), TypeError);
    await assert.rejects(people.invite(boss, "owner", NOW), TypeError);
    // A row somebody wrote by hand with another role opens nothing.
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256").update("by-hand").digest("hex");
    await d.run(
      `insert into admin_invites (token_hash, role, invited_by, expires_at) values ($1, 'professional', 'boss', $2)`,
      [hash, new Date(NOW.getTime() + 1000).toISOString()],
    );
    assert.equal(await people.peek("by-hand", NOW), null);
    assert.equal(await people.accept("by-hand", "late", { now: NOW }), null);
    assert.equal(await d.role("late"), "customer");
    await d.run(`delete from admin_invites where token_hash = $1`, [hash]);
  });

  test("only an admin invites, cancels and removes: the function refuses, whoever calls it", async () => {
    await d.run(`update users set role = 'staff' where id = 'worker'`, []);
    const worker = { userId: "worker", role: "staff" };
    const token = await people.invite(boss, "staff", NOW);
    const [open] = await people.pendingInvites(NOW);
    await d.written();
    for (const actor of [
      worker,
      { userId: "late", role: "customer" },
      { userId: "late", role: undefined },
      { userId: "", role: "admin" },
      null,
      undefined,
    ]) {
      await assert.rejects(people.invite(actor, "staff", NOW), ManagerRefusal);
      await assert.rejects(people.revoke(actor, open.id), ManagerRefusal);
      await assert.rejects(people.remove(actor, "new"), ManagerRefusal);
    }
    // A session that still says admin for somebody the database has as staff
    // (removed a minute ago, a forged actor) changes nothing either.
    const stale = { userId: "worker", role: "admin" };
    await assert.rejects(people.invite(stale, "admin", NOW), (error) => {
      assert.ok(error instanceof ManagerRefusal);
      assert.equal(error.code, "admin-only");
      return true;
    });
    assert.equal(await people.revoke(stale, open.id), false);
    assert.equal(await people.remove(stale, "new"), false);
    assert.equal(await people.remove(stale, "boss"), false);
    const ghost = { userId: "not-in-the-table", role: "admin" };
    await assert.rejects(people.invite(ghost, "admin", NOW), ManagerRefusal);
    assert.equal(await people.remove(ghost, "new"), false);
    assert.deepEqual(await d.written(), [], "a refusal wrote history");
    assert.equal(await people.peek(token, NOW), "staff");
    assert.equal(await d.role("new"), "staff");
    assert.equal(await d.role("boss"), "admin");
  });

  test("removing makes them a customer again", async () => {
    assert.deepEqual(
      (await people.managers()).map((m) => [m.userId, m.role]),
      [
        ["boss", "admin"],
        ["new", "staff"],
        ["worker", "staff"],
      ],
    );
    assert.equal(await people.remove(boss, "boss"), false, "not yourself");
    assert.equal(await people.remove(boss, "late"), false, "not a manager");
    assert.equal(await people.remove(boss, "nobody-there"), false);
    assert.equal(await people.remove(boss, "new"), true);
    assert.equal(await d.role("new"), "customer");
    assert.equal(await people.remove(boss, "new"), false, "already gone");
  });

  test("an invitation dies with its inviter, can be cancelled, and looking at it does not use it", async () => {
    await people.makeAdmin("second", "boss");
    const second = { userId: "second", role: "admin" };
    const token = await people.invite(second, "admin", NOW);
    assert.equal(await people.peek(token, NOW), "admin");
    assert.equal(await people.peek(token, NOW), "admin", "looking used it up");
    const before = (await people.pendingInvites(NOW)).length;
    // The inviter is removed: their open link opens nothing, for them or
    // anybody, is no longer listed, and is gone from the table.
    assert.equal(await people.remove(boss, "second"), true);
    assert.equal(await people.peek(token, NOW), null);
    assert.equal(await people.accept(token, "second", { now: NOW }), null);
    assert.equal(await d.role("second"), "customer");
    assert.equal((await people.pendingInvites(NOW)).length, before - 1);

    // Also when the inviter loses the role some other way and the row stays.
    await people.makeAdmin("second", "boss");
    const kept = await people.invite(second, "staff", NOW);
    await d.run(`update users set role = 'staff' where id = 'second'`, []);
    assert.equal(await people.peek(kept, NOW), null);
    assert.equal(await people.accept(kept, "late", { now: NOW }), null);
    assert.equal(
      (await people.pendingInvites(NOW)).length,
      before - 1,
      "a dead link is listed as open",
    );
    await d.run(`update users set role = 'customer' where id = 'second'`, []);

    const other = await people.invite(boss, "staff", NOW);
    assert.equal(await people.revoke(boss, "not-an-id"), false);
    assert.equal(await people.revoke(boss, "0123456789abcdef"), false);
    for (const open of await people.pendingInvites(NOW))
      assert.equal(await people.revoke(boss, open.id), true);
    assert.equal((await people.pendingInvites(NOW)).length, 0);
    assert.equal(await people.accept(other, "late", { now: NOW }), null);
    assert.equal(await d.role("late"), "customer");
  });

  test("the last admin cannot be removed: the statement refuses, not only a check before it", async () => {
    await people.makeAdmin("second", "boss");
    const second = { userId: "second", role: "admin" };
    // Two admins remove each other. Whichever statement runs first wins; the
    // other finds an actor who is no longer an admin.
    const results = await Promise.all([
      people.remove(boss, "second"),
      people.remove(second, "boss"),
    ]);
    assert.deepEqual(results.sort(), [false, true]);
    const admins = (await people.managers()).filter((m) => m.role === "admin");
    assert.equal(admins.length, 1);

    // The statement `remove` sends carries every rule itself: sent as it is,
    // around the function's own checks, it still refuses a staff actor and a
    // removal of oneself, and it locks the managers before it counts them.
    const last = admins[0].userId;
    let sent;
    const spy = createManagers({
      run: async (text, params) => {
        sent = { text, params: [...params] };
        return [];
      },
    });
    await spy.remove({ userId: "worker", role: "admin" }, last);
    assert.match(sent.text, /for update/);
    assert.equal((await d.run(sent.text, sent.params)).length, 0, "staff");
    sent.params[1] = last;
    assert.equal((await d.run(sent.text, sent.params)).length, 0, "oneself");
    assert.equal(await d.role(last), "admin");
  });
});

// Two admins removing each other in two transactions that overlap: only a
// server with more than one connection can show it. Run with
// MANAGERS_PG_URL=postgres://… (an empty database); skipped without it.
test(
  "two overlapping removals on a real Postgres leave one admin",
  { skip: !process.env.MANAGERS_PG_URL },
  async () => {
    const { default: pg } = await import("pg");
    const connect = async () => {
      const client = new pg.Client(process.env.MANAGERS_PG_URL);
      await client.connect();
      return client;
    };
    const [one, two] = [await connect(), await connect()];
    const prefix = `t${Date.now()}_`;
    const names = managerTableNames(prefix);
    const on = (client) =>
      createManagers({
        run: async (text, params) =>
          (await client.query(text, [...params])).rows,
        tables: names,
      });
    try {
      await one.query(
        await ddl({
          ...createAuthTables(prefix),
          ...createManagerTables(prefix),
        }),
      );
      for (const round of [0, 1, 2, 3]) {
        const [a, b] = [`a${round}`, `b${round}`];
        await one.query(
          `insert into ${names.users} (id, email, role) values ($1, $1, 'admin'), ($2, $2, 'admin')`,
          [a, b],
        );
        // `one` removes b and holds its transaction open; `two` removes a
        // meanwhile and has to wait for it.
        await one.query("begin");
        const first = await on(one).remove({ userId: a, role: "admin" }, b);
        const waiting = on(two).remove({ userId: b, role: "admin" }, a);
        const early = await Promise.race([
          waiting,
          new Promise((done) => setTimeout(() => done("waiting"), 300)),
        ]);
        assert.equal(early, "waiting", "the second removal did not wait");
        await one.query("commit");
        assert.equal(first, true);
        assert.equal(await waiting, false);
        const left = await one.query(
          `select id from ${names.users} where role = 'admin'`,
        );
        assert.deepEqual(
          left.rows.map((r) => r.id),
          [a],
        );
        const history = await one.query(
          `select action, actor, target from ${names.events}`,
        );
        assert.equal(history.rows.length, round + 1, "one row per removal");
        await one.query(
          `update ${names.users} set role = 'customer' where id = $1`,
          [a],
        );
      }
      // The statement heidi sent (count in a subselect, no lock) for
      // comparison: both removals succeed and nobody is left.
      await one.query(
        `insert into ${names.users} (id, email, role) values ('x', 'x', 'admin'), ('y', 'y', 'admin')`,
      );
      const old = (target) =>
        `update ${names.users} set role = 'customer' where id = '${target}'
           and (role <> 'admin' or (select count(*) from ${names.users} where role = 'admin') > 1) returning id`;
      await one.query("begin");
      await one.query(old("y"));
      const second = two.query(old("x"));
      await one.query("commit");
      await second;
      const none = await one.query(
        `select id from ${names.users} where role = 'admin'`,
      );
      assert.equal(
        none.rows.length,
        0,
        "the unlocked statement held after all",
      );
    } finally {
      for (const table of Object.values(names).concat(
        [
          "sessions",
          "accounts",
          "verifications",
          "passkeys",
          "two_factors",
        ].map((t) => prefix + t),
      ))
        await one.query(`drop table if exists ${table} cascade`);
      await one.end();
      await two.end();
    }
  },
);

describe("the access history", () => {
  let d, people;
  before(async () => {
    d = await database();
    people = createManagers({ run: d.run });
    await d.person("boss", "customer", "Boss");
    await d.person("new", "customer", "");
    await d.person("ghost", "customer", "", "ghost@orangecat.invalid");
  });
  after(async () => d.db.close());

  test("the first admin is recorded as that, the next as made one, and an admin made again as nothing", async () => {
    assert.equal(await people.makeAdmin("boss", "boss"), true);
    assert.deepEqual(await d.written(), [
      ["first-admin", "boss", "boss", "admin"],
    ]);
    assert.equal(await people.makeAdmin("boss", "boss"), false);
    assert.equal(await people.makeAdmin("nobody-there"), false);
    assert.deepEqual(await d.written(), []);
    assert.equal(await people.makeAdmin("ghost"), true);
    assert.deepEqual(await d.written(), [
      ["made-admin", "system", "ghost", "admin"],
    ]);
  });

  test("inviting, accepting, cancelling and removing each write exactly one row", async () => {
    const token = await people.invite(boss, "staff", NOW);
    assert.deepEqual(await d.written(), [["invited", "boss", null, "staff"]]);

    assert.equal(await people.accept(token, "new", { now: NOW }), "staff");
    assert.deepEqual(await d.written(), [["accepted", "new", "new", "staff"]]);

    // A link that changes nothing (an admin opening a staff link) is still
    // one row saying what it carried.
    const again = await people.invite(boss, "staff", NOW);
    await d.written();
    assert.equal(await people.accept(again, "boss", { now: NOW }), "staff");
    assert.deepEqual(await d.written(), [
      ["accepted", "boss", "boss", "staff"],
    ]);

    await people.invite(boss, "admin", NOW);
    await people.invite({ userId: "ghost", role: "admin" }, "staff", NOW);
    assert.equal((await d.written()).length, 2);
    const [first, second] = await people.pendingInvites(NOW);
    assert.equal(await people.revoke(boss, first.id), true);
    assert.equal(await people.revoke(boss, second.id), true);
    const cancelled = await d.written();
    assert.deepEqual(
      cancelled.map((e) => [e[0], e[1]]),
      [
        ["revoked", "boss"],
        ["revoked", "boss"],
      ],
    );
    assert.deepEqual(
      cancelled.map((e) => e[2]).sort(),
      ["boss", "ghost"],
      "whose invitation it was",
    );

    assert.equal(await people.remove(boss, "new"), true);
    assert.deepEqual(await d.written(), [["removed", "boss", "new", "staff"]]);
    assert.equal(await people.remove(boss, "ghost"), true);
    assert.deepEqual(await d.written(), [
      ["removed", "boss", "ghost", "admin"],
    ]);
  });

  test("what did not happen is not in it", async () => {
    const token = await people.invite(boss, "staff", NOW);
    const [open] = await people.pendingInvites(NOW);
    await d.written();
    const late = new Date(NOW.getTime() + INVITE_TTL_MS + 1);
    assert.equal(await people.accept("made-up", "new", { now: NOW }), null);
    assert.equal(await people.accept(token, "new", { now: late }), null);
    assert.equal(await people.accept(token, "nobody", { now: NOW }), null);
    assert.equal(await people.peek(token, NOW), "staff");
    const staff = { userId: "new", role: "staff" };
    await assert.rejects(people.remove(staff, "boss"), ManagerRefusal);
    await assert.rejects(people.invite(staff, "staff", NOW), ManagerRefusal);
    await assert.rejects(people.revoke(staff, open.id), ManagerRefusal);
    assert.equal(await people.remove(boss, "boss"), false, "not yourself");
    assert.equal(await people.remove(boss, "nobody-there"), false);
    assert.equal(await people.revoke(boss, "0123456789abcdef"), false);
    assert.equal(await people.revoke(boss, "not-an-id"), false);
    await people.managers();
    await people.pendingInvites(NOW);
    await people.recentEvents();
    await people.managerOf({ id: "new", role: "customer" });
    assert.deepEqual(await d.written(), []);
  });

  test("it reads newest first, with a name where there is one to show", async () => {
    await d.run(
      `update admin_events set at = now() - interval '1 day' where action = 'first-admin'`,
      [],
    );
    const events = await people.recentEvents(200);
    const total = (await d.run(`select 1 from admin_events`, [])).length;
    assert.equal(events.length, total);
    assert.deepEqual(
      [...events].sort((a, b) => b.at.localeCompare(a.at)).map((e) => e.at),
      events.map((e) => e.at),
    );
    assert.equal(events.at(-1).action, "first-admin");
    assert.equal(events.at(-1).actorName, "Boss");
    const accepted = events.find(
      (e) => e.action === "accepted" && e.actor === "new",
    );
    assert.equal(accepted.actorName, "new@example.org", "no name: the address");
    const made = events.find((e) => e.action === "made-admin");
    assert.equal(made.actor, "system");
    assert.equal(made.actorName, null);
    assert.equal(made.targetName, null, "an address no mail reaches");
    assert.equal((await people.recentEvents(2)).length, 2);
  });
});

describe("the first admin", () => {
  let d;
  before(async () => {
    d = await database();
    await d.person("owner");
    await d.person("other");
  });
  after(async () => d.db.close());

  test("the bootstrap way in counts only while no admin exists, and looking never writes", async () => {
    const asked = [];
    const people = createManagers({
      run: d.run,
      isBootstrapAdmin: async (user) => {
        asked.push(user.id);
        return user.email === "owner@example.org";
      },
    });
    const owner = { id: "owner", role: "customer", email: "owner@example.org" };
    const other = { id: "other", role: "customer", email: "other@example.org" };

    assert.equal(await people.managerOf(null), null);
    assert.equal(await people.managerOf(other), null);
    assert.deepEqual(await people.managerOf(owner), {
      userId: "owner",
      role: "admin",
    });
    assert.deepEqual(asked, ["other", "owner"]);
    // READ-ONLY: the role is untouched and nothing is in the history.
    assert.equal(await d.role("owner"), "customer");
    assert.deepEqual(await d.written(), []);
    assert.equal(await people.hasAdmin(), false);
    // The way in is not yet the role: the database decides who invites.
    await assert.rejects(
      people.invite(await people.managerOf(owner), "staff", NOW),
      ManagerRefusal,
    );

    assert.equal(await people.claimFirstAdmin(other), false);
    assert.equal(await d.role("other"), "customer");
    assert.equal(await people.claimFirstAdmin(owner), true);
    assert.equal(await d.role("owner"), "admin");
    assert.deepEqual(await d.written(), [
      ["first-admin", "owner", "owner", "admin"],
    ]);
    assert.equal(await people.claimFirstAdmin(owner), false, "once");
    assert.deepEqual(await d.written(), []);

    // An admin exists: the bootstrap check is not even asked.
    asked.length = 0;
    assert.deepEqual(await people.managerOf({ ...owner, role: "admin" }), {
      userId: "owner",
      role: "admin",
    });
    assert.equal(await people.managerOf(other), null);
    assert.equal(await people.claimFirstAdmin(other), false);
    assert.deepEqual(asked, []);

    // The hole this closes (heidi security review, 2026-11-30): the owner is
    // removed by another admin and their stale session opens the old way in.
    await people.makeAdmin("other", "owner");
    assert.equal(
      await people.remove({ userId: "other", role: "admin" }, "owner"),
      true,
    );
    assert.equal(await people.managerOf(owner), null);
    assert.equal(await people.claimFirstAdmin(owner), false);
    assert.equal(await d.role("owner"), "customer");
    assert.deepEqual(asked, []);
  });

  test("the claim itself refuses once an admin exists, whatever the check said", async () => {
    // Two owners pass the check at the same moment; the statement lets one in.
    const fresh = await database();
    try {
      await fresh.person("one");
      await fresh.person("two");
      let admins = false;
      const people = createManagers({
        // The "is there an admin" read answers no for both, as it would for
        // two requests that arrive together.
        run: async (text, params) =>
          /^select 1 from "users" where role = 'admin' limit 1$/.test(text) &&
          !admins
            ? []
            : fresh.run(text, params),
        isBootstrapAdmin: () => true,
      });
      assert.equal(await people.claimFirstAdmin({ id: "one" }), true);
      assert.equal(await people.claimFirstAdmin({ id: "two" }), false);
      admins = true;
      assert.equal(await fresh.role("two"), "customer");
      assert.equal((await fresh.written()).length, 1);
    } finally {
      await fresh.db.close();
    }
  });

  test("without a bootstrap rule, or with one that fails, nobody gets in that way", async () => {
    const fresh = await database();
    try {
      await fresh.person("one");
      const none = createManagers({ run: fresh.run });
      assert.equal(await none.managerOf({ id: "one" }), null);
      assert.equal(await none.claimFirstAdmin({ id: "one" }), false);
      const broken = createManagers({
        run: fresh.run,
        isBootstrapAdmin: () => {
          throw new Error("owner store is down");
        },
      });
      assert.equal(await broken.managerOf({ id: "one" }), null);
      assert.equal(await broken.claimFirstAdmin({ id: "one" }), false);
      const truthy = createManagers({
        run: fresh.run,
        isBootstrapAdmin: () => "yes",
      });
      assert.equal(await truthy.managerOf({ id: "one" }), null, "true only");
      assert.equal(await fresh.role("one"), "customer");
      // The role decides without asking the database at all.
      const offline = createManagers({
        run: async () => {
          throw new Error("no database");
        },
        isBootstrapAdmin: () => true,
      });
      assert.deepEqual(await offline.managerOf({ id: "s", role: "staff" }), {
        userId: "s",
        role: "staff",
      });
      assert.equal(
        await offline.managerOf({ id: "c", role: "customer" }),
        null,
      );
    } finally {
      await fresh.db.close();
    }
  });
});

test("prefixed tables and UUID ids: the same rules, and the standard names stay untouched", async () => {
  const d = await database("auth_");
  try {
    // A product's own tables under the standard names, which nothing may touch.
    await d.db.exec(
      `create table users (id uuid primary key, role text); create table admin_invites (x int); create table admin_events (x int);
       insert into users values (gen_random_uuid(), 'admin')`,
    );
    const people = createManagers({
      run: d.run,
      tables: managerTableNames("auth_"),
    });
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    for (const id of [a, b, c]) await d.person(id);
    assert.equal(await people.hasAdmin(), false);
    assert.equal(await people.makeAdmin(a), true);
    const admin = { userId: a, role: "admin" };
    const token = await people.invite(admin, "admin", NOW);
    assert.equal(await people.peek(token, NOW), "admin");
    assert.equal(await people.accept(token, b, { now: NOW }), "admin");
    const staffLink = await people.invite(admin, "staff", NOW);
    assert.equal(
      await people.accept(staffLink, c, { now: NOW, usedBy: "actor-of-c" }),
      "staff",
    );
    const used = await d.run(
      `select used_by from auth_admin_invites where role = 'staff'`,
      [],
    );
    assert.equal(used[0].used_by, "actor-of-c");
    const open = await people.invite(admin, "staff", NOW);
    assert.equal((await people.pendingInvites(NOW)).length, 1);
    assert.equal(await people.remove({ userId: b, role: "admin" }, a), true);
    assert.equal(await people.peek(open, NOW), null);
    assert.equal(await people.remove({ userId: b, role: "admin" }, c), true);
    assert.equal(await people.remove({ userId: b, role: "admin" }, b), false);
    assert.deepEqual(
      (await people.managers()).map((m) => [m.userId, m.role]),
      [[b, "admin"]],
    );
    assert.deepEqual(
      (await people.recentEvents()).map((e) => e.action).sort(),
      [
        "accepted",
        "accepted",
        "first-admin",
        "invited",
        "invited",
        "invited",
        "removed",
        "removed",
      ],
    );
    assert.equal((await d.run(`select 1 from admin_invites`, [])).length, 0);
    assert.equal((await d.run(`select 1 from admin_events`, [])).length, 0);
    assert.equal((await d.run(`select 1 from users`, [])).length, 1);
  } finally {
    await d.db.close();
  }
});
