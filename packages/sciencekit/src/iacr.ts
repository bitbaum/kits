/**
 * IACR Cryptology ePrint Archive: https://eprint.iacr.org/rss/rss.xml
 *
 * Metadata is CC0 licensed and moderated by the International Association for
 * Cryptologic Research. Essential for cryptography, zero-knowledge proofs,
 * passkeys/WebAuthn, and unlinkable identity research not cross-posted to arXiv.
 */
import type { ScienceItem } from "./item.ts";

export const IACR_RSS_URL = "https://eprint.iacr.org/rss/rss.xml";

const decode = (s: string) =>
  s
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m?.[1] !== undefined ? decode(m[1]) : null;
};

const all = (xml: string, pattern: RegExp) =>
  [...xml.matchAll(pattern)].map((m) => decode(m[1] ?? "")).filter(Boolean);

function parseRssDate(raw: string | null): { publishedOn: string | null; year: number | null } {
  if (!raw) return { publishedOn: null, year: null };
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return { publishedOn: null, year: null };
  const d = new Date(ms);
  return { publishedOn: d.toISOString().slice(0, 10), year: d.getUTCFullYear() };
}

/** Parse the IACR Cryptology ePrint Archive RSS 2.0 feed into `ScienceItem[]`. */
export function parseIacrRss(xml: string): ScienceItem[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item = ""]): ScienceItem[] => {
    const link = tag(item, "link") ?? tag(item, "guid");
    const title = tag(item, "title");
    const id = link?.match(/eprint\.iacr\.org\/(\d{4}\/\d+)/i)?.[1];
    if (!link || !title || !id) return [];
    const { publishedOn, year } = parseRssDate(tag(item, "pubDate"));
    const enclosurePdf =
      item.match(/<enclosure[^>]*\burl="([^"]+\.pdf)"/i)?.[1] ??
      `https://eprint.iacr.org/${id}.pdf`;
    return [
      {
        id: `iacr:${id}`,
        source: "iacr",
        kind: "preprint",
        title,
        abstract: tag(item, "description") ?? "",
        authors: all(item, /<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/g),
        venue: "IACR ePrint",
        year: year ?? Number(id.slice(0, 4)),
        publishedOn,
        url: `https://eprint.iacr.org/${id}`,
        doi: null,
        pdfUrl: enclosurePdf,
        citations: null,
        institutions: [],
        funder: null,
        programme: null,
        amount: null,
        currency: null,
      },
    ];
  });
}
