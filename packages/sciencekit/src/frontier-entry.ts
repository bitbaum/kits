/**
 * `@bitbaum/sciencekit/frontier` — live research frontier snapshots,
 * arXiv full-text paper reading, and deterministic facet filtering.
 */
export {
  ABSTRACT_CHARS,
  FRONTIER_DAYS,
  MAX_PAPERS,
  MIN_SCORE,
  PER_TOPIC,
  REFRESH_MS,
  RETRY_MS,
  UNMODERATED_VENUES,
  createFrontier,
  createFrontierSearch,
  frontierLive,
  gatherFrontier,
  mergePapers,
  paperId,
  toPaper,
  type CreateFrontierOptions,
  type FrontierPaper,
  type FrontierSearchOptions,
  type FrontierSnapshot,
  type FrontierStore,
  type FrontierTopic,
  type GatherFrontierDeps,
  type ToPaperOptions,
} from "./frontier.ts";
export {
  PAPER_CHARS,
  arxivHtmlUrl,
  createPaperReader,
  paperPlainText,
  type PaperReaderOptions,
  type PaperText,
} from "./frontier-paper.ts";
export {
  filterFrontierPapers,
  type FrontierFilterQuery,
  type FrontierFilterResult,
  type FrontierReview,
  type FrontierSort,
  type FrontierWhenDays,
} from "./frontier-filter.ts";
