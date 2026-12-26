import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  checkClaims,
  developmentFromMarkdown,
  linkDevelopment,
  plainText,
  roadmapFromRegister,
  roadmapIndex,
} from "../dist/index.js";
import { globToRegExp, runClaimsCheck } from "../dist/node/index.js";
import { RoadmapDocument, StatusLabel } from "../dist/react/index.js";

/**
 * Every kind of finding, on a made-up product small enough to read. The point
 * of each test is the FAILING case: a check that cannot fail checks nothing.
 */

const ROADMAP = `# Roadmap

## Done

### The player {#player}

- [x] Plays a record {#play}

## Planned

### The phone {#phone}

- [ ] An app for the phone {#phone-app}
`;

const roadmap = roadmapIndex(
  linkDevelopment(
    developmentFromMarkdown({ slug: "p", name: "P" }, { roadmap: ROADMAP, changelog: "" }),
  ),
);

const label = (state, id) =>
  `<a data-status="${state}"${id ? ` data-roadmap="${id}" href="/roadmap#step-${id}"` : ""}>${state}</a>`;

const check = (register, pages, extra = {}) =>
  checkClaims({ register, roadmap, pages, exists: () => true, ...extra });
const kinds = (findings) => findings.map((f) => f.kind);

test("the roadmap is read by bip-kit's own ids, and a ticked step has shipped", () => {
  assert.equal(roadmap.play.shipped, true);
  assert.equal(roadmap.player.shipped, true);
  assert.equal(roadmap["phone-app"].shipped, false);
});

test("a truthful product has no findings", () => {
  const found = check(
    {
      facts: { licence: { value: "MIT", stated: ["under the (\\w+) licence"] } },
      claims: [
        { id: "plays", state: "works", say: "It plays a record", proof: { test: "t.js" } },
        { id: "phone", state: "planned", say: "An app for the phone", roadmap: "phone-app" },
      ],
    },
    {
      "index.html": `<p>It plays a record ${label("works", "play")}, under the MIT licence.</p>
<p>An app for the phone ${label("planned", "phone-app")}</p>`,
    },
  );
  assert.deepEqual(found, []);
});

test("a planned claim without a roadmap item, or with one that is not there", () => {
  const found = check(
    {
      claims: [
        { id: "a", state: "planned" },
        { id: "b", state: "idea", roadmap: "nowhere" },
      ],
    },
    { "index.html": "<p>hello</p>" },
  );
  assert.deepEqual(kinds(found), ["planned-without-roadmap", "planned-without-roadmap"]);
  assert.match(found[1].say, /"nowhere", which is not on the roadmap/);
});

test("a product with no roadmap at all cannot have planned claims", () => {
  const found = checkClaims({
    register: { claims: [{ id: "a", state: "planned", roadmap: "phone-app" }] },
    roadmap: null,
    pages: { "index.html": "<p>hello</p>" },
    exists: () => true,
  });
  assert.deepEqual(kinds(found), ["planned-without-roadmap"]);
});

test("the list says planned and the roadmap says shipped, and the reverse", () => {
  const found = check(
    {
      claims: [
        { id: "a", state: "planned", roadmap: "play" },
        { id: "b", state: "works", roadmap: "phone-app", proof: { path: "app" } },
      ],
    },
    { "index.html": "<p>hello</p>" },
  );
  assert.deepEqual(kinds(found), ["roadmap-disagrees", "roadmap-disagrees"]);
  assert.match(found[0].say, /has shipped/);
  assert.match(found[1].say, /not shipped yet/);
});

test("a claim that works needs a proof, and the proof has to be there", () => {
  const found = check(
    {
      claims: [
        { id: "nothing", state: "works" },
        { id: "gone", state: "works", proof: { test: "test/gone.test.js" } },
        { id: "there", state: "works", proof: { path: "src/there.ts" } },
      ],
    },
    { "index.html": "<p>hello</p>" },
    { exists: (path) => path === "src/there.ts" },
  );
  assert.deepEqual(kinds(found), ["proof-gone", "proof-gone"]);
  assert.equal(found[1].file, "test/gone.test.js");
});

test("a sentence the list still has and no page says any more", () => {
  const found = check(
    { claims: [{ id: "a", state: "works", say: "It mixes two records", proof: { path: "x" } }] },
    { "index.html": "<p>It plays a record.</p>" },
  );
  assert.deepEqual(kinds(found), ["claim-not-on-page"]);
});

test("a planned label without a link, with a dead link, and against the roadmap", () => {
  const page = [
    `<p>one ${label("planned")}</p>`,
    `<p>two ${label("idea", "nowhere")}</p>`,
    `<p>three ${label("planned", "play")}</p>`,
    `<p>four ${label("works", "phone-app")}</p>`,
    `<p>five <span data-status="soonish">soonish</span></p>`,
    `<p>six ${label("works")}</p>`,
  ].join("\n");
  const found = check({}, { "index.html": page });
  assert.deepEqual(kinds(found), [
    "label-without-link",
    "label-without-link",
    "roadmap-disagrees",
    "roadmap-disagrees",
    "label-unknown",
  ]);
  assert.deepEqual(
    found.map((f) => f.line),
    [1, 2, 3, 4, 5],
  );
});

