/**
 * One turn: a person asked, and somebody has to answer in time.
 *
 * ── WHY THIS IS ITS OWN FILE ─────────────────────────────────────────────────
 *
 * `complete()` owns ONE call: it asks a link and reads the reply. A chat screen
 * owns what a person sees. Between them sits everything that decides whether
 * the person gets an answer: which link is asked first, how long each may
 * take, what is remembered about a link that just failed, and who steps back
 * when the free allowance runs low. Nobody owned that, so every product wrote
 * its own, and a fix reached one product. Heidi's chat answered nobody for a
 * day (2026-12-24) over four faults in this layer, all fixed in Heidi alone.
 * This is that layer, taken from Heidi (`lib/domain/model`), once.
 *
 * ── WHAT A TURN DECIDES ──────────────────────────────────────────────────────
 *
 *  - ORDER (`planTurn`): a link cooling from a refusal, or benched after an
 *    empty answer or a timeout, is skipped and not asked again; the rest by
 *    the caller's own rating, then by how fast each served lately.
 *  - TIME (`walkWithBudget`): each link gets its own limit and the whole turn
 *    one budget, so a chain of dead links cannot cost links x timeout.
 *  - MEMORY (`TurnMemory`): what each link just did. Process-local by default
 *    and handed in by a caller that has no process to keep it in.
 *  - PRIORITY: a call nobody is waiting for (`background`) never asks a link
 *    that is refusing, here or in any other app on the same machine, and gives
 *    up at once instead: the next free answer belongs to somebody waiting.
 *
 * A turn streams and may use tools, so its caller writes the request
 * (`runTurn`'s `attempt`). One answer read whole has no such need: `ask`
 * (`./ask`) is the same plan, memory and priority around `complete()`.
 *
 * What it never does: replace a person's pick with another vendor's model
 * when the caller said to stay (`within`), or retry after `fatal` said the
 * attempt already changed something.
 */
import { ChainExhaustedError, type ChainAttemptFailure } from "./attempt.js";
import type { Link } from "./chain.js";
import { linkId } from "./complete.js";
import { createLinkCooldown, type LinkCooldown } from "./cooldown.js";
import { countsFreeRequests } from "./free-day.js";
import { nextUtcReset } from "./policy.js";
import { readUsageDay, usageDir } from "./usage-log.js";

type Env = Record<string, string | undefined>;

/** Someone is waiting for this answer, or nobody is (a summary, a caption, a nightly job). */
export type TurnPriority = "waiting" | "background";

/** How a link failed, as far as the next turn cares. */
export type TurnFailureKind = "busy" | "empty" | "timeout" | "error";

/** Read a link's failure. A 429 of any kind is `busy`; the vendor's own words decide the rest. */
export function turnFailureKind(error: unknown): TurnFailureKind {
  const e = (error ?? {}) as { message?: unknown; status?: unknown; kind?: unknown };
  const message = String(e.message ?? "").toLowerCase();
  if (e.status === 429 || e.kind || /\b429\b|rate limit/.test(message)) return "busy";
  if (/timeout|timed out|abort|no response within/.test(message)) return "timeout";
  if (/empty/.test(message)) return "empty";
  return "error";
}

/**
 * A free OpenRouter model: it reasons before it writes, so its first word
 * takes long and its thinking is spent from `max_tokens` (`linkMaxTokens`).
 */
export function thinksFirst(link: Link): boolean {
  return link.provider.id === "openrouter" && link.model.endsWith(":free");
}

