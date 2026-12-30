import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { getTableName } from "drizzle-orm";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import {
  HANDOVER_TTL_MS,
  HETERONYM_KINDS,
  HeteronymRefusal,
  LIFE_PREFIX,
  createHeteronyms,
  heteronymPlaceholderEmail,
  heteronymTableNames,
  isHeteronymPlaceholderEmail,
  isLifeId,
  pairwiseSubject,
  personTag,
  sectorOf,
  toAccountTargets,
} from "@bitbaum/accountkit/heteronyms";
import {
  authSchema,
  createAuthTables,
  createHeteronymTables,
} from "@bitbaum/accountkit/auth/schema";

const ddl = async (schema) =>
  (
    await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(schema),
    )
  ).join("\n");

async function database(prefix = "") {
  const db = new PGlite();
  await db.exec(
    await ddl({
      ...createAuthTables(prefix),
      ...createHeteronymTables(prefix),
    }),
  );
  const tables = heteronymTableNames(prefix);
  const run = async (text, params) => (await db.query(text, [...params])).rows;
  const user = (id, name, email) =>
    run(`insert into ${tables.users} (id, name, email) values ($1, $2, $3)`, [
      id,
      name,
      email ?? `${id}@example.org`,
    ]);
  const session = (id, userId) =>
    run(
      `insert into ${tables.sessions} (id, expires_at, token, user_id) values ($1, $2, $3, $4)`,
      [id, new Date("2027-01-15T00:00:00Z"), `tok_${id}`, userId],
    );
  const linkedAccount = (id, userId, providerId = "bitbaum-signin") =>
    run(
      `insert into ${tables.accounts} (id, account_id, provider_id, user_id) values ($1, $2, $3, $4)`,
      [id, `acc_${id}`, providerId, userId],
    );
  return { db, run, tables, user, session, linkedAccount };
}

test("pairwiseSubject matches the shared broker's pinned literal byte for byte", () => {
  const SECRET = "pinned-pairwise-secret-pinned-pairwise-secret";
  const SECTOR = "heidi.orangecat.ch";
  const USER = "user_0001";
  const PINNED = "m3WHe/cShFoAQJRw97b8ZR2x2/jg4L7yo4TXEmCtr28=";
  const WORK = "life_6f1c2b9e-3d4a-4e5f-8a7b-0c1d2e3f4a5b";
  const HOME = "life_0a9b8c7d-6e5f-4a3b-9c2d-1e0f9a8b7c6d";

  assert.equal(
    pairwiseSubject({ secret: SECRET, sector: SECTOR, userId: USER }),
    PINNED,
  );
  assert.equal(
    pairwiseSubject({
      secret: SECRET,
      sector: SECTOR,
      userId: USER,
      lifeId: USER,
    }),
    PINNED,
  );
  const work = pairwiseSubject({
    secret: SECRET,
    sector: SECTOR,
    userId: USER,
    lifeId: WORK,
  });
  const home = pairwiseSubject({
    secret: SECRET,
    sector: SECTOR,
    userId: USER,
    lifeId: HOME,
  });
  assert.notEqual(work, PINNED);
  assert.notEqual(home, work);
  assert.notEqual(
    pairwiseSubject({
      secret: SECRET,
      sector: "solon.orangecat.ch",
      userId: USER,
      lifeId: WORK,
    }),
    work,
  );
  assert.throws(
    () =>
      pairwiseSubject({
        secret: SECRET,
        sector: SECTOR,
        userId: USER,
        lifeId: "user_0002",
      }),
    /life_<uuid>/,
  );
  assert.equal(
    sectorOf("https://heidi.orangecat.ch/api/auth/callback/bitbaum-signin"),
    SECTOR,
  );
});

test("personTag is deterministic per scope and unlinkable across scopes", () => {
  const secret = "test-nullifier-secret";
  const a1 = personTag({ secret, holderUserId: "u1", scope: "org-solon-1" });
  const a2 = personTag({ secret, holderUserId: "u1", scope: "org-solon-1" });
  const b = personTag({ secret, holderUserId: "u1", scope: "org-solon-2" });
  const other = personTag({ secret, holderUserId: "u2", scope: "org-solon-1" });
  assert.equal(a1, a2);
  assert.notEqual(a1, b);
  assert.notEqual(a1, other);
  assert.throws(() =>
    personTag({ secret, holderUserId: "u1", scope: "bad|scope" }),
  );
});

