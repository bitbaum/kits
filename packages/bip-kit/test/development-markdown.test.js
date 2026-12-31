import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  developmentFromMarkdown,
  linkDevelopment,
  parseChangelogMarkdown,
  parseRoadmapMarkdown,
} from "../dist/index.js";
import { readDevelopment } from "../dist/node/index.js";
import { DevelopmentPage } from "../dist/react/index.js";

const ROADMAP = `# Roadmap

Intro, not a goal.

## Now

### Lending {#lending}

Between **neighbours**.
More about it.

- [x] Ask for a book, and both
      see the loan {#ask}
- [ ] A due date

Target: 2027-01

## Shipped

### The map
`;
const CHANGELOG = `# Changelog

## Unreleased

- Not yet.

## 2026-12-20

Prose that runs
over two lines.

## 0.2.0 - 2026-12-23

### Added

- **Ask a neighbour.** In your own
  words. {#ask}
  - detail
`;

test("a roadmap is read with its buckets, wrapped steps and target", () => {
  const [lending, map] = parseRoadmapMarkdown(ROADMAP);
  assert.deepEqual(lending, {
    title: "Lending",
    id: "lending",
    line: "Between neighbours.",
    status: "in progress",
    progress: 50,
    targetDate: "2027-01",
    milestones: [
      { title: "Ask for a book, and both see the loan", done: true, id: "ask" },
      { title: "A due date", done: false, id: null },
    ],
  });
  assert.equal(map.progress, 100);
  assert.equal(map.id, null);
});

test("a changelog is read newest first, whole, and without what has no date", () => {
  const entries = parseChangelogMarkdown(CHANGELOG);
  assert.deepEqual(
    entries.map(({ date, title, done }) => [date, title, done]),
    [
      ["2026-12-23", "0.2.0", "Ask a neighbour. In your own words."],
      ["2026-12-20", null, "Prose that runs over two lines."],
    ],
  );
  assert.equal(entries[0].sections[0].heading, "Added");
  assert.deepEqual(entries[0].sections[0].items, [
    { lead: "Ask a neighbour.", text: "In your own words.", refs: ["ask"] },
  ]);
  assert.deepEqual(
    entries.map((entry) => entry.refs),
    [[["ask"]], [[]]],
  );
});