/** A link's limit while others are left to ask. */
export const LINK_MS = 10_000;
/** The same, for a link that thinks first: its first word took 11 s where `LINK_MS` stops at 10. */
export const THINKING_MS = 20_000;
/** The last link standing may take this long: abandoning the only one that might answer helps nobody. */
export const LAST_MS = 25_000;
/** The whole turn. A reader's own client should wait a little longer than this. */
export const TURN_MS = 40_000;
/** Below this a link is not worth starting: the answer cannot arrive. */
const MIN_MS = 2_000;
/**
 * With `hedgeMs`: ask the next link too when the one being asked has not said
 * a word by then. Measured live 2026-12-31 (Heidi): a sequential walk over free
 * links spent 20 s + 20 s on two that never spoke before a third was asked, and
 * the reader got nothing. Free links that answer at all usually speak within
 * 2–4 s, so a slow one now costs this, not its whole limit.
 */
export const HEDGE_MS = 4_000;
/** At most this many links are asked at once while hedging: a race, not a stampede on one shared key. */
const HEDGE_PARALLEL = 2;

/**
 * How long a link sits out after it did not serve; doubles with each strike in
 * a row. An empty answer is a model that spent its budget thinking: that does
 * not fix itself in a minute. A timeout or a 5xx may be a blip.
 */
const BENCH_MS = { empty: 10 * 60_000, timeout: 60_000, error: 30_000 } as const;
const BENCH_MAX_MS = 30 * 60_000;
const ALPHA = 0.3;
/** Below this a reasoning link spends the whole budget thinking and answers empty. */
const CAP_FLOOR = 256;

type Row = { ewma: number | null; strikes: number; benchedUntil: number };

/** What a process remembers about its links between turns. A latency cache, never a ledger. */
export interface TurnMemory {
  /** Which links said "busy", and until when (`./cooldown`). */
  readonly cooldown: LinkCooldown;
  /**
   * The link served in `ms`: remembered for the order, and its strikes
   * forgiven. `null` when the time to its first word is not known (an answer
   * read whole, `ask`): the strikes are forgiven and its speed stays as it was,
   * so a long answer never reads as a slow model.
   */
  served(link: Link, ms: number | null): void;
  /** The link did not serve. Records the cooldown, the bench and a learned output limit; returns the kind. */
  failed(link: Link, error: unknown): TurnFailureKind;
  /**
   * The link did not serve, and only its LIMITS are kept: the wait a rate
   * limit named, the day's free requests being spent, an output limit a
   * refusal named, a model that is gone. No bench. An empty or late answer or
   * an error may have been about the call (a small `maxTokens`, a short
   * `timeoutMs`), and says too little about the link to keep the next caller
   * from it. Returns the kind, as `failed` does.
   */
  limited(link: Link, error: unknown): TurnFailureKind;
  /** The smoothed time this link took to serve lately, or null when it never has. */
  latency(link: Link): number | null;
  /** When this link may be asked again (epoch ms); 0 when it is not benched. */
  benchedUntil(link: Link): number;
  /**
   * What to ask this link for: `requested`, inside the output limit a refusal
   * taught («output tokens per minute (OTPM): Limit 1000, Requested 1400»).
   * One `maxTokens` for a whole chain cannot be right for links with
   * different limits.
   */
  cap(link: Link, requested: number | undefined): number | undefined;
  /**
   * The account's free requests for today are spent: a refusal said so
   * («free-models-per-day»). Until the next UTC day no link that draws on
   * them is asked, because there even a refusal costs a request.
   */
  freeDaySpent(link: Link): boolean;
  /** Forget everything. For tests. */
  reset(): void;
}

