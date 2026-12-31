import { arxivIdOf, iacrIdOf } from "./dedupe.ts";
import type { Collected } from "./fetch.ts";
import type { ScienceItem, ScienceQuery } from "./item.ts";
import { newSince, type NewSinceSource } from "./new-since.ts";
import { snippet, titleKey } from "./relevance.ts";

/**
 * The Frontier: new research on any set of topics, as it is published.
 *
 * Extracted from Tlonix's Frontier pipeline (December 2026) so every product
 * can follow live open research with the same rules:
 * - Nothing is written by a model: title, authors, date, venue, and abstract
 *   are the source's own record.
 * - Unmoderated preprint dumps are filtered out while arXiv and edited
 *   journals/conferences are kept.
 * - The server keeps one snapshot in memory and refreshes in the background:
 *   visitors never wait on arXiv/OpenAlex, and failed topics keep their
 *   previous in-window papers rather than blanking the page.
 */

const DAY = 86_400_000;

/** Default window (days) for how recent a Frontier paper must be. */
export const FRONTIER_DAYS = 30;
/** Default cap on papers kept in one Frontier snapshot. */
export const MAX_PAPERS = 160;
/** Maximum characters kept per abstract. */
export const ABSTRACT_CHARS = 3_000;
/** Default per-topic source query limit. */
export const PER_TOPIC = 30;
/** Minimum `relevance` score: a phrase in the title, or abstract + title context. */
export const MIN_SCORE = 3;
/** Default background refresh interval (6 hours) and retry interval after failure (30 min). */
export const REFRESH_MS = 6 * 60 * 60 * 1000;
export const RETRY_MS = 30 * 60 * 1000;

/**
 * Venues anyone can upload to without moderation or editorial review.
 * arXiv is moderated and kept; journals and conferences have editors.
 */
export const UNMODERATED_VENUES =
  /\b(zenodo|figshare|research square|osf preprints|preprints\.org|ssrn|techrxiv|authorea|qeios|researchgate|alphaxiv|knowledge commons|open collections)\b/i;

export interface FrontierPaper {
  /** Stable id: `arxiv:<id>`, `doi:<doi>`, or `title:<key>`. */
  id: string;
  title: string;
  url: string;
  /** First three authors in source order. */
  authors: string[];
  /** Number of additional authors beyond the first three. */
  moreAuthors: number;
  /** `"arXiv"`, or the journal/conference name reported by the source. */
  where: string;
  /** ISO date `YYYY-MM-DD`, as reported by the source. */
  publishedOn: string;
  /** True when the paper has not been peer-reviewed. */
  preprint: boolean;
  /** Matching topic ids from the caller's topic list. */
  topics: string[];
  /** Short abstract excerpt (up to 280 chars); empty if source provided no abstract. */
  excerpt: string;
  /** Full abstract (capped at `ABSTRACT_CHARS`); absent if source provided none. */
  abstract?: string;
}

export interface FrontierSnapshot {
  /** ISO timestamp when the sources were last queried. */
  updatedAt: string;
  papers: FrontierPaper[];
  /** Topic ids whose sources could not be reached on the last refresh. */
  missed: string[];
}

export interface FrontierTopic {
  id: string;
  name: string;
  description?: string;
  query: ScienceQuery;
}

const ISO_DAY = /^\d{4}-\d\d-\d\d/;

export function paperId(item: Pick<ScienceItem, "id" | "doi" | "url" | "title">): string {
  const arxiv = arxivIdOf(item);
  if (arxiv) return `arxiv:${arxiv}`;
  const iacr = iacrIdOf(item);
  if (iacr) return `iacr:${iacr}`;
  if (item.doi) return `doi:${item.doi.toLowerCase()}`;
  return `title:${titleKey(item.title)}`;
}

export interface ToPaperOptions {
  windowDays?: number;
  abstractChars?: number;
}

/** Convert one raw `ScienceItem` into a `FrontierPaper`, or `null` if undated/unmoderated/out-of-window. */
export function toPaper(
  item: ScienceItem,
  topic: string,
  now: Date,
  options: ToPaperOptions = {},
): FrontierPaper | null {
  const windowDays = options.windowDays ?? FRONTIER_DAYS;
  const abstractChars = options.abstractChars ?? ABSTRACT_CHARS;
  const day = item.publishedOn?.match(ISO_DAY)?.[0];
  if (!day || !item.title.trim() || !/^https:\/\//.test(item.url)) return null;
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!(at <= now.getTime()) || at < now.getTime() - (windowDays + 1) * DAY) return null;
  const arxiv = item.source === "arxiv" || /^arxiv\b/i.test(item.venue ?? "");
  const iacr = item.source === "iacr" || /^iacr\b/i.test(item.venue ?? "");
  const where = arxiv
    ? "arXiv"
    : iacr
      ? "IACR ePrint"
      : (item.venue?.replace(/\s+/g, " ").trim() ?? "");
  if (!where || UNMODERATED_VENUES.test(where)) return null;
  const abstract = (item.abstract ?? "").replace(/\s+/g, " ").trim().slice(0, abstractChars);
  return {
    id: paperId(item),
    title: item.title.replace(/\s+/g, " ").trim(),
    url: item.url,
    authors: item.authors.slice(0, 3),
    moreAuthors: Math.max(0, item.authors.length - 3),
    where,
    publishedOn: day,
    preprint: arxiv || iacr || item.kind === "preprint",
    topics: [topic],
    excerpt: item.abstract ? snippet(item.abstract, 280) : "",
    ...(abstract ? { abstract } : {}),
  };
}

