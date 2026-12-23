import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseChangelogMarkdown, parseRoadmapMarkdown } from "../dist/index.js";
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