export function createTurnMemory(
  opts: {
    now?: () => number;
    /** Output limits already known, by `provider/model`: saves the one refusal it takes to learn each. */
    caps?: Readonly<Record<string, number>>;
  } = {},
): TurnMemory {
  const now = opts.now ?? Date.now;
  let cooldown = createLinkCooldown({ now });
  const rows = new Map<string, Row>();
  const caps = new Map<string, number>(Object.entries(opts.caps ?? {}));
  let freeDayOver = 0;
  const row = (link: Link): Row =>
    rows.get(linkId(link)) ?? { ewma: null, strikes: 0, benchedUntil: 0 };
  /** What a failure says about the link whoever asks next, and whatever they ask: its limits. */
  const limits = (link: Link, error: unknown): void => {
    if (error instanceof Error) cooldown.record(link, error);
    const said = String((error as { message?: unknown } | null)?.message ?? "");
    if (countsFreeRequests(link) && /free-models-per-day|free model requests per day/i.test(said))
      freeDayOver = nextUtcReset(now());
    const limit = /output tokens per minute[^:]*:\s*Limit\s+(\d+)/i.exec(said);
    if (limit && Number(limit[1]) >= CAP_FLOOR) caps.set(linkId(link), Number(limit[1]));
  };
  return {
    get cooldown() {
      return cooldown;
    },
    served(link, ms) {
      const r = row(link);
      if (ms !== null) r.ewma = r.ewma === null ? ms : r.ewma * (1 - ALPHA) + ms * ALPHA;
      r.strikes = 0;
      r.benchedUntil = 0;
      rows.set(linkId(link), r);
    },
    failed(link, error) {
      const kind = turnFailureKind(error);
      // A reader's own key failing says nothing about the deployment's link.
      if (link.provider.byok) return kind;
      limits(link, error);
      // "busy" is the cooldown's: it keeps the link out for exactly the wait the refusal named.
      // A refusal the cooldown could not read (a caller's own client, a plain Error) sits out like an error.
      if (kind === "busy" && cooldown.cooling().some((c) => c.link === linkId(link))) return kind;
      const r = row(link);
      r.strikes += 1;
      const base = BENCH_MS[kind === "busy" ? "error" : kind];
      r.benchedUntil = now() + Math.min(BENCH_MAX_MS, base * 2 ** (r.strikes - 1));
      rows.set(linkId(link), r);
      return kind;
    },
    limited(link, error) {
      const kind = turnFailureKind(error);
      // A reader's own key failing says nothing about the deployment's link, as in `failed`.
      if (!link.provider.byok) limits(link, error);
      return kind;
    },
    latency: (link) => rows.get(linkId(link))?.ewma ?? null,
    benchedUntil: (link) => rows.get(linkId(link))?.benchedUntil ?? 0,
    cap(link, requested) {
      const limit = caps.get(linkId(link));
      if (requested === undefined || limit === undefined) return requested;
      return Math.max(CAP_FLOOR, Math.min(requested, limit));
    },
    freeDaySpent: (link) => countsFreeRequests(link) && freeDayOver > now(),
    reset() {
      rows.clear();
      caps.clear();
      for (const [id, limit] of Object.entries(opts.caps ?? {})) caps.set(id, limit);
      freeDayOver = 0;
      cooldown = createLinkCooldown({ now });
    },
  };
}

const SHARED = Symbol.for("bitbaum.ai-kit.turn-memory");

/**
 * The one memory of this process. On `globalThis`, because a bundler may load
 * this module once per route, and two copies would each remember half.
 */
export function sharedTurnMemory(): TurnMemory {
  const store = globalThis as unknown as Record<symbol, TurnMemory | undefined>;
  return (store[SHARED] ??= createTurnMemory());
}

export interface PlanTurnOptions {
  now?: number;
  /** The reader's picked model, as `model` or exactly as `provider/model`: first, when it can be asked at all. */
  pin?: string;
  /** The caller's own rating of a model, lower is better. Speed decides only between equals. */
  standing?: (model: string) => number;
  /** A link asked only when nothing better can answer (an auto-router whose answers the reader is told to check). */
  lastResort?: (link: Link) => boolean;
  /** Somebody waits for one short line: the links that think first go after all the quick ones. */
  quickFirst?: boolean;
  /**
   * The caller's order stands: a link is left out or asked, never moved. For
   * a chain arranged by how well each model does the job, where the fastest
   * link first would be the weakest answer first. `pin` still goes first.
   */
  keepOrder?: boolean;
  /** Default `waiting`. `background` never asks a link that is out, and gets no "ask them anyway". */
  priority?: TurnPriority;
  /** Links another app on this machine just saw refuse (`fleetBusy`); a background call leaves them alone. */
  busyElsewhere?: ReadonlySet<string>;
}

