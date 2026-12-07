/**
 * The eval runner's hard spend cap, per app key, kept in `<out>/spend.json`.
 *
 * spend.json is the only budget truth. Before every Anthropic request (each
 * retry too) the runner takes `<out>/spend.json.lock`, re-reads the file and
 * reserves a PESSIMISTIC cost (input estimated high from characters, plus the
 * request's whole max_tokens at the output price). A reservation that would
 * take spent + open reservations past the cap is refused: no request is sent.
 * After the reply the reservation is replaced by the cost from usage; an HTTP
 * error releases it; an unknown outcome (timeout, dropped connection) keeps the
 * pessimistic figure as spent and flags it uncertain. Two runners sharing one
 * `--out` therefore cannot overspend.
 *
 * This is separate from ./spend (AI_PAID_DISABLED, the fleet's daily caps):
 * those guard live app traffic; this runner is offline and does not use them.
 */
import { randomUUID } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { priceOf } from "../prices.js";

/** The hard cap per app key, USD. `--cap-usd` may only lower it. */
export const EVAL_CAP_USD = 22;
/** A lock older than this whose holder is gone is taken over. */
export const LOCK_STALE_MS = 60_000;

export class BudgetExceededError extends Error {
  override name = "BudgetExceededError";
  constructor(
    message: string,
    readonly neededUsd: number,
    readonly leftUsd: number,
  ) {
    super(message);
  }
}

export interface SpendEntry {
  at: string;
  taskId?: string;
  model: string;
  status: "settled" | "released" | "uncertain";
  costUsd: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface Reservation {
  id: string;
  usd: number;
  pid: number;
  at: string;
}

export interface SpendFile {
  app: string;
  capUsd: number;
  /** Settled costs plus uncertain (kept pessimistic) ones. */
  spentUsd: number;
  /** The part of `spentUsd` whose outcome is unknown. */
  uncertainUsd: number;
  calls: number;
  updatedAt: string;
  reservations: Reservation[];
  entries: SpendEntry[];
  refusals: Array<{ at: string; neededUsd: number; leftUsd: number; model: string }>;
}

const round = (n: number) => Math.round(n * 1e8) / 1e8;

/** Input tokens estimated HIGH from characters (2.5 characters a token). */
export function estimateInputTokens(chars: number): number {
  return Math.ceil(Math.max(0, chars) / 2.5);
}

/** Worst case for one request: input estimated high plus all of `maxTokens` at the output price. */
export function pessimisticCost(model: string, chars: number, maxTokens: number): number {
  const p = priceOf("anthropic", model);
  if (!p) throw new Error(`no price for ${model}: refusing to call a model whose cost is unknown`);
  return (estimateInputTokens(chars) * p.input + Math.max(0, maxTokens) * p.output) / 1_000_000;
}

function alive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Run `fn` holding `<path>.lock` (created with O_EXCL). A lock older than 60 s
 * whose pid is dead is removed; otherwise waits up to `waitMs`, then throws.
 */
export async function withFileLock<T>(path: string, fn: () => T, waitMs = 15_000): Promise<T> {
  const lock = `${path}.lock`;
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      const fd = openSync(lock, "wx", 0o600);
      writeFileSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
      closeSync(fd);
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      try {
        const held = JSON.parse(readFileSync(lock, "utf8")) as { pid?: number };
        const age = Date.now() - statSync(lock).mtimeMs;
        if (age > LOCK_STALE_MS && !alive(Number(held.pid))) unlinkSync(lock);
      } catch {
        // Half-written or just removed: try again.
      }
      if (Date.now() > deadline) throw new Error(`timed out waiting for ${lock}`);
      await sleep(10 + Math.floor(Math.random() * 20));
    }
  }
  try {
    return fn();
  } finally {
    try {
      unlinkSync(lock);
    } catch {
      // Already gone.
    }
  }
}

/** Write JSON atomically: a temp file in the same directory, then rename. */
export function writeJsonAtomic(path: string, value: unknown): void {
  const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, path);
}

export function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new Error(`cannot parse ${path}: refusing to guess what was spent`);
  }
}

export class EvalBudget {
  readonly path: string;
  readonly capUsd: number;

