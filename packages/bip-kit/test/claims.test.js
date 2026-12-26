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
import { globToRegExp, runClaimsCheck, withoutExcluded } from "../dist/node/index.js";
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

// ── 0.17.0: what the first product to adopt the check still held by hand ─────

const OWN_LABELS = {
  tag: '<(?:a|span)\\b[^>]*\\bclass="st st-([a-z]+)"[^>]*>',
  kinds: { today: "works", hand: "works", dev: "preview", plan: "planned", idea: "idea" },
  link: '(?:href="mission\\.html#|data-roadmap=")(rm-[a-z0-9-]+)"',
};
const st = (kind, id) => `<a class="st st-${kind}" href="mission.html#${id}">${kind}</a>`;

test("a label wears the exact state of its roadmap item, not only shipped or not", () => {
  const register = {
    roadmap: {
      "rm-sync": { state: "dev", text: "Sync" },
      "rm-phone": { state: "plan", text: "The phone" },
      "rm-backup": { state: "hand", text: "Backup, by hand" },
      "rm-old": { state: "shipped", text: "The first release" },
    },
    labels: OWN_LABELS,
  };
  const index = roadmapFromRegister(register.roadmap, OWN_LABELS.kinds);
  assert.deepEqual(
    Object.values(index).map((i) => [i.state, i.shipped]),
    [
      ["preview", false],
      ["planned", false],
      // "by hand" works, though the word is not one the check knew as shipped.
      ["works", true],
      // A word that is no state and no label kind says shipped, and no more.
      [undefined, true],
    ],
  );
  const pages = {
    "true.html": [
      st("dev", "rm-sync"),
      st("plan", "rm-phone"),
      st("hand", "rm-backup"),
      st("today", "rm-backup"),
      st("today", "rm-old"),
    ].join("\n"),
    "stale.html": `<p>fine</p>\n${st("plan", "rm-sync")}\n${st("idea", "rm-phone")}\n${st("dev", "rm-phone")}`,
  };
  const found = checkClaims({ register, roadmap: index, pages, exists: () => true });
  assert.deepEqual(
    found.map((f) => [f.kind, f.file, f.line]),
    [
      ["label-state-differs", "stale.html", 2],
      ["label-state-differs", "stale.html", 3],
      ["label-state-differs", "stale.html", 4],
    ],
  );
  assert.equal(
    found[0].say,
    'a "plan" label says planned for "Sync", which the list has as preview',
  );
  // What 0.16.0 found is found as before, in the same words.
  const before = checkClaims({
    register,
    roadmap: index,
    pages: { "a.html": `${st("plan", "rm-backup")}\n${st("today", "rm-phone")}` },
    exists: () => true,
  });
  assert.deepEqual(kinds(before), ["roadmap-disagrees", "roadmap-disagrees"]);
});

test("a label is held to the claim that names its roadmap item, or that it names itself", () => {
  const register = {
    claims: [
      { id: "phone", state: "idea", roadmap: "phone-app" },
      { id: "plays", state: "works", proof: { path: "src/player.ts" } },
      { id: "sync", state: "preview" },
    ],
  };
  const claimed = (state, claim) => `<span data-status="${state}" data-claim="${claim}">x</span>`;
  assert.deepEqual(
    check(register, {
      "index.html": `${label("idea", "phone-app")} ${claimed("works", "plays")} ${claimed("preview", "sync")}`,
    }),
    [],
  );
  const found = check(register, {
    "index.html": `${label("planned", "phone-app")}\n${claimed("works", "sync")}\n${claimed("works", "gone")}`,
  });
  assert.deepEqual(
    found.map((f) => [f.kind, f.line]),
    [
      ["label-state-differs", 1],
      ["label-state-differs", 2],
      ["label-unknown", 3],
    ],
  );
  assert.match(found[0].say, /says planned for "An app for the phone", which the list has as idea/);
  assert.match(found[1].say, /says works for the claim "sync", which the list has as preview/);
  // <StatusLabel claim> draws what the check reads.
  const drawn = renderToStaticMarkup(createElement(StatusLabel, { state: "works", claim: "sync" }));
  assert.equal(kinds(check(register, { "index.html": drawn }))[0], "label-state-differs");
});

