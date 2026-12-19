/**
 * An Atom 1.0 feed (RFC 4287), written as a string: for a changelog, a log or
 * a blog that readers follow in a feed reader.
 *
 * Zero dependencies and no React, so a build script on a static site calls it
 * as readily as a Next route does. Everything is escaped here, once; an
 * entry's `html` is its body as HTML, carried escaped in `<content
 * type="html">` as the format asks.
 *
 * Laid out line by line like the feed the Tlonix site wrote by hand
 * (lokios-site tools/pages/log-feed.py, `log.xml`), so moving that site onto
 * this changes no byte of its feed: `test/feed.test.js` regenerates it.
 *
 * An entry's `id` is what a reader uses to know it has seen the entry, so it
 * must not change when the page is re-rendered or entries are added: build it
 * from the entry's own id or anchor, never its position.
 */
import type { ChangelogEntry, ChangelogTag } from "./types.js";

export interface AtomPerson {
  name: string;
  uri?: string;
  email?: string;
}

/** `<category term label>`: a status word or a tag a reader can filter on. */
export interface AtomCategory {
  term: string;
  label?: string;
  scheme?: string;
}

export interface AtomEntry {
  /** Stable forever: usually the entry's URL with its anchor. */
  id: string;
  title: string;
  /** Where the entry is read (`<link rel="alternate">`). */
  url?: string;
  /** RFC 3339, or a day (`2026-12-19`, written as noon UTC: the same day everywhere). */
  published?: string | Date;
  updated: string | Date;
  /** The body as HTML. */
  html?: string;
  /** The body as plain text, when there is no `html`. */
  text?: string;
  /** A short plain-text summary. */
  summary?: string;
  categories?: AtomCategory[];
  authors?: AtomPerson[];
}

export interface AtomFeed {
  /** Stable forever: usually the page the feed is the feed of. */
  id: string;
  title: string;
  subtitle?: string;
  /** The page the feed is the feed of (`<link rel="alternate">`). */
  alternateUrl?: string;
  /** Where the feed itself is served (`<link rel="self">`): feed readers want it. */
  selfUrl?: string;
  /** Default: the newest entry's `updated`. */
  updated?: string | Date;
  /** Required by Atom unless every entry names its own authors. */
  author?: AtomPerson;
  /** `xml:lang` of the feed's text. */
  lang?: string;
  entries: AtomEntry[];
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** A date as Atom wants it: RFC 3339. A plain day is noon UTC. */
export function atomDate(value: string | Date): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error("atomFeed: an invalid Date");
    return value.toISOString();
  }
  const text = DAY.test(value) ? `${value}T12:00:00Z` : value;
  if (!RFC3339.test(text) || Number.isNaN(Date.parse(text))) {
    throw new Error(`atomFeed: "${value}" is not a date (RFC 3339, or YYYY-MM-DD)`);
  }
  return text;
}

// Characters XML 1.0 cannot carry at all, even escaped.
// eslint-disable-next-line no-control-regex
const NOT_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

