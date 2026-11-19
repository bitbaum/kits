// Delivered, read, deleted: what the ticks and the tombstones decide.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deliveredToAll,
  initialMessengerState,
  messengerReducer,
  receiptTime,
  reviveConversation,
  reviveMessage,
  tombstoneOf,
  withDelivered,
} from "../dist/react/messenger.js";

const T = (iso) => new Date(iso);
const START = T("2026-11-01T00:00:00Z");
const person = (actorId, extra = {}) => ({
  actorId,
  kind: "human",
  name: actorId,
  joinedAt: START,
  visibleFrom: "thread-start",
  ...extra,
});
const dm = (extra = {}) => ({
  id: "c1",
  createdAt: START,
  participants: [person("me"), person("maya")],
  ...extra,
});
const msg = (id, authorId, body, at, extra = {}) => ({
  id,
  threadId: "c1",
  authorId,
  body,
  createdAt: T(at),
  ...extra,
});

test("a message is delivered once every other person's device has it", () => {
  const m = msg("m1", "me", "hi", "2026-11-10T10:00:00Z");
  // The app reports no delivery at all: one tick, never a claimed second.
  assert.equal(deliveredToAll(dm(), m), false);
  const reached = withDelivered(dm(), "maya", T("2026-11-10T10:00:05Z"));
  assert.equal(deliveredToAll(reached, m), true);
  // A mark before the message does not deliver it, and marks never go back.
  const early = withDelivered(dm(), "maya", T("2026-11-10T09:00:00Z"));
  assert.equal(deliveredToAll(early, m), false);
  assert.equal(
    withDelivered(
      reached,
      "maya",
      T("2026-11-10T09:00:00Z"),
    ).participants[1].lastDeliveredAt.toISOString(),
    "2026-11-10T10:00:05.000Z",
  );
});

test("in a group, delivered means every person, and reading counts as receiving", () => {
  const group = dm({
    participants: [
      person("me"),
      person("maya", { lastDeliveredAt: T("2026-11-10T10:01:00Z") }),
      person("leo", { lastReadAt: T("2026-11-10T10:02:00Z") }),
      person("ana"),
    ],
  });
  const m = msg("m1", "me", "hi", "2026-11-10T10:00:00Z");
  assert.equal(deliveredToAll(group, m), false);
  const all = withDelivered(group, "ana", T("2026-11-10T10:03:00Z"));
  assert.equal(deliveredToAll(all, m), true);
});

test("delivery marks arrive as JSON and as an event", () => {
  const c = reviveConversation({
    ...dm(),
    participants: [person("me"), { ...person("maya"), lastDeliveredAt: "2026-11-10T10:00:05Z" }],
  });
  assert.ok(c.participants[1].lastDeliveredAt instanceof Date);
  let s = messengerReducer(initialMessengerState("me"), {
    type: "list-loaded",
    conversations: [dm()],
  });
  s = messengerReducer(s, {
    type: "delivered",
    conversationId: "c1",
    actorId: "maya",
    at: T("2026-11-10T10:00:05Z"),
  });
  assert.equal(
    s.conversations[0].participants[1].lastDeliveredAt.toISOString(),
    "2026-11-10T10:00:05.000Z",
  );
});

test("a message deleted for everyone keeps its place and nothing of what it said", () => {
  const m = msg("m1", "maya", "secret", "2026-11-10T10:00:00Z", {
    reactions: [{ emoji: "👍", actorIds: ["me"] }],
    attachments: [{ id: "a1", kind: "image" }],
  });
  const gone = tombstoneOf(m, T("2026-11-10T11:00:00Z"));
  assert.equal(gone.body, "");
  assert.deepEqual(gone.attachments, []);
  assert.deepEqual(gone.reactions, []);
  assert.equal(gone.deletedAt.toISOString(), "2026-11-10T11:00:00.000Z");
  assert.equal(
    reviveMessage({ ...m, deletedAt: "2026-11-10T11:00:00Z" }).deletedAt instanceof Date,
    true,
  );

  let s = messengerReducer(initialMessengerState("me"), {
    type: "list-loaded",
    conversations: [
      dm({
        unread: 0,
        last: { body: "later", authorId: "maya", createdAt: T("2026-11-10T12:00:00Z") },
      }),
    ],
  });
  s = messengerReducer(s, { type: "open", id: "c1" });
  s = messengerReducer(s, { type: "thread-loaded", id: "c1", messages: [m], before: null });
  s = messengerReducer(s, { type: "message", message: gone, seen: false });
  // In place, not added; and not news: no unread, the list's last line stays.
  assert.equal(s.threads.c1.messages.length, 1);
  assert.equal(s.threads.c1.messages[0].body, "");
  assert.ok(s.threads.c1.messages[0].deletedAt);
  assert.equal(s.conversations[0].unread, 0);
  assert.equal(s.conversations[0].last.body, "later");
});

test("a receipt time is the clock today and the date before", () => {
  const now = T("2026-11-15T15:00:00Z");
  assert.match(receiptTime(T("2026-11-15T14:02:00Z"), "en-GB", "UTC", now), /^14:02$/);
  assert.match(receiptTime(T("2026-11-12T14:02:00Z"), "en-GB", "UTC", now), /12 Nov.*14:02/);
});

test("pinned conversations come first, newest first among them", async () => {
  const { sortByNewest } = await import("../dist/react/messenger.js");
  const c = (id, at, extra = {}) => ({
    ...dm({ id }),
    last: { body: "", authorId: "maya", createdAt: T(at) },
    ...extra,
  });
  const order = sortByNewest([
    c("old-pinned", "2026-11-01T00:00:00Z", { pinned: true }),
    c("new", "2026-11-15T00:00:00Z"),
    c("newer-pinned", "2026-11-10T00:00:00Z", { pinned: true }),
  ]).map((x) => x.id);
  assert.deepEqual(order, ["newer-pinned", "old-pinned", "new"]);
});
