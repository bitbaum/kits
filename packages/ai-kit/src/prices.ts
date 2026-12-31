/**
 * What a paid model costs, per million tokens, read from the vendor's own page.
 *
 * The owner, 2026-11-15: "how much has been used … be absolute master of
 * everything AI that we use". The usage log counts calls and tokens; this
 * turns the tokens of a PAID call into dollars, so the fleet card can say
 * "about $0.01 today at OpenAI" instead of "42 calls".
 *
 * Every row names the page it was read from and when. A price that is not
 * here is not guessed: the call is counted as "unpriced" and the card says
 * so. Free vendors (Groq's free tier, OpenRouter `:free`) and a person's own
 * key are never priced here; they are not the server's bill.
 *
 * Long-context tiers (xAI from 200k prompt tokens, Gemini 3.1 Pro above 200k,
 * OpenAI above 272k input tokens, Claude Haiku 5.5 above 100k) are not
 * modelled: the fleet's calls are far below them, and a figure that is an
 * estimate says so where it is shown.
 *
 * The prompt cache has prices of its own where the page gives them (Claude):
 * reading from it, writing to the one kept five minutes, writing to the one
 * kept an hour. They are typed as the page's table has them, not worked out
 * from a share of the input price: on 2026-12-31 a read costs a tenth of the
 * input on the older models, a twentieth on Opus and Sonnet 5.5 and 5.6 and a
 * fortieth on Fable 5.2, so one share for all is wrong by two to four times on
 * the tokens an agent uses most. Claude's fast mode and its US-only inference
 * cost more and are not modelled.
 *
 * READING AGAIN. A row is due 45 days after its day (fleet
 * `scripts/ci/ai-offers-age.mjs`). Open the page as it is that day and compare
 * every row that names it; only then move the day. A model the page no longer
 * lists leaves the list, with a line here saying where it went: its calls are
 * then counted as unpriced, which is true, and a model nobody can choose any
 * more is not offered beside the others (`costOfWork`).
 */
export interface ModelPrice {
  provider: string;
  model: string;
  /** USD per 1M input tokens. */
  input: number;
  /** USD per 1M output tokens; 0 where the model has no output (embeddings). */
  output: number;
  /** USD per 1M tokens read from the prompt cache; absent where the page was not read for it. */
  cacheRead?: number;
  /** USD per 1M tokens written to the prompt cache that is kept five minutes. */
  cacheWrite?: number;
  /** USD per 1M tokens written to the prompt cache that is kept one hour. */
  cacheWrite1h?: number;
  source: string;
  /** The day the page was read, YYYY-MM-DD. */
  read: string;
}

const OPENAI = "https://developers.openai.com/api/docs/pricing";
// docs.x.ai/docs/models sends a reader here since xAI moved its pages; the
// whole table is in the page's "View as Markdown".
const XAI = "https://docs.grok.com/developers/models";
const GOOGLE = "https://aistudio.google.com/docs/pricing";
const ANTHROPIC = "https://platform.claude.com/docs/en/about-claude/pricing";
/** The four pages below, each opened and every row of it compared. */
const READ = "2026-12-31";

const row =
  (provider: string, source: string, read = READ) =>
  (model: string, input: number, output: number): ModelPrice => ({
    provider,
    model,
    input,
    output,
    source,
    read,
  });

const openai = row("openai", OPENAI);
const xai = row("xai", XAI);
const google = row("google", GOOGLE);
const anthropic = row("anthropic", ANTHROPIC);
/** A Claude model with its row of the page whole: input, output, cache read, 5-minute write, 1-hour write. */
const claude = (
  model: string,
  input: number,
  output: number,
  cacheRead: number,
  cacheWrite: number,
  cacheWrite1h: number,
): ModelPrice => ({ ...anthropic(model, input, output), cacheRead, cacheWrite, cacheWrite1h });
const deepseek = row("deepseek", "https://api-docs.deepseek.com/quick_start/pricing", "2026-12-28");