/** Text for an element's content: & < > escaped. */
const text = (value: string) =>
  value.replace(NOT_XML, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Text for an attribute value: the same, and " too. */
const attr = (value: string) => text(value).replace(/"/g, "&quot;");

function person(tag: "author", who: AtomPerson): string {
  return (
    `<${tag}><name>${text(who.name)}</name>` +
    (who.uri ? `<uri>${text(who.uri)}</uri>` : "") +
    (who.email ? `<email>${text(who.email)}</email>` : "") +
    `</${tag}>`
  );
}

const link = (rel: string, type: string, href: string) =>
  `<link rel="${rel}" type="${type}" href="${attr(href)}"/>`;

/**
 * The feed as a string, ending in a newline. Throws when it would not be
 * valid Atom: no id or title, a date that is not one, two entries with one
 * id, an entry with neither a body nor a link, or no author anywhere.
 */
export function atomFeed(feed: AtomFeed): string {
  if (!feed.id.trim() || !feed.title.trim())
    throw new Error("atomFeed: a feed needs an id and a title");
  const seen = new Set<string>();
  for (const entry of feed.entries) {
    if (!entry.id.trim() || !entry.title.trim()) {
      throw new Error("atomFeed: every entry needs an id and a title");
    }
    if (seen.has(entry.id)) throw new Error(`atomFeed: two entries have the id "${entry.id}"`);
    seen.add(entry.id);
    if (entry.html === undefined && entry.text === undefined && !entry.url) {
      throw new Error(`atomFeed: entry "${entry.id}" has neither a body nor a link`);
    }
    if (!feed.author && !entry.authors?.length) {
      throw new Error(`atomFeed: entry "${entry.id}" has no author, and the feed names none`);
    }
  }

  const dates = feed.entries.map((entry) => atomDate(entry.updated));
  const newest = dates.reduce<string | undefined>(
    (best, date) => (best === undefined || Date.parse(date) > Date.parse(best) ? date : best),
    undefined,
  );
  const updated = feed.updated === undefined ? newest : atomDate(feed.updated);
  if (!updated) throw new Error("atomFeed: a feed with no entries needs `updated`");

  const lang = feed.lang ? ` xml:lang="${attr(feed.lang)}"` : "";
  const out = [
    '<?xml version="1.0" encoding="utf-8"?>',
    `<feed xmlns="http://www.w3.org/2005/Atom"${lang}>`,
    `  <title>${text(feed.title)}</title>`,
  ];
  if (feed.subtitle) out.push(`  <subtitle>${text(feed.subtitle)}</subtitle>`);
  if (feed.alternateUrl) out.push(`  ${link("alternate", "text/html", feed.alternateUrl)}`);
  if (feed.selfUrl) out.push(`  ${link("self", "application/atom+xml", feed.selfUrl)}`);
  out.push(`  <id>${text(feed.id)}</id>`, `  <updated>${updated}</updated>`);
  if (feed.author) out.push(`  ${person("author", feed.author)}`);

  feed.entries.forEach((entry, index) => {
    out.push("  <entry>", `    <title>${text(entry.title)}</title>`);
    if (entry.url) out.push(`    ${link("alternate", "text/html", entry.url)}`);
    out.push(`    <id>${text(entry.id)}</id>`);
    if (entry.published !== undefined) {
      out.push(`    <published>${atomDate(entry.published)}</published>`);
    }
    out.push(`    <updated>${dates[index]}</updated>`);
    for (const who of entry.authors ?? []) out.push(`    ${person("author", who)}`);
    for (const category of entry.categories ?? []) {
      out.push(
        `    <category term="${attr(category.term)}"` +
          (category.label ? ` label="${attr(category.label)}"` : "") +
          (category.scheme ? ` scheme="${attr(category.scheme)}"` : "") +
          "/>",
      );
    }
    if (entry.summary) out.push(`    <summary>${text(entry.summary)}</summary>`);
    if (entry.html !== undefined)
      out.push(`    <content type="html">${text(entry.html)}</content>`);
    else if (entry.text !== undefined) out.push(`    <content>${text(entry.text)}</content>`);
    out.push("  </entry>");
  });
  out.push("</feed>\n");
  return out.join("\n");
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The words for each status a changelog entry may have, when the app gives none. */
export const defaultStatusLabels: Record<string, string> = {
  shipped: "Shipped",
  "in-progress": "In progress",
  planned: "Planned",
  idea: "Idea",
};

/** The status word an entry shows: its own, the app's for its status, the default, the key. */
export function statusLabel(
  entry: Pick<ChangelogEntry, "status" | "statusLabel">,
  labels: Record<string, string> = {},
): string | undefined {
  if (!entry.status) return undefined;
  return (
    entry.statusLabel ?? labels[entry.status] ?? defaultStatusLabels[entry.status] ?? entry.status
  );
}

export interface ChangelogFeedOptions extends Omit<AtomFeed, "entries"> {
  entries: ChangelogEntry[];
  /** Where an entry is read: the changelog page with the entry's anchor. Also its feed id. */
  entryUrl: (entry: ChangelogEntry) => string;
  /** The body as HTML. Default: the summary and the items, escaped. */
  entryHtml?: (entry: ChangelogEntry) => string;
  statusLabels?: Record<string, string>;
  tagLabels?: Partial<Record<ChangelogTag, string>>;
}

/**
 * A changelog's feed: each entry with its link, its date, and its status and
 * tag as categories a feed reader can show. One call where an app has a
 * `ChangelogEntry[]` already.
 */
export function changelogFeed(options: ChangelogFeedOptions): string {
  const { entries, entryUrl, entryHtml, statusLabels = {}, tagLabels = {}, ...feed } = options;
  const html =
    entryHtml ??
    ((entry: ChangelogEntry) =>
      `<p>${escapeHtml(entry.summary)}</p>` +
      (entry.items?.length
        ? `<ul>${entry.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
        : ""));
  return atomFeed({
    ...feed,
    entries: entries.map((entry) => {
      const url = entryUrl(entry);
      const status = statusLabel(entry, statusLabels);
      const categories: AtomCategory[] = [];
      if (entry.status) categories.push({ term: entry.status, label: status });
      categories.push({ term: entry.tag, label: tagLabels[entry.tag] });
      return {
        id: url,
        url,
        title: entry.title,
        published: entry.date,
        updated: entry.date,
        html: html(entry),
        categories,
      };
    }),
  });
}
