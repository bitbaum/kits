import { createSearch } from "@bitbaum/searchkit";
import type { FrontierPaper } from "./frontier.ts";

export type FrontierSort = "newest" | "oldest" | "title";
export type FrontierReview = "reviewed" | "preprint";
export type FrontierWhenDays = 3 | 7;

export interface FrontierFilterQuery {
  q?: string;
  topic?: string | null;
  whenDays?: FrontierWhenDays | null;
  review?: FrontierReview | null;
  sort?: FrontierSort;
}

export interface FrontierFilterResult {
  papers: FrontierPaper[];
  total: number;
  topicCounts: Record<string, number>;
  whenCounts: { 3: number; 7: number };
  reviewCounts: { reviewed: number; preprint: number };
}

function dayCutoff(now: Date, days: number): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

function matchesWhen(
  paper: FrontierPaper,
  whenDays: FrontierWhenDays | null | undefined,
  now: Date,
): boolean {
  if (!whenDays) return true;
  return paper.publishedOn >= dayCutoff(now, whenDays);
}

function matchesReview(paper: FrontierPaper, review: FrontierReview | null | undefined): boolean {
  if (!review) return true;
  return review === "preprint" ? paper.preprint : !paper.preprint;
}

function matchesTopic(paper: FrontierPaper, topic: string | null | undefined): boolean {
  if (!topic) return true;
  return paper.topics.includes(topic);
}

/**
 * Filter, typo-tolerantly search (via `@bitbaum/searchkit`), sort, and compute
 * lifted facet counts for a Frontier paper list.
 * Each facet's counts are computed with that facet's own selection lifted so
 * visitors always see how many sibling matches exist.
 */
export function filterFrontierPapers(
  papers: readonly FrontierPaper[],
  query: FrontierFilterQuery,
  now: Date = new Date(),
): FrontierFilterResult {
  const trimmedQuery = (query.q ?? "").trim();

  const bySearch: readonly FrontierPaper[] = trimmedQuery
    ? createSearch(papers, {
        fields: [
          { name: "title", get: (p) => p.title },
          { name: "authors", get: (p) => p.authors.join(" ") },
          { name: "where", get: (p) => p.where },
          { name: "excerpt", get: (p) => p.excerpt },
          { name: "abstract", get: (p) => p.abstract ?? "" },
        ],
      })
        .search(trimmedQuery, { limit: papers.length })
        .map((hit) => hit.item)
    : papers;

  const topicCounts: Record<string, number> = {};
  for (const p of bySearch) {
    if (!matchesWhen(p, query.whenDays, now) || !matchesReview(p, query.review)) continue;
    for (const t of p.topics) topicCounts[t] = (topicCounts[t] ?? 0) + 1;
  }

  const whenCounts = { 3: 0, 7: 0 };
  const cut3 = dayCutoff(now, 3);
  const cut7 = dayCutoff(now, 7);
  for (const p of bySearch) {
    if (!matchesTopic(p, query.topic) || !matchesReview(p, query.review)) continue;
    if (p.publishedOn >= cut3) whenCounts[3] += 1;
    if (p.publishedOn >= cut7) whenCounts[7] += 1;
  }

  const reviewCounts = { reviewed: 0, preprint: 0 };
  for (const p of bySearch) {
    if (!matchesTopic(p, query.topic) || !matchesWhen(p, query.whenDays, now)) continue;
    if (p.preprint) reviewCounts.preprint += 1;
    else reviewCounts.reviewed += 1;
  }

  const filtered = bySearch.filter(
    (p) =>
      matchesTopic(p, query.topic) &&
      matchesWhen(p, query.whenDays, now) &&
      matchesReview(p, query.review),
  );

  const sort = query.sort ?? "newest";
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title, "en");
    if (sort === "oldest") {
      return a.publishedOn === b.publishedOn
        ? a.title.localeCompare(b.title, "en")
        : a.publishedOn < b.publishedOn
          ? -1
          : 1;
    }
    return a.publishedOn === b.publishedOn
      ? a.title.localeCompare(b.title, "en")
      : a.publishedOn < b.publishedOn
        ? 1
        : -1;
  });

  return {
    papers: sorted,
    total: papers.length,
    topicCounts,
    whenCounts,
    reviewCounts,
  };
}