test("an exception has to be in the list, and the list's have to be used", () => {
  const page = `<a data-status="planned" data-why="partner">planned</a>
<a data-status="planned" data-why="unlisted">planned</a>`;
  const found = check(
    { exceptions: { partner: "Another product's roadmap.", stale: "Nothing uses this." } },
    { "index.html": page },
  );
  assert.deepEqual(kinds(found), ["label-without-link", "exception-unused"]);
  assert.match(found[0].say, /"unlisted"/);
  assert.match(found[1].say, /"stale"/);
});

test("a product's own label markup is a setting, not a rewrite", () => {
  const register = {
    roadmap: { "rm-phone": { state: "planned", text: "The phone" } },
    labels: {
      tag: '<(?:a|span)\\b[^>]*\\bclass="st st-([a-z]+)"[^>]*>',
      kinds: { today: "works", plan: "planned" },
      link: '(?:href="mission\\.html#|data-roadmap=")(rm-[a-z0-9-]+)"',
    },
  };
  const pages = {
    "a.html": '<a class="st st-plan" href="mission.html#rm-phone">planned</a>',
    "b.html": '<span class="st st-plan">planned</span>',
  };
  const found = checkClaims({
    register,
    roadmap: roadmapFromRegister(register.roadmap),
    pages,
    exists: () => true,
  });
  assert.deepEqual(
    found.map((f) => [f.kind, f.file]),
    [["label-without-link", "b.html"]],
  );
});

test("a fact a page states differently, as a number or as a word, with its line", () => {
  const found = check(
    {
      facts: {
        worlds: { value: 12, stated: ["\\b([A-Za-z]+|\\d+) painted Worlds\\b"] },
        licence: { value: "MIT", wrong: ["licence is not (?:chosen|decided)"] },
      },
    },
    {
      "index.html": "<p>Twelve painted Worlds.</p>\n<p>The licence is not\n chosen yet.</p>",
      "manual.html": "<p>12 painted Worlds</p>\n\n<p>There are <b>eight</b> painted Worlds.</p>",
    },
  );
  assert.deepEqual(
    found.map((f) => [f.kind, f.file, f.line]),
    [
      ["fact-differs", "manual.html", 3],
      ["fact-differs", "index.html", 2],
    ],
  );
});

test("a fact a program counted differently, or could not count", () => {
  const found = check(
    { facts: { worlds: { value: 12 }, licence: { value: "MIT" }, languages: { value: 9 } } },
    { "index.html": "<p>hello</p>" },
    { counted: { worlds: 8, licence: null, languages: 9 } },
  );
  assert.deepEqual(kinds(found), ["fact-differs", "fact-differs"]);
  assert.match(found[0].say, /the repository has 8/);
  assert.match(found[1].say, /could not be counted/);
});

test("a measured figure stands on a page only when the list has it", () => {
  const numbers = [
    {
      say: "under 1% of one core",
      where: "distro/README.md, the desktop test",
      date: "2026-12-19",
    },
  ];
  const pages = {
    "index.html": "<p>It idles at under 1% of one core.</p><p>Starts in 4 seconds.</p>",
  };
  const found = check({ numbers }, pages);
  assert.deepEqual(
    found.map((f) => [f.kind, f.say]),
    [["number-unlisted", 'says "4 seconds", a measured figure the list of numbers does not have']],
  );
  assert.deepEqual(
    check({ numbers, notMeasured: { "Starts in 4 seconds": "a setting, not a result" } }, pages),
    [],
  );
});

test("a number in the list says where and when, and is still on a page", () => {
  const found = check(
    { numbers: [{ say: "twice as fast", where: "", date: "last week" }] },
    { "index.html": "<p>hello</p>" },
  );
  assert.deepEqual(kinds(found), ["number-incomplete", "number-incomplete", "number-incomplete"]);
});

test("a pattern that cannot be read is said, not skipped", () => {
  const found = check(
    { facts: { a: { value: 1, stated: ["("] } }, measured: ["["] },
    { "index.html": "<p>hello</p>" },
  );
  assert.deepEqual(kinds(found), ["register", "register"]);
});

test("plain text keeps the line a sentence began on", () => {
  const { text, lineAt } = plainText("<p>one</p>\n<p>two\n  <b>three</b></p>");
  assert.equal(text, "one two three");
  assert.equal(lineAt(text.indexOf("three")), 3);
});

test("globs stay inside a folder unless they say otherwise", () => {
  assert.ok(globToRegExp("site/*.html").test("site/index.html"));
  assert.ok(!globToRegExp("site/*.html").test("site/de/index.html"));
  assert.ok(globToRegExp("content/**/*.md").test("content/blog/a/b.md"));
  assert.ok(globToRegExp("content/**/*.md").test("content/a.md"));
  assert.ok(!globToRegExp("site/*.html").test("site/indexXhtml"));
});

// ── The command, on real files ────────────────────────────────────────────────

const CLI = join(dirname(fileURLToPath(import.meta.url)), "../dist/node/claims-cli.js");

