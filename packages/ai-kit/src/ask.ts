/**
 * One answer, through one door.
 *
 * ── WHY ──────────────────────────────────────────────────────────────────────
 *
 * `complete()` asks the models and reads one reply. It is never told who is
 * asking, what for, or whether a person is waiting, so it cannot act on any of
 * the three. Every product therefore put its own layer around it (a cooldown
 * here, a bench there), a fix reached one product, and no product could step
 * back for another although all of them draw on the same free key. Read on the
 * products' main branches on 2026-12-28: `complete()` was called in six
 * products, one of them gave its largest calls no purpose at all, and two files
 * anywhere said that nobody was waiting.
 *
 * `runTurn` (`./turn`) already owns that layer for a chat turn, where the
 * caller writes the request because it streams and may run tools. An answer
 * read whole needs none of that, so nobody took the trouble. `ask` is the same
 * owner with nothing to write:
 *
 *     const answer = await ask({
 *       app: "BIASLENS",          // who is asking
 *       feature: "reading",       // what for
 *       priority: "waiting",      // is a person waiting, or nobody ("background")
 *       chain, messages, maxTokens: 3_600, timeoutMs: 40_000,
 *     });
 *
 * The three are required, and that is the point: a call that does not say
 * them does not compile.
 *
 * ── WHAT IT DOES WITH THEM ───────────────────────────────────────────────────
 *
 *  - WHO and WHAT FOR go to the usage log beside every link asked, so "what
 *    was the day used up for" has an answer in every product.
 *  - WAITING decides who steps back. A `background` call asks no link that is
 *    refusing, in this app or in another on the same machine, and ends at once
 *    as `deferred`: the next free answer belongs to somebody who is waiting.
 *    The log says which calls nobody waited for.
 *  - The MEMORY is the process's one (`sharedTurnMemory`), shared with every
 *    chat turn: a link that just refused is left out by the next call,
 *    whichever part of the product makes it.
 *
 * ── WHAT A FAILED LINK IS REMEMBERED FOR ─────────────────────────────────────
 *
 * Its LIMITS, always: they are true whoever asks next and whatever they ask.
 * Its FAULTS (an empty answer, one that did not come in `timeoutMs`, an error)
 * only when the caller says `remember: "faults"`. A fault may be about the
 * call. A check that asks for 40 tokens gets an empty answer from a model that
 * thinks first, and a short `timeoutMs` runs out on an answer that was on its
 * way. Kept in the one memory, such a fault benches the link for ten minutes
 * and more, for the product's chat as well, and where one model is the only
 * one good enough for a task (Heidi: the only one that may correct Zurich
 * German) the chat then answers without it. So the default is what a bare
 * `complete()` with a cooldown did, and a product moved here changes nothing
 * for its visitors. `faults` is for a product whose calls are alike, where
 * what one call met fits the next: there it spares everybody the wait on a
 * link that hangs.
 *
 * ── WHAT STAYS AS `complete()` HAS IT ────────────────────────────────────────
 *
 * The order of the links is the product's own (`keepOrder`): a chain arranged
 * by how well each model does the job must not have its fastest link moved to
 * the front. Every link is asked for the whole `maxTokens` and given the same
 * `timeoutMs`: an answer cut short to fit a link is no answer when it is JSON.
 * The walk itself is `complete()`'s, so the spend rules, the vendor whose day
 * is spent, a prompt too large for any model and a caller who left are all
 * judged where they always were.
 *
 * What differs from a bare `complete()` with a cooldown, on purpose: when
 * every link is refusing, the ones whose refusal costs a request of the day
 * are not asked again just in case, and the others are asked soonest first.
 * And a reader's own key is asked whatever the deployment's link of the same
 * name just did: one says nothing about the other.
 */
import { ChainExhaustedError } from "./attempt.js";
import type { Link } from "./chain.js";
import { complete, sightedOptions, type CompleteOptions, type CompleteResult } from "./complete.js";
import {
  TurnUnanswered,
  fleetBusy,
  planTurn,
  sharedTurnMemory,
  type TurnFailureKind,
  type TurnMemory,
  type TurnPriority,
} from "./turn.js";
import { walkLinks } from "./walk.js";

export interface AskOptions extends Omit<
  CompleteOptions,
  "app" | "feature" | "chain" | "background"
