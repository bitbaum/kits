/**
 * The one shape every feed is parsed into. Every field is kept as the source
 * reports it — citation counts, institution names, amounts — so a number shown
 * anywhere is the source's number on the day it was fetched, never ours.
 */

export const SCIENCE_SOURCES = ["openalex", "arxiv", "iacr", "nsf", "openaire", "doe"] as const;
export type ScienceSource = (typeof SCIENCE_SOURCES)[number];

export type ItemKind = "paper" | "preprint" | "grant" | "patent";

export interface Institution {
  name: string;
  /** As the source types it: OpenAlex says "education", "company", "facility"… */
  type: string | null;
  country: string | null;
}

export interface ScienceItem {
  /** Source-scoped id: "openalex:W123", "arxiv:2609.01234", "nsf:2412345". */
  id: string;
  source: ScienceSource;
  kind: ItemKind;
  title: string;
  abstract: string;
  /** Author names in the source's order. Grants have none: the awardee is an institution. */
  authors: string[];
  venue: string | null;
  year: number | null;
  /** ISO date, as the source reports it. */
  publishedOn: string | null;
  url: string;
  doi: string | null;
  pdfUrl: string | null;
  /** As reported by the source on the day it was fetched. Null where the source has none. */
  citations: number | null;
  institutions: Institution[];
  funder: string | null;
  /** The funding programme or scheme, where the source names one ("SBIR Phase II", "HORIZON-RIA"). */
  programme: string | null;
  amount: number | null;
  currency: string | null;
}

/**
 * What to search for. `phrases` are searched as quoted phrases, OR-ed; the
 * rest is only used to judge relevance afterwards (`relevance`).
 */
export interface ScienceQuery {
  phrases: string[];
  /** Words that, in a title, make an item more clearly about the topic. */
  context?: string[];
  /** Words that mark another field using the same phrase; an item naming one is dropped. */
  exclude?: string[];
}

export const quoted = (q: Pick<ScienceQuery, "phrases">): string[] =>
  q.phrases.map((p) => `"${p.replace(/"/g, "")}"`);
export const isoDay = (d: Date): string => d.toISOString().slice(0, 10);
export const daysBefore = (now: Date, days: number): Date =>
  new Date(now.getTime() - days * 86_400_000);

export type Json = Record<string, unknown>;
export const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;
export const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
export const arr = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);
export const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