test("a fact may have several right values, and then says why", () => {
  const facts = {
    version: {
      values: ["0.1", "0.3.0-preview"],
      reason: "The module and the image are versioned apart; a page may name either.",
      stated: ["\\bversion (\\d[\\w.-]*\\w)"],
    },
  };
  const pages = {
    "index.html": "<p>version 0.1</p>\n<p>version 0.3.0-preview</p>\n<p>version 0.2</p>",
  };
  const found = check({ facts }, pages, { counted: { version: "0.3.0-preview" } });
  assert.deepEqual(
    found.map((f) => [f.kind, f.line, f.say]),
    [["fact-differs", 3, 'says "version 0.2"; the list says version is 0.1 or 0.3.0-preview']],
  );
  const counted = check({ facts }, { "index.html": "" }, { counted: { version: "0.4" } });
  assert.match(counted[0].say, /the list says 0\.1 or 0\.3\.0-preview, the repository has 0\.4/);
  // More than one value without the reason is a finding of its own.
  const bare = { values: facts.version.values, stated: facts.version.stated };
  const unexplained = check({ facts: { version: bare } }, { "index.html": "<p>version 0.1</p>" });
  assert.deepEqual(kinds(unexplained), ["register"]);
  assert.match(unexplained[0].say, /gives no reason why more than one is right/);
  // `value` and `values` together are one list; one value needs no reason.
  assert.deepEqual(
    check(
      { facts: { v: { value: 12, values: [12], stated: ["(\\w+) Worlds"] } } },
      { "index.html": "<p>Twelve Worlds</p>" },
    ),
    [],
  );
  assert.deepEqual(
    kinds(check({ facts: { v: { stated: ["(\\w+) Worlds"] } } }, { "a.html": "" })),
    ["register"],
  );
});

test("a fact is not looked for on a page that says so, with its reason", () => {
  const version = {
    values: ["0.1", "0.3.0-preview"],
    reason: "The module and the image are versioned apart.",
    stated: ["\\b[Vv]ersion (\\d[\\w.-]*\\w)"],
    wrong: ["\\bno version yet\\b"],
  };
  const pages = {
    "site/index.html": "<p>Version 0.1</p>",
    "site/library.html":
      "<p>Version 9.9 of a book that has no version yet.</p>\n<p>Eight Worlds</p>",
  };
  const worlds = { value: 12, stated: ["(\\w+) Worlds"] };
  assert.equal(check({ facts: { version } }, pages).length, 2);
  const spared = check(
    {
      facts: {
        version: {
          ...version,
          notIn: { "site/library.html": "It names other people's works and their versions." },
        },
        worlds,
      },
    },
    pages,
  );
  // Only that fact is spared there: the page is still read for every other.
  assert.deepEqual(
    spared.map((f) => [f.kind, f.file, f.line]),
    [["fact-differs", "site/library.html", 2]],
  );
  const bad = check(
    {
      facts: {
        version: { ...version, notIn: { "site/lib*.html": "", "site/gone.html": "It moved." } },
      },
    },
    pages,
  );
  assert.deepEqual(kinds(bad), ["register", "exception-unused"]);
});

test("a file is left out of the pages only with its reason, and only while it is there", () => {
  const names = ["site/index.html", "site/log.html", "site/old/a.html", "site/old/b.html"];
  const kept = withoutExcluded(names, {
    "site/log.html": "Dated history, generated from the changelog.",
    "site/old/*.html": "The archive of the first site; nothing in it is claimed today.",
  });
  assert.deepEqual(kept.names, ["site/index.html"]);
  assert.equal(kept.excluded.length, 3);
  assert.deepEqual(kept.findings, []);
  const bad = withoutExcluded(names, { "site/log.html": " ", "site/gone.html": "It moved." });
  assert.deepEqual(
    bad.findings.map((f) => f.kind),
    ["register", "exception-unused"],
  );
  assert.match(bad.findings[0].say, /leaves out site\/log\.html and gives no reason/);
  assert.deepEqual(withoutExcluded(names).names, names);
});

