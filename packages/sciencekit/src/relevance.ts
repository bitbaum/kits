/**
 * Is an item about the query? The sources search loosely (a phrase anywhere in
 * an abstract), so every result is judged again here, by rules that are tests
 * rather than impressions of a page.
 */
import type { ScienceItem, ScienceQuery } from "./item.ts";

/** Lower case, punctuation to spaces, padded: "Nd-Fe-B" and "Nd Fe B" read the same. */
export function normalise(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/**
 * Does normalised text name the phrase? A plural still names the thing:
 * "coated conductors" is about coated conductor.
 */
export function mentions(normalisedText: string, phrase: string): boolean {
  const needle = normalise(phrase);
  if (needle.trim().length === 0) return false;
  const stem = needle.trimEnd();
  return [needle, `${stem}s `, `${stem}es `].some((form) => normalisedText.includes(form));
}

export interface Relevance {
  score: number;
  matched: string[];
}

/**
 * How strongly an item is about a query: 3 per phrase in the title, 1 per
 * phrase in the abstract, 1 per context word in the title; 0 if an excluded
 * word appears anywhere. Keep at `MIN_RELEVANCE` or more — one phrase in the
 * abstract alone is how an astrophysics preprint about "extreme ultraviolet"
 * emission lands under lithography.
 */
export function relevance(
  item: Pick<ScienceItem, "title" | "abstract">,
  q: ScienceQuery,
): Relevance {
  const title = normalise(item.title);
  const abstract = normalise(item.abstract);
  let score = 0;
  const matched: string[] = [];
  for (const phrase of q.phrases) {
    const inTitle = mentions(title, phrase);
    const inAbstract = mentions(abstract, phrase);
    if (inTitle) score += 3;
    if (inAbstract) score += 1;
    if (inTitle || inAbstract) matched.push(phrase);
  }
  for (const word of q.context ?? []) {
    if (mentions(title, word)) score += 1;
  }
  if ((q.exclude ?? []).some((word) => mentions(title, word) || mentions(abstract, word)))
    return { score: 0, matched };
  return { score, matched };
}

export const MIN_RELEVANCE = 2;

/** One key per work, across sources: a preprint and its journal version share a title. */
export function titleKey(title: string): string {
  return normalise(title).trim().split(" ").slice(0, 14).join(" ");
}

/** A first slice of an abstract that ends on a word. */
export function snippet(text: string, max = 280): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, clean.lastIndexOf(" ", max)).replace(/[,;:.]$/, "")}…`;
}