> {
  /** Who is asking: the app this call is counted and logged under ("BIASLENS"). */
  app: string;
  /** What for, in the app's own words ("reading", "first-mail"). Never a prompt or a person. */
  feature: string;
  /**
   * Is a person waiting for this answer? `background` is a scheduled or
   * queued job nobody is watching: it asks no link that is refusing, here or
   * in another app on this machine, and ends as `deferred` instead.
   */
  priority: TurnPriority;
  /** The links that may answer, in the product's own order. Default: every free provider with a key. */
  chain?: readonly Link[];
  /** Default: this process's (`sharedTurnMemory`). Hand one in where no process keeps it. */
  memory?: TurnMemory;
  /**
   * What a link that failed this call is remembered for by the next one.
   *
   * `"limits"` (the default): only what is true whatever is asked next. The
   * wait a rate limit named, the day's free requests being spent, an output
   * limit a refusal named, a model that is gone.
   *
   * `"faults"`: also an empty answer, an answer that did not come within
   * `timeoutMs`, and an error; the link then sits out for a while, and an
   * answer forgives it. Right where a product's calls are alike. Wrong where a
   * short check with a small `maxTokens` shares the memory with a chat: it
   * would keep the chat from its best model for something that was about the
   * check.
   */
  remember?: "limits" | "faults";
  now?: () => number;
}

export interface AskResult extends CompleteResult {
  /** The links that were asked before the one that answered, and how each failed. */
  skipped: { link: Link; kind: TurnFailureKind }[];
}

/**
 * Ask the models one question and read the whole answer.
 *
 * Throws `TurnUnanswered` (a `ChainExhaustedError`, so a caller that caught
 * that still does) saying why: `crowded` when the free allowance is taken for
 * now, with `retryAt` when a refusal named it; `deferred` when a background
 * call stepped back and asked nobody; `failed` for anything else, a server
 * without a key included. What `complete()` throws for other reasons (the
 * spend rules, a picture no link can read) passes through unchanged.
 */
export async function ask(options: AskOptions): Promise<AskResult> {
  const {
    priority,
    memory: given,
    now: clock,
    chain: arranged,
    remember = "limits",
    providers,
    model,
    ...call
  } = options;
  const now = clock ?? Date.now;
  const memory = given ?? sharedTurnMemory();
  const background = priority === "background";

  // Which links: the package's one resolution, then the ones that can read a
  // picture when the question carries one. Both before the plan, so a link is
  // never planned around that would not have been asked anyway.
  const all = walkLinks({
    chain: arranged ? [...arranged] : undefined,
    providers,
    model,
    env: call.env,
  });
  if (all.length === 0) throw new TurnUnanswered("failed", [], null);
  const able = sightedOptions({ messages: call.messages, chain: all }).chain;

  // A reader's own key is theirs to ask: it draws on nobody's allowance, so it
  // is never planned around and keeps its place. The plan is for the links the
  // deployment pays for with its own allowance.
  const shared = able.filter((l) => !l.provider.byok);
  const plan = planTurn(shared, memory, {
    now: now(),
    keepOrder: true,
    priority,
    busyElsewhere: background ? fleetBusy(call.env, now()) : undefined,
  });
  const planned = new Set(plan);
  const links =
    shared.length === able.length ? plan : able.filter((l) => l.provider.byok || planned.has(l));
  const soonest = () => {
    const back = memory.cooldown.cooling().map((c) => c.until);
    return back.length > 0 ? Math.min(...back) : null;
  };
  if (links.length === 0) {
    throw new TurnUnanswered(background ? "deferred" : "crowded", [], soonest());
  }

  const skipped: AskResult["skipped"] = [];
  try {
    const answer = await complete({
      ...call,
      chain: links,
      background,
      onLinkFailure: (link, error) => {
        // The caller left, or its own clock ran out: nothing to hold against the link.
        if (!call.signal?.aborted) {
          const kind =
            remember === "faults" ? memory.failed(link, error) : memory.limited(link, error);
          skipped.push({ link, kind });
        }
        call.onLinkFailure?.(link, error);
      },
    });
    // Whoever keeps faults also forgives them: the link just served. A call that keeps limits only
    // leaves the bench to those who set it (a chat turn). And a reader's own key that served says
    // nothing about the deployment's link, as in `failed`.
    if (remember === "faults" && !answer.link.provider.byok) memory.served(answer.link, null);
    return { ...answer, skipped };
  } catch (error) {
    if (!(error instanceof ChainExhaustedError) || error instanceof TurnUnanswered) throw error;
    const crowded = skipped.some((s) => s.kind === "busy");
    throw new TurnUnanswered(crowded ? "crowded" : "failed", error.failures, soonest());
  }
}
