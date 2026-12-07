/**
 * One call to the Anthropic Messages API for the eval runner.
 *
 * Native API (`POST https://api.anthropic.com/v1/messages`) through an
 * injectable fetch; every attempt (retries too) is reserved against the
 * runner's budget first. No temperature/top_p/top_k is sent: these models
 * reject them. They think adaptively, and thinking tokens are billed as output
 * and count against max_tokens, so max_tokens defaults high.
 */
import type { ChatMessage } from "../complete.js";
import { costOf } from "../prices.js";
import { BudgetExceededError, pessimisticCost, type EvalBudget } from "./budget.js";
import { errorText, redact } from "./redact.js";

export const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2026-10-21";
export const DEFAULT_EVAL_MAX_TOKENS = 4096;
export const MAX_RETRIES = 2;

export class AnthropicCallError extends Error {
  override name = "AnthropicCallError";
  constructor(
    message: string,
    readonly status: number | null,
    readonly errorType: string | null,
    readonly uncertain = false,
  ) {
    super(redact(message));
  }
}

export interface AnthropicCallOptions {
  key: string;
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  budget: EvalBudget;
  taskId?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  /** Per attempt. Default 300 s: a thinking model answers slowly. */
  timeoutMs?: number;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Called after each billed reply with its cost and the run's total. */
  onSpend?: (costUsd: number, spentUsd: number, capUsd: number) => void;
}

export interface AnthropicCallResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  retries: number;
  stopReason: string | null;
  /** Set when the answer is not a finished one (stop_reason max_tokens). */
  error?: string;
}

type Block = { type: "text"; text: string };

function textOf(content: ChatMessage["content"]): string {
  if (content === null) return "";
  if (typeof content === "string") return content;
  return content
    .map((p) => {
      if (p.type === "text") return p.text;
      throw new AnthropicCallError("the eval runner sends text only; this message carries an image", null, null);
    })
    .join("");
}

/** OpenAI-shaped messages to the Messages API body: system lines lifted to `system`. */
export function toAnthropicBody(
  model: string,
  messages: ChatMessage[],
  maxTokens: number,
): { model: string; max_tokens: number; system?: string; messages: Array<{ role: "user" | "assistant"; content: Block[] }> } {
  const system: string[] = [];
  const out: Array<{ role: "user" | "assistant"; content: Block[] }> = [];
  for (const m of messages) {
    if (m.role === "system") {
      system.push(textOf(m.content));
      continue;
    }
    if (m.role !== "user" && m.role !== "assistant") {
      throw new AnthropicCallError(`the eval runner does not send ${m.role} messages`, null, null);
    }
    const text = textOf(m.content);
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content.push({ type: "text", text });
    else out.push({ role: m.role, content: [{ type: "text", text }] });
  }
  return {
    model,
    max_tokens: maxTokens,
    ...(system.length ? { system: system.join("\n\n") } : {}),
    messages: out,
  };
}

function retryAfterMs(res: Response, attempt: number): number {
  const h = res.headers.get("retry-after");
  const s = h === null ? NaN : Number(h);
  if (Number.isFinite(s) && s >= 0) return Math.min(s, 60) * 1000;
  return Math.min(1000 * 2 ** attempt, 8000);
}

const retryable = (status: number) => status === 429 || status === 529 || status >= 500;

/** Call the Messages API once (plus up to two retries on 429/529/5xx), metered against `budget`. */
export async function anthropicCall(options: AnthropicCallOptions): Promise<AnthropicCallResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const maxTokens = options.maxTokens ?? DEFAULT_EVAL_MAX_TOKENS;
  const body = toAnthropicBody(options.model, options.messages, maxTokens);
  const payload = JSON.stringify(body);
  const chars = (body.system ?? "").length + body.messages.reduce((s, m) => s + m.content.reduce((t, b) => t + b.text.length, 0), 0);
  const who = { taskId: options.taskId, model: options.model };

  for (let attempt = 0; ; attempt++) {
    const estimate = pessimisticCost(options.model, chars, maxTokens);
    const reservation = await options.budget.reserve(estimate, options.model);

    const timeout = AbortSignal.timeout(options.timeoutMs ?? 300_000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    let res: Response;
    try {
      res = await fetchImpl(ANTHROPIC_URL, {
        method: "POST",
        headers: {
          "x-api-key": options.key,
          "anthropic-version": ANTHROPIC_VERSION,
          "content-type": "application/json",
        },
        body: payload,
        signal,
      });
    } catch (e) {
      // The request may have reached the model: keep the worst case as spent.
      await options.budget.uncertain(reservation, who);
      throw new AnthropicCallError(`no reply (outcome unknown, counted at worst case): ${errorText(e)}`, null, null, true);
    }

    if (!res.ok) {
      await options.budget.release(reservation, who);
      let errorType: string | null = null;
      let message = "";
      try {
        const j = (await res.json()) as { error?: { type?: string; message?: string } };
        errorType = j.error?.type ?? null;
        message = j.error?.message ?? "";
      } catch {
        // Not JSON; the status says enough.
      }
      if (retryable(res.status) && attempt < MAX_RETRIES) {
        await sleep(retryAfterMs(res, attempt));
        continue;
      }
      throw new AnthropicCallError(
        `Anthropic answered ${res.status}${errorType ? ` ${errorType}` : ""}${message ? `: ${message}` : ""}`,
        res.status,
        errorType,
      );
    }

    let j: {
      content?: Array<{ type?: string; text?: string }>;
      stop_reason?: string | null;
      model?: string;
      usage?: Record<string, unknown>;
    };
    try {
      j = (await res.json()) as typeof j;
    } catch (e) {
      await options.budget.uncertain(reservation, who);
      throw new AnthropicCallError(`unreadable reply (counted at worst case): ${errorText(e)}`, res.status, null, true);
    }
    const u = j.usage ?? {};
    const num = (k: string) => (typeof u[k] === "number" ? (u[k] as number) : 0);
    // Cache tokens are counted at the full input price: the runner never asks for caching.
    const inputTokens = num("input_tokens") + num("cache_creation_input_tokens") + num("cache_read_input_tokens");
    const outputTokens = num("output_tokens");
    const costUsd = costOf("anthropic", options.model, inputTokens, outputTokens) ?? estimate;
    const after = await options.budget.settle(reservation, { ...who, costUsd, inputTokens, outputTokens });
    options.onSpend?.(costUsd, after.spentUsd, after.capUsd);

    const text = (j.content ?? [])
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text)
      .join("");
    const stopReason = j.stop_reason ?? null;
    return {
      text,
      model: options.model,
      inputTokens,
      outputTokens,
      costUsd,
      retries: attempt,
      stopReason,
      ...(stopReason === "max_tokens"
        ? { error: "max_tokens: the answer was cut off (thinking counts against max_tokens)" }
        : !text
          ? { error: `empty answer (stop_reason ${stopReason})` }
          : {}),
    };
  }
}

export { BudgetExceededError };
