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
    title: "Lending {#lending}",
    line: "Between neighbours.",
    status: "in progress",
    progress: 50,
    targetDate: "2027-01",
    milestones: [
      { title: "Ask for a book, and both see the loan {#ask}", done: true },
      { title: "A due date", done: false },
    ],
  });
  assert.equal(map.progress, 100);
});

test("a changelog is read newest first, whole, and without what has no date", () => {
  const entries = parseChangelogMarkdown(CHANGELOG);
  assert.deepEqual(
    entries.map(({ date, title, done }) => [date, title, done]),
    [
      ["2026-12-23", "0.2.0", "Ask a neighbour. In your own words. {#ask}"],
      ["2026-12-20", null, "Prose that runs over two lines."],
    ],
  );
  assert.equal(entries[0].sections[0].heading, "Added");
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
