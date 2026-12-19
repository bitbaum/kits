/**
 * The parsers and request builders, on responses recorded from the real APIs
 * on 2026-12-19 (test/fixtures; trimmed to a few results, and NSF's records to
 * the fields asked for). No network.
 *
 * `substrata-before.json` is what Substrata's own parsers returned for the
 * same fixtures before they moved here: the package must return exactly that,
 * plus the one field it adds (`authors`).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  arxivUrl,
  invertedToText,
  nsfUrl,
  openAireUrl,
  openAlexUrl,
  parseArxiv,
  parseNsf,
  parseOpenAire,
  parseOpenAlex,
  parseUsaSpending,
  usaSpendingBody,
  type ScienceItem,
} from "../src/index.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const json = (name: string): unknown => JSON.parse(fixture(name));
const before = json("substrata-before.json") as Record<string, Omit<ScienceItem, "authors">[]>;
const withoutAuthors = (items: ScienceItem[]) =>
  items.map((item) => {
    const copy: Partial<ScienceItem> = { ...item };
    delete copy.authors;
    return copy;
  });

const parsed: Record<string, ScienceItem[]> = {
  "openalex-euv-recent.json": parseOpenAlex(json("openalex-euv-recent.json")),
  "openalex-euv-cited.json": parseOpenAlex(json("openalex-euv-cited.json")),
  "arxiv-euv.xml": parseArxiv(fixture("arxiv-euv.xml")),
  "nsf-euv.json": parseNsf(json("nsf-euv.json")),
  "openaire-euv.json": parseOpenAire(json("openaire-euv.json")),
  "usaspending-rebco.json": parseUsaSpending(json("usaspending-rebco.json")),
};

for (const [name, items] of Object.entries(parsed)) {
  test(`${name}: exactly what Substrata parsed before the move`, () => {
    assert.ok(items.length > 0);
    assert.deepEqual(withoutAuthors(items), before[name]);
  });
}

test("OpenAlex: authors in order, abstract rebuilt, DOI link, citations as reported", () => {
  const [first] = parsed["openalex-euv-cited.json"] as ScienceItem[];
  assert.ok(first);
  assert.equal(first.citations, 320);
  assert.equal(first.url, "https://doi.org/10.3390/nano12162754");
  assert.ok(first.authors.length > 0);
  assert.ok(first.abstract.split(" ").length > 50);
  assert.equal(invertedToText({ lithography: [2], EUV: [1], High: [0] }), "High EUV lithography");
});

test("OpenAlex: a conference paper is a paper (ICLR), a dataset is not", () => {
  const items = parseOpenAlex(json("openalex-rsi-cited.json"));
  const dgm = items.find((i) => i.title.startsWith("Darwin Gödel Machine"));
  assert.ok(dgm, "the ICLR paper is kept");
  assert.equal(dgm.kind, "paper");
  assert.equal(dgm.venue, "International Conference on Learning Representations");
  assert.equal(dgm.authors[0], "Jenny Zhang");
  assert.equal(
    parseOpenAlex({ results: [{ id: "https://openalex.org/W8", title: "x", type: "dataset" }] })
      .length,
    0,
  );
});

test("arXiv: id without version, authors, PDF link, date", () => {
  const items = parseArxiv(fixture("arxiv-rsi-since.xml"));
  assert.equal(items.length, 5);
  for (const item of items) {
    assert.match(item.id, /^arxiv:\d{4}\.\d{4,5}$/);
    assert.equal(item.pdfUrl, `https://arxiv.org/pdf/${item.id.slice(6)}`);
    assert.ok(item.authors.length > 0, item.title);
    assert.ok(item.publishedOn && item.publishedOn >= "2026-11-01");
  }
  const [p] = parseArxiv(`<feed><entry>
    <id>http://arxiv.org/abs/2609.01234v2</id><published>2026-09-10T00:00:00Z</published>
    <title>Tin droplet &amp; plasma</title><summary>  Laser-produced plasma.  </summary>
    <author><name>A. Author</name></author><author><name>A. Author</name></author>
    <arxiv:affiliation>TU Delft</arxiv:affiliation></entry></feed>`);
  assert.ok(p);
  assert.equal(p.id, "arxiv:2609.01234");
  assert.equal(p.title, "Tin droplet & plasma");
  assert.deepEqual(p.authors, ["A. Author", "A. Author"]);
});

test("request builders: the same URLs Substrata sent, the contact passed in", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  const q = { phrases: ["EUV lithography", 'EUV "source"'] };
  const recent = new URL(openAlexUrl(q, now, "recent", { contact: "ops@example.org" }));
  assert.equal(
    recent.searchParams.get("filter"),
    'title_and_abstract.search:"EUV lithography" OR "EUV source",from_publication_date:2024-12-19',
  );
  assert.equal(recent.searchParams.get("per-page"), "40");
  assert.equal(recent.searchParams.get("mailto"), "ops@example.org");
  assert.equal(recent.searchParams.get("api_key"), null);
  const cited = new URL(
    openAlexUrl(q, now, "cited", { contact: "https://example.org", apiKey: "k" }),
  );
  assert.equal(cited.searchParams.get("sort"), "cited_by_count:desc");
  assert.equal(cited.searchParams.get("per-page"), "15");
  assert.equal(cited.searchParams.get("mailto"), null, "a URL is not an address");
  assert.equal(cited.searchParams.get("api_key"), "k");
  assert.ok(cited.searchParams.get("filter")?.endsWith("from_publication_date:2021-12-19"));

  assert.equal(
    new URL(arxivUrl(q)).searchParams.get("search_query"),
    'ti:"EUV lithography" OR abs:"EUV lithography" OR ti:"EUV source" OR abs:"EUV source"',
  );
  assert.equal(
    new URL(
      arxivUrl(q, { since: new Date("2026-12-12T00:00:00Z"), until: now, maxResults: 5 }),
    ).searchParams.get("search_query"),
    '(ti:"EUV lithography" OR abs:"EUV lithography" OR ti:"EUV source" OR abs:"EUV source") AND submittedDate:[202612120000 TO 202612191200]',
  );
  assert.equal(new URL(nsfUrl("EUV", now)).searchParams.get("dateStart"), "12/19/2023");
  assert.equal(new URL(openAireUrl("EUV", now)).searchParams.get("fromStartDate"), "2021-12-19");
  assert.deepEqual(JSON.parse(usaSpendingBody(q, now)).filters.time_period, [
    { start_date: "2023-12-19", end_date: "2026-12-19" },
  ]);
});
