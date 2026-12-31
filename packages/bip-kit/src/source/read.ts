import { sourceAddress } from "./parse.js";
import type { ReadAllResult, ReadResult, SourcePart, SourceRef } from "./types.js";

/** How the app reaches the outside. Each answers null when nobody answered. */
export interface SourceReaders {
  /** GET a path of GitHub's API (`githubReader` of `@bitbaum/bip-kit/source/server`). */
  github(path: string, accept: string): Promise<{ status: number; body: string } | null>;
  /**
   * The text of a public web page. It guards against private addresses itself,
   * also after a redirect: the address was typed by a person, and nothing in
   * this folder fetches it (`readPage` of `@bitbaum/ai-kit/web` does).
   */
  page(url: string): Promise<{ ok: true; text: string } | { ok: false; error: string }>;
  /** A register's entry as text, or null when it has none by that name. */
  listing(listing: string, slug: string): Promise<string | null>;
}

const NOT_ANSWERING = "GitHub did not answer just now. Try again in a moment.";
const NOT_PUBLIC = "There is no public repository at that address. Only public ones are read.";

function parseObject(body: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(body);
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const words = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** A README is read this far; more is a book, not a description. */
const README_MAX_CHARS = 60_000;

function withoutComments(text: string): string {
  let rest = text;
  let kept = "";
  for (let start = rest.indexOf("<!--"); start !== -1; start = rest.indexOf("<!--")) {
    kept += `${rest.slice(0, start)} `;
    const end = rest.indexOf("-->", start + 4);
    rest = end === -1 ? "" : rest.slice(end + 3);
  }
  return kept + rest;
}

/**
 * A README as a person sees it on the page. Comments and pictures go: nobody
 * reads them there, so nothing in them should reach a model either.
 */
export function readableMarkdown(markdown: string): string {
  return withoutComments(markdown.slice(0, README_MAX_CHARS))
    .replace(/!\[[^[\]]*\]\([^()]*\)/g, " ")
    .replace(/\[\s*\]\([^()]*\)/g, " ")
    .replace(/<[^<>]+>/g, " ")
    .replace(/[<>]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function readRepository(
  ref: Extract<SourceRef, { kind: "github" }>,
  github: SourceReaders["github"],
): Promise<ReadResult> {
  const answer = await github(`/repos/${ref.repo}`, "application/vnd.github+json");
  if (!answer) {
    return { ok: false, message: NOT_ANSWERING };
  }
  if (answer.status === 404 || answer.status === 451) {
    return { ok: false, message: NOT_PUBLIC };
  }
  const repo = answer.status === 200 ? parseObject(answer.body) : null;
  if (!repo) {
    return { ok: false, message: NOT_ANSWERING };
  }
  // The app's own token may see more than the public does. Only `false` is public.
  if (repo.private !== false) {
    return { ok: false, message: NOT_PUBLIC };
  }

  const readme = await github(`/repos/${ref.repo}/readme`, "application/vnd.github.raw+json");
  if (!readme || (readme.status !== 200 && readme.status !== 404)) {
    // Half a source would look like a source that changed.
    return { ok: false, message: NOT_ANSWERING };
  }
  const description = words(repo.description);
  const text = readme.status === 200 ? readableMarkdown(readme.body) : "";
  if (!description && !text) {
    return { ok: false, message: "This repository has no description and no README to read." };
  }
  const topics = Array.isArray(repo.topics) ? repo.topics.filter((t) => typeof t === "string") : [];
  const about = [
    `NAME: ${words(repo.name)}`,
    description && `DESCRIPTION: ${description}`,
    words(repo.homepage) && `WEBSITE: ${words(repo.homepage)}`,
    topics.length > 0 && `TOPICS: ${topics.join(", ")}`,
    repo.archived === true && "ARCHIVED: the repository is no longer worked on",
  ]
    .filter(Boolean)
    .join("\n");
  const readmePart = text && `README:\n${text}`;
  return {
    ok: true,
    reading: {
      ref,
      // One text, in this order: the fingerprint of a confirmed page is taken of it.
      text: [about, readmePart].filter(Boolean).join("\n"),
      parts: [
        { what: "the repository's own description", text: about },
        ...(readmePart ? [{ what: "the repository's README", text: readmePart }] : []),
      ],
    },
  };
}

/** Read a source as text. Never throws for what the source does. */
export async function readSource(ref: SourceRef, readers: SourceReaders): Promise<ReadResult> {
  if (ref.kind === "github") {
    return readRepository(ref, readers.github);
  }
  if (ref.kind === "listing") {
    const entry = await readers.listing(ref.listing, ref.slug);
    // Not its page instead: other words for the same facts would look like a change.
    return entry
      ? { ok: true, reading: { ref, text: entry } }
      : {
          ok: false,
          message: `${ref.listing} did not show a public project at that address. Check the address, or try again in a moment.`,
        };
  }
  const page = await readers.page(ref.url);
  return page.ok
    ? { ok: true, reading: { ref, text: page.text } }
    : { ok: false, message: page.error };
}

/** The parts of a reading; one that names none is one part, called by its address. */
export function partsOf(reading: {
  ref: SourceRef;
  text: string;
  parts?: SourcePart[];
}): SourcePart[] {
  return reading.parts && reading.parts.length > 0
    ? reading.parts
    : [
        {
          what:
            reading.ref.kind === "listing"
              ? `the ${reading.ref.listing} project`
              : sourceAddress(reading.ref),
          text: reading.text,
        },
      ];
}

/**
 * Read a source and, where the profile names a second place (its website
 * beside its repository), that one too. The two together are the facts: a
 * README of two sentences is not all that is known about a project whose
 * website says the rest.
 *
 * The first source must answer. A second one that does not is named in
 * `notRead` and the first stands alone: a website that refuses to be read
 * must not keep a page from being compared at all.
 */
export async function readSources(
  first: SourceRef,
  second: SourceRef | null,
  readers: SourceReaders,
): Promise<ReadAllResult> {
  const [main, also] = await Promise.all([
    readSource(first, readers),
    second && sourceAddress(second) !== sourceAddress(first) ? readSource(second, readers) : null,
  ]);
  if (!main.ok) {
    return main;
  }
  const alone = main.reading;
  if (!second || !also) {
    return { ok: true, reading: alone, alone, read: [first], notRead: [] };
  }
  if (!also.ok) {
    return { ok: true, reading: alone, alone, read: [first], notRead: [second] };
  }
  return {
    ok: true,
    reading: {
      ref: first,
      text: `${alone.text}\n\nALSO, AT ${second.url}:\n${also.reading.text}`,
      parts: [...partsOf(alone), ...partsOf(also.reading)],
    },
    alone,
    read: [first, second],
    notRead: [],
  };
}