/**
 * The links to ask this turn, in order.
 *
 *  - each link once: the same model twice in a pass is the same refusal twice;
 *  - no link that draws on a free day already spent (`TurnMemory.freeDaySpent`);
 *  - links cooling from a refusal, or benched, are SKIPPED;
 *  - if that leaves nothing and somebody is waiting, the refusing ones are
 *    asked again, soonest first (a refusal is fast), but never one whose
 *    refusal costs a request of the day (`countsFreeRequests`); with none of
 *    those, all of them, the first back first: a stale memory must never be
 *    the reason nothing is tried;
 *  - free links first, then paid ones, then `lastResort`; inside a tier by
 *    `standing`, then by the smoothed time a link took to serve (an unproven
 *    link ranks behind the fast ones and ahead of the slow, in chain order);
 *    with `keepOrder` none of that: the links that may be asked, as given;
 *  - `pin` first.
 */
export function planTurn(
  chain: readonly Link[],
  memory: TurnMemory,
  opts: PlanTurnOptions = {},
): Link[] {
  const now = opts.now ?? Date.now();
  const until = new Map(memory.cooldown.cooling().map((c) => [c.link, c.until]));
  const cooling = (l: Link) => (until.get(linkId(l)) ?? 0) > now;
  const benched = (l: Link) => memory.benchedUntil(l) > now;
  const back = (l: Link) => Math.max(until.get(linkId(l)) ?? 0, memory.benchedUntil(l));
  const seen = new Set<string>();
  const alive = chain.filter(
    (l) => !memory.freeDaySpent(l) && !seen.has(linkId(l)) && !!seen.add(linkId(l)),
  );
  const background = opts.priority === "background";
  const open = alive.filter(
    (l) => back(l) <= now && !(background && opts.busyElsewhere?.has(linkId(l))),
  );
  if (open.length === 0) {
    if (background) return [];
    const worth = alive.filter((l) => !(countsFreeRequests(l) && cooling(l)));
    const refusing = worth.filter((l) => !benched(l)).sort((a, b) => back(a) - back(b));
    return refusing.length > 0 ? refusing : [...worth].sort((a, b) => back(a) - back(b));
  }
  const rank = new Map(open.map((l, i) => [linkId(l), i]));
  const at = (l: Link) => rank.get(linkId(l)) ?? 0;
  const tier = (l: Link) => (l.provider.paid ? 1 : opts.lastResort?.(l) ? 2 : 0);
  const slow = (l: Link) => (opts.quickFirst && thinksFirst(l) ? 1 : 0);
  const stand = (l: Link) => opts.standing?.(l.model) ?? 0;
  const speed = (l: Link) => memory.latency(l) ?? 3000 + at(l) * 500;
  const sorted = opts.keepOrder
    ? open
    : [...open].sort(
        (a, b) =>
          tier(a) - tier(b) ||
          slow(a) - slow(b) ||
          stand(a) - stand(b) ||
          speed(a) - speed(b) ||
          at(a) - at(b),
      );
  const pinned = opts.pin ? sorted.find((l) => isPick(l, opts.pin!) && tier(l) === 0) : undefined;
  return pinned ? [pinned, ...sorted.filter((l) => l !== pinned)] : sorted;
}

/**
 * The links one attempt of a turn is given, and what it should ask for.
 */
/** Is this link the pick? An exact `provider/model` wins over a bare model name two vendors may share. */
function isPick(link: Link, pin: string): boolean {
  return linkId(link) === pin || link.model === pin;
}

