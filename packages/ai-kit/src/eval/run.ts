/**
 * The eval runner: every task through each arm of each pair, written for blind
 * scoring. See README "Offline eval runner".
 */
import { randomInt } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Env, Link } from "../chain.js";
import type { ChatMessage } from "../complete.js";
import { anthropicCall, AnthropicCallError, DEFAULT_EVAL_MAX_TOKENS } from "./anthropic.js";
import { BudgetExceededError, EVAL_CAP_USD, EvalBudget, pessimisticCost, readJson, withFileLock, writeJsonAtomic } from "./budget.js";
import { evalFreeLinks, freeArmEnv, freeCall } from "./free.js";
import { errorText } from "./redact.js";
import { EvalUsageError, taskMessages, type EvalTask } from "./tasks.js";

/** The arms a run can compare. */
export const EVAL_MODELS = {
  free: null,
  "claude-sonnet": "claude-sonnet-5-5",
  "claude-opus": "claude-opus-5-5",
} as const;
export type EvalModel = keyof typeof EVAL_MODELS;

export const isEvalModel = (s: string): s is EvalModel => Object.hasOwn(EVAL_MODELS, s);

/** What `ctx.complete` takes: the kit's complete options that matter offline. */
export interface EvalCompleteOptions {
  messages: ChatMessage[];
  maxTokens?: number;
  /** Sent on the free arm only: the Claude models reject sampling parameters. */
  temperature?: number;
}

export interface EvalCompleteResult {
  text: string;
  usage: { inputTokens: number | null; outputTokens: number | null };
  /** The arm's name (`free`, `claude-sonnet`, `claude-opus`). */
  model: EvalModel;
}

export interface EvalContext {
  /** Every model call of the chain goes through this; the runner swaps the model behind it and meters it. */
  complete(options: EvalCompleteOptions): Promise<EvalCompleteResult>;
  model: EvalModel;
  app: string;
  taskId: string;
  signal: AbortSignal;
}

export type EvalTargetResult = string | { output: string; notes?: unknown };
export type EvalTarget = (input: unknown, ctx: EvalContext) => Promise<EvalTargetResult>;

/** Identity, for types: `export const evalChain = defineEvalTarget(async (input, ctx) => …)`. */
export function defineEvalTarget(target: EvalTarget): EvalTarget {
  return target;
}

export interface RunEvalOptions {
  app: string;
  tasks: EvalTask[];
  /** Pairs to compare; a one-element pair (`["claude-opus"]`) is a one-arm run. */
  pairs: Array<[EvalModel] | [EvalModel, EvalModel]>;
  out: string;
  target?: EvalTarget;
  /** Default max_tokens when a task and the chain give none. */
  maxTokens?: number;
  only?: string[];
  /** Environment for the free arm's provider keys. Never written anywhere. */
  env?: Env;
  freePrefix?: string;
  /** Free links to use instead of the kit's chain (tests). Grok and paid links are still removed. */
  freeLinks?: Link[];
  /** Needed when a pair has a Claude arm (and not `dryRun`). */
  anthropicKey?: string;
  capUsd?: number;
  dryRun?: boolean;
  force?: boolean;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  /** Progress lines (stdout in the CLI). Never given a key. */
  log?: (line: string) => void;
  /** Defaults to crypto.randomInt. */
  coin?: () => 0 | 1;
}

export interface RunEvalResult {
  exitCode: 0 | 3 | 4;
  failed: string[];
  skipped: number;
  ran: number;
  spentUsd: number;
  refused?: string;
  /** Dry run only: the worst case for one call per task per Claude arm. */
  worstCaseUsd?: number;
}

const SHORT: Record<EvalModel, string> = { free: "free", "claude-sonnet": "sonnet", "claude-opus": "opus" };

export function pairName(pair: readonly EvalModel[]): string {
  return pair.length === 1 ? `only-${SHORT[pair[0] as EvalModel]}` : pair.map((m) => SHORT[m]).join("-vs-");
}

