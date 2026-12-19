/**
 * OpenAlex: https://docs.openalex.org. Free, no account. A contact address puts
 * a request in the polite pool; an API key raises the daily allowance.
 */
import {
  arr,
  daysBefore,
  isoDay,
  num,
  obj,
  quoted,
  str,
  type Institution,
  type Json,
  type ScienceItem,
  type ScienceQuery,
} from "./item.ts";

export type OpenAlexOrder = "recent" | "cited";

export interface OpenAlexOptions {
  /**
   * Who is asking: an email address goes in as `mailto` (OpenAlex's polite
   * pool); anything else (a URL) is sent only in the User-Agent, by the fetch.
   */
  contact: string;
  apiKey?: string;
  /** Earliest publication date. Default: two years back for "recent", five for "cited". */
  since?: Date;
  /** Default: 40 for "recent", 15 for "cited". */
  perPage?: number;
}

const SELECT =
  "id,doi,title,publication_date,publication_year,cited_by_count,type,primary_location,best_oa_location,authorships,abstract_inverted_index";

/** Newest first over two years, or most cited over five: two views of one literature. */
export function openAlexUrl(
  q: Pick<ScienceQuery, "phrases">,
  now: Date,
  order: OpenAlexOrder,
  options: OpenAlexOptions,
): string {
  const from = isoDay(options.since ?? daysBefore(now, order === "recent" ? 730 : 1826));
  const params = new URLSearchParams({
    filter: `title_and_abstract.search:${quoted(q).join(" OR ")},from_publication_date:${from}`,
    sort: order === "recent" ? "publication_date:desc" : "cited_by_count:desc",
    "per-page": String(options.perPage ?? (order === "recent" ? 40 : 15)),
    select: SELECT,
  });
  if (options.contact.includes("@")) params.set("mailto", options.contact);
  if (options.apiKey) params.set("api_key", options.apiKey);
  return `https://api.openalex.org/works?${params}`;
}

/** OpenAlex ships abstracts as word → positions; put the words back in order. */
export function invertedToText(index: unknown): string {
  const words: string[] = [];
  for (const [word, positions] of Object.entries(obj(index))) {
    if (Array.isArray(positions)) for (const p of positions) words[Number(p)] = word;
  }
  return words.filter(Boolean).join(" ");
}

function institutionsOf(authorships: Json[]): Institution[] {
  const seen = new Map<string, Institution>();
  for (const a of authorships) {
    for (const i of arr(a.institutions)) {
      const name = str(i.display_name);
      if (name && !seen.has(name))
        seen.set(name, { name, type: str(i.type), country: str(i.country_code) });
    }
  }
  return [...seen.values()];
}

/**
 * Research outputs. Datasets, errata, peer reviews and front matter are not.
 * "conference-paper" is OpenAlex's type for a paper at ICLR or NeurIPS (about
 * 950,000 works in 2026 alone); Substrata's list before the move lacked it.
 */
const WORK_TYPES = new Set([
  "article",
  "conference-paper",
  "preprint",
  "review",
  "book-chapter",
  "dissertation",
  "report",
  "conference-abstract",
  "proceedings-article",
]);

export function parseOpenAlex(json: unknown): ScienceItem[] {
  return arr(obj(json).results).flatMap((w): ScienceItem[] => {
    const id = str(w.id)?.replace("https://openalex.org/", "");
    const title = str(w.title);
    if (!id || !title || !WORK_TYPES.has(String(w.type))) return [];
    const primary = obj(w.primary_location);
    const oa = obj(w.best_oa_location);
    const doi = str(w.doi)?.replace(/^https?:\/\/doi\.org\//, "") ?? null;
    const preprint =
      w.type === "preprint" || /arxiv/i.test(str(obj(primary.source).display_name) ?? "");
    const authorships = arr(w.authorships);
    return [
      {
        id: `openalex:${id}`,
        source: "openalex",
        kind: preprint ? "preprint" : "paper",
        title: title.replace(/<[^>]+>/g, ""),
        abstract: invertedToText(w.abstract_inverted_index),
        authors: authorships.flatMap((a) => str(obj(a.author).display_name) ?? []),
        venue: str(obj(primary.source).display_name),
        year: num(w.publication_year),
        publishedOn: str(w.publication_date),
        url: doi
          ? `https://doi.org/${doi}`
          : (str(primary.landing_page_url) ?? `https://openalex.org/${id}`),
        doi,
        pdfUrl: str(oa.pdf_url) ?? str(primary.pdf_url),
        citations: num(w.cited_by_count),
        institutions: institutionsOf(authorships),
        funder: null,
        programme: null,
        amount: null,
        currency: null,
      },
    ];
  });
}