export interface TurnAttempt {
  /**
   * How long this link may take to give its FIRST sign (a word, a tool call),
   * not the whole answer: with tools a good answer takes minutes.
   */
  timeoutMs: number;
  /** `maxTokens` inside this link's learned output limit (`TurnMemory.cap`). */
  maxTokens: number | undefined;
  /** Aborts when the turn no longer wants this link (`hedgeMs`: another spoke first). Pass it to `complete()`/`completeStream()`. */
  signal: AbortSignal;
}

/**
 * Walk the links with a clock: each gets its own limit, the last one standing
 * everything that is left (up to `lastMs`), and the walk ends at `budgetMs`.
 * How long a link took to serve is remembered, which orders the next turn.
 * A failure is reported by the attempt itself (`onLinkFailure`), as ever.
 */
export async function walkWithBudget<T>(options: {
  links: readonly Link[];
  budgetMs: number;
  linkMs?: number | ((link: Link) => number);
  lastMs?: number;
  /**
   * `alive()` says the first word has come: that moment, not the end of a long answer, is what `ms` reports.
   * `signal` aborts when the walk no longer wants this link (another won the race, `hedgeMs`): pass it on.
   */
  attempt: (link: Link, timeoutMs: number, alive: () => void, signal: AbortSignal) => Promise<T>;
  /**
   * Hedge: when the link being asked has not called `alive()` within this
   * many ms, ask the next as well; the first to speak wins and the others are
   * aborted through `signal`. Off by default, because it is only safe for an
   * attempt that calls `alive()` on its first word, passes `signal` on, and
   * shows nothing before `alive()` (a loser must not have written). `HEDGE_MS`
   * is a good value.
   */
  hedgeMs?: number;
  /** An error that ends the walk at once: a cancelled request, text already shown, a tool that already ran. */
  fatal?: (error: unknown) => boolean;
  memory?: TurnMemory;
  now?: () => number;
}): Promise<{ value: T; link: Link; ms: number }> {
  const now = options.now ?? Date.now;
  const linkMs = options.linkMs ?? ((link: Link) => (thinksFirst(link) ? THINKING_MS : LINK_MS));
  const lastMs = options.lastMs ?? LAST_MS;
  if (options.hedgeMs !== undefined && options.links.length > 1)
    return walkHedged(options, now, linkMs, lastMs);
  const deadline = now() + options.budgetMs;
  const failures: ChainAttemptFailure[] = [];
  for (let i = 0; i < options.links.length; i++) {
    const link = options.links[i]!;
    const left = deadline - now();
    // The first link is always asked, however short the budget is.
    if (i > 0 && left < MIN_MS) break;
    const last = i === options.links.length - 1;
    const own = typeof linkMs === "function" ? linkMs(link) : linkMs;
    // A limit the caller set for this link holds for the last one too: a model
    // on the person's computer that loads for a minute is not cut at `lastMs`.
    const limit = !last ? own : options.linkMs === undefined ? lastMs : Math.max(lastMs, own);
    const timeoutMs = Math.max(MIN_MS, Math.min(left, limit));
    const started = now();
    let first: number | null = null;
    try {
      const value = await options.attempt(
        link,
        timeoutMs,
        () => {
          first ??= now();
        },
        new AbortController().signal,
      );
      const ms = (first ?? now()) - started;
      options.memory?.served(link, ms);
      return { value, link, ms };
    } catch (error) {
      if (options.fatal?.(error)) throw error;
      failures.push(
        ...(error instanceof ChainExhaustedError
          ? error.failures
          : [{ link, message: error instanceof Error ? error.message : String(error) }]),
      );
    }
  }
  throw new ChainExhaustedError(failures);
}

type WalkOptions<T> = Parameters<typeof walkWithBudget<T>>[0];

/**
 * `walkWithBudget` with a hedge: the same limits per link and the same budget,
 * but a link that is silent after `hedgeMs` gets company. The first link to
 * speak (`alive()`) leads: every other is aborted and no more are started; the
 * leader's answer, or its failure, decides. A failure before anyone speaks
 * starts the next link at once.
 */
