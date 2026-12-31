import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  arxivHtmlUrl,
  createFrontier,
  createPaperReader,
  filterFrontierPapers,
  frontierLive,
  gatherFrontier,
  mergePapers,
  paperPlainText,
  toPaper,
  type FrontierPaper,
  type FrontierSnapshot,
  type FrontierTopic,
} from "../src/frontier-entry.ts";
import type { ScienceItem } from "../src/item.ts";

const NOW = new Date("2026-12-31T12:00:00Z");

function sampleItem(overrides: Partial<ScienceItem> = {}): ScienceItem {
  const id = overrides.id ?? "2612.12345";
  return {
    source: "arxiv",
    kind: "preprint",
    id,
    doi: null,
    title: "Unlinkable Pairwise Identity with Zero-Knowledge Nullifiers",
    abstract:
      "We introduce a pairwise subject derivation scheme with per-scope cryptographic nullifiers that prevents cross-application correlation while preserving Sybil resistance.",
    authors: ["Ada Lovelace", "Fernando Pessoa", "David Chaum", "Whitfield Diffie"],
    venue: "arXiv",
    publishedOn: "2026-12-29",
    citations: null,
    amountUsd: null,
    institutions: [],
    url: `https://arxiv.org/abs/${id}`,
    ...overrides,
  };
}

describe("toPaper & mergePapers", () => {
  it("converts moderated arXiv & journal items and rejects unmoderated or out-of-window ones", () => {
    const p = toPaper(sampleItem(), "zk-id", NOW);
    assert.ok(p);
    assert.equal(p.id, "arxiv:2612.12345");
    assert.deepEqual(p.authors, ["Ada Lovelace", "Fernando Pessoa", "David Chaum"]);
    assert.equal(p.moreAuthors, 1);
    assert.equal(p.preprint, true);
    assert.equal(p.where, "arXiv");

    // Reject unmoderated venue
    assert.equal(
      toPaper(sampleItem({ source: "openalex", venue: "Zenodo", kind: "preprint" }), "zk-id", NOW),
      null,
    );
    // Reject future date
    assert.equal(toPaper(sampleItem({ publishedOn: "2027-01-05" }), "zk-id", NOW), null);
    // Reject older than window
    assert.equal(toPaper(sampleItem({ publishedOn: "2026-10-01" }), "zk-id", NOW), null);
    // Reject non-HTTPS url
    assert.equal(
      toPaper(sampleItem({ url: "http://arxiv.org/abs/2612.12345" }), "zk-id", NOW),
      null,
    );
  });

  it("merges duplicate papers across topics and sorts newest first", () => {
    const a = toPaper(sampleItem({ id: "2612.10001", publishedOn: "2026-12-28" }), "zk-id", NOW)!;
    const b = toPaper(sampleItem({ id: "2612.10001", publishedOn: "2026-12-28" }), "agents", NOW)!;
    const c = toPaper(
      sampleItem({
        id: "2612.20002",
        title: "Delegated Agent Credentials",
        publishedOn: "2026-12-30",
      }),
      "agents",
      NOW,
    )!;
    const merged = mergePapers([a, b, c]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0]?.id, "arxiv:2612.20002");
    assert.deepEqual(merged[1]?.topics, ["zk-id", "agents"]);
  });
});

describe("gatherFrontier & createFrontier", () => {
  const topics: FrontierTopic[] = [
    { id: "zk", name: "ZK Identity", query: { phrases: ["zero-knowledge"] } },
    { id: "agents", name: "Agent Auth", query: { phrases: ["agent auth"] } },
  ];

  it("retains previous in-window papers for missed topics without blanking the list", async () => {
    const previous: FrontierSnapshot = {
      updatedAt: "2026-12-30T00:00:00Z",
      missed: [],
      papers: [
        toPaper(sampleItem({ id: "2612.00001", publishedOn: "2026-12-27" }), "agents", NOW)!,
      ],
    };

    const next = await gatherFrontier(
      {
        topics,
        now: () => NOW,
        search: async (_q, _since, topic) => {
          if (topic.id === "agents") throw new Error("source down");
          return {
            items: [sampleItem({ id: "2612.00002", publishedOn: "2026-12-30" })],
            failed: [],
          };
        },
      },
      previous,
    );

    assert.ok(next);
    assert.deepEqual(next.missed, ["agents"]);
    assert.equal(next.papers.length, 2);
    assert.deepEqual(
      next.papers.map((p) => p.id),
      ["arxiv:2612.00002", "arxiv:2612.00001"],
    );
  });

  it("serves seed immediately and refreshes in background when live", async () => {
    const seedPaper = toPaper(
      sampleItem({ id: "2612.00010", publishedOn: "2026-12-20" }),
      "zk",
      NOW,
    )!;
    const freshItem = sampleItem({ id: "2612.00099", publishedOn: "2026-12-31" });
    const store = createFrontier({
      topics: [topics[0]!],
      now: () => NOW,
      live: true,
      seed: () => ({ updatedAt: "2026-12-20T00:00:00Z", papers: [seedPaper], missed: [] }),
      search: async () => ({ items: [freshItem], failed: [] }),
    });

    assert.equal(store.current().papers[0]?.id, "arxiv:2612.00010");
    await store.settled();
    assert.equal(store.current().papers[0]?.id, "arxiv:2612.00099");
  });

  it("respects CI and explicit kill-switch flags in frontierLive", () => {
    assert.equal(frontierLive({ NODE_ENV: "production" }), true);
    assert.equal(frontierLive({ NODE_ENV: "production", CI: "true" }), false);
    assert.equal(frontierLive({ NODE_ENV: "development" }), false);
    assert.equal(
      frontierLive({ NODE_ENV: "production", APP_FRONTIER: "off" }, "APP_FRONTIER"),
      false,
    );
  });
});