/** Deduplicate by paper id (merging topic tags) and sort newest-first, then title A–Z. */
export function mergePapers(
  papers: readonly FrontierPaper[],
  maxPapers = MAX_PAPERS,
): FrontierPaper[] {
  const byId = new Map<string, FrontierPaper>();
  for (const paper of papers) {
    const held = byId.get(paper.id);
    if (!held) {
      byId.set(paper.id, { ...paper, topics: [...paper.topics] });
    } else {
      for (const t of paper.topics) {
        if (!held.topics.includes(t)) held.topics.push(t);
      }
      if (!held.abstract && paper.abstract) held.abstract = paper.abstract;
      if (!held.excerpt && paper.excerpt) held.excerpt = paper.excerpt;
    }
  }
  return [...byId.values()]
    .sort((a, b) =>
      a.publishedOn === b.publishedOn
        ? a.title.localeCompare(b.title, "en")
        : a.publishedOn < b.publishedOn
          ? 1
          : -1,
    )
    .slice(0, maxPapers);
}

export interface GatherFrontierDeps {
  topics: readonly FrontierTopic[];
  now?: () => Date;
  search: (query: ScienceQuery, since: Date, topic: FrontierTopic) => Promise<Collected>;
  windowDays?: number;
  maxPapers?: number;
}

/**
 * Query every topic and return a merged snapshot.
 * Failed topics retain their previous in-window papers; if all topics fail,
 * returns `null` so the caller keeps its existing snapshot.
 */
export async function gatherFrontier(
  deps: GatherFrontierDeps,
  previous: FrontierSnapshot | null,
): Promise<FrontierSnapshot | null> {
  const now = (deps.now ?? (() => new Date()))();
  const windowDays = deps.windowDays ?? FRONTIER_DAYS;
  const since = new Date(now.getTime() - windowDays * DAY);
  const found: FrontierPaper[] = [];
  const missed: string[] = [];

  for (const topic of deps.topics) {
    let result: Collected;
    try {
      result = await deps.search(topic.query, since, topic);
    } catch {
      missed.push(topic.id);
      continue;
    }
    if (result.items.length === 0 && result.failed.length > 0) {
      missed.push(topic.id);
      continue;
    }
    for (const item of result.items) {
      const paper = toPaper(item, topic.id, now, { windowDays });
      if (paper) found.push(paper);
    }
  }

  if (missed.length === deps.topics.length) return null;
  const floor = since.toISOString().slice(0, 10);
  const kept = (previous?.papers ?? [])
    .map((p) => ({ ...p, topics: p.topics.filter((t) => missed.includes(t)) }))
    .filter((p) => p.topics.length > 0 && p.publishedOn >= floor);

  return {
    updatedAt: now.toISOString(),
    papers: mergePapers([...found, ...kept], deps.maxPapers ?? MAX_PAPERS),
    missed,
  };
}

export interface FrontierSearchOptions {
  contact: string;
  name: string;
  apiKey?: string;
  sources?: readonly NewSinceSource[];
  limit?: number;
  minRelevance?: number;
}

export function createFrontierSearch(options: FrontierSearchOptions): GatherFrontierDeps["search"] {
  return (query, since) =>
    newSince(query, since, {
      contact: options.contact,
      name: options.name,
      ...(options.apiKey ? { apiKey: options.apiKey } : {}),
      ...(options.sources ? { sources: options.sources } : {}),
      limit: options.limit ?? PER_TOPIC,
      minRelevance: options.minRelevance ?? MIN_SCORE,
    });
}

/**
 * Whether a server should refresh live from arXiv/OpenAlex.
 * Defaults to `true` only in production outside CI, unless the optional env
 * kill-switch (`flagName`) is set to `0`/`false`/`off`/`no`.
 */
export function frontierLive(
  env: Record<string, string | undefined> = process.env,
  flagName?: string,
): boolean {
  if (flagName && /^(0|false|off|no)$/i.test(env[flagName]?.trim() ?? "")) return false;
  return env.NODE_ENV === "production" && !env.CI;
}

export interface CreateFrontierOptions extends GatherFrontierDeps {
  seed: () => FrontierSnapshot;
  live: boolean;
  refreshMs?: number;
  retryMs?: number;
}

export interface FrontierStore {
  /** Returns the current snapshot immediately without blocking on external sources. */
  current(): FrontierSnapshot;
  /** Resolves when any in-flight background refresh completes (useful in tests/scripts). */
  settled(): Promise<void>;
}

/** In-memory Frontier snapshot with non-blocking background refresh and seed fallback. */
export function createFrontier(options: CreateFrontierOptions): FrontierStore {
  const nowFn = options.now ?? (() => new Date());
  const refreshMs = options.refreshMs ?? REFRESH_MS;
  const retryMs = options.retryMs ?? RETRY_MS;
  let data: FrontierSnapshot | null = null;
  let askedAt = 0;
  let running: Promise<void> | null = null;

  const renew = async () => {
    const started = nowFn().getTime();
    try {
      const next = await gatherFrontier(options, data);
      if (next) {
        data = next;
        askedAt = started;
        return;
      }
    } catch {
      /* keep the current snapshot */
    }
    askedAt = started - refreshMs + retryMs;
  };

  return {
    current(): FrontierSnapshot {
      data ??= options.seed();
      if (options.live && !running && nowFn().getTime() - askedAt >= refreshMs) {
        running = renew().finally(() => {
          running = null;
        });
      }
      return data;
    },
    settled: () => running ?? Promise.resolve(),
  };
}