test("heteronym tables stay outside authSchema and support prefixes", async () => {
  const tables = createHeteronymTables();
  assert.deepEqual(Object.values(tables).map(getTableName), [
    "identity_links",
    "identity_handovers",
  ]);
  assert.equal("identityLinks" in authSchema, false);
  const prefixed = await ddl(createHeteronymTables("auth_"));
  assert.equal(prefixed.replaceAll("auth_", ""), await ddl(tables));
});

test("full circle lifecycle: create, switch, sameKeeper, D6a independence, D6 signOutCircle, D9 handover", async () => {
  const { db, run, tables, user, session, linkedAccount } = await database();
  try {
    const h = createHeteronyms({ run, maxIdentities: 3 });
    await user("keeper", "Cato", "cato@example.ch");
    await user("stranger", "Ada", "ada@example.ch");
    await user("no-mail", "Anon", "anon@users.invalid");

    // Holder must have a deliverable email address (D5).
    await assert.rejects(
      () => h.create("no-mail", { name: "Alt" }),
      (e) => e instanceof HeteronymRefusal && e.code === "holder-needs-email",
    );

    const studio = await h.create("keeper", {
      name: "Zurich Studio",
      kind: "organization",
      note: "Studio",
    });
    const poet = await h.create("keeper", {
      name: "Alvaro",
      kind: "human",
      note: "Pen name",
    });
    const bot = await h.create("keeper", {
      name: "Research Bot",
      kind: "agent",
    });

    assert.ok(isLifeId(studio.lifeId));
    assert.ok(studio.lifeId.startsWith(LIFE_PREFIX));
    assert.ok(HETERONYM_KINDS.includes(bot.kind));
    assert.ok(
      isHeteronymPlaceholderEmail(heteronymPlaceholderEmail(studio.lifeId)),
    );

    // Cap enforced.
    await assert.rejects(
      () => h.create("keeper", { name: "Fourth" }),
      (e) => e instanceof HeteronymRefusal && e.code === "limit-reached",
    );

    // One-level circle only: an identity cannot hold another identity.
    await assert.rejects(
      () => h.create(studio.id, { name: "Nested" }),
      (e) => e instanceof HeteronymRefusal && e.code === "already-an-identity",
    );

    // Circle visible from both holder and heteronym, with AccountMenu mapping.
    const fromKeeper = await h.circleOf("keeper");
    assert.equal(fromKeeper.length, 4);
    assert.equal(fromKeeper[0].isHolder, true);
    assert.equal(fromKeeper[0].isCurrent, true);

    const targets = toAccountTargets(fromKeeper, { [poet.id]: 3 });
    assert.equal(targets.length, 3);
    assert.equal(targets.find((t) => t.id === poet.id)?.waiting, 3);
    assert.equal(targets.find((t) => t.id === studio.id)?.note, "Studio");
    assert.equal("email" in targets[0].user, false);

    // Switching replaces session and clears IP/UA.
    await session("s1", "keeper");
    const switched = await h.switchSession("keeper", poet.id, {
      currentSessionId: "s1",
    });
    assert.equal(switched.target.id, poet.id);
    const oldSess = await run(
      `select id from ${tables.sessions} where id = $1`,
      ["s1"],
    );
    assert.equal(oldSess.length, 0);

    // Self-switch and stranger switch refused.
    assert.deepEqual(await h.canSwitch("keeper", "keeper"), {
      allowed: false,
      code: "self-target",
    });
    assert.deepEqual(await h.canSwitch("keeper", "stranger"), {
      allowed: false,
      code: "not-in-circle",
    });

    // Honest self-review disclosure (sameKeeper) without exposing names/holder.
    assert.deepEqual(await h.sameKeeper(studio.id, poet.id), {
      sameKeeper: true,
    });
    assert.deepEqual(await h.sameKeeper("keeper", poet.id), {
      sameKeeper: true,
    });
    assert.deepEqual(await h.sameKeeper(poet.id, "stranger"), {
      sameKeeper: false,
    });

    // D6: signOutCircle ends every active member's sessions, not stranger's.
    await session("s-keeper", "keeper");
    await session("s-studio", studio.id);
    await session("s-stranger", "stranger");
    const ended = await h.signOutCircle(poet.id);
    assert.ok(ended.sessionsEnded >= 3);
    const strangerStill = await run(
      `select id from ${tables.sessions} where user_id = 'stranger'`,
      [],
    );
    assert.equal(strangerStill.length, 1);

    // D6a: markIndependent permanently isolates an identity from its circle.
    const marked = await h.markIndependent(bot.id);
    assert.equal(marked.marked, true);
    const botCircle = await h.circleOf(bot.id);
    assert.deepEqual(
      botCircle.map((m) => m.id),
      [bot.id],
    );
    assert.deepEqual(await h.canSwitch(bot.id, "keeper"), {
      allowed: false,
      code: "lost-circle",
    });
    assert.deepEqual(await h.canSwitch("keeper", bot.id), {
      allowed: false,
      code: "not-in-circle",
    });
    assert.deepEqual(await h.sameKeeper("keeper", bot.id), {
      sameKeeper: false,
    });
    await assert.rejects(
      () => h.signOutCircle(bot.id),
      (e) => e instanceof HeteronymRefusal && e.code === "lost-circle",
    );

    // D9: handover link stores only hash, checks email-taken BEFORE cutting link,
    // and strips former sessions/accounts on acceptance.
    const now = new Date("2026-12-30T12:00:00Z");
    await session("s-studio-old", studio.id);
    await linkedAccount("a-studio-old", studio.id);
    const offer = await h.offerHandover("keeper", studio.id, { now });
    assert.equal(offer.expiresAt.getTime(), now.getTime() + HANDOVER_TTL_MS);
    const storedRows = await run(
      `select token_hash from ${tables.handovers} where identity_user_id = $1`,
      [studio.id],
    );
    assert.notEqual(storedRows[0]?.token_hash, offer.token);

    // Peek does not spend the offer.
    const preview = await h.peekHandover(offer.token, { now });
    assert.equal(preview?.identityUserId, studio.id);
    assert.equal(preview?.name, "Zurich Studio");

    // Taken email is refused BEFORE the link or offer is touched.
    await assert.rejects(
      () =>
        h.acceptHandover(offer.token, {
          email: "ada@example.ch",
          now,
        }),
      (e) => e instanceof HeteronymRefusal && e.code === "email-taken",
    );
    assert.ok(await h.peekHandover(offer.token, { now }));

    // Real acceptance cuts link, strips prior sessions/accounts, sets new email.
    const accepted = await h.acceptHandover(offer.token, {
      email: "new-owner@example.ch",
      now,
    });
    assert.equal(accepted.userId, studio.id);
    assert.equal(accepted.email, "new-owner@example.ch");
    assert.equal(await h.peekHandover(offer.token, { now }), null);
    assert.equal(
      (
        await run(`select id from ${tables.sessions} where user_id = $1`, [
          studio.id,
        ])
      ).length,
      0,
    );
    assert.equal(
      (
        await run(`select id from ${tables.accounts} where user_id = $1`, [
          studio.id,
        ])
      ).length,
      0,
    );
    assert.deepEqual(await h.canSwitch("keeper", studio.id), {
      allowed: false,
      code: "not-in-circle",
    });

    // Holder can delete an owned identity; identity cannot delete holder.
    await assert.rejects(
      () => h.deleteIdentity(poet.id, "keeper"),
      (e) => e instanceof HeteronymRefusal && e.code === "not-holder",
    );
    await h.deleteIdentity("keeper", poet.id);
    assert.deepEqual(
      (await h.circleOf("keeper")).map((m) => m.id),
      ["keeper"],
    );
  } finally {
    await db.close();
  }
});
