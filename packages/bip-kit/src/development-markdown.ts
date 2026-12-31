/**
 * The building-in-public records a project keeps in its own repository:
 * `ROADMAP.md` and `CHANGELOG.md`, read into the shape `DevelopmentPage`
 * draws.
 *
 * ROADMAP.md: `## Now` / `## Next` / `## Later` / `## Shipped` are the
 * buckets, `### Title` a goal, the first line under it what it is, `- [x]`
 * its steps, `Target: …` a day. CHANGELOG.md: `## 2026-12-23` (a title or a
 * version may stand beside the date) with bullets, prose or `###` groups; an
 * entry without a date is not published yet and is left out.
 *
 * A `{#id}` on a goal, a milestone or a changelog line (see
 * `development-links.ts`) is read here and kept as data: `id`, `refs`. No
 * string this parser returns holds the token.
 *
 * The parser came from Loki, which reads these files from public
 * repositories. A product whose repository is private has no copy anybody can
 * fetch, so it reads its own (`readDevelopment` in `@bitbaum/bip-kit/node`).
 * Pure: no filesystem, no fetch.
 */
import type { DevelopmentProfile } from "./development.js";
import { readMarkdownRefs } from "./development-links.js";

export interface RoadmapRecord {
  title: string;
  /** The `{#id}` the heading carries, or null. */
  id: string | null;
  /** The first line under the title. */
  line: string | null;
  status: string | null;
  progress: number | null;
  targetDate: string | null;
  milestones: { title: string; done: boolean; id: string | null }[];
}
export interface ChangelogItem {
  /** The `**Bold lead.**` a bullet opens with, when it has one. */
  lead: string | null;
  /** The rest of the bullet, as plain text. */
  text: string;
  /**
   * The `{#id}`s the bullet cites. The parser always sets it. Left out (an
   * item built by hand): the tokens are still in `lead` and `text`.
   */
  refs?: string[];
}
/** A `###` group of an entry (Added, Fixed); `heading` is null before the first. */
export interface ChangelogSection {
  heading: string | null;
  items: ChangelogItem[];
}
export interface ChangelogRecord {
  date: string;
  /** Whatever the heading says besides the date, or null. */
  title: string | null;
  /** Every item as one line of plain text, joined by newlines. */
  done: string;
  /** The ids each line of `done` cites, one list for each line. */
  refs: string[][];
  sections: ChangelogSection[];
}

/** Bucket heading → the status word the map publishes. Anything else is used verbatim. */
function statusForBucket(title: string): string {
  const t = title.trim().toLowerCase();
  if (/^(now|in progress|doing|building|shipping now|current)\b/.test(t)) return "in progress";
  if (/^(next|planned|soon|up next)\b/.test(t)) return "planned";
  if (/^(later|someday|future|beyond|after that)\b/.test(t)) return "later";
  if (/^(shipped|done|delivered|live|completed)\b/.test(t)) return "done";
  return t;
}