export const PRICE_LIST: readonly ModelPrice[] = [
  openai("text-embedding-3-small", 0.02, 0),
  xai("grok-4.7", 2, 6),
  xai("grok-4.6", 2, 6),
  xai("grok-4.5", 2, 6),
  xai("grok-4.3", 1.25, 2.5),
  // grok-build-0.1 left the list: xAI's release notes say it reached its end
  // of life on 2026-11-19 and is no longer served.
  //
  // Gemini: the paid Standard tier. For both Flash models the page of
  // 2026-12-31 says "$0.75 … $3.75 through December 31, 2026" and "$1.50 …
  // $7.50 starting January 1, 2027". The list has the price from 1 January:
  // no product has this reading before that day.
  google("gemini-3.8-flash", 1.5, 7.5),
  google("gemini-3.6-flash", 1.5, 7.5),
  google("gemini-4-carbon", 4, 20),
  // gemini-4-argon left the list: the page no longer has it. Google's
  // deprecations page says its requests are answered by gemini-4-carbon, at
  // Carbon's rates, since 2026-12-15, and names gemini-4-neon beside it.
  google("gemini-4-neon", 3, 15),
  google("gemini-helium", 1.5, 7.5),
  google("gemini-4-hydrogen", 1.5, 7.5),
  google("gemini-3.1-pro-preview", 2, 12),
  // Claude Haiku 5.5: prompts of up to 100,000 tokens.
  claude("claude-fable-5-2", 8, 40, 0.2, 10, 16),
  claude("claude-opus-5-5", 4, 20, 0.2, 5, 8),
  claude("claude-sonnet-5-5", 2, 10, 0.1, 2.5, 4),
  claude("claude-haiku-5-5", 0.1, 0.5, 0.01, 0.125, 0.2),
  // OpenAI's chat models: the Standard tier, requests of up to 272,000 input tokens.
  openai("gpt-6.3-astra", 8, 40),
  openai("gpt-6.2-astra", 8, 40),
  openai("gpt-6-astra", 10, 50),
  openai("gpt-6.2-sol", 2, 10),
  openai("gpt-6.1-sol", 2, 10),
  openai("gpt-6-sol", 2, 10),
  openai("gpt-6.1-terra", 1, 5),
  openai("gpt-6-luna", 0.1, 0.5),
  openai("gpt-5.6-sol", 5, 30),
  openai("gpt-5.6-terra", 2, 12),
  openai("gpt-5.6-luna", 0.2, 1.2),
  claude("claude-opus-5-6", 4, 20, 0.2, 5, 8),
  claude("claude-sonnet-5-6", 2, 10, 0.1, 2.5, 4),
  // The earlier Claude models the page still lists as sold and the status page
  // (platform.claude.com/docs/en/about-claude/model-deprecations) as active: an
  // agent's transcript may name any of them. Sonnet 5 stayed at $2 and $10: the
  // page says the rise to $3 and $15 announced for 1 September 2026 «will not
  // occur». Not here: Opus 4.5 (leaves on 22 January 2027), the retired models,
  // and Fable 5.1 and 5, which cost more than Fable 5.2 and would become the
  // dear end of what the market says a question costs with a Claude key
  // (`typicalCost`). Their tokens are counted and their cost is not priced.
  claude("claude-opus-5", 5, 25, 0.5, 6.25, 10),
  claude("claude-sonnet-5", 2, 10, 0.2, 2.5, 4),
  claude("claude-opus-4-8", 5, 25, 0.5, 6.25, 10),
  claude("claude-opus-4-7", 5, 25, 0.5, 6.25, 10),
  claude("claude-opus-4-6", 5, 25, 0.5, 6.25, 10),
  claude("claude-sonnet-4-6", 3, 15, 0.3, 3.75, 6),
  claude("claude-haiku-4-5", 1, 5, 0.1, 1.25, 2),
  // DeepSeek asks half of this outside its busy hours; the dearer price is the one to count on.
  deepseek("deepseek-flash", 0.3, 1.2),
  deepseek("deepseek-v4-pro", 1.32, 3.96),
];

/** The price of `model` at `provider`, matching a vendor prefix ("x-ai/grok-4.7") too. */
export function priceOf(provider: string, model: string): ModelPrice | null {
  const bare = model.includes("/") ? model.slice(model.lastIndexOf("/") + 1) : model;
  return (
    PRICE_LIST.find((p) => p.provider === provider && (p.model === model || p.model === bare)) ??
    null
  );
}

/** Dollars for one call's tokens, or null when the model has no price here. */
export function costOf(
  provider: string,
  model: string,
  inputTokens = 0,
  outputTokens = 0,
): number | null {
  const p = priceOf(provider, model);
  if (!p) return null;
  return (Math.max(0, inputTokens) * p.input + Math.max(0, outputTokens) * p.output) / 1_000_000;
}

/**
 * One spelling for a model id, however a tool wrote it: "claude-opus-5-6",
 * "anthropic/claude-opus-5.6", "claude-opus-5-6-20261201" and
 * "claude-opus-5-6[1m]" are one model at one price.
 */
const plainId = (id: string): string =>
  id
    .trim()
    .toLowerCase()
    .replace(/\[[^\]]*\]$/, "")
    .replace(/^.*\//, "")
    .replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, "")
    .replace(/[._]/g, "-");

/**
 * The price of a model known by its id alone, as an agent's transcript or a
 * catalogue names it: no vendor beside it, a vendor prefix, a dated snapshot
 * or a window size on it. The whole id has to be a model of the list. A longer
 * id is another model ("claude-opus-5-7" is not Opus 5 with something added)
 * and a variant after a colon (":free", ":batch") has another price: both are
 * null, which a caller shows as not priced.
 */
export function priceOfModel(model: string): ModelPrice | null {
  if (model.includes(":")) return null;
  const want = plainId(model);
  return PRICE_LIST.find((p) => plainId(p.model) === want) ?? null;
}

/** Tokens by what they are billed as; a kind that is left out is zero. */
export interface TokensByKind {
  input?: number;
  output?: number;
  cacheRead?: number;
  /** Written to the cache kept five minutes; also where a count does not say which cache. */
  cacheWrite?: number;
  cacheWrite1h?: number;
}

/**
 * Dollars for a model's tokens of every kind, the prompt cache included. Null
 * when the model has no price here, and also when it used a kind of token its
 * row has no price for: a sum that leaves part of the work out is not a cost.
 */
export function costOfUsage(model: string, tokens: TokensByKind): number | null {
  const p = priceOfModel(model);
  if (!p) return null;
  const kinds: readonly (readonly [number | undefined, number | undefined])[] = [
    [tokens.input, p.input],
    [tokens.output, p.output],
    [tokens.cacheRead, p.cacheRead],
    [tokens.cacheWrite, p.cacheWrite],
    [tokens.cacheWrite1h, p.cacheWrite1h],
  ];
  let micro = 0;
  for (const [count, price] of kinds) {
    const n = Math.max(0, count ?? 0);
    if (n === 0) continue;
    if (price === undefined) return null;
    micro += n * price;
  }
  return micro / 1_000_000;
}
