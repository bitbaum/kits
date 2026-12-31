import { politeGet } from "./fetch.ts";
import type { FrontierPaper } from "./frontier.ts";

/**
 * Safe plain-text extraction for arXiv HTML editions so an app's guide or
 * assistant can answer questions from a paper's actual words.
 *
 * URLs are derived strictly from a validated `arxiv:<id>` paper id — never
 * from visitor-supplied URLs — preventing SSRF.
 */

export const PAPER_CHARS = 24_000;
const MIN_FULL_CHARS = 2_000;
const KEEP_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 60 * 60 * 1000;
const MAX_KEPT = 48;
const MAX_HTML_BYTES = 6_000_000;

export interface PaperText {
  paper: FrontierPaper;
  text: string;
  /** True when the full arXiv HTML body was read rather than falling back to the abstract. */
  full: boolean;
}

const ARXIV_ID = /^arxiv:(\d{4}\.\d{4,5})(?:v\d+)?$/;

export function arxivHtmlUrl(id: string): string | null {
  const found = ARXIV_ID.exec(id);
  return found ? `https://arxiv.org/html/${found[1]}` : null;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? " ";
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code > 31 && code < 0x110000 ? String.fromCodePoint(code) : " ";
  });
}

function stripUntilStable(text: string, pattern: RegExp, to: string): string {
  let before: string;
  do {
    before = text;
    text = text.replace(pattern, to);
  } while (text !== before);
  return text;
}

/** Extract clean plain text from an arXiv HTML web edition (keeps math LaTeX alttext, drops bibliography). */
export function paperPlainText(html: string): string {
  const start = html.search(/<article\b/i);
  let body = start >= 0 ? html.slice(start) : html;
  const end = body.search(/<\/article>/i);
  if (end >= 0) body = body.slice(0, end);
  const references = body.search(/<section\b[^>]*class="[^"]*\bltx_bibliography\b/i);
  if (references >= 0) body = body.slice(0, references);

  let text = body;
  text = stripUntilStable(
    text,
    /<(script|style|svg|annotation-xml|button|nav)\b[\s\S]*?<\/\1>/gi,
    " ",
  );
  text = stripUntilStable(text, /<math\b[^>]*?\balttext="([^"]*)"[^>]*>[\s\S]*?<\/math>/gi, " $1 ");
  text = stripUntilStable(text, /<math\b[\s\S]*?<\/math>/gi, " ");
  text = stripUntilStable(
    text,
    /<\/(p|div|section|h[1-6]|li|tr|figcaption|blockquote)>|<br\s*\/?>/gi,
    "\n",
  );
  text = stripUntilStable(text, /<[^>]*>/g, "");

  return decodeEntities(text)
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ ?\n[ \n]*/g, "\n")
    .trim();
}

export interface PaperReaderOptions {
  contact: string;
  name: string;
  maxChars?: number;
  now?: () => number;
  fetchHtml?: (url: string) => Promise<string | null>;
}

export function createPaperReader(options: PaperReaderOptions) {
  const maxChars = options.maxChars ?? PAPER_CHARS;
  const nowFn = options.now ?? (() => Date.now());
  const cache = new Map<string, { text: string | null; until: number }>();

  const defaultFetch = async (url: string): Promise<string | null> => {
    const res = await politeGet("arxiv", url, {
      contact: options.contact,
      name: options.name,
      init: { headers: { Accept: "text/html" } },
      timeoutMs: 12_000,
    });
    if (!res.ok) return null;
    const html = await res.text();
    return html.length <= MAX_HTML_BYTES ? html : html.slice(0, MAX_HTML_BYTES);
  };

  const fetchHtml = options.fetchHtml ?? defaultFetch;

  return async function readPaperText(paper: FrontierPaper): Promise<PaperText> {
    const fallback = (paper.abstract || paper.excerpt || paper.title).slice(0, maxChars);
    const url = arxivHtmlUrl(paper.id);
    if (!url) return { paper, text: fallback, full: false };

    const now = nowFn();
    const cached = cache.get(paper.id);
    if (cached && cached.until > now) {
      return cached.text
        ? { paper, text: cached.text, full: true }
        : { paper, text: fallback, full: false };
    }

    try {
      const html = await fetchHtml(url);
      const plain = html ? paperPlainText(html) : "";
      if (plain.length >= MIN_FULL_CHARS) {
        const trimmed = plain.slice(0, maxChars);
        if (cache.size >= MAX_KEPT) {
          const oldest = cache.keys().next().value;
          if (oldest) cache.delete(oldest);
        }
        cache.set(paper.id, { text: trimmed, until: now + KEEP_MS });
        return { paper, text: trimmed, full: true };
      }
    } catch {
      /* fall back to abstract */
    }

    cache.set(paper.id, { text: null, until: now + MISS_MS });
    return { paper, text: fallback, full: false };
  };
}
