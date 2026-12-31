/**
 * @bitbaum/bip-kit/source/server — the half that runs on a server: read a
 * source, take the fingerprint of what was read, tell whether it changed.
 * Kept off `@bitbaum/bip-kit/source`, which also runs in a browser.
 *
 *   const now = await read(profile.sourceUrl, { readers: { page: readWebsite } });
 *   if (now.ok && changed(profile.confirmedFingerprint, now.facts)) { ...propose }
 *
 * The README's "Source" section has the whole of it.
 */
import { fingerprint } from "./fingerprint.js";
import { parseSource, type Listing } from "./parse.js";
import { readSources, type SourceReaders } from "./read.js";
import type { SourceReading, SourceRef } from "./types.js";

export { fingerprint };

const GITHUB_API = "https://api.github.com";

export interface GithubReaderOptions {
  /** Raises GitHub's hourly limit. Only what the repository says is public is ever read. */
  token?: string;
  /** Who is asking, as GitHub's log shows it. */
  userAgent?: string;
  /** The app's own fetch, where it has one. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * GitHub's API, for `readers.github`. It asks api.github.com and nowhere else:
 * a renamed repository answers with its new address, which is followed once,
 * and an answer that points away from GitHub is no answer.
 */
export function githubReader(options: GithubReaderOptions = {}): SourceReaders["github"] {
  const { token, userAgent = "bip-kit-source", timeoutMs = 8_000 } = options;
  return async (path, accept) => {
    const ask = options.fetch ?? fetch;
    let url = new URL(path, GITHUB_API);
    try {
      for (let hop = 0; hop < 2; hop++) {
        const res = await ask(url, {
          redirect: "manual",
          signal: AbortSignal.timeout(timeoutMs),
          headers: {
            Accept: accept,
            "User-Agent": userAgent,
            "X-GitHub-Api-Version": "2022-11-28",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
        const moved = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
        if (!moved) {
          return { status: res.status, body: await res.text() };
        }
        url = new URL(moved, url);
        if (url.origin !== GITHUB_API) {
          return null;
        }
      }
    } catch {
      // Said as "did not answer": nothing here is the reader's to fix.
    }
    return null;
  };
}

export interface ReadOptions {
  /**
   * A second place, read with the first: a project's website beside its
   * repository. The two together are the facts. One that is no web address,
   * or the same address as the first, is not read.
   */
  also?: string | SourceRef | null;
  /** Registers whose pages are read as data (see `parseSource`). */
  listings?: readonly Listing[];
  /**
   * How the outside is reached. Left out: GitHub is asked directly
   * (`githubReader()`), and a website or a register entry is not read at all.
   * A website's address was typed by a person, so it is only ever fetched by
   * the reader handed in here, which has to refuse private addresses.
   */
  readers?: Partial<SourceReaders>;
}

/** What `read` answers. */
export type Facts =
  | {
      ok: true;
      /** What was read, as plain text and in its parts: hand it to `propose` and `changed`. */
      facts: SourceReading;
      /** Of `facts.text`. Keep it when the owner says the page matches. */
      fingerprint: string;
      /** The first source by itself, as it was read before a second one was added. */
      alone: SourceReading;
      /** What was read, and what did not answer. */
      read: SourceRef[];
      notRead: SourceRef[];
    }
  /** `message` is said to a person. */
  | { ok: false; message: string };

const NO_ADDRESS = "That is not a web address. One looks like https://example.com";
const NO_WEBSITES = "Websites cannot be read here yet. A public GitHub repository can.";

const refOf = (
  source: string | SourceRef | null | undefined,
  listings: readonly Listing[] | undefined,
): SourceRef | null =>
  typeof source === "string" ? parseSource(source, listings) : (source ?? null);

/**
 * Read a source as the facts, and take their fingerprint. `source` is an
 * address as a person typed it, or what `parseSource` made of it. Never throws
 * for what the source does: a source that cannot be read is an answer with a
 * sentence for a person.
 */
export async function read(source: string | SourceRef, options: ReadOptions = {}): Promise<Facts> {
  const first = refOf(source, options.listings);
  if (!first) {
    return { ok: false, message: NO_ADDRESS };
  }
  const readers: SourceReaders = {
    github: options.readers?.github ?? githubReader(),
    page: options.readers?.page ?? (async () => ({ ok: false, error: NO_WEBSITES })),
    listing: options.readers?.listing ?? (async () => null),
  };
  const result = await readSources(first, refOf(options.also, options.listings), readers);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    facts: result.reading,
    fingerprint: fingerprint(result.reading.text),
    alone: result.alone,
    read: result.read,
    notRead: result.notRead,
  };
}

/**
 * Whether the facts say something else than when `before` was taken of them.
 * True too when there is no `before`: nothing was compared yet. The same words
 * spaced differently are not a change.
 */
export function changed(before: string | null | undefined, facts: SourceReading | string): boolean {
  return before !== fingerprint(typeof facts === "string" ? facts : facts.text);
}
