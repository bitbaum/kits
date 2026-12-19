/**
 * The fetch: pace, identity, retry, which sources a run reaches, and the
 * merge across sources. Every response is a recorded fixture served by a fake
 * `fetch`; time is a fake clock. No network.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  collect,
  createPacer,
  dedupe,
  newSince,
  politeGet,
  relevance,
  userAgent,
  type ScienceItem,
} from "../src/index.ts";

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

interface Call {
  url: string;
  init: RequestInit;
}

/** A fetch that answers from fixtures by host, and records what it was asked. */
function fakeFetch(routes: Record<string, string | number>, calls: Call[] = []) {
  return Object.assign(
    async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      calls.push({ url, init });
      const u = new URL(url);
      const key =
        Object.keys(routes).find((k) => url.includes(k)) ??
        Object.keys(routes).find((k) => u.hostname.includes(k));
      const body = key === undefined ? 404 : routes[key];
      if (typeof body === "number") return new Response("no", { status: body });
      return new Response(fixture(body as string), { status: 200 });
    },
    { calls },
  ) as typeof fetch & { calls: Call[] };
}

/** A pacer on a fake clock: sleeping only moves the clock. */
function fakeTime() {
  let t = 1_000_000;
  const slept: number[] = [];
  const now = () => t;
  const sleep = async (ms: number) => {
    slept.push(ms);
    t += ms;
  };
  return { now, sleep, slept, pacer: createPacer({ now, sleep }) };
}

test("userAgent: an address as mailto, a URL as a link, nothing refused", () => {
  assert.equal(userAgent({ contact: "ops@example.org", name: "X" }), "X (mailto:ops@example.org)");
  assert.equal(
    userAgent({ contact: "https://example.org/bot" }),
    "sciencekit (+https://example.org/bot)",
  );
  assert.throws(() => userAgent({ contact: " " }), /contact/);
});

test("pacer: arXiv requests start 3.1 s apart, in order; grant APIs are never held", async () => {
  const time = fakeTime();
  await Promise.all([
    time.pacer.wait("arxiv"),
    time.pacer.wait("arxiv"),
    time.pacer.wait("arxiv"),
    time.pacer.wait("nsf"),
    time.pacer.wait("nsf"),
  ]);
  assert.deepEqual(time.slept, [3_100, 3_100], "the first arXiv request is not delayed");
  await time.pacer.wait("openalex");
  await time.pacer.wait("openalex");
  assert.deepEqual(time.slept.slice(2), [100]);
});

test("politeGet: says who is asking, retries once, names the host on failure", async () => {
  const time = fakeTime();
  const calls: Call[] = [];
  const res = await politeGet("openalex", "https://api.openalex.org/works?x", {
    contact: "ops@example.org",
    name: "Test",
    fetch: fakeFetch({ "api.openalex.org": "openalex-euv-recent.json" }, calls),
    pacer: time.pacer,
  });
  assert.equal(res.status, 200);
  const headers = calls[0]?.init.headers as Record<string, string>;
  assert.equal(headers["User-Agent"], "Test (mailto:ops@example.org)");
  assert.equal(headers.Accept, "application/json");

  const failing = fakeFetch({ "export.arxiv.org": 503 });
  await assert.rejects(
    politeGet("arxiv", "https://export.arxiv.org/api/query?x", {
      contact: "https://example.org",
      fetch: failing,
      pacer: time.pacer,
      sleep: time.sleep,
    }),
    /export\.arxiv\.org 503/,
  );
  assert.equal(failing.calls.length, 2, "one retry");
});

const ALL = {
  "api.openalex.org": "openalex-euv-recent.json",
  "api.nsf.gov": "nsf-euv.json",
  "api.openaire.eu": "openaire-euv.json",
  "api.usaspending.gov": "usaspending-rebco.json",
  "export.arxiv.org": "arxiv-euv.xml",
};
const EUV = { phrases: ["EUV lithography", "EUV source"], context: ["euv"] };

test("collect: every source, arXiv last, a failing source named and the rest kept", async () => {
  const time = fakeTime();
  const fetch = fakeFetch({ ...ALL, "api.openaire.eu": 405 });
  const { items, failed } = await collect(EUV, {
    contact: "ops@example.org",
    now: new Date("2026-12-19T12:00:00Z"),
    fetch,
    pacer: time.pacer,
    sleep: time.sleep,
  });
  assert.deepEqual(failed, ["openaire (api.openaire.eu 405)"]);
  // OpenAlex twice (newest, most cited), NSF per phrase, DOE once, arXiv once.
  const sources = items.map((i) => i.source);
  assert.equal(sources.filter((s) => s === "openalex").length, 6);
  assert.equal(sources.filter((s) => s === "nsf").length, 6);
  assert.equal(sources.filter((s) => s === "doe").length, 4);
  assert.equal(sources.at(-1), "arxiv");
  const usa = fetch.calls.find((c) => c.url.includes("usaspending"));
  assert.equal(usa?.init.method, "POST");
  assert.equal((usa?.init.headers as Record<string, string>)["Content-Type"], "application/json");
  const arxiv = fetch.calls.find((c) => c.url.includes("arxiv"));
  assert.equal((arxiv?.init.headers as Record<string, string>).Accept, "application/atom+xml");
});