interface ArmOutcome {
  output: string;
  notes?: unknown;
  calls: Array<{ messages: ChatMessage[]; maxTokens: number | null }>;
  linkIds: string[];
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number;
  latencyMs: number;
  retries: number;
  errors: string[];
  /** Kinds only, for the task folder: nothing that names a model. */
  publicErrors: Array<{ kind: string; status?: number }>;
}

type Slot = "A" | "B";
type KeyFile = Record<string, Partial<Record<Slot, EvalModel>>>;

function stamp(d = new Date()): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function messageChars(messages: ChatMessage[]): number {
  return messages.reduce((s, m) => s + (typeof m.content === "string" ? m.content.length : JSON.stringify(m.content ?? "").length), 0);
}

/** Run the eval. Throws `EvalUsageError` on bad options; a budget refusal returns exit code 3. */
export async function runEval(options: RunEvalOptions): Promise<RunEvalResult> {
  const log = options.log ?? (() => {});
  const { app, out } = options;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(app)) throw new EvalUsageError(`app ${JSON.stringify(app)} must match [A-Za-z0-9._-]+`);
  if (options.pairs.length === 0) throw new EvalUsageError("give at least one --pair or --model");
  for (const p of options.pairs) {
    for (const m of p) if (!isEvalModel(m)) throw new EvalUsageError(`unknown model ${m} (free, claude-sonnet, claude-opus)`);
    if (p.length === 2 && p[0] === p[1]) throw new EvalUsageError(`a pair needs two different models: ${p.join(":")}`);
  }
  const names = options.pairs.map(pairName);
  if (new Set(names).size !== names.length) throw new EvalUsageError("the same pair is given twice");
  const only = options.only?.length ? new Set(options.only) : null;
  const tasks = only ? options.tasks.filter((t) => only.has(t.id)) : options.tasks;
  if (only) {
    const missing = [...only].filter((id) => !options.tasks.some((t) => t.id === id));
    if (missing.length) throw new EvalUsageError(`--only names unknown task ids: ${missing.join(", ")}`);
  }
  for (const t of tasks) {
    if (names.includes(t.id) || t.id.startsWith("_")) throw new EvalUsageError(`task id ${t.id} collides with a folder the runner uses`);
    if (!options.target) taskMessages(t);
  }
  const defaultMax = options.maxTokens ?? DEFAULT_EVAL_MAX_TOKENS;
  const needsKey = options.pairs.some((p) => p.some((m) => m !== "free"));
  const budget = new EvalBudget(out, app, options.capUsd ?? EVAL_CAP_USD);

  if (options.dryRun) {
    let worst = 0;
    for (const p of options.pairs) {
      for (const m of p) {
        const id = EVAL_MODELS[m];
        if (!id) continue;
        for (const t of tasks) {
          const chars = options.target ? messageChars([{ role: "user", content: JSON.stringify(t.input ?? t.prompt ?? "") }]) : messageChars(taskMessages(t));
          worst += pessimisticCost(id, chars, t.maxTokens ?? defaultMax);
        }
      }
    }
    const spent = budget.read();
    log(`dry run: ${app}, ${tasks.length} task(s), pairs ${names.join(", ")}, out ${out}`);
    log(`worst case for one call per task per Claude arm: $${worst.toFixed(4)}${options.target ? " (a chain making N calls per task costs up to N times this)" : ""}`);
    log(`spent so far $${spent.spentUsd.toFixed(4)} of the $${budget.capUsd} cap; nothing was called`);
    return { exitCode: 0, failed: [], skipped: 0, ran: 0, spentUsd: spent.spentUsd, worstCaseUsd: worst };
  }

  if (needsKey && !options.anthropicKey) throw new EvalUsageError("a Claude arm needs the AI_EVAL_ANTHROPIC_KEY key");
  const freeEnv = freeArmEnv(options.env ?? {}, out);
  const freeLinks = evalFreeLinks(freeEnv, options.freePrefix, options.freeLinks);
  const keyPath = join(out, "KEY.json");
  const coin = options.coin ?? (() => randomInt(2) as 0 | 1);
  const runsDir = join(out, "_private", "runs");
  mkdirSync(runsDir, { recursive: true });
  const runStamp = stamp();

  const result: RunEvalResult = { exitCode: 0, failed: [], skipped: 0, ran: 0, spentUsd: 0 };

  const runArm = async (task: EvalTask, model: EvalModel): Promise<ArmOutcome> => {
    const arm: ArmOutcome = { output: "", calls: [], linkIds: [], inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 0, retries: 0, errors: [], publicErrors: [] };
    const controller = new AbortController();
    const add = (k: "inputTokens" | "outputTokens", v: number | null) => {
      arm[k] = v === null || arm[k] === null ? null : (arm[k] as number) + v;
    };
    const ctx: EvalContext = {
      model,
      app,
      taskId: task.id,
      signal: controller.signal,
      complete: async (o) => {
        const maxTokens = o.maxTokens ?? task.maxTokens ?? defaultMax;
        arm.calls.push({ messages: structuredClone(o.messages), maxTokens });
        const id = EVAL_MODELS[model];
        if (id === null) {
          const r = await freeCall({ messages: o.messages, maxTokens, temperature: o.temperature, links: freeLinks, env: freeEnv, app, signal: controller.signal, ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}) });
          arm.linkIds.push(r.linkId);
          add("inputTokens", r.inputTokens);
          add("outputTokens", r.outputTokens);
          return { text: r.text, usage: { inputTokens: r.inputTokens, outputTokens: r.outputTokens }, model };
        }
        const r = await anthropicCall({
          key: options.anthropicKey as string,
          model: id,
          messages: o.messages,
          maxTokens,
          budget,
          taskId: task.id,
          signal: controller.signal,
          ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
          ...(options.sleep ? { sleep: options.sleep } : {}),
          ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
          onSpend: (cost, total, cap) => log(`  ${task.id} ${model}: $${cost.toFixed(4)} (run total $${total.toFixed(4)} of $${cap})`),
        });
        arm.linkIds.push(`anthropic/${id}`);
        arm.costUsd += r.costUsd;
        arm.retries += r.retries;
        add("inputTokens", r.inputTokens);
        add("outputTokens", r.outputTokens);
        if (r.error) {
          arm.errors.push(r.error);
          arm.publicErrors.push({ kind: r.stopReason === "max_tokens" ? "max_tokens" : "empty" });
        }
        return { text: r.text, usage: { inputTokens: r.inputTokens, outputTokens: r.outputTokens }, model };
      },
    };
    const started = Date.now();
    try {
      if (options.target) {
        const r = await options.target(task.input, ctx);
        if (typeof r === "string") arm.output = r;
        else if (r && typeof r.output === "string") {
          arm.output = r.output;
          if (r.notes !== undefined) arm.notes = r.notes;
        } else throw new Error("the target must return a string or { output: string }");
      } else {
        arm.output = (await ctx.complete({ messages: taskMessages(task) })).text;
      }
    } catch (e) {
      if (e instanceof BudgetExceededError) throw e;
      arm.errors.push(errorText(e));
      arm.publicErrors.push(
        e instanceof AnthropicCallError
          ? { kind: e.uncertain ? "no_reply" : "http_error", ...(e.status ? { status: e.status } : {}) }
          : { kind: "failed" },
      );
    } finally {
      controller.abort();
      arm.latencyMs = Date.now() - started;
    }
    return arm;
  };

  try {
    for (const [pairIndex, pair] of options.pairs.entries()) {
      const name = pairName(pair);
      const logFile = join(runsDir, `${runStamp}-${name}.jsonl`);
      log(`pair ${name}: ${tasks.length} task(s)`);
      for (const task of tasks) {
        const rel = pairIndex === 0 ? task.id : `${name}/${task.id}`;
        const dir = join(out, rel);
        mkdirSync(dir, { recursive: true });
        // A/B: random per task, reused when the task is run again.
        const slots = await withFileLock(keyPath, () => {
          const key = readJson<KeyFile>(keyPath) ?? {};
          const have = key[rel];
          const same = have && [have.A, have.B].filter(Boolean).sort().join() === [...pair].sort().join();
          if (same) return have as Partial<Record<Slot, EvalModel>>;
          const flip = pair.length === 2 ? coin() : 0;
          const next: Partial<Record<Slot, EvalModel>> =
            pair.length === 1 ? { A: pair[0] } : { A: pair[flip] as EvalModel, B: pair[1 - flip] as EvalModel };
          key[rel] = next;
          writeJsonAtomic(keyPath, key);
          return next;
        });

        const taskPath = join(dir, "task.json");
        const prior = readJson<{ sent?: Partial<Record<Slot, unknown>> }>(taskPath);
        const sent: Partial<Record<Slot, unknown>> = { ...(prior?.sent ?? {}) };
        const errors: Partial<Record<Slot, unknown>> = {};
        for (const slot of ["A", "B"] as const) {
          const model = slots[slot];
          if (!model) continue;
          const metaPath = join(dir, `${slot}.meta.json`);
          const done = readJson<{ done?: boolean }>(metaPath)?.done === true && existsSync(join(dir, `${slot}.md`));
          if (done && !options.force) {
            result.skipped++;
            log(`  ${rel} ${slot}: already done, skipped (--force runs it again)`);
            continue;
          }
          const startedAt = new Date().toISOString();
          const arm = await runArm(task, model);
          result.ran++;
          const ok = arm.errors.length === 0;
          sent[slot] = arm.calls;
          writeFileSync(join(dir, `${slot}.md`), arm.output);
          writeJsonAtomic(metaPath, {
            latencyMs: arm.latencyMs,
            costUsd: Math.round(arm.costUsd * 1e8) / 1e8,
            inputTokens: arm.inputTokens,
            outputTokens: arm.outputTokens,
            calls: arm.calls.length,
            retries: arm.retries,
            errors: arm.publicErrors,
            done: ok,
          });
          if (!ok) {
            errors[slot] = arm.publicErrors;
            if (!result.failed.includes(rel)) result.failed.push(rel);
          }
          appendFileSync(
            logFile,
            `${JSON.stringify({ taskId: task.id, folder: rel, slot, app, model, links: arm.linkIds, output: arm.output, notes: arm.notes, inputTokens: arm.inputTokens, outputTokens: arm.outputTokens, costUsd: arm.costUsd, latencyMs: arm.latencyMs, retries: arm.retries, errors: arm.errors, startedAt })}\n`,
            { mode: 0o600 },
          );
          log(`  ${rel} ${slot}: ${ok ? "ok" : `failed (${arm.errors.join("; ")})`}`);
        }
        writeJsonAtomic(taskPath, { id: task.id, input: task.input ?? null, lang: task.lang ?? null, meta: task.meta ?? null, sent });
        const errPath = join(dir, "errors.json");
        if (Object.keys(errors).length) writeJsonAtomic(errPath, errors);
        else rmSync(errPath, { force: true });
      }
    }
  } catch (e) {
    if (!(e instanceof BudgetExceededError)) throw e;
    result.refused = e.message;
    result.exitCode = 3;
    log(e.message);
  }
  const final = budget.read();
  result.spentUsd = final.spentUsd;
  log(`total spent for ${app}: $${final.spentUsd.toFixed(4)} of $${budget.capUsd}${final.uncertainUsd ? ` ($${final.uncertainUsd.toFixed(4)} uncertain)` : ""}`);
  if (result.exitCode === 0 && result.failed.length) result.exitCode = 4;
  return result;
}
