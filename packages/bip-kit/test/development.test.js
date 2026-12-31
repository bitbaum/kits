import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { developmentProfileFromMap, loadDevelopmentProfile } from "../dist/index.js";
import { DevelopmentPage } from "../dist/react/index.js";

const record = {
  slug: "test",
  name: "Example",
  what: "A project",
  privateNotes: "secret",
  roadmap: [
    {
      title: "Read the evidence",
      status: "active",
      progress: 150,
      targetDate: null,
      milestones: ["https://example.com/proof"],
    },
  ],
  changelog: [{ date: "2026-09-16", done: "Fixed <script>alert(1)</script>" }],
};
test("canonical projection selects the project, excludes private fields and bounds progress", () => {
  const p = developmentProfileFromMap({ projects: [record] }, "test");
  assert.equal(p.roadmap[0].progress, 100);
  assert.equal(p.privateNotes, undefined);
  assert.equal(developmentProfileFromMap({ projects: [record] }, "missing"), null);
  assert.equal(
    developmentProfileFromMap(
      { projects: [{ ...record, roadmap: [{ title: "broken" }] }] },
      "test",
    ),
    null,
  );
});
test("fleet map roadmap milestones retain completion state and source provenance", () => {
  const fleetRecord = {
    ...record,
    roadmap: [
      {
        title: "Ship a reusable renderer",
        status: "active",
        progress: 50,
        targetDate: "2026-10-01",
        milestones: [
          { title: "Contract test passes", done: true },
          { title: "Docs updated", done: false },
        ],
        source: "https://github.com/bitbaum/fleet/issues/1",
      },
    ],
  };
  const profile = developmentProfileFromMap({ projects: [fleetRecord] }, "test");
  assert.deepEqual(profile.roadmap[0].milestones, [
    { title: "Contract test passes", done: true, id: null },
    { title: "Docs updated", done: false, id: null },
  ]);
  assert.equal(profile.roadmap[0].source, "https://github.com/bitbaum/fleet/issues/1");
  const html = renderToStaticMarkup(
    createElement(DevelopmentPage, {
      profile,
      section: "roadmap",
      profileHref: "https://example.com/profile",
    }),
  );
  assert.match(html, /data-done="true"/);
  assert.match(html, /aria-label="Done"/);
  assert.match(html, /Where this comes from/);
});
test("remote failure stays unavailable instead of inventing an empty history", async () => {
  assert.equal(
    await loadDevelopmentProfile(
      "https://example.com/map",
      "test",
      async () => new Response("", { status: 503 }),
    ),
    null,
  );
  assert.equal(
    await loadDevelopmentProfile("https://example.com/map", "test", async () => {
      throw new Error("offline");
    }),
    null,
  );
});
test("public rendering escapes record text and exposes source links and active navigation", () => {
  const p = developmentProfileFromMap({ projects: [record] }, "test");
  const roadmap = renderToStaticMarkup(
    createElement(DevelopmentPage, {
      profile: p,
      section: "roadmap",
      profileHref: "https://example.com/profile",
    }),
  );
  assert.match(roadmap, /href="https:\/\/example.com\/proof"/);
  assert.match(roadmap, /aria-current="page"/);
  const changes = renderToStaticMarkup(
    createElement(DevelopmentPage, {
      profile: p,
      section: "changelog",
      profileHref: "javascript:alert(1)",
    }),
  );
  assert.ok(!changes.includes("<script>"));
  assert.ok(!changes.includes('href="javascript:'));
  assert.match(changes, /&lt;script&gt;/);
  assert.match(changes, /<time dateTime="2026-09-16">2026-09-16<\/time>/);
});

// A map from before 0.20.0 carries the `{#id}` marks inside its strings; a
// newer one carries them beside the strings. A page that prints what
// `developmentProfileFromMap` answers must show no mark either way, and the
// roadmap and the changelog must still find each other.
const marked = {
  ...record,
  roadmap: [
    {
      title: "A room of people {#room}",
      status: "in progress",
      progress: null,
      targetDate: null,
      milestones: [{ title: "Words to each other {#room-words}", done: true }],
    },
  ],
  changelog: [
    {
      date: "2026-12-31",
      done: "You see who is there. {#room-words}\nTwenty pieces by one artist.",
    },
  ],
};
const asData = {
  ...record,
  roadmap: [
    {
      title: "A room of people",
      id: "room",
      status: "in progress",
      progress: null,
      targetDate: null,
      milestones: [{ title: "Words to each other", done: true, id: "room-words" }],
    },
  ],
  changelog: [
    {
      date: "2026-12-31",
      done: "You see who is there.\nTwenty pieces by one artist.",
      refs: [["room-words"], []],
    },
  ],
};
test("a map with the id marks in its strings and one with them as data read the same, with no mark in any text", () => {
  const before = developmentProfileFromMap({ projects: [marked] }, "test");
  const after = developmentProfileFromMap({ projects: [asData] }, "test");
  assert.deepEqual(before, after);
  assert.equal(before.roadmap[0].title, "A room of people");
  assert.equal(before.roadmap[0].id, "room");
  assert.deepEqual(before.roadmap[0].milestones, [
    { title: "Words to each other", done: true, id: "room-words" },
  ]);
  assert.equal(before.changelog[0].done, "You see who is there.\nTwenty pieces by one artist.");
  assert.deepEqual(before.changelog[0].refs, [["room-words"], []]);
  for (const profile of [before, after]) {
    const roadmap = renderToStaticMarkup(
      createElement(DevelopmentPage, { profile, section: "roadmap" }),
    );
    assert.match(roadmap, /id="step-room-words"/);
    assert.match(roadmap, /href="\/changelog#change-2026-12-31"/);
    const changes = renderToStaticMarkup(
      createElement(DevelopmentPage, { profile, section: "changelog" }),
    );
    assert.match(changes, /href="\/roadmap#step-room-words"/);
    assert.doesNotMatch(roadmap + changes, /\{#/);
  }
});
test("ids of the wrong kind in a map are not believed", () => {
  const odd = {
    ...asData,
    roadmap: [
      { ...asData.roadmap[0], id: 7, milestones: [{ title: "Words {#w}", done: true, id: {} }] },
    ],
    changelog: [{ date: "2026-12-31", done: "Said {#w}", refs: "w" }],
  };
  const profile = developmentProfileFromMap({ projects: [odd] }, "test");
  assert.equal(profile.roadmap[0].id, null);
  assert.deepEqual(profile.roadmap[0].milestones, [{ title: "Words", done: true, id: "w" }]);
  assert.deepEqual(profile.changelog, [{ date: "2026-12-31", done: "Said", refs: [["w"]] }]);
});