test("collect: out of time, nothing more starts; arXiv needs four seconds", async () => {
  const fetch = fakeFetch(ALL);
  let left = 3_000;
  const { items } = await collect(EUV, {
    contact: "ops@example.org",
    fetch,
    pacer: fakeTime().pacer,
    remainingMs: () => left,
    sources: ["arxiv", "doe"],
  });
  assert.ok(items.every((i) => i.source === "doe"));
  left = 500;
  assert.equal(
    (await collect(EUV, { contact: "x@y.z", fetch, remainingMs: () => left })).items.length,
    0,
  );
});

const item = (over: Partial<ScienceItem>): ScienceItem => ({
  id: "openalex:W1",
  source: "openalex",
  kind: "paper",
  title: "A title",
  abstract: "",
  authors: [],
  venue: null,
  year: 2026,
  publishedOn: "2026-12-01",
  url: "https://openalex.org/W1",
  doi: null,
  pdfUrl: null,
  citations: null,
  institutions: [],
  funder: null,
  programme: null,
  amount: null,
  currency: null,
  ...over,
});

test("dedupe: a preprint, OpenAlex's record of it and its journal version are one work", () => {
  const preprint = item({
    id: "arxiv:2612.01234",
    source: "arxiv",
    kind: "preprint",
    title: "Self-improving agents, recursively",
    authors: ["A. Author"],
    url: "https://arxiv.org/abs/2612.01234",
    pdfUrl: "https://arxiv.org/pdf/2612.01234",
  });
  const record = item({
    id: "openalex:W2",
    title: "Self-Improving Agents — Recursively",
    doi: "10.48550/arXiv.2612.01234v2",
    citations: 3,
  });
  const journal = item({
    id: "openalex:W3",
    title: "Self-improving agents, recursively.",
    doi: "10.1000/J.5",
    citations: 9,
    venue: "Journal",
  });
  const other = item({ id: "openalex:W4", title: "Something else", doi: "10.1000/j.5x" });
  const out = dedupe([preprint, record, journal, other]);
  assert.equal(out.length, 2);
  const [one] = out;
  assert.equal(one?.id, "arxiv:2612.01234", "the first copy is kept");
  assert.equal(one?.citations, 9, "the highest count any source reported");
  assert.equal(one?.doi, "10.48550/arXiv.2612.01234v2");
  assert.equal(preprint.citations, null, "inputs are not changed");
  assert.equal(dedupe([preprint, journal], { byTitle: false }).length, 2);
  assert.equal(
    dedupe([
      item({ doi: "10.1000/ABC" }),
      item({ id: "openalex:W9", title: "Other", doi: "10.1000/abc" }),
    ]).length,
    1,
    "DOIs compare without case",
  );
});

const RSI = {
  phrases: ["recursive self-improvement", "self-improving agent"],
  context: ["agent", "agents"],
};

test("newSince: both sources, only what is new and on topic, newest first", async () => {
  const calls: Call[] = [];
  const fetch = fakeFetch(
    { "api.openalex.org": "openalex-rsi-cited.json", "export.arxiv.org": "arxiv-rsi-since.xml" },
    calls,
  );
  const since = new Date("2026-09-01T00:00:00Z");
  const { items, failed } = await newSince(RSI, since, {
    contact: "https://example.org",
    now: new Date("2026-12-19T12:00:00Z"),
    fetch,
    pacer: fakeTime().pacer,
  });
  assert.deepEqual(failed, []);
  assert.equal(calls.length, 2);
  assert.match(calls[1]?.url ?? "", /submittedDate%3A%5B202609010000\+TO\+202612191200%5D/);
  assert.match(calls[0]?.url ?? "", /from_publication_date%3A2026-09-01/);
  assert.ok(items.length > 0);
  for (const i of items) {
    assert.ok((i.publishedOn ?? "") >= "2026-09-01", `${i.title} is older`);
    assert.ok(relevance(i, RSI).score >= 2);
  }
  const dates = items.map((i) => i.publishedOn ?? "");
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.ok(
    !items.some((i) => i.title.startsWith("Darwin Gödel")),
    "April is not new since September",
  );
});

test("newSince: most cited asks OpenAlex alone and sorts by citations", async () => {
  const calls: Call[] = [];
  const { items } = await newSince(RSI, new Date("2025-12-19T00:00:00Z"), {
    contact: "ops@example.org",
    order: "cited",
    now: new Date("2026-12-19T12:00:00Z"),
    fetch: fakeFetch({ "api.openalex.org": "openalex-rsi-cited.json" }, calls),
    pacer: fakeTime().pacer,
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0]?.url ?? "", /sort=cited_by_count%3Adesc/);
  assert.equal(items[0]?.title.startsWith("Darwin Gödel Machine"), true);
  const cites = items.map((i) => i.citations ?? -1);
  assert.deepEqual(
    cites,
    [...cites].sort((a, b) => b - a),
  );
});