function walkHedged<T>(
  options: WalkOptions<T>,
  now: () => number,
  linkMs: number | ((link: Link) => number),
  lastMs: number,
): Promise<{ value: T; link: Link; ms: number }> {
  const deadline = now() + options.budgetMs;
  const failures: ChainAttemptFailure[] = [];
  type Run = { link: Link; ctrl: AbortController; started: number; first: number | null };
  const running = new Set<Run>();
  let next = 0;
  let leader: Run | null = null;
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  return new Promise((resolve, reject) => {
    const finish = (done: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const r of running) r.ctrl.abort();
      running.clear();
      done();
    };
    const exhausted = () => finish(() => reject(new ChainExhaustedError(failures)));
    const arm = () => {
      clearTimeout(timer);
      if (leader || next >= options.links.length) return;
      timer = setTimeout(() => {
        if (!leader && running.size < HEDGE_PARALLEL) start();
      }, options.hedgeMs);
    };
    const start = (): void => {
      if (settled || leader) return;
      if (next >= options.links.length) {
        if (running.size === 0) exhausted();
        return;
      }
      const i = next;
      const left = deadline - now();
      // The first link is always asked, however short the budget is.
      if (i > 0 && left < MIN_MS) {
        next = options.links.length;
        if (running.size === 0) exhausted();
        return;
      }
      next += 1;
      const link = options.links[i]!;
      const last = i === options.links.length - 1;
      const own = typeof linkMs === "function" ? linkMs(link) : linkMs;
      const limit = !last ? own : options.linkMs === undefined ? lastMs : Math.max(lastMs, own);
      const timeoutMs = Math.max(MIN_MS, Math.min(left, limit));
      const run: Run = { link, ctrl: new AbortController(), started: now(), first: null };
      running.add(run);
      const alive = () => {
        if (settled || run.first !== null || !running.has(run)) return;
        run.first = now();
        if (leader) return;
        leader = run;
        clearTimeout(timer);
        for (const r of running) {
          if (r === run) continue;
          r.ctrl.abort();
          running.delete(r);
        }
      };
      Promise.resolve()
        .then(() => options.attempt(link, timeoutMs, alive, run.ctrl.signal))
        .then(
          (value) => {
            // A loser aborted by the walk: its late answer is nobody's.
            if (settled || !running.has(run)) return;
            const ms = (run.first ?? now()) - run.started;
            options.memory?.served(link, ms);
            finish(() => resolve({ value, link, ms }));
          },
          (error: unknown) => {
            if (settled || !running.has(run)) return;
            running.delete(run);
            if (options.fatal?.(error)) {
              finish(() => reject(error));
              return;
            }
            failures.push(
              ...(error instanceof ChainExhaustedError
                ? error.failures
                : [{ link, message: error instanceof Error ? error.message : String(error) }]),
            );
            if (leader === run) leader = null;
            if (running.size < HEDGE_PARALLEL) start();
            if (running.size === 0 && !settled) exhausted();
          },
        );
      arm();
    };
    start();
  });
}

/** Why a turn got no answer, in terms a screen can say. */
export type TurnUnansweredReason =
  /** The caller said to stay with the pick (`within`), and the pick is not in the chain. Nothing was asked. */
  | "gone"
  /** Every link is at its limit: the free allowance is taken for now. */
  | "crowded"
  /** A background call stepped back for people who are waiting. Nothing was asked. */
  | "deferred"
  /** Links were asked and failed for other reasons. */
  | "failed";

