// What a product offers before it can take money: tiers, prices as a reader
// writes them, and the list of people who asked to be told.
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  formatMoney,
  joinWaitlist,
  readWaitlistEntry,
  waitlistTiers,
} from "../dist/plans/index.js";

const tiers = [
  { id: "free", price: { amount: 0, currency: "CHF" }, period: "month", access: "open" },
  { id: "plus", price: { amount: 1200, currency: "CHF" }, period: "month", access: "waitlist" },
  { id: "pro", price: { amount: 4900, currency: "CHF" }, period: "month", access: "waitlist" },
  { id: "town", price: null, period: "year", access: "contact" },
];
const open = waitlistTiers(tiers);

test("only tiers on a waitlist can be asked about", () => {
  assert.deepEqual(open, ["plus", "pro"]);
});

test("a price is written from the smallest unit, without cents when there are none", () => {
  assert.match(formatMoney({ amount: 1200, currency: "CHF" }, "en"), /^CHF\s12$/);
  assert.match(formatMoney({ amount: 1250, currency: "CHF" }, "en"), /^CHF\s12\.50$/);
  assert.match(formatMoney({ amount: 0, currency: "CHF" }, "en"), /^CHF\s0$/);
  assert.match(formatMoney({ amount: 4900, currency: "EUR" }, "de"), /^49\s€$/);
  // A currency without cents is not divided.
  assert.match(formatMoney({ amount: 1500, currency: "JPY" }, "en"), /^¥1,500$/);
});

test("bitcoin is written in sats", () => {
  assert.equal(formatMoney({ amount: 21000, currency: "SAT" }, "en"), "21,000 sats");
});

test("an address is trimmed and lower-cased, so one person is one row", () => {
  const read = readWaitlistEntry({ email: "  Ada@Example.CH ", tier: "plus" }, open);
  assert.deepEqual(read, { ok: true, entry: { email: "ada@example.ch", tier: "plus" } });
});

test("what is not an address is refused as the address", () => {
  for (const email of ["", "ada", "ada@", "ada@example", "a b@example.ch", "a@b@c.ch", 7])
    assert.deepEqual(readWaitlistEntry({ email, tier: "plus" }, open), {
      ok: false,
      reason: "email",
    });
  assert.equal(readWaitlistEntry({ email: `${"a".repeat(250)}@x.ch`, tier: "plus" }, open).ok, false);
});

test("a request cannot join a list the product does not keep", () => {
  for (const tier of ["free", "town", "gold", "", undefined])
    assert.deepEqual(readWaitlistEntry({ email: "ada@example.ch", tier }, open), {
      ok: false,
      reason: "tier",
    });
  assert.deepEqual(readWaitlistEntry("ada@example.ch", open), { ok: false, reason: "malformed" });
});

test("language and source are kept when they are plain, dropped when they are not", () => {
  const good = readWaitlistEntry(
    { email: "ada@example.ch", tier: "pro", locale: "de-CH", source: "model-sheet" },
    open,
  );
  assert.deepEqual(good.entry, {
    email: "ada@example.ch",
    tier: "pro",
    locale: "de-CH",
    source: "model-sheet",
  });
  const odd = readWaitlistEntry(
    { email: "ada@example.ch", tier: "pro", locale: "<script>", source: "x".repeat(60) },
    open,
  );
  assert.deepEqual(odd.entry, { email: "ada@example.ch", tier: "pro" });
});

test("joining stores once, and asking twice is not an error", async () => {
  const rows = new Map();
  const store = {
    async add(entry) {
      const key = `${entry.email}|${entry.tier}`;
      if (rows.has(key)) return "already";
      rows.set(key, entry);
      return "added";
    },
  };
  const now = () => new Date("2026-11-30T12:00:00Z");
  const body = { email: "Ada@example.ch", tier: "plus", locale: "de" };
  const first = await joinWaitlist({ body, tiers: open, store, now });
  assert.deepEqual(first, { status: 200, body: { ok: true } });
  const second = await joinWaitlist({ body, tiers: open, store, now });
  assert.deepEqual(second, { status: 200, body: { ok: true, already: true } });
  assert.equal(rows.size, 1);
  assert.equal(rows.get("ada@example.ch|plus").at, "2026-11-30T12:00:00.000Z");
  // The same person may ask about another tier.
  await joinWaitlist({ body: { ...body, tier: "pro" }, tiers: open, store, now });
  assert.equal(rows.size, 2);
});

test("a bad request stores nothing and says which part was wrong", async () => {
  let asked = 0;
  const store = {
    async add() {
      asked++;
      return "added";
    },
  };
  const res = await joinWaitlist({ body: { email: "nope", tier: "plus" }, tiers: open, store });
  assert.deepEqual(res, { status: 400, body: { ok: false, reason: "email" } });
  assert.equal(asked, 0);
});
