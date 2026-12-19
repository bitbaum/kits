import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { atomDate, atomFeed, changelogFeed, statusLabel } from "../dist/index.js";
import { ChangelogDocument } from "../dist/react/index.js";

/**
 * The Tlonix site's feed, as its own script wrote it (lokios-site
 * tools/pages/log-feed.py, committed log.xml of 2026-12-19). Read back into
 * the writer's inputs, it must come out byte for byte: moving the site onto
 * atomFeed changes nothing a feed reader sees.
 */
const tlonix = readFileSync(new URL("./fixtures/tlonix-log.xml", import.meta.url), "utf8");
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const one = (xml, re) => unescape(re.exec(xml)[1]);

test("regenerates the Tlonix site's log.xml byte for byte", () => {
  const entries = [...tlonix.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, xml]) => ({
    id: one(xml, /<id>(.*?)<\/id>/),
    url: one(xml, /<link rel="alternate" type="text\/html" href="(.*?)"\/>/),
    title: one(xml, /<title>(.*?)<\/title>/),
    // The site writes days; the writer makes them noon UTC as the site did.
    published: one(xml, /<published>(\d{4}-\d{2}-\d{2})T12:00:00Z<\/published>/),
    updated: one(xml, /<updated>(\d{4}-\d{2}-\d{2})T12:00:00Z<\/updated>/),
    html: one(xml, /<content type="html">([\s\S]*?)<\/content>/),
  }));
  assert.equal(entries.length, 3);
  const base = "https://tlonix.orangecat.ch/";
  const out = atomFeed({
    id: `${base}log.html`,
    title: "Tlonix: the log",
    subtitle: "What changed in Tlonix, and when.",
    alternateUrl: `${base}log.html`,
    selfUrl: `${base}log.xml`,
    author: { name: "Tlonix", uri: base },
    entries,
  });
  assert.equal(out, tlonix);
});

