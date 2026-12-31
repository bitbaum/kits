"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { FrontierPaper, FrontierSnapshot, FrontierTopic } from "../frontier.ts";
import {
  filterFrontierPapers,
  type FrontierReview,
  type FrontierSort,
  type FrontierWhenDays,
} from "../frontier-filter.ts";

export interface FrontierViewProps {
  frontier: FrontierSnapshot;
  topics: readonly Pick<FrontierTopic, "id" | "name" | "description">[];
  /** Optional custom action per paper (for example "Ask about this paper"). */
  renderAction?: (paper: FrontierPaper) => ReactNode;
  /** Optional search placeholder override. */
  searchPlaceholder?: string;
  /** Optional empty-state message override. */
  emptyMessage?: string;
}

/**
 * Shared Frontier paper feed powered by @bitbaum/sciencekit and styled purely
 * via @bitbaum/design-tokens CSS variables (`@bitbaum/sciencekit/styles.css`).
 */
export function FrontierView({
  frontier,
  topics,
  renderAction,
  searchPlaceholder = "Search title, author, venue, or concept…",
  emptyMessage = "No papers match the active filters.",
}: FrontierViewProps) {
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [whenDays, setWhenDays] = useState<FrontierWhenDays | null>(null);
  const [review, setReview] = useState<FrontierReview | null>(null);
  const [sort, setSort] = useState<FrontierSort>("newest");

  const topicNames = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics]);
  const referenceNow = useMemo(() => {
    const parsed = Date.parse(frontier.updatedAt);
    return Number.isFinite(parsed) ? new Date(parsed) : new Date();
  }, [frontier.updatedAt]);

  const result = useMemo(
    () => filterFrontierPapers(frontier.papers, { q, topic, whenDays, review, sort }, referenceNow),
    [frontier.papers, q, topic, whenDays, review, sort, referenceNow],
  );

  const hasFilters = Boolean(q.trim() || topic || whenDays || review);

  function clearAll() {
    setQ("");
    setTopic(null);
    setWhenDays(null);
    setReview(null);
  }

  return (
    <div className="sk-frontier" aria-label="Research frontier">
      <div className="sk-fr-controls">
        <div className="sk-fr-search-row">
          <label className="sk-fr-sr" htmlFor="sk-fr-search">
            Search research papers
          </label>
          <input
            id="sk-fr-search"
            type="search"
            className="sk-fr-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={searchPlaceholder}
            autoComplete="off"
            spellCheck={false}
          />
          <label className="sk-fr-sr" htmlFor="sk-fr-sort">
            Sort papers
          </label>
          <select
            id="sk-fr-sort"
            className="sk-fr-select"
            value={sort}
            onChange={(e) => setSort(e.target.value as FrontierSort)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>

        <div className="sk-fr-facets" role="group" aria-label="Filter by topic">
          <button
            type="button"
            className={`sk-fr-chip${topic === null ? " sk-fr-chip-active" : ""}`}
            aria-pressed={topic === null}
            onClick={() => setTopic(null)}
          >
            <span>All topics</span>
            <span className="sk-fr-count">{result.total}</span>
          </button>
          {topics.map((t) => {
            const count = result.topicCounts[t.id] ?? 0;
            const active = topic === t.id;
            return (
              <button
                key={t.id}
                type="button"
                className={`sk-fr-chip${active ? " sk-fr-chip-active" : ""}`}
                aria-pressed={active}
                onClick={() => setTopic(active ? null : t.id)}
              >
                <span>{t.name}</span>
                <span className="sk-fr-count">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="sk-fr-subfacets">
          <div className="sk-fr-chip-group" role="group" aria-label="Filter by recency">
            {([3, 7] as const).map((days) => {
              const active = whenDays === days;
              return (
                <button
                  key={days}
                  type="button"
                  className={`sk-fr-chip sk-fr-chip-sm${active ? " sk-fr-chip-active" : ""}`}
                  aria-pressed={active}
                  onClick={() => setWhenDays(active ? null : days)}
                >
                  <span>Last {days} days</span>
                  <span className="sk-fr-count">{result.whenCounts[days]}</span>
                </button>
              );
            })}
          </div>

          <div className="sk-fr-chip-group" role="group" aria-label="Filter by review status">
            <button
              type="button"
              className={`sk-fr-chip sk-fr-chip-sm${review === "reviewed" ? " sk-fr-chip-active" : ""}`}
              aria-pressed={review === "reviewed"}
              onClick={() => setReview(review === "reviewed" ? null : "reviewed")}
            >
              <span>Peer reviewed</span>
              <span className="sk-fr-count">{result.reviewCounts.reviewed}</span>
            </button>
            <button
              type="button"
              className={`sk-fr-chip sk-fr-chip-sm${review === "preprint" ? " sk-fr-chip-active" : ""}`}
              aria-pressed={review === "preprint"}
              onClick={() => setReview(review === "preprint" ? null : "preprint")}
            >
              <span>Preprints</span>
              <span className="sk-fr-count">{result.reviewCounts.preprint}</span>
            </button>
          </div>

          <div className="sk-fr-status">
            <span>
              Showing <strong>{result.papers.length}</strong> of {result.total}
            </span>
            {hasFilters && (
              <button type="button" className="sk-fr-clear" onClick={clearAll}>
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>

      {result.papers.length === 0 ? (
        <p className="sk-fr-empty">{emptyMessage}</p>
      ) : (
        <ol className="sk-fr-list">
          {result.papers.map((paper) => (
            <li key={paper.id} className="sk-fr-item">
              <div className="sk-fr-meta">
                <time dateTime={paper.publishedOn} className="sk-fr-date">
                  {paper.publishedOn}
                </time>
                <span className="sk-fr-venue">{paper.where}</span>
                <span className={`sk-fr-badge${paper.preprint ? "" : " sk-fr-badge-reviewed"}`}>
                  {paper.preprint ? "Preprint" : "Peer reviewed"}
                </span>
                {paper.topics.map((id) => (
                  <span key={id} className="sk-fr-topic-tag">
                    {topicNames.get(id) ?? id}
                  </span>
                ))}
              </div>

              <h3 className="sk-fr-title">
                <a href={paper.url} target="_blank" rel="noopener noreferrer">
                  {paper.title} <span aria-hidden="true">↗</span>
                </a>
              </h3>

              {paper.authors.length > 0 && (
                <p className="sk-fr-authors">
                  {paper.authors.join(", ")}
                  {paper.moreAuthors > 0 ? ` + ${paper.moreAuthors} more` : ""}
                </p>
              )}

              {paper.excerpt && <p className="sk-fr-excerpt">{paper.excerpt}</p>}

              <div className="sk-fr-actions">
                {paper.abstract && paper.abstract.length > paper.excerpt.length && (
                  <details className="sk-fr-abstract">
                    <summary>Read full abstract</summary>
                    <p>{paper.abstract}</p>
                  </details>
                )}
                <div className="sk-fr-action-row">
                  <a
                    href={paper.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sk-fr-link"
                  >
                    Open source paper ↗
                  </a>
                  {renderAction?.(paper)}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