// Found on a public profile on 2026-12-31: a page that printed the map's
// strings as they came showed "{#room-words}" at the end of 200 changelog
// lines and five roadmap titles. The mark is the author's; no reader sees it.
test("no string a parser returns holds an id mark, and every id is kept as data", () => {
  const roadmap = parseRoadmapMarkdown(`## Now

### A room of people {#room} and more

Say a few words. {#stray}

- [x] Words to each other {#room-words}
- [ ] A name while you are there
      {#room-names}
`);
  const changelog = parseChangelogMarkdown(`## 2026-12-31 — Rooms {#room}

- **A room has people in it.** You see who is there. {#room-words}
- Twenty pieces by one artist. {#nihilore} {#room}
- {#room-names}

## 2026-12-30

Told in a paragraph. {#room}
`);
  assert.doesNotMatch(JSON.stringify([roadmap, changelog]), /\{#/);
  assert.equal(roadmap[0].title, "A room of people and more");
  assert.equal(roadmap[0].id, "room");
  assert.equal(roadmap[0].line, "Say a few words.");
  assert.deepEqual(roadmap[0].milestones, [
    { title: "Words to each other", done: true, id: "room-words" },
    { title: "A name while you are there", done: false, id: "room-names" },
  ]);
  assert.equal(changelog[0].title, "Rooms");
  assert.equal(
    changelog[0].done,
    "A room has people in it. You see who is there.\nTwenty pieces by one artist.\n",
  );
  assert.deepEqual(changelog[0].refs, [["room-words"], ["nihilore", "room"], ["room-names"]]);
  assert.deepEqual(changelog[1].refs, [["room"]]);

  // The links hold without the marks in the text.
  const linked = linkDevelopment(
    developmentFromMarkdown(
      { slug: "acme", name: "Acme" },
      {
        roadmap: "## Now\n\n### Rooms {#room}\n\n- [x] Words {#room-words}\n",
        changelog: "## 2026-12-31\n\n- You see who is there. {#room-words}\n",
      },
    ),
  );
  assert.equal(linked.goals[0].steps[0].deliveredIn[0].line, "You see who is there.");
  assert.equal(linked.changes[0].lines[0].advances[0].stepAnchor, "step-room-words");
  assert.deepEqual(linked.danglingRefs, []);
});

test("an id mark written as code is a sentence about the convention, and stays", () => {
  const [entry] = parseChangelogMarkdown(
    "## 2026-12-31\n\n- Put `{#id}` on the line that delivered it. {#marks}\n",
  );
  assert.equal(entry.done, "Put {#id} on the line that delivered it.");
  assert.deepEqual(entry.refs, [["marks"]]);
  const linked = linkDevelopment({
    slug: "acme",
    name: "Acme",
    what: null,
    roadmap: [],
    changelog: [entry],
  });
  assert.equal(linked.changes[0].lines[0].text, "Put {#id} on the line that delivered it.");
  assert.deepEqual(linked.danglingRefs, ["marks"]);
});

test("a product draws its own files, linked both ways, with no dead profile link", () => {
  const folder = mkdtempSync(join(tmpdir(), "bip-kit-"));
  assert.throws(() => readDevelopment(folder, { slug: "acme", name: "Acme" }), /ROADMAP\.md/);
  writeFileSync(join(folder, "ROADMAP.md"), ROADMAP);
  writeFileSync(join(folder, "CHANGELOG.md"), CHANGELOG);
  const profile = readDevelopment(folder, { slug: "acme", name: "Acme" });
  const page = (props) =>
    renderToStaticMarkup(createElement(DevelopmentPage, { profile, ...props }));
  const roadmap = page({ section: "roadmap" });
  assert.match(roadmap, /href="\/changelog#change-2026-12-23"/);
  assert.doesNotMatch(roadmap, /href="#"/);
  assert.doesNotMatch(roadmap, /\{#/);
  assert.match(page({ section: "changelog" }), /href="\/roadmap#step-ask"/);
  assert.match(page({ section: "roadmap", profileHref: "/p" }), /href="\/p"/);
});

test("a change keeps its bold first words, its heading, and is dated in the reader's words", () => {
  const profile = developmentFromMarkdown(
    { slug: "acme", name: "Acme" },
    { roadmap: ROADMAP, changelog: CHANGELOG },
  );
  const [asked] = linkDevelopment(profile).changes[0].lines;
  assert.deepEqual(
    [asked.lead, asked.heading, asked.text],
    ["Ask a neighbour.", "Added", "Ask a neighbour. In your own words."],
  );
  const page = (props) =>
    renderToStaticMarkup(createElement(DevelopmentPage, { profile, ...props }));
  const changelog = page({ section: "changelog" });
  assert.match(changelog, /<h3>Added<\/h3>/);
  assert.match(changelog, /<strong>Ask a neighbour\.<\/strong> In your own words\./);
  const german = {
    labels: { beta: "" },
    linkLabels: { advances: "Bringt voran", deliveredIn: "Gekommen am" },
    statusLabels: { "in progress": "in Arbeit" },
    headingLabels: { Added: "Neu" },
    formatDate: (date) => date.split("-").reverse().join("."),
  };
  assert.match(
    page({ section: "changelog", ...german }),
    /23\.12\.2026.*<h3>Neu<\/h3>.*Bringt voran/,
  );
  const roadmap = page({ section: "roadmap", ...german });
  assert.match(roadmap, /in Arbeit.*Gekommen am.*23\.12\.2026/);
  assert.doesNotMatch(roadmap, /Beta|in progress/);
});
