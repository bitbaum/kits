/**
 * @bitbaum/sciencekit — find research by topic in the open science databases.
 *
 * Pure request builders and parsers per source (OpenAlex, arXiv, NSF,
 * OpenAIRE, DOE via USAspending), one item shape with every number as the
 * source reported it, relevance rules, de-duplication across sources, and a
 * fetch that keeps each source's pace. No database, no React, no runtime dependencies.
 */
export {
  SCIENCE_SOURCES,
  daysBefore,
  isoDay,
  quoted,
  type Institution,
  type ItemKind,
  type ScienceItem,
  type ScienceQuery,
  type ScienceSource,
} from "./item.ts";
export {
  invertedToText,
  openAlexUrl,
  parseOpenAlex,
  type OpenAlexOptions,
  type OpenAlexOrder,
} from "./openalex.ts";
export { arxivUrl, parseArxiv, type ArxivOptions } from "./arxiv.ts";
export { IACR_RSS_URL, parseIacrRss } from "./iacr.ts";
export {
  USASPENDING_URL,
  nsfUrl,
  openAireUrl,
  parseNsf,
  parseOpenAire,
  parseUsaSpending,
  sentenceCase,
  usaSpendingBody,
} from "./grants.ts";
export {
  MIN_RELEVANCE,
  mentions,
  normalise,
  relevance,
  snippet,
  titleKey,
  type Relevance,
} from "./relevance.ts";
export { arxivIdOf, dedupe, iacrIdOf, identitiesOf } from "./dedupe.ts";
export {
  PACE,
  collect,
  createPacer,
  politeGet,
  sharedPacer,
  userAgent,
  type CollectOptions,
  type Collected,
  type GetOptions,
  type Identity,
  type Pacer,
} from "./fetch.ts";
export { newSince, type NewSinceOptions, type NewSinceSource } from "./new-since.ts";
export {
  ABSTRACT_CHARS,
  FRONTIER_DAYS,
  MAX_PAPERS,
  MIN_SCORE,
  PAPER_CHARS,
  PER_TOPIC,
  REFRESH_MS,
  RETRY_MS,
  UNMODERATED_VENUES,
  arxivHtmlUrl,
  createFrontier,
  createFrontierSearch,
  createPaperReader,
  filterFrontierPapers,
  frontierLive,
  gatherFrontier,
  mergePapers,
  paperId,
  paperPlainText,
  toPaper,
  type CreateFrontierOptions,
  type FrontierFilterQuery,
  type FrontierFilterResult,
  type FrontierPaper,
  type FrontierReview,
  type FrontierSearchOptions,
  type FrontierSnapshot,
  type FrontierSort,
  type FrontierStore,
  type FrontierTopic,
  type FrontierWhenDays,
  type GatherFrontierDeps,
  type PaperReaderOptions,
  type PaperText,
  type ToPaperOptions,
} from "./frontier-entry.ts";