describe("paper text extraction", () => {
  it("builds safe arXiv HTML URLs strictly from validated ids", () => {
    assert.equal(arxivHtmlUrl("arxiv:2612.12345"), "https://arxiv.org/html/2612.12345");
    assert.equal(arxivHtmlUrl("arxiv:2612.12345v2"), "https://arxiv.org/html/2612.12345");
    assert.equal(arxivHtmlUrl("doi:10.1000/xyz"), null);
    assert.equal(arxivHtmlUrl("arxiv:../etc/passwd"), null);
  });

  it("strips scripts and bibliography while preserving math LaTeX alttext", () => {
    const html = `<html><body><article>
      <h1>Pairwise Proofs</h1>
      <script>alert(1)</script>
      <p>We define <math alttext="H(s, k)">ignored</math> as the subject.</p>
      <section class="ltx_bibliography"><h2>References</h2><p>Secret Ref</p></section>
    </article></body></html>`;
    const plain = paperPlainText(html);
    assert.ok(plain.includes("Pairwise Proofs"));
    assert.ok(plain.includes("H(s, k)"));
    assert.ok(!plain.includes("alert(1)"));
    assert.ok(!plain.includes("Secret Ref"));
  });

  it("reads full paper when long enough and falls back to abstract otherwise", async () => {
    const paper = toPaper(sampleItem(), "zk", NOW)!;
    const longBody = `<article><p>${"cryptographic unlinkability ".repeat(120)}</p></article>`;
    const reader = createPaperReader({
      contact: "https://example.org",
      name: "test",
      fetchHtml: async () => longBody,
    });
    const full = await reader(paper);
    assert.equal(full.full, true);
    assert.ok(full.text.includes("cryptographic unlinkability"));

    const fallbackReader = createPaperReader({
      contact: "https://example.org",
      name: "test",
      fetchHtml: async () => "<article><p>short stub</p></article>",
    });
    const fb = await fallbackReader(paper);
    assert.equal(fb.full, false);
    assert.equal(fb.text, paper.abstract);
  });
});

describe("filterFrontierPapers", () => {
  const papers: FrontierPaper[] = [
    toPaper(
      sampleItem({
        id: "2612.11111",
        title: "Semaphore Nullifiers at Scale",
        publishedOn: "2026-12-30",
        source: "arxiv",
      }),
      "zk",
      NOW,
    )!,
    toPaper(
      sampleItem({
        id: "doi:10.1000/ccs26",
        doi: "10.1000/ccs26",
        title: "Formal Verification of WebAuthn Passkeys",
        url: "https://doi.org/10.1000/ccs26",
        source: "openalex",
        kind: "conference-paper",
        venue: "ACM CCS",
        publishedOn: "2026-12-20",
      }),
      "passkeys",
      NOW,
    )!,
  ];

  it("filters by topic, recency, review status, search and keeps lifted facet counts", () => {
    const byTopic = filterFrontierPapers(papers, { topic: "zk" }, NOW);
    assert.equal(byTopic.papers.length, 1);
    // Lifted topic counts still report sibling topics
    assert.equal(byTopic.topicCounts.zk, 1);
    assert.equal(byTopic.topicCounts.passkeys, 1);

    const reviewed = filterFrontierPapers(papers, { review: "reviewed" }, NOW);
    assert.equal(reviewed.papers.length, 1);
    assert.equal(reviewed.papers[0]?.where, "ACM CCS");

    const recent = filterFrontierPapers(papers, { whenDays: 3 }, NOW);
    assert.equal(recent.papers.length, 1);
    assert.equal(recent.whenCounts[3], 1);

    const searched = filterFrontierPapers(papers, { q: "webauthn" }, NOW);
    assert.equal(searched.papers.length, 1);
    assert.equal(searched.papers[0]?.id, "doi:10.1000/ccs26");
  });
});
