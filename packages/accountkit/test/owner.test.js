import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createManagers,
  isNamedOwner,
  ownerNamed,
} from "@bitbaum/accountkit/auth/managers";

const env = { OWNER_EMAILS: "Owner@Example.org, two@example.org" };

test("a confirmed owner address is the owner, however it is written", () => {
  const who = { id: "u1", email: " owner@example.ORG ", emailVerified: true };
  assert.equal(isNamedOwner(who, env), true);
});

test("an address nobody confirmed proves nothing", () => {
  for (const emailVerified of [false, null, undefined, "true", 1])
    assert.equal(
      isNamedOwner(
        { id: "u1", email: "owner@example.org", emailVerified },
        env,
      ),
      false,
      String(emailVerified),
    );
});

test("an id is enough by itself: the account's, or the one it had before", () => {
  const ids = { OWNER_ACTOR_IDS: "abc, def" };
  assert.equal(isNamedOwner({ id: "abc" }, ids), true);
  assert.equal(isNamedOwner({ id: "x", actorId: "def" }, ids), true);
  assert.equal(isNamedOwner({ id: "ab", actorId: null }, ids), false);
});

test("with nothing set there is no owner", () => {
  for (const none of [{}, { OWNER_EMAILS: "", OWNER_ACTOR_IDS: " , " }]) {
    assert.equal(ownerNamed(none), false);
    assert.equal(
      isNamedOwner({ id: "", email: "", emailVerified: true }, none),
      false,
    );
  }
  assert.equal(isNamedOwner(null, env), false);
  assert.equal(ownerNamed(env), true);
});

test("createManagers asks it only while there is no admin", async () => {
  let admins = [];
  const m = createManagers({
    run: async () => admins,
    isBootstrapAdmin: (user) => isNamedOwner(user, env),
  });
  const owner = { id: "u1", email: "owner@example.org", emailVerified: true };
  assert.deepEqual(await m.managerOf(owner), { userId: "u1", role: "admin" });
  admins = [{ one: 1 }];
  assert.equal(await m.managerOf(owner), null);
});