export class TurnUnanswered extends ChainExhaustedError {
  readonly reason: TurnUnansweredReason;
  /** When the first link is expected back (epoch ms), when a refusal said. */
  readonly retryAt: number | null;
  constructor(
    reason: TurnUnansweredReason,
    failures: ChainAttemptFailure[],
    retryAt: number | null,
  ) {
    super(failures);
    this.name = "TurnUnanswered";
    this.reason = reason;
    this.retryAt = retryAt;
    // A turn that asked NOBODY carries no failures, and the text a `ChainExhaustedError` has for
    // that («every provider is missing its key») is true of one case only: a server without a
    // link. For the others it sends whoever reads the log looking for a key that is there.
    const why = failures.length === 0 ? NOBODY_ASKED[reason] : undefined;
    if (why) {
      const back =
        retryAt === null ? "" : ` The first is back at ${new Date(retryAt).toISOString()}.`;
      this.message = `${why}${back}`;
    }
  }
}

/** What to say in a log when a turn ended without asking any link. `failed` keeps the inherited text. */
const NOBODY_ASKED: Partial<Record<TurnUnansweredReason, string>> = {
  gone: "No link was asked: the model this turn was to stay with is not in the chain.",
  crowded: "No link was asked: every link is at its limit.",
  deferred:
    "No link was asked: nobody waits for this call, and the links are at their limit or were just refused elsewhere.",
};

export interface RunTurnOptions<T> extends Omit<PlanTurnOptions, "now" | "busyElsewhere"> {
  /** The links that may answer, as the product arranged them. */
  chain: readonly Link[];
  /**
   * Ask one link. Pass `onLinkFailure: turn.failed` to `complete()` or
   * `completeStream()` inside it, so the turn hears why a link did not serve.
   */
  attempt: (link: Link, ask: TurnAttempt, turn: TurnHooks) => Promise<T>;
  /** Default: this process's (`sharedTurnMemory`). Hand one in where no process keeps it. */
  memory?: TurnMemory;
  /** The whole turn. Default `TURN_MS`. */
  budgetMs?: number;
  /** Ask the next link too when one is silent this long (`walkWithBudget` `hedgeMs`; `HEDGE_MS` is a good value). Off by default. */
  hedgeMs?: number;
  linkMs?: number | ((link: Link) => number);
  lastMs?: number;
  /** What the caller would ask every link for; each link gets it inside its own limit. */
  maxTokens?: number;
  /**
   * Where the turn may go when the picked model cannot answer. `link`: nowhere
   * (a model on the person's own computer must not become an online one).
   * `provider`: other models of the same vendor. Default: the whole chain.
   * With `within` set, a pick that is missing or not in the chain ends the
   * turn as `gone`: it never falls open to the whole chain.
   */
  within?: "link" | "provider";
  /** Leave the links as given: a brought key's chain is the person's own order. */
  asGiven?: boolean;
  fatal?: (error: unknown) => boolean;
  /** For `background`: where the machine's shared usage log is. Default the process's. */
  env?: Env;
  now?: () => number;
}

export interface TurnHooks {
  /** Why this link did not serve. `complete()` reports it as `onLinkFailure`; an error merely thrown is recorded too. */
  failed: (link: Link, error: Error) => void;
  /** The first word has come. Speed is remembered from here, so a long answer does not read as a slow model. */
  alive: () => void;
}

export interface TurnResult<T> {
  value: T;
  /** Which link answered: every answer says which model wrote it. */
  link: Link;
  ms: number;
  /** The links that were asked before it and how each failed. */
  skipped: { link: Link; kind: TurnFailureKind }[];
}

/**
 * Answer one turn: plan the links, walk them with a clock, remember what each
 * did. Throws `TurnUnanswered` saying why, so a screen can tell a full
 * allowance from an outage.
 */