test("escapes text and attributes once, and drops what XML cannot carry", () => {
  const out = atomFeed({
    id: "https://example.org/changes",
    title: "Ben & Jerry's <changes>",
    author: { name: 'A "quoted" <name>', email: "a@example.org" },
    lang: "de",
    entries: [
      {
        id: "https://example.org/changes#a",
        url: 'https://example.org/changes?x=1&y="2"#a',
        title: "Fixed <script>alert(1)</script>\u0007",
        updated: "2026-12-19T08:30:00+01:00",
        html: '<p>Use <code>a && b</code> & "quotes"</p>',
        summary: "One <b>line</b>",
        categories: [{ term: "works-today", label: 'works today, "really"' }],
      },
    ],
  });
  assert.match(out, /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom" xml:lang="de">/);
  assert.match(out, /<title>Ben &amp; Jerry's &lt;changes&gt;<\/title>/);
  assert.match(out, /<name>A "quoted" &lt;name&gt;<\/name><email>a@example\.org<\/email>/);
  assert.match(out, /href="https:\/\/example\.org\/changes\?x=1&amp;y=&quot;2&quot;#a"/);
  assert.match(out, /<title>Fixed &lt;script&gt;alert\(1\)&lt;\/script&gt;<\/title>/);
  assert.match(
    out,
    /<content type="html">&lt;p&gt;Use &lt;code&gt;a &amp;&amp; b&lt;\/code&gt; &amp; "quotes"&lt;\/p&gt;<\/content>/,
  );
  assert.match(out, /<category term="works-today" label="works today, &quot;really&quot;"\/>/);
  assert.match(out, /<summary>One &lt;b&gt;line&lt;\/b&gt;<\/summary>/);
  assert.match(out, /<updated>2026-12-19T08:30:00\+01:00<\/updated>/);
  assert.ok(!out.includes("\u0007"));
  // Well formed enough for a reader: one root, every entry closed.
  assert.equal(out.match(/<entry>/g).length, out.match(/<\/entry>/g).length);
  assert.ok(out.endsWith("</feed>\n"));
});

test("the feed's updated is its newest entry's, compared as times, not as text", () => {
  const out = atomFeed({
    id: "urn:x",
    title: "x",
    author: { name: "x" },
    entries: [
      { id: "urn:a", title: "a", text: "a", updated: "2026-12-19T23:30:00-02:00" },
      { id: "urn:b", title: "b", text: "b", updated: "2026-12-20T00:30:00Z" },
    ],
  });
  // 23:30 at UTC-2 is 01:30 UTC on the 20th: later than 00:30 UTC.
  assert.match(out, /^ {2}<updated>2026-12-19T23:30:00-02:00<\/updated>$/m);
  assert.match(out, /<content>a<\/content>/);
});

test("refuses a feed that would not be valid Atom", () => {
  const ok = { id: "urn:a", title: "a", text: "a", updated: "2026-12-19" };
  const feed = (over) => () =>
    atomFeed({ id: "urn:f", title: "f", author: { name: "f" }, entries: [ok], ...over });
  assert.throws(feed({ id: " " }), /an id and a title/);
  assert.throws(feed({ entries: [ok, ok] }), /two entries have the id "urn:a"/);
  assert.throws(feed({ entries: [{ ...ok, updated: "19 December 2026" }] }), /not a date/);
  assert.throws(feed({ entries: [{ ...ok, updated: "2026-02-31T25:00:00Z" }] }), /not a date/);
  assert.throws(feed({ entries: [{ id: "urn:b", title: "b", updated: "2026-12-19" }] }), /body/);
  assert.throws(feed({ author: undefined }), /no author/);
  assert.throws(feed({ entries: [] }), /needs `updated`/);
  assert.doesNotThrow(
    feed({ author: undefined, entries: [{ ...ok, authors: [{ name: "Ada" }] }] }),
  );
  assert.equal(atomDate("2026-12-19"), "2026-12-19T12:00:00Z");
  assert.equal(atomDate(new Date(Date.UTC(2026, 11, 19))), "2026-12-19T00:00:00.000Z");
});

const changes = [
  {
    id: "real-sky",
    date: "2026-12-18",
    tag: "feature",
    status: "works-today",
    title: "The real sky",
    summary: "All 9,096 stars & the planets <where they stand>.",
    items: ["Checked against PyEphem."],
  },
  {
    id: "installer",
    date: "2026-12-19",
    tag: "platform",
    status: "planned",
    title: "An installer image",
    summary: "Not yet.",
  },
  { id: "online", date: "2026-12-17", tag: "improvement", title: "Online", summary: "Up." },
];

test("changelogFeed: one call from ChangelogEntry[], status and tag as categories", () => {
  const out = changelogFeed({
    id: "https://example.org/changelog",
    title: "Changes",
    author: { name: "Example" },
    alternateUrl: "https://example.org/changelog",
    entries: changes,
    entryUrl: (entry) => `https://example.org/changelog#${entry.id}`,
    statusLabels: { "works-today": "works today" },
    tagLabels: { feature: "New" },
  });
  assert.match(out, /^ {2}<updated>2026-12-19T12:00:00Z<\/updated>$/m);
  assert.match(out, /<id>https:\/\/example\.org\/changelog#real-sky<\/id>/);
  assert.match(
    out,
    /<category term="works-today" label="works today"\/>\n {4}<category term="feature" label="New"\/>/,
  );
  assert.match(out, /<category term="planned" label="Planned"\/>/);
  assert.match(out, /<category term="improvement"\/>/);
  assert.match(
    out,
    /&lt;p&gt;All 9,096 stars &amp;amp; the planets &amp;lt;where they stand&amp;gt;\.&lt;\/p&gt;&lt;ul&gt;&lt;li&gt;Checked against PyEphem\.&lt;\/li&gt;&lt;\/ul&gt;/,
  );
});

test("a status is a word: the entry's own, the app's, the default, or the key", () => {
  assert.equal(statusLabel({}), undefined);
  assert.equal(statusLabel({ status: "shipped" }), "Shipped");
  assert.equal(statusLabel({ status: "shipped" }, { shipped: "Ausgeliefert" }), "Ausgeliefert");
  assert.equal(statusLabel({ status: "works-today" }), "works-today");
  assert.equal(
    statusLabel({ status: "works-today", statusLabel: "works today, on NixOS" }, {}),
    "works today, on NixOS",
  );
});

/**
 * The static render: the changelog as HTML at build time, with React on the
 * build machine and none in the browser. No hydration markers, no script, no
 * event handler: the string is the page.
 */
test("ChangelogDocument renders to a plain HTML string at build time, status as a word", () => {
  const html = renderToStaticMarkup(
    createElement(ChangelogDocument, {
      entries: changes,
      lang: "en",
      formatDate: (iso) =>
        new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(
          new Date(`${iso}T12:00:00Z`),
        ),
      statusLabels: { "works-today": "works today" },
    }),
  );
  assert.match(
    html,
    /<time dateTime="2026-12-18">18 December 2026<\/time><span class="bp-changelog-status" data-status="works-today">works today<\/span><span class="bp-changelog-tag">Feature<\/span>/,
  );
  assert.match(html, /data-status="planned">Planned<\/span>/);
  assert.equal(html.match(/bp-changelog-status/g).length, 2, "an entry with no status shows none");
  assert.match(html, /All 9,096 stars &amp; the planets &lt;where they stand&gt;\./);
  assert.doesNotMatch(html, /<script|<!--|onclick|data-reactroot/i);
});