/** Strip the inline markdown a record line may carry so it reads as prose. */
function plainText(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, text: string, href: string) =>
      /^https?:\/\//.test(href) ? `${text} (${href})` : text,
    )
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^*\w])[*_]([^*_]+)[*_](?=[^*\w]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseRoadmapMarkdown(md: string): RoadmapRecord[] {
  const items: RoadmapRecord[] = [];
  let status: string | null = null;
  let current: RoadmapRecord | null = null;
  // The milestone a wrapped line continues. Milestones are written as wrapped
  // markdown — the second line indented under the first — and only the line
  // carrying the checkbox used to be read, so "…redirect into the" was
  // published without the "first organization" that finished it.
  let lastStep: RoadmapRecord["milestones"][number] | null = null;
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      lastStep = null;
      continue;
    }
    if (lastStep && /^\s+\S/.test(line) && !/^\s*(?:[-*+]|\d+[.)])\s/.test(line)) {
      // The id usually stands at the end of the step: on its last line.
      const read = readMarkdownRefs(line);
      const more = plainText(read.text);
      if (more) lastStep.title = `${lastStep.title} ${more}`;
      lastStep.id ??= read.refs[0] ?? null;
      continue;
    }
    lastStep = null;
    const bucket = /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (bucket) {
      status = statusForBucket(bucket[1]!);
      current = null;
      continue;
    }
    const item = /^###\s+(.+?)\s*#*\s*$/.exec(line);
    if (item) {
      const head = readMarkdownRefs(item[1]!);
      const title = plainText(head.text);
      if (!title) continue;
      current = {
        title,
        id: head.refs[0] ?? null,
        line: null,
        status,
        progress: null,
        targetDate: null,
        milestones: [],
      };
      items.push(current);
      continue;
    }
    if (!current) continue;
    const target = /^\s*\*{0,2}target\*{0,2}\s*:\s*\*{0,2}\s*(.+?)\s*\*{0,2}\s*$/i.exec(line);
    if (target) {
      current.targetDate = plainText(target[1]!) || null;
      continue;
    }
    const step = /^\s*[-*]\s+\[([ xX])\]\s+(.+)$/.exec(line);
    if (step) {
      const read = readMarkdownRefs(step[2]!);
      const title = plainText(read.text);
      if (title) {
        lastStep = { title, done: step[1] !== " ", id: read.refs[0] ?? null };
        current.milestones.push(lastStep);
      }
      continue;
    }
    // The first prose line under the title is the item's one-liner; anything
    // after it is detail for the file's own readers.
    if (current.line === null && line.trim() && !/^[-*#>]/.test(line.trim())) {
      current.line = plainText(readMarkdownRefs(line).text) || null;
    }
  }
  for (const it of items) {
    const steps = it.milestones;
    if (it.status === "done") it.progress = 100;
    else if (steps.length)
      it.progress = Math.round((steps.filter((m) => m.done).length / steps.length) * 100);
  }
  return items;
}

/** "2026-07-03 (c)" → null; "2026-09-30 — Scoped portal" → "Scoped portal"; "[0.8.0] - 2026-08-14" → "0.8.0". */
function entryTitle(heading: string, date: string): string | null {
  const rest = plainText(readMarkdownRefs(heading.replace(date, " ")).text)
    .replace(/[[\]]/g, "")
    .replace(/^[\s—–:·-]+|[\s—–:·-]+$/g, "")
    .replace(/^\([a-z]\)$/i, "")
    .trim();
  return rest || null;
}

/**
 * A whole bullet's markdown → its bold lead (if it opens with one) and the
 * rest, as plain text, and the ids it cites.
 */
function toItem(raw: string): ChangelogItem | null {
  const { text: md, refs } = readMarkdownRefs(raw.replace(/\s+/g, " ").trim());
  // A lead is bold that ends at a word boundary: "**Prompts is a grid**, and"
  // is emphasis inside a sentence, not a lead, and splitting it would print
  // "grid , and".
  const bold = /^(\*\*|__)(.+?)\1(?:\s+(.*))?$/.exec(md);
  const lead = bold ? plainText(bold[2]!) || null : null;
  const text = plainText(bold ? (bold[3] ?? "") : md);
  return lead || text || refs.length ? { lead, text, refs } : null;
}

function itemLine(item: ChangelogItem): string {
  return [item.lead, item.text].filter(Boolean).join(" ");
}

/**
 * CHANGELOG.md → dated entries, newest first, nothing dropped.
 *
 * Every bullet is kept WHOLE. Entries are written as wrapped markdown — a
 * bullet's second line is indented under its first — and this parser used to
 * keep only the line carrying the dash, so the public page printed "Five
 * essays in Thoughts showed" and stopped. It also dropped `###` sub-headings,
 * dropped any entry written as prose instead of bullets (a month-long summary
 * vanished, so the page jumped from August 14 to September 22), cut each
 * entry at 700 characters, and kept only the newest 40 entries. None of that
 * is the parser's call: the file's author decides what is in the record.
 *
 * Nested bullets remain detail on the line above them and are dropped.
 */