test("the command: an excluded file is not read, and the summary says how many were left out", () => {
  const files = {
    ...TRUE_PRODUCT,
    "site/log.html": "<p>Eight painted Worlds, on the day it was written.</p>",
  };
  const stale = run(product(files));
  assert.equal(stale.status, 1, stale.stdout);
  const claims = {
    ...TRUE_PRODUCT["claims.json"],
    notPages: { "site/log.html": "Dated history: what was true on the day of each entry." },
  };
  const out = run(product({ ...files, "claims.json": claims }));
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /1 file\(s\) agree with the list.*; 1 file\(s\) left out by the list/);
  const noReason = run(
    product({ ...files, "claims.json": { ...claims, notPages: { "site/log.html": "" } } }),
  );
  assert.equal(noReason.status, 1);
  assert.match(noReason.stdout, /leaves out site\/log\.html and gives no reason/);
  const all = run(
    product({
      ...files,
      "claims.json": {
        ...claims,
        notPages: { "site/*.html": "Everything, which is nothing to check." },
      },
    }),
  );
  assert.equal(all.status, 2, "nothing left to read is 'could not look'");
});

const ROADMAP_PAGE = `<h1 id="top">Roadmap</h1>
<ul>
  <li id="rm-sync"><span>Sync between
    two devices</span> ${st("dev", "rm-sync")} more words</li>
  <li id="rm-phone"><span>The phone &amp; the watch</span></li>
  <!-- <li id="rm-dropped"><span>Dropped</span></li> -->
</ul>`;
const drawnRegister = (roadmap, extra = {}) => ({
  roadmap,
  labels: OWN_LABELS,
  roadmapPage: {
    file: "site/mission.html",
    ids: "rm-[a-z0-9-]+",
    title: "^\\s*<span>([\\s\\S]*?)</span>",
    ...extra,
  },
});
const drawn = (register, html = ROADMAP_PAGE) =>
  checkClaims({
    register,
    roadmap: roadmapFromRegister(register.roadmap, OWN_LABELS.kinds),
    pages: { "site/mission.html": html },
    exists: () => true,
  });

test("a roadmap on an HTML page is the roadmap in the list, item for item", () => {
  const roadmap = {
    "rm-sync": { state: "dev", text: "Sync between two devices" },
    "rm-phone": { state: "plan", text: "The phone & the watch" },
  };
  assert.deepEqual(drawn(drawnRegister(roadmap)), []);
  // An item the list has and the page does not; an item the page has and the list does not.
  const missing = drawn(
    drawnRegister({ ...roadmap, "rm-tv": { state: "idea", text: "The television" } }),
  );
  assert.deepEqual(
    missing.map((f) => [f.kind, f.file, f.say]),
    [
      [
        "roadmap-page-differs",
        "site/mission.html",
        'the roadmap item "rm-tv" ("The television") is not on the page: no element has that id',
      ],
    ],
  );
  const extra = drawn(drawnRegister({ "rm-sync": roadmap["rm-sync"] }));
  assert.deepEqual(
    extra.map((f) => [f.kind, f.line]),
    [["roadmap-page-differs", 5]],
  );
  assert.match(
    extra[0].say,
    /has the roadmap item "rm-phone", which the roadmap in the list does not have/,
  );
});

test("the HTML roadmap's titles are held word for word, when asked and when the list has them", () => {
  const roadmap = {
    "rm-sync": { state: "dev", text: "Sync between three devices" },
    "rm-phone": { state: "plan" },
  };
  const found = drawn(drawnRegister(roadmap));
  assert.deepEqual(
    found.map((f) => [f.kind, f.line, f.say]),
    [
      [
        "roadmap-page-differs",
        3,
        '"rm-sync" reads "Sync between two devices"; the list has "Sync between three devices"',
      ],
    ],
  );
  // Without `title` only the ids are compared.
  assert.deepEqual(drawn(drawnRegister(roadmap, { title: undefined })), []);
  // A title the pattern does not find is said, never passed over.
  const untitled = drawn(
    drawnRegister(roadmap),
    '<li id="rm-sync">Sync</li><li id="rm-phone">x</li>',
  );
  assert.match(untitled[0].say, /the title of the roadmap item "rm-sync" was not found/);
  // The same id twice on the page.
  const twice = drawn(
    drawnRegister(roadmap, { title: undefined }),
    '<li id="rm-sync">a</li>\n<li id="rm-sync">b</li><li data-id="rm-x" id="rm-phone">c</li>',
  );
  assert.deepEqual(
    twice.map((f) => [f.line, f.say]),
    [[2, 'has the roadmap item "rm-sync" twice']],
  );
});

