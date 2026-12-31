/**
 * One work, one entry. The same paper arrives as an arXiv preprint, as
 * OpenAlex's record of that preprint (DOI 10.48550/arXiv.…) and as its journal
 * version; each copy names the others by a different identifier.
 */
import type { ScienceItem } from "./item.ts";
import { titleKey } from "./relevance.ts";

/** "2401.01234" from an arXiv id, a 10.48550 DOI or an arxiv.org link; versions dropped. */
export function arxivIdOf(item: Pick<ScienceItem, "id" | "doi" | "url">): string | null {
  const fromId = item.id.match(/^arxiv:(.+)$/)?.[1];
  const fromDoi = item.doi?.match(/^10\.48550\/arxiv\.(.+)$/i)?.[1];
  const fromUrl = item.url.match(/arxiv\.org\/(?:abs|pdf)\/([^\s?#]+)/i)?.[1];
  const raw = fromId ?? fromDoi ?? fromUrl;
  return raw ? raw.replace(/v\d+$/, "").toLowerCase() : null;
}

/** "2026/3647" from an IACR ePrint id or eprint.iacr.org link. */
export function iacrIdOf(item: Pick<ScienceItem, "id" | "url">): string | null {
  const fromId = item.id.match(/^iacr:(\d{4}\/\d+)$/i)?.[1];
  const fromUrl = item.url.match(/eprint\.iacr\.org\/(\d{4}\/\d+)/i)?.[1];
  return fromId ?? fromUrl ?? null;
}

/** Every identifier an item answers to. Two items sharing any one are the same work. */
export function identitiesOf(
  item: Pick<ScienceItem, "id" | "doi" | "url" | "title">,
  { byTitle = true }: { byTitle?: boolean } = {},
): string[] {
  const keys = [`id:${item.id}`];
  const arxiv = arxivIdOf(item);
  if (arxiv) keys.push(`arxiv:${arxiv}`);
  const iacr = iacrIdOf(item);
  if (iacr) keys.push(`iacr:${iacr}`);
  if (item.doi && !/^10\.48550\//i.test(item.doi)) keys.push(`doi:${item.doi.toLowerCase()}`);
  const title = byTitle ? titleKey(item.title) : "";
  if (title) keys.push(`title:${title}`);
  return keys;
}

/**
 * Merge items that are one work. The first copy is kept, in input order, and
 * fills its gaps from the later ones: a DOI, a PDF, an abstract, authors, and
 * the highest citation count any source reported. `byTitle: false` matches on
 * identifiers only.
 */
export function dedupe<T extends ScienceItem>(
  items: readonly T[],
  options: { byTitle?: boolean } = {},
): T[] {
  const out: T[] = [];
  const owner = new Map<string, number>();
  for (const item of items) {
    const keys = identitiesOf(item, options);
    const at = keys.map((k) => owner.get(k)).find((i) => i !== undefined);
    if (at === undefined) {
      out.push({ ...item });
      for (const k of keys) owner.set(k, out.length - 1);
      continue;
    }
    const kept = out[at] as T;
    kept.doi ??= item.doi;
    kept.pdfUrl ??= item.pdfUrl;
    kept.venue ??= item.venue;
    kept.publishedOn ??= item.publishedOn;
    kept.year ??= item.year;
    if (!kept.abstract) kept.abstract = item.abstract;
    if (kept.authors.length === 0) kept.authors = item.authors;
    if (item.citations !== null && (kept.citations === null || item.citations > kept.citations))
      kept.citations = item.citations;
    for (const k of keys) if (!owner.has(k)) owner.set(k, at);
  }
  return out;
}
