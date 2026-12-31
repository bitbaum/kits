/**
 * Fetching politely: each source at the pace it asks for, with who is asking
 * in the User-Agent, one retry, and a deadline on every request.
 */
import { arxivUrl, parseArxiv } from "./arxiv.ts";
import {
  USASPENDING_URL,
  nsfUrl,
  openAireUrl,
  parseNsf,
  parseOpenAire,
  parseUsaSpending,
  usaSpendingBody,
} from "./grants.ts";
import type { ScienceItem, ScienceQuery, ScienceSource } from "./item.ts";
import { openAlexUrl, parseOpenAlex } from "./openalex.ts";

/**
 * Least time between two requests to one source, in ms. arXiv asks for three
 * seconds (a little more, so a clock's jitter never makes it less); OpenAlex's
 * polite pool allows ten a second. The grant APIs state no pace.
 */
export const PACE: Readonly<Record<ScienceSource, number>> = {
  arxiv: 3_100,
  openalex: 100,
  iacr: 2_000,
  nsf: 0,
  openaire: 0,
  doe: 0,
};

export interface Identity {
  /**
   * Where the operator can be reached: an email address (OpenAlex's polite
   * pool asks for one) or a URL. Required: a source that is hammered writes
   * to it before it blocks.
   */
  contact: string;
  /** Who is asking, e.g. "Substrata science pipeline". Default "sciencekit". */
  name?: string;
}

/** "Name (mailto:a@b)" for an address, "Name (+https://…)" for a URL. */
export function userAgent({ contact, name = "sciencekit" }: Identity): string {
  if (!contact.trim())
    throw new Error("sciencekit: a contact (an email address or URL) is required");
  return `${name} (${contact.includes("@") ? `mailto:${contact}` : `+${contact}`})`;
}

const realSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

export interface Pacer {
  /** Resolves when a request to `source` may start, and counts it as started. */
  wait(source: ScienceSource, signal?: AbortSignal): Promise<void>;
}

/**
 * Requests to one source start no closer together than its gap, in the order
 * they asked; sources with no gap are never held. One pacer per process is the
 * point — `sharedPacer` — so two callers in one server do not each take
 * arXiv's whole allowance.
 */
export function createPacer({
  gaps = PACE,
  now = Date.now,
  sleep = realSleep,
}: {
  gaps?: Readonly<Record<ScienceSource, number>>;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
} = {}): Pacer {
  const last = new Map<ScienceSource, number>();
  const queue = new Map<ScienceSource, Promise<void>>();
  return {
    wait(source, signal) {
      const gap = gaps[source] ?? 0;
      if (gap <= 0) return Promise.resolve();
      const turn = (queue.get(source) ?? Promise.resolve()).then(async () => {
        const previous = last.get(source);
        const due = previous === undefined ? 0 : previous + gap - now();
        if (due > 0) await sleep(due, signal);
        last.set(source, now());
      });
      // A turn that was aborted must not block the ones behind it.
      queue.set(
        source,
        turn.catch(() => undefined),
      );
      return turn;
    },
  };
}

export const sharedPacer: Pacer = createPacer();

export interface GetOptions extends Identity {
  init?: RequestInit;
  /** Attempts in all. Default 2: the grant APIs drop a request now and then under no load. */
  tries?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
  pacer?: Pacer;
  fetch?: typeof fetch;
  /** For tests: the pause before a retry. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/** One paced, identified request; a non-2xx answer is an error naming the host. */
export async function politeGet(
  source: ScienceSource,
  url: string,
  options: GetOptions,
): Promise<Response> {
  const { init = {}, tries = 2, signal, timeoutMs = 15_000, pacer = sharedPacer } = options;
  const doFetch = options.fetch ?? fetch;
  try {
    await pacer.wait(source, signal);
    const timeout = AbortSignal.timeout(timeoutMs);
    const response = await doFetch(url, {
      ...init,
      headers: {
        "User-Agent": userAgent(options),
        Accept: "application/json",
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`${new URL(url).hostname} ${response.status}`);
    return response;
  } catch (error) {
    if (tries <= 1 || signal?.aborted) throw error;
    await (options.sleep ?? realSleep)(2_000, signal);
    return politeGet(source, url, { ...options, tries: tries - 1 });
  }
}

export interface CollectOptions extends Omit<GetOptions, "init" | "tries" | "timeoutMs"> {
  now?: Date;
  /** Default: all five. */
  sources?: readonly ScienceSource[];
  /** OpenAlex API key, if the caller has one. */
  apiKey?: string;
  /** The caller's remaining time budget; sources not started with under a second left are skipped. */
  remainingMs?: () => number;
}

export interface Collected {
  items: ScienceItem[];
  /** One line per source that failed, e.g. "arxiv (export.arxiv.org 503)". The others still count. */
  failed: string[];
}

/**
 * Every source for one query: OpenAlex newest and most cited, NSF and OpenAIRE
 * once per phrase, DOE awards, then arXiv last and alone, because it is the
 * one source that asks for a pause. A source that fails is named in `failed`.
 */
export async function collect(q: ScienceQuery, options: CollectOptions): Promise<Collected> {
  const now = options.now ?? new Date();
  const wanted = new Set(options.sources ?? ["openalex", "nsf", "openaire", "doe", "arxiv"]);
  const failed: string[] = [];
  const { signal, remainingMs } = options;
  const outOfTime = (needMs = 1_000) => signal?.aborted || (remainingMs && remainingMs() < needMs);
  const reqTimeout = () => Math.min(15_000, remainingMs ? remainingMs() : 15_000);
  const get = (source: ScienceSource, url: string, init: RequestInit = {}) =>
    politeGet(source, url, { ...options, init, signal, timeoutMs: reqTimeout() });
  const attempt = async (name: ScienceSource, run: () => Promise<ScienceItem[]>) => {
    if (!wanted.has(name) || outOfTime()) return [];
    try {
      return await run();
    } catch (error) {
      failed.push(`${name} (${error instanceof Error ? error.message.slice(0, 60) : "error"})`);
      return [];
    }
  };
  const perPhrase = async (
    source: ScienceSource,
    url: (phrase: string) => string,
    parse: (json: unknown) => ScienceItem[],
  ) => {
    const out: ScienceItem[] = [];
    for (const phrase of q.phrases) {
      if (outOfTime()) break;
      out.push(...parse(await (await get(source, url(phrase))).json()));
    }
    return out;
  };
  const openAlex = { contact: options.contact, apiKey: options.apiKey };
  const batches = await Promise.all([
    attempt("openalex", async () => [
      ...parseOpenAlex(
        await (await get("openalex", openAlexUrl(q, now, "recent", openAlex))).json(),
      ),
      ...parseOpenAlex(
        await (await get("openalex", openAlexUrl(q, now, "cited", openAlex))).json(),
      ),
    ]),
    attempt("nsf", () => perPhrase("nsf", (p) => nsfUrl(p, now), parseNsf)),
    attempt("openaire", () => perPhrase("openaire", (p) => openAireUrl(p, now), parseOpenAire)),
    attempt("doe", async () =>
      parseUsaSpending(
        await (
          await get("doe", USASPENDING_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: usaSpendingBody(q, now),
          })
        ).json(),
      ),
    ),
  ]);
  // arXiv's pause plus its request need more than a second.
  const arxiv = outOfTime(4_000)
    ? []
    : await attempt("arxiv", async () =>
        parseArxiv(
          await (
            await get("arxiv", arxivUrl(q), { headers: { Accept: "application/atom+xml" } })
          ).text(),
        ),
      );
  return { items: [...batches.flat(), ...arxiv], failed };
}