export async function runTurn<T>(options: RunTurnOptions<T>): Promise<TurnResult<T>> {
  const now = options.now ?? Date.now;
  const memory = options.memory ?? sharedTurnMemory();
  const pin = options.pin;
  const pick = pin
    ? (options.chain.find((l) => linkId(l) === pin) ?? options.chain.find((l) => l.model === pin))
    : undefined;
  if (options.within && !pick) throw new TurnUnanswered("gone", [], null);
  const allowed =
    pick && options.within === "link"
      ? [pick]
      : pick && options.within === "provider"
        ? options.chain.filter((l) => l.provider.id === pick.provider.id)
        : options.chain;
  const background = options.priority === "background";
  const links = options.asGiven
    ? [...allowed]
    : planTurn(allowed, memory, {
        now: now(),
        pin: options.pin,
        standing: options.standing,
        lastResort: options.lastResort,
        quickFirst: options.quickFirst,
        keepOrder: options.keepOrder,
        priority: options.priority,
        busyElsewhere: background ? fleetBusy(options.env, now()) : undefined,
      });
  const soonest = () => {
    const back = memory.cooldown.cooling().map((c) => c.until);
    return back.length > 0 ? Math.min(...back) : null;
  };
  if (links.length === 0) {
    throw new TurnUnanswered(background ? "deferred" : "crowded", [], soonest());
  }
  const skipped: { link: Link; kind: TurnFailureKind }[] = [];
  const failed = (link: Link, error: Error) => {
    skipped.push({ link, kind: memory.failed(link, error) });
  };
  const ask = async (link: Link, timeoutMs: number, alive: () => void, signal: AbortSignal) => {
    const reported = skipped.length;
    try {
      return await options.attempt(
        link,
        { timeoutMs, maxTokens: memory.cap(link, options.maxTokens), signal },
        { failed, alive },
      );
    } catch (error) {
      // A person who pressed Stop, or a tool that already ran: nothing to hold against the link.
      // Nor a link that lost a hedge race (`signal`): it was stopped, not slow.
      // Otherwise an error the attempt only threw is recorded here, so the memory learns either way.
      const told = skipped.slice(reported).some((x) => x.link === link);
      if (!options.fatal?.(error) && !told && !signal.aborted) failed(link, error as Error);
      throw error;
    }
  };
  try {
    const done = await walkWithBudget({
      links,
      budgetMs: options.budgetMs ?? TURN_MS,
      linkMs: options.linkMs,
      lastMs: options.lastMs,
      hedgeMs: options.hedgeMs,
      memory,
      now,
      fatal: options.fatal,
      attempt: ask,
    });
    return { ...done, skipped };
  } catch (error) {
    if (!(error instanceof ChainExhaustedError) || error instanceof TurnUnanswered) throw error;
    const crowded = skipped.some((s) => s.kind === "busy");
    throw new TurnUnanswered(crowded ? "crowded" : "failed", error.failures, soonest());
  }
}

/** How far back another app's refusal still counts. */
export const FLEET_BUSY_MS = 2 * 60_000;
let fleetCache: { at: number; dir: string; busy: ReadonlySet<string> } | null = null;

/**
 * Links some app on this machine saw refuse (a 429) within `FLEET_BUSY_MS`,
 * with no answer since: read from the usage log every app writes
 * (`./usage-log`). One shared key means one shared limit, so a refusal seen
 * by a neighbour is as true here. Read at most every 15 s; with no log (a
 * laptop, a browser) the set is empty.
 */
export function fleetBusy(env?: Env, now = Date.now()): ReadonlySet<string> {
  const dir = usageDir(env);
  if (!dir) return new Set();
  if (fleetCache && fleetCache.dir === dir && now - fleetCache.at < 15_000) return fleetCache.busy;
  const last = new Map<string, boolean>();
  try {
    const day = new Date(now).toISOString().slice(0, 10);
    for (const e of readUsageDay(dir, day) ?? []) {
      if (e.byok || e.t < now - FLEET_BUSY_MS || e.outcome === "refused") continue;
      last.set(`${e.provider}/${e.model}`, e.outcome === "failed" && e.status === 429);
    }
  } catch {
    // A log that cannot be read is no reason to hold anybody back.
  }
  const busy = new Set([...last].filter(([, refused]) => refused).map(([id]) => id));
  fleetCache = { at: now, dir, busy };
  return busy;
}