  constructor(
    readonly outDir: string,
    readonly app: string,
    capUsd: number = EVAL_CAP_USD,
  ) {
    if (!(capUsd > 0) || capUsd > EVAL_CAP_USD) {
      throw new Error(`cap must be above 0 and at most ${EVAL_CAP_USD} USD`);
    }
    this.capUsd = capUsd;
    mkdirSync(outDir, { recursive: true });
    this.path = join(outDir, "spend.json");
  }

  /** The current file (or an empty one). A reservation whose process is gone counts as uncertain spend. */
  read(): SpendFile {
    const f = readJson<SpendFile>(this.path) ?? {
      app: this.app,
      capUsd: this.capUsd,
      spentUsd: 0,
      uncertainUsd: 0,
      calls: 0,
      updatedAt: new Date().toISOString(),
      reservations: [],
      entries: [],
      refusals: [],
    };
    f.reservations ??= [];
    f.entries ??= [];
    f.refusals ??= [];
    for (const r of [...f.reservations]) {
      if (r.pid !== process.pid && !alive(r.pid)) {
        f.reservations = f.reservations.filter((x) => x !== r);
        f.spentUsd = round(f.spentUsd + r.usd);
        f.uncertainUsd = round(f.uncertainUsd + r.usd);
        f.entries.push({ at: r.at, model: "unknown", status: "uncertain", costUsd: r.usd });
      }
    }
    return f;
  }

  private save(f: SpendFile): void {
    f.capUsd = Math.min(f.capUsd ?? this.capUsd, this.capUsd);
    f.updatedAt = new Date().toISOString();
    writeJsonAtomic(this.path, f);
  }

  /** Spent so far (settled + uncertain), without the lock: for display. */
  spent(): number {
    return this.read().spentUsd;
  }

  /** Reserve `usd` or throw `BudgetExceededError` (and record the refusal). */
  async reserve(usd: number, model: string): Promise<string> {
    return withFileLock(this.path, () => {
      const f = this.read();
      const cap = Math.min(f.capUsd ?? this.capUsd, this.capUsd);
      const held = f.reservations.reduce((s, r) => s + r.usd, 0);
      const left = round(cap - f.spentUsd - held);
      if (usd > left) {
        f.refusals.push({ at: new Date().toISOString(), neededUsd: round(usd), leftUsd: left, model });
        this.save(f);
        throw new BudgetExceededError(
          `budget refused: this call could cost up to $${usd.toFixed(4)}, $${Math.max(0, left).toFixed(4)} of the $${cap} cap is left for ${this.app}`,
          usd,
          left,
        );
      }
      const id = randomUUID();
      f.reservations.push({ id, usd: round(usd), pid: process.pid, at: new Date().toISOString() });
      this.save(f);
      return id;
    });
  }

  private async finish(id: string, entry: Omit<SpendEntry, "at">, uncertain: boolean): Promise<SpendFile> {
    return withFileLock(this.path, () => {
      const f = this.read();
      const r = f.reservations.find((x) => x.id === id);
      f.reservations = f.reservations.filter((x) => x.id !== id);
      const cost = uncertain ? (r?.usd ?? entry.costUsd) : entry.costUsd;
      if (entry.status !== "released") {
        f.spentUsd = round(f.spentUsd + cost);
        f.calls += 1;
      }
      if (uncertain) f.uncertainUsd = round(f.uncertainUsd + cost);
      f.entries.push({ at: new Date().toISOString(), ...entry, costUsd: round(cost) });
      this.save(f);
      return f;
    });
  }

  /** Replace the reservation with the real cost. */
  settle(id: string, entry: Omit<SpendEntry, "at" | "status">): Promise<SpendFile> {
    return this.finish(id, { ...entry, status: "settled" }, false);
  }

  /** The request got an HTTP error: nothing was billed, the reservation goes. */
  release(id: string, entry: { taskId?: string; model: string }): Promise<SpendFile> {
    return this.finish(id, { ...entry, status: "released", costUsd: 0 }, false);
  }

  /** The outcome is unknown: keep the pessimistic figure as spent, flagged uncertain. */
  uncertain(id: string, entry: { taskId?: string; model: string }): Promise<SpendFile> {
    return this.finish(id, { ...entry, status: "uncertain", costUsd: 0 }, true);
  }
}
