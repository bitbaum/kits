/**
 * "What is new on this topic since a date?" — the question a reading list, a
 * library shelf or a weekly digest asks. arXiv answers it the same day;
 * OpenAlex a few days later, with venues and citation counts.
 */
import { arxivUrl, parseArxiv } from "./arxiv.ts";
import { dedupe } from "./dedupe.ts";
import { politeGet, type Collected, type GetOptions } from "./fetch.ts";
import { IACR_RSS_URL, parseIacrRss } from "./iacr.ts";
import { isoDay, type ScienceItem, type ScienceQuery } from "./item.ts";
import { openAlexUrl, parseOpenAlex } from "./openalex.ts";
import { MIN_RELEVANCE, relevance } from "./relevance.ts";

export type NewSinceSource = "arxiv" | "openalex" | "iacr";

export interface NewSinceOptions extends Omit<GetOptions, "init" | "tries"> {
  now?: Date;
  /**
   * "recent" (default): newest first, from arXiv and OpenAlex (and optionally IACR ePrint).
   * "cited": most cited first, from OpenAlex alone — preprints count no citations.
   */
  order?: "recent" | "cited";
  /** Default: `["openalex", "arxiv"]`. Add `"iacr"` for cryptography & identity topics. */
  sources?: readonly NewSinceSource[];
  /** Results asked of each source. Default 40 from OpenAlex, 30 from arXiv. */
  limit?: number;
  /** OpenAlex API key, if the caller has one. */
  apiKey?: string;
  /** Items scoring under this are dropped (`relevance`). Default `MIN_RELEVANCE`; 0 keeps all. */
  minRelevance?: number;
}

/**
 * Papers and preprints on `q` published on or after `since`: fetched at each
 * source's pace, judged by `relevance`, merged across sources (`dedupe`) and
 * sorted — newest first, or most cited first.
 */
export async function newSince(
  q: ScienceQuery,
  since: Date,
  options: NewSinceOptions,
): Promise<Collected> {
  const now = options.now ?? new Date();
  const order = options.order ?? "recent";
  const wanted = new Set(options.sources ?? ["openalex", "arxiv"]);
  const failed: string[] = [];
  const items: ScienceItem[] = [];
  const run = async (name: string, fetchItems: () => Promise<ScienceItem[]>) => {
    try {
      items.push(...(await fetchItems()));
    } catch (error) {
      failed.push(`${name} (${error instanceof Error ? error.message.slice(0, 60) : "error"})`);
    }
  };
  if (wanted.has("openalex")) {
    const url = openAlexUrl(q, now, order, {
      contact: options.contact,
      apiKey: options.apiKey,
      since,
      perPage: options.limit ?? 40,
    });
    await run("openalex", async () =>
      parseOpenAlex(await (await politeGet("openalex", url, options)).json()),
    );
  }
  if (wanted.has("arxiv") && order === "recent") {
    const url = arxivUrl(q, { since, until: now, maxResults: options.limit ?? 30 });
    await run("arxiv", async () =>
      parseArxiv(
        await (
          await politeGet("arxiv", url, {
            ...options,
            init: { headers: { Accept: "application/atom+xml" } },
          })
        ).text(),
      ),
    );
  }
  if (wanted.has("iacr") && order === "recent") {
    await run("iacr", async () =>
      parseIacrRss(
        await (
          await politeGet("iacr", IACR_RSS_URL, {
            ...options,
            init: { headers: { Accept: "application/rss+xml, application/xml" } },
          })
        ).text(),
      ),
    );
  }
  const from = isoDay(since);
  const floor = options.minRelevance ?? MIN_RELEVANCE;
  const kept = dedupe(
    items.filter(
      (item) =>
        item.publishedOn !== null && item.publishedOn >= from && relevance(item, q).score >= floor,
    ),
  );
  kept.sort((a, b) =>
    order === "cited"
      ? (b.citations ?? -1) - (a.citations ?? -1) ||
        (b.publishedOn ?? "").localeCompare(a.publishedOn ?? "")
      : (b.publishedOn ?? "").localeCompare(a.publishedOn ?? "") ||
        (b.citations ?? -1) - (a.citations ?? -1),
  );
  return { items: kept, failed };
}
