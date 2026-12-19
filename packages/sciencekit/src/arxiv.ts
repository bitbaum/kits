/**
 * arXiv: https://info.arxiv.org/help/api. Free, no account, and one request
 * every three seconds — the pace is the fetch's job (`PACE.arxiv`).
 */
import { quoted, type ScienceItem, type ScienceQuery } from "./item.ts";

export interface ArxivOptions {
  /** Default 30. */
  maxResults?: number;
  /** Only submissions from this moment on (arXiv's `submittedDate`, GMT). */
  since?: Date;
  /** With `since`: up to this moment. Default: now. */
  until?: Date;
}

/** arXiv's date syntax: YYYYMMDDHHMM, GMT. */
const stamp = (d: Date) => d.toISOString().slice(0, 16).replace(/[-T:]/g, "");

export function arxivUrl(q: Pick<ScienceQuery, "phrases">, options: ArxivOptions = {}): string {
  const clauses = quoted(q).flatMap((p) => [`ti:${p}`, `abs:${p}`]);
  let search = clauses.join(" OR ");
  if (options.since)
    search = `(${search}) AND submittedDate:[${stamp(options.since)} TO ${stamp(options.until ?? new Date())}]`;
  const params = new URLSearchParams({
    search_query: search,
    sortBy: "submittedDate",
    sortOrder: "descending",
    max_results: String(options.maxResults ?? 30),
  });
  return `https://export.arxiv.org/api/query?${params}`;
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m?.[1] !== undefined ? decode(m[1]) : null;
};

const all = (xml: string, pattern: RegExp) =>
  [...xml.matchAll(pattern)].map((m) => decode(m[1] ?? ""));

/** The Atom feed, read with patterns: it is a fixed, flat format. */
export function parseArxiv(xml: string): ScienceItem[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(
    ([, entry = ""]): ScienceItem[] => {
      const abs = tag(entry, "id");
      const title = tag(entry, "title");
      const id = abs?.match(/arxiv\.org\/abs\/([^v\s]+)/)?.[1];
      if (!abs || !title || !id) return [];
      const published = tag(entry, "published");
      const affiliations = all(
        entry,
        /<arxiv:affiliation[^>]*>([\s\S]*?)<\/arxiv:affiliation>/g,
      ).filter((n, i, list) => list.indexOf(n) === i);
      return [
        {
          id: `arxiv:${id}`,
          source: "arxiv",
          kind: "preprint",
          title,
          abstract: tag(entry, "summary") ?? "",
          // Not de-duplicated: two authors of one paper can share a name.
          authors: all(entry, /<author>\s*<name>([\s\S]*?)<\/name>/g).filter(Boolean),
          venue: "arXiv",
          year: published ? Number(published.slice(0, 4)) : null,
          publishedOn: published?.slice(0, 10) ?? null,
          url: `https://arxiv.org/abs/${id}`,
          doi: tag(entry, "arxiv:doi"),
          pdfUrl: `https://arxiv.org/pdf/${id}`,
          citations: null,
          institutions: affiliations.map((name) => ({ name, type: null, country: null })),
          funder: null,
          programme: null,
          amount: null,
          currency: null,
        },
      ];
    },
  );
}