test("a line of the HTML roadmap without an id is found, when the list says what a line is", () => {
  const roadmap = { "rm-sync": { state: "dev" } };
  const line = "<li\\b[^>]*>\\s*<span>";
  const page =
    '<ul>\n<li id="rm-sync"><span>Sync</span></li>\n<li><span>Something new</span></li>\n<li class="x" id="other"><span>y</span></li>\n</ul>\n<li>no span, no line</li>';
  const found = drawn(drawnRegister(roadmap, { title: undefined, line }), page);
  assert.deepEqual(
    found.map((f) => [f.kind, f.line, f.say]),
    [
      ["roadmap-page-differs", 3, "a line of the roadmap has no id, so it cannot be in the list"],
      ["roadmap-page-differs", 4, "a line of the roadmap has no id, so it cannot be in the list"],
    ],
  );
  assert.deepEqual(drawn(drawnRegister(roadmap, { title: undefined }), page), []);
});

test("a roadmap page that cannot be compared is said, never taken as agreeing", () => {
  const roadmap = { "rm-sync": { state: "dev" } };
  const noIds = drawn({ roadmap, roadmapPage: { file: "site/mission.html" } });
  assert.deepEqual(kinds(noIds), ["register"]);
  const unread = checkClaims({
    register: drawnRegister(roadmap),
    roadmap: roadmapFromRegister(roadmap),
    pages: { "site/index.html": "" },
    exists: () => true,
  });
  assert.deepEqual(kinds(unread), ["register"]);
  assert.match(unread[0].say, /the roadmap page site\/mission\.html was not read/);
  // Handed over apart from the pages, as the command does for a page "notPages" leaves out.
  assert.deepEqual(
    checkClaims({
      register: drawnRegister(roadmap, { title: undefined }),
      roadmap: roadmapFromRegister(roadmap),
      pages: { "site/index.html": "" },
      exists: () => true,
      roadmapPage: '<li id="rm-sync">Sync</li>',
    }),
    [],
  );
});

test("the command: the HTML roadmap is read and compared, also when it is no page to check", () => {
  const files = {
    "site/index.html": "<p>hello</p>",
    "site/mission.html": ROADMAP_PAGE,
    "claims.json": {
      pages: ["site/*.html"],
      ...drawnRegister({
        "rm-sync": { state: "dev", text: "Sync between two devices" },
        "rm-phone": { state: "plan", text: "The phone" },
      }),
    },
  };
  const out = run(product(files));
  assert.equal(out.status, 1, out.stdout + out.stderr);
  assert.match(
    out.stdout,
    /site\/mission\.html:5 {2}"rm-phone" reads "The phone & the watch"; the list has "The phone"/,
  );
  const gone = run(
    product({ "site/index.html": files["site/index.html"], "claims.json": files["claims.json"] }),
  );
  assert.equal(gone.status, 2);
  assert.match(gone.stderr, /site\/mission\.html, the roadmap page, is not there/);
});

test("a 0.16.0 register is read as before", async () => {
  // The shape of the first product's list: a roadmap of its own words, its own
  // label markup, one value for each fact, no new field.
  const register = {
    pages: ["site/*.html"],
    facts: { worlds: { value: 12, stated: ["\\b(\\w+) painted Worlds\\b"] } },
    roadmap: {
      "rm-worlds": { state: "today", text: "Twelve painted Worlds" },
      "rm-phone": { state: "plan", text: "The phone" },
    },
    labels: { ...OWN_LABELS, exception: '\\bdata-why="([a-z0-9-]+)"' },
    exceptions: { example: "The word is shown as an example of a label." },
  };
  const root = product({
    "claims.json": register,
    "site/index.html": `<p>Twelve painted Worlds ${st("today", "rm-worlds")}</p>
<p>${st("plan", "rm-phone")} <span class="st st-plan" data-why="example">planned</span></p>`,
  });
  const result = await runClaimsCheck({ root });
  assert.deepEqual(result.findings, []);
  assert.equal(result.exit, 0);
  assert.equal(result.excluded, 0);
});