export function parseChangelogMarkdown(md: string): ChangelogRecord[] {
  const entries: ChangelogRecord[] = [];
  type OpenSection = { heading: string | null; items: string[] };
  let current: { date: string; title: string | null; sections: OpenSection[] } | null = null;
  // What the last non-blank line belonged to: a top-level bullet (its
  // continuations join it), a nested bullet (dropped, with its continuations),
  // or a prose paragraph (consecutive lines join).
  let mode = null as "bullet" | "nested" | "prose" | null;
  let afterBlank = false;

  const lastSection = (sections: OpenSection[]): OpenSection => {
    if (sections.length === 0) sections.push({ heading: null, items: [] });
    return sections[sections.length - 1]!;
  };
  const open = <M extends "bullet" | "prose">(sections: OpenSection[], text: string, as: M): M => {
    lastSection(sections).items.push(text);
    return as;
  };
  const append = (sections: OpenSection[], text: string) => {
    const items = lastSection(sections).items;
    if (items.length === 0) items.push(text);
    else items[items.length - 1] += ` ${text}`;
  };
  const flush = () => {
    if (!current) return;
    const sections = current.sections
      .map((s) => ({
        heading: s.heading,
        items: s.items.map(toItem).filter((i): i is ChangelogItem => i !== null),
      }))
      .filter((s) => s.items.length > 0);
    const items = sections.flatMap((s) => s.items);
    const done = items.map(itemLine).join("\n");
    if (items.length)
      entries.push({
        date: current.date,
        title: current.title,
        done,
        refs: items.map((item) => item.refs ?? []),
        sections,
      });
    current = null;
  };

  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const heading = /^##\s+(.+)$/.exec(line);
    if (heading) {
      flush();
      const date = /(\d{4}-\d{2}-\d{2})/.exec(heading[1]!);
      current = date
        ? { date: date[1]!, title: entryTitle(heading[1]!, date[1]!), sections: [] }
        : null;
      mode = null;
      afterBlank = false;
      continue;
    }
    if (!current) continue;
    const sections = current.sections;
    if (!line.trim()) {
      afterBlank = true;
      if (mode === "prose") mode = null;
      continue;
    }
    const sub = /^#{3,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (sub) {
      sections.push({ heading: plainText(sub[1]!) || null, items: [] });
      mode = null;
    } else if (/^(?:[-*+]|\d+[.)])\s+/.test(line)) {
      mode = open(sections, line.replace(/^(?:[-*+]|\d+[.)])\s+/, ""), "bullet");
    } else if (/^\s+(?:[-*+]|\d+[.)])\s+/.test(line)) {
      // A nested bullet is detail on the line above it.
      if (mode === "bullet" || mode === "nested") mode = "nested";
    } else if (/^\s/.test(line)) {
      if (mode === "bullet" || mode === "prose") append(sections, line.trim());
      else if (mode !== "nested") mode = open(sections, line.trim(), "prose");
    } else {
      const text = line.replace(/^>\s?/, "");
      // Unindented text right under a bullet is markdown's lazy continuation.
      if ((mode === "bullet" && !afterBlank) || mode === "prose") append(sections, text);
      else mode = open(sections, text, "prose");
    }
    afterBlank = false;
  }
  flush();
  // Stable sort: same-day entries keep the file's order.
  return entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** A product's own files as the profile `DevelopmentPage` draws. */
export function developmentFromMarkdown(
  product: { slug: string; name: string; what?: string | null },
  files: { roadmap: string; changelog: string },
): DevelopmentProfile {
  return {
    slug: product.slug,
    name: product.name,
    what: product.what ?? null,
    roadmap: parseRoadmapMarkdown(files.roadmap).map((goal) => ({
      title: goal.title,
      id: goal.id,
      status: goal.status,
      progress: goal.progress,
      targetDate: goal.targetDate,
      milestones: goal.milestones,
    })),
    changelog: parseChangelogMarkdown(files.changelog).map(({ date, done, refs, sections }) => ({
      date,
      done,
      refs,
      sections,
    })),
  };
}