function product(files) {
  const root = mkdtempSync(join(tmpdir(), "bip-claims-"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), typeof text === "string" ? text : JSON.stringify(text));
  }
  return root;
}
const run = (root, ...args) =>
  spawnSync(process.execPath, [CLI, "check", "--root", root, ...args], { encoding: "utf8" });

const TRUE_PRODUCT = {
  "ROADMAP.md": ROADMAP,
  "package.json": { license: "MIT" },
  "worlds/a.nix": "",
  "worlds/b.nix": "",
  "worlds/readme.txt": "",
  "src/player.ts": "",
  "site/index.html": `<p>Two painted Worlds, MIT.</p><p>An app ${label("planned", "phone-app")}</p>`,
  "claims.json": {
    pages: ["site/*.html"],
    facts: {
      licence: { value: "MIT", counted: { json: { file: "package.json", key: "license" } } },
      worlds: {
        value: 2,
        counted: { entries: { dir: "worlds", match: "\\.nix$" } },
        stated: ["\\b([A-Za-z]+|\\d+) painted Worlds\\b"],
      },
    },
    claims: [
      {
        id: "plays",
        state: "works",
        proof: { path: "src/player.ts", url: "https://example.org/" },
      },
      { id: "phone", state: "planned", roadmap: "phone-app" },
    ],
  },
};

test("the command: a truthful product exits 0 and says what it did not probe", () => {
  const out = run(product(TRUE_PRODUCT));
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /1 file\(s\) agree with the list; 1 address\(es\) not probed/);
});

test("the command: a stale page exits 1 and names the file and the line", () => {
  const root = product({
    ...TRUE_PRODUCT,
    "worlds/c.nix": "",
    "site/index.html": `<p>hello</p>\n<p>Eight painted Worlds.</p>\n<p>An app ${label("planned")}</p>`,
  });
  const out = run(root);
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(out.stdout, /worlds: the list says 2, the repository has 3/);
  assert.match(out.stdout, /site\/index\.html:2 {2}says "Eight painted Worlds"/);
  assert.match(out.stdout, /site\/index\.html:3 {2}a "planned" label has no link/);
  assert.match(out.stdout, /claims: 3 finding\(s\)/);
});

test("the command: no register, no pages or a missing roadmap is 'could not look', never clean", () => {
  const none = run(product({ "site/index.html": "<p>hello</p>" }));
  assert.equal(none.status, 2);
  assert.match(none.stderr, /could not look/);
  const noPages = run(product({ "claims.json": { pages: ["site/*.html"] } }));
  assert.equal(noPages.status, 2);
  assert.match(noPages.stderr, /no file matches/);
  const unnamed = run(product({ "claims.json": {}, "site/index.html": "" }));
  assert.equal(unnamed.status, 2);
  const noRoadmap = run(
    product({
      "claims.json": { pages: ["site/*.html"], roadmapFile: "docs/ROADMAP.md" },
      "site/index.html": "<p>hello</p>",
    }),
  );
  assert.equal(noRoadmap.status, 2);
});

test("with --live an address that does not answer is a finding", async () => {
  const root = product(TRUE_PRODUCT);
  const down = await runClaimsCheck({
    root,
    live: true,
    fetcher: async () => new Response("", { status: 503 }),
  });
  assert.equal(down.exit, 1);
  assert.match(down.findings[0].say, /answered 503/);
  const up = await runClaimsCheck({ root, live: true, fetcher: async () => new Response("ok") });
  assert.equal(up.exit, 0);
  assert.equal(up.skippedUrls, 0);
});

// ── What draws the labels and the anchors ─────────────────────────────────────

test("a planned label is a link to its roadmap item; a working one need not be", () => {
  const planned = renderToStaticMarkup(
    createElement(StatusLabel, { state: "planned", roadmap: "phone-app" }),
  );
  assert.equal(
    planned,
    '<a class="bp-status" data-status="planned" data-roadmap="phone-app" href="/roadmap#step-phone-app">planned</a>',
  );
  const works = renderToStaticMarkup(createElement(StatusLabel, { state: "works" }));
  assert.equal(works, '<span class="bp-status" data-status="works">works today</span>');
  // And the check reads exactly what the component draws.
  assert.deepEqual(check({}, { "page.html": planned + works }), []);
  const elsewhere = renderToStaticMarkup(
    createElement(
      StatusLabel,
      { state: "idea", roadmap: "phone", roadmapHref: "/de/roadmap" },
      "Idee",
    ),
  );
  assert.match(elsewhere, /href="\/de\/roadmap#step-phone">Idee</);
});

test("a roadmap item with an id has an address to arrive at", () => {
  const html = renderToStaticMarkup(
    createElement(RoadmapDocument, {
      doc: {
        eyebrow: "",
        title: "Roadmap",
        lede: "",
        buckets: [
          {
            title: "Next",
            summary: "",
            items: [
              { id: "phone-app", title: "An app for the phone", line: "" },
              { title: "No id", line: "" },
            ],
          },
        ],
      },
    }),
  );
  assert.match(html, /<li class="bp-roadmap-item" id="step-phone-app">/);
  assert.equal((html.match(/ id="step-/g) ?? []).length, 1);
});
