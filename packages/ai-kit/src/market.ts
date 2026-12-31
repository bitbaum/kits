/**
 * The market for AI, as a person stands in it: what they have, what it costs
 * them, what else would do, and how to get it.
 *
 * The owner, 2026-12-28: people "should have clear understanding of what
 * inference providers they have access to, how much that costs them as they pay
 * it, what are the alternatives they might not have … and to be able to easily
 * get their hands on those. … Perfect market is impossible without
 * competition." Until that day this package knew keys (byok) and prices per
 * token (prices), and nothing of the plans people already pay for, the API
 * money some plans bring along, or what costs nothing.
 *
 * THE RULES
 *  - Nothing is made up. Every offer names the page it was read on and the day.
 *    `staleOffers` says which are due to be read again; a price that was not
 *    read is absent, never guessed.
 *  - The order is by what it costs the person. There is no field by which a
 *    company, or we, could stand higher.
 *  - "May another program use it?" is answered from the company's own terms,
 *    because a plan that a product may not use is no offer to its users.
 *  - A balance is the company's answer to the person's own key. Where a company
 *    tells it to no program there is the link to the page that has it.
 *
 * Pure data and pure functions, except `readBalance`, which asks one company
 * about one key. Safe in a browser bundle.
 */
import type { ByokVendorId } from "./byok.js";
import { PRICE_LIST, type ModelPrice } from "./prices.js";

export type CompanyId = ByokVendorId | "cursor";

export interface AiCompany {
  id: CompanyId;
  label: string;
  /** The pages of the company itself. A missing one was not found, not forgotten. */
  pages: { plan?: string; limits?: string; balance?: string; costs?: string; key?: string };
  /** API money that comes with a plan has to be claimed: how, and where. */
  claim?: { how: string; url: string };
}

/** How a program that is not the company's own may use an offer. */
export type Reach =
  /** The person signs in with the company and says yes. */
  | "sign-in"
  /** Only through the company's own program, unchanged, signed in by the person. */
  | "own-tool"
  /** Only programs the company named itself. */
  | "named-programs"
  /** With a key of the person's. */
  | "key"
  /** The company says nothing about it that was found. */
  | "not-said";

export interface AiOffer {
  id: string;
  company: CompanyId;
  name: string;
  kind: "free" | "plan" | "key";
  /** Per month. Null: paid for what is used. Absent: not read. */
  price?: { amount: number; currency: "USD" | "CHF" } | null;
  /** API money the plan brings along each month, in dollars. */
  credits?: number;
  reach: Reach;
  /** One sentence: what a person gets, or what to know before taking it. */
  note?: string;
  /** What the company's own tool calls this plan ("max_20x"). */
  words?: readonly string[];
  /** Where to get it. */
  url: string;
  source: string;
  /** The day the source was read, YYYY-MM-DD. */
  read: string;
}

const READ = "2026-12-28";

export const AI_COMPANIES: readonly AiCompany[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    pages: {
      balance: "https://openrouter.ai/settings/credits",
      costs: "https://openrouter.ai/activity",
      key: "https://openrouter.ai/keys",
    },
  },
  {
    id: "openai",
    label: "OpenAI (ChatGPT)",
    pages: {
      plan: "https://chatgpt.com/settings/billing",
      limits: "https://chatgpt.com/settings/usage",
      balance: "https://platform.openai.com/settings/organization/billing/overview",
      costs: "https://platform.openai.com/usage",
      key: "https://platform.openai.com/api-keys",
    },
    claim: {
      how: "OpenAI does not give it by itself: link an API organisation of yours once.",
      url: "https://chatgpt.com/settings/billing",
    },
  },
  {
    id: "anthropic",
    label: "Anthropic (Claude)",
    pages: {
      plan: "https://claude.ai/settings/billing",
      limits: "https://claude.ai/settings/usage",
      balance: "https://platform.claude.com/spending/billing",
      costs: "https://platform.claude.com/spending/cost",
      key: "https://console.anthropic.com/settings/keys",
    },
    claim: {
      how: "Anthropic does not give it by itself: link a Console organisation once. You cannot change that choice yourself later.",
      url: "https://claude.ai/settings/billing",
    },
  },
  {
    id: "google",
    label: "Google (Gemini)",
    pages: {
      costs: "https://aistudio.google.com/usage",
      balance: "https://console.cloud.google.com/billing/reports",
      key: "https://aistudio.google.com/apikey",
    },
  },
  {
    id: "xai",
    label: "xAI (Grok)",
    pages: {
      balance: "https://console.x.ai",
      costs: "https://console.x.ai",
      key: "https://console.x.ai",
    },
  },
  {
    id: "mistral",
    label: "Mistral",
    pages: {
      balance: "https://console.mistral.ai/billing",
      key: "https://console.mistral.ai/api-keys",
    },
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    pages: {
      balance: "https://platform.deepseek.com/usage",
      costs: "https://platform.deepseek.com/usage",
      key: "https://platform.deepseek.com/api_keys",
    },
  },
  {
    id: "groq",
    label: "Groq",
    pages: {
      balance: "https://console.groq.com/settings/billing",
      costs: "https://console.groq.com/dashboard/usage",
      key: "https://console.groq.com/keys",
    },
  },
  {
    id: "cerebras",
    label: "Cerebras",
    pages: { key: "https://cloud.cerebras.ai" },
  },
  {
    id: "together",
    label: "Together AI",
    pages: { key: "https://api.together.ai/settings/api-keys" },
  },
  { id: "cursor", label: "Cursor", pages: { plan: "https://cursor.com/dashboard" } },
];

const CLAUDE = "https://claude.com/pricing";
const CHATGPT = "https://chatgpt.com/pricing/";
const GROK = "https://grok.com/pricing";
const MISTRAL = "https://mistral.ai/pricing/";
const usd = (amount: number) => ({ amount, currency: "USD" as const });
const chf = (amount: number) => ({ amount, currency: "CHF" as const });

type Rest = Omit<AiOffer, "id" | "company" | "name" | "kind" | "url" | "source" | "read"> &
  Partial<Pick<AiOffer, "url" | "source">>;
const plan =
  (company: CompanyId, page: string) =>
  (id: string, name: string, rest: Rest): AiOffer => ({
    id,
    company,
    name,
    kind: "plan",
    url: page,
    source: page,
    read: READ,
    ...rest,
  });
const claude = plan("anthropic", CLAUDE);
const chatgpt = plan("openai", CHATGPT);
const grok = plan("xai", GROK);
const vibe = plan("mistral", MISTRAL);

const CLAUDE_REACH = {
  reach: "own-tool",
  note: "Other programs may run your own Claude Code, but not offer a Claude sign-in.",
} as const;
const CHATGPT_REACH = {
  reach: "sign-in",
  note: "Open programs on your own computer may use it. Paid and hosted apps have to ask OpenAI first.",
} as const;
const GROK_REACH = {
  reach: "named-programs",
  note: "xAI announced it for single programs, such as Kilo Code.",
} as const;

export const AI_OFFERS: readonly AiOffer[] = [
  {
    id: "openrouter-free",
    company: "openrouter",
    name: "Free models through OpenRouter",
    kind: "free",
    price: usd(0),
    reach: "sign-in",
    note: "50 requests a day; 1,000 once $10 of credit was ever bought. The company that runs a free model may keep what you say.",
    url: "https://openrouter.ai/models?max_price=0",
    source: "https://openrouter.ai/docs/faq",
    read: READ,
  },
  {
    id: "google-free",
    company: "google",
    name: "Gemini API, free tier",
    kind: "free",
    price: usd(0),
    reach: "key",
    note: "Not for the largest models.",
    url: "https://aistudio.google.com/apikey",
    source: "https://aistudio.google.com/docs/pricing",
    // Read again with the prices: Carbon and Neon are "not available on the Free tier".
    read: "2026-12-31",
  },

  claude("claude-pro", "Claude Pro", { price: usd(20), words: ["pro"], ...CLAUDE_REACH }),
  claude("claude-max", "Claude Max", {
    price: usd(100),
    credits: 100,
    words: ["max", "max_5x"],
    ...CLAUDE_REACH,
  }),
  // Claude Code still says "max_20x"; the $200 plan on the price page is Ultra.
  claude("claude-ultra", "Claude Ultra (Max 20x)", {
    price: usd(200),
    credits: 200,
    words: ["ultra", "max_20x"],
    ...CLAUDE_REACH,
  }),

  chatgpt("chatgpt-free", "ChatGPT Free", {
    price: chf(0),
    words: ["free"],
    reach: "not-said",
  }),
  chatgpt("chatgpt-go", "ChatGPT Go", { price: chf(7), words: ["go"], reach: "not-said" }),
  chatgpt("chatgpt-plus", "ChatGPT Plus", { price: chf(20), words: ["plus"], ...CHATGPT_REACH }),
  chatgpt("chatgpt-pro-100", "ChatGPT Pro 100", {
    price: chf(83),
    credits: 100,
    // The tool says "pro" for all three: which one, only the billing page knows.
    words: ["pro"],
    ...CHATGPT_REACH,
  }),
  chatgpt("chatgpt-pro-200", "ChatGPT Pro 200", {
    credits: 200,
    words: ["pro"],
    ...CHATGPT_REACH,
  }),
  chatgpt("chatgpt-pro-500", "ChatGPT Pro 500", {
    credits: 500,
    words: ["pro"],
    ...CHATGPT_REACH,
  }),
  chatgpt("chatgpt-business", "ChatGPT Business", {
    credits: 20,
    words: ["business"],
    reach: "not-said",
    note: "The API money is $20 or $100 a seat, at most $500.",
  }),

  grok("grok-plus", "Grok Plus", { price: usd(8), ...GROK_REACH }),
  grok("grok-premium", "Grok Premium", { price: usd(30), ...GROK_REACH }),
  grok("grok-super", "Grok Super", { price: usd(100), ...GROK_REACH }),
  grok("grok-ultra", "Grok Ultra", { price: usd(200), ...GROK_REACH }),

  {
    id: "google-ultra",
    company: "google",
    name: "Google AI Ultra",
    kind: "plan",
    price: usd(99.99),
    reach: "named-programs",
    note: "A trial until 9 January 2027, in seven programs Google named.",
    url: "https://one.google.com/about/google-ai-plans/",
    source: "https://9to5google.com/2026/12/09/google-ai-ultra-gemini-agents/",
    read: READ,
  },
  vibe("mistral-pro", "Mistral Vibe Pro", { price: usd(14.99), reach: "not-said" }),
  vibe("mistral-max", "Mistral Vibe Max", { price: usd(74.99), reach: "not-said" }),

  ...AI_COMPANIES.filter((c) => c.pages.key).map((c): AiOffer => ({
    id: `${c.id}-key`,
    company: c.id,
    name: `${c.label.replace(/ \(.*/, "")} key`,
    kind: "key",
    price: null,
    reach: "key",
    url: c.pages.key!,
    source: c.pages.key!,
    read: READ,
  })),
];

export const aiCompany = (id: string): AiCompany | undefined =>
  AI_COMPANIES.find((c) => c.id === id);
export const aiOffer = (id: string): AiOffer | undefined => AI_OFFERS.find((o) => o.id === id);

/** "$200 a month", "free", "paid for what is used". Null when it was not read. */
export function priceWords(o: Pick<AiOffer, "price">): string | null {
  if (o.price === undefined) return null;
  if (o.price === null) return "paid for what is used";
  if (o.price.amount === 0) return "free";
  const amount = o.price.amount.toFixed(2).replace(/\.00$/, "");
  return `${o.price.currency === "USD" ? "$" : `${o.price.currency} `}${amount} a month`;
}

/** Offers whose page was read longer ago than `days`: due to be read again. */
export function staleOffers(now: number, days = 45): AiOffer[] {
  return AI_OFFERS.filter((o) => now - Date.parse(o.read) > days * 86_400_000);
}

/* ── what a tool says about the plan it is signed in with ──────────────── */

const PLAN_WORD = /^[a-z][a-z0-9_ .-]{1,30}$/i;
/** One short word, or nothing: a plan's name can carry no more than that. */
export const planWord = (v: unknown): string | null =>
  typeof v === "string" && PLAN_WORD.test(v) ? v : null;

/** The plan in the answer of `claude auth status --json`. The rest of that
 *  answer (address, organisation) is not returned. */
export function claudePlanWord(statusOutput: string): string | null {
  try {
    const j = JSON.parse(
      statusOutput.slice(statusOutput.indexOf("{"), statusOutput.lastIndexOf("}") + 1),
    ) as { planTier?: unknown; subscriptionType?: unknown };
    return planWord(j.planTier) ?? planWord(j.subscriptionType);
  } catch {
    return null;
  }
}

/** The plan in the claims of Codex's own sign-in (`auth.json`, read by the caller). */
export function codexPlanWord(authJson: string): string | null {
  try {
    const { tokens } = JSON.parse(authJson) as { tokens?: { id_token?: string } };
    const part = (tokens?.id_token?.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(part)) as Record<string, { chatgpt_plan_type?: unknown }>;
    return planWord(claims["https://api.openai.com/auth"]?.chatgpt_plan_type);
  } catch {
    return null;
  }
}

/** The offers a tool's word can mean. None: the word is new, and is shown as it is. */
export function plansOf(company: CompanyId, word: string): AiOffer[] {
  const w = word.toLowerCase();
  return AI_OFFERS.filter(
    (o) => o.company === company && o.kind === "plan" && o.words?.includes(w),
  );
}

/* ── the balance ───────────────────────────────────────────────────────── */

export type Balance =
  | {
      state: "told";
      left: { amount: number; currency: string }[];
      spentThisMonth?: number;
      freeLeftToday?: number;
    }
  /** The company was asked and did not answer. */
  | { state: "no-answer" }
  /** It tells a balance to no ordinary key; `page` has it. */
  | { state: "not-told"; page?: string };

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
const num = (v: unknown): number | undefined =>
  v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined;

const TELLS: Partial<Record<CompanyId, { url: string; read: (body: unknown) => Balance }>> = {
  // openrouter.ai/docs/api/reference/limits
  openrouter: {
    url: "https://openrouter.ai/api/v1/key",
    read: (body) => {
      const d = (body as { data?: Record<string, unknown> } | null)?.data;
      if (!d) return { state: "no-answer" };
      const left = num(d.limit_remaining);
      const free = d.free_model_daily_requests as { remaining?: unknown } | null | undefined;
      const spent = num(d.usage_monthly);
      const freeLeft = num(free?.remaining);
      return {
        state: "told",
        left: left === undefined ? [] : [{ amount: left, currency: "USD" }],
        ...(spent === undefined ? {} : { spentThisMonth: spent }),
        ...(freeLeft === undefined ? {} : { freeLeftToday: freeLeft }),
      };
    },
  },
  // api-docs.deepseek.com/api/get-user-balance
  deepseek: {
    url: "https://api.deepseek.com/user/balance",
    read: (body) => {
      const infos = (body as { balance_infos?: unknown } | null)?.balance_infos;
      if (!Array.isArray(infos)) return { state: "no-answer" };
      return {
        state: "told",
        left: infos.flatMap((i: { currency?: unknown; total_balance?: unknown }) => {
          const amount = num(i?.total_balance);
          return typeof i?.currency === "string" && amount !== undefined
            ? [{ amount, currency: i.currency }]
            : [];
        }),
      };
    },
  },
};

/** What one company says is left on one key. The key goes to that company only. */
export async function readBalance(
  company: string,
  key: string,
  { fetchImpl = fetch as Fetch, timeoutMs = 5000 }: { fetchImpl?: Fetch; timeoutMs?: number } = {},
): Promise<Balance> {
  const ask = TELLS[company as CompanyId];
  if (!ask) {
    const page = aiCompany(company)?.pages.balance;
    return { state: "not-told", ...(page ? { page } : {}) };
  }
  if (!key.trim()) return { state: "no-answer" };
  try {
    const res = await fetchImpl(ask.url, {
      headers: { Authorization: `Bearer ${key.trim()}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok ? ask.read(await res.json()) : { state: "no-answer" };
  } catch {
    return { state: "no-answer" };
  }
}

/* ── what a person has, and what else would do ─────────────────────────── */

export interface Holdings {
  /** Plans, in the word of the tool that is signed in, and which tool said so. */
  plans?: readonly { company: CompanyId; word: string | null; saidBy: string }[];
  /** Companies a key was given for. */
  keys?: readonly string[];
  balances?: Readonly<Record<string, Balance>>;
}

export interface AiAccount {
  company: AiCompany;
  /** The plan as an offer, when its word means exactly one. */
  plan: AiOffer | null;
  /** The plans it can be, when the word means several ("pro" at ChatGPT). */
  couldBe: AiOffer[];
  /** The tool's own word, when there is a plan. */
  planWord: string | null;
  saidBy: string | null;
  hasKey: boolean;
  /** API money that comes with the plan. Whether it was claimed, no company tells. */
  credits: { usd: number; atLeast?: true; how: string; url: string } | null;
  balance: Balance;
}

/** One entry per company the person has something at. */
export function aiAccounts({ plans = [], keys = [], balances = {} }: Holdings): AiAccount[] {
  return AI_COMPANIES.flatMap((company): AiAccount[] => {
    const mine = plans.filter((p) => p.company === company.id);
    const signedIn = mine.find((p) => p.word) ?? mine[0];
    const hasKey = keys.includes(company.id);
    if (!signedIn && !hasKey) return [];
    const meant = signedIn?.word ? plansOf(company.id, signedIn.word) : [];
    const plan = meant.length === 1 ? meant[0]! : null;
    const least = meant.length ? Math.min(...meant.map((o) => o.credits ?? 0)) : 0;
    const page = company.pages.balance;
    return [
      {
        company,
        plan,
        couldBe: plan ? [] : meant,
        planWord: signedIn?.word ?? null,
        saidBy: signedIn?.saidBy ?? null,
        hasKey,
        credits:
          least && company.claim
            ? {
                usd: least,
                ...(plan ? {} : { atLeast: true as const }),
                how: company.claim.how,
                url: company.claim.url,
              }
            : null,
        balance: balances[company.id] ?? { state: "not-told", ...(page ? { page } : {}) },
      },
    ];
  });
}

/** Where a product runs decides which plans it may use at all. */
export type Place = "computer" | "hosted";

/** Whether a product that is not the company's own may use this offer there. */
export function usableIn(o: AiOffer, place: Place): boolean {
  if (o.reach === "key") return true;
  if (o.company === "openrouter") return true; // its sign-in hands out a key
  return place === "computer" && (o.reach === "sign-in" || o.reach === "own-tool");
}

/**
 * One question to a helper that carries its own instructions: about what two
 * questions to Tlonix's helper read and wrote on 2026-12-28, rounded up.
 */
export const ONE_QUESTION = { input: 8000, output: 400 } as const;

export interface TypicalCost {
  from: { model: string; usd: number };
  to: { model: string; usd: number };
}

/** What the same work costs at one company, from its cheapest priced model to its
 *  dearest. Null: none of its prices was read. */
export function typicalCost(
  company: string,
  work: { input: number; output: number } = ONE_QUESTION,
): TypicalCost | null {
  const mine = costOfWork(work.input, work.output).filter((m) => m.provider === company);
  const [from, to] = [mine[0], mine.at(-1)];
  return from && to
    ? { from: { model: from.model, usd: from.usd }, to: { model: to.model, usd: to.usd } }
    : null;
}

/** An offer beside the others: for a key, what a question costs with it. */
export type RankedOffer = AiOffer & { typical?: TypicalCost };

/** What it costs before and with the first question; a price nobody read stands last of its kind. */
const entry = (o: RankedOffer) =>
  o.price === null ? (o.typical?.from.usd ?? 0.99) : (o.price?.amount ?? Number.MAX_VALUE);

/**
 * What a person does not have yet and this product could use, the least costly
 * first. Dollars and francs are compared as if equal: near enough for an order,
 * and each is shown in the currency its page names.
 */
export function alternatives(
  have: readonly AiAccount[],
  place: Place,
  work: { input: number; output: number } = ONE_QUESTION,
): RankedOffer[] {
  return AI_OFFERS.filter((o) => usableIn(o, place))
    .filter((o) => {
      const mine = have.find((a) => a.company.id === o.company);
      if (!mine) return true;
      if (o.kind === "key") return !mine.hasKey;
      if (o.kind === "free") return !mine.hasKey;
      return !mine.saidBy; // signed in, even when the tool does not say on which plan
    })
    .map((offer, i) => {
      const typical = offer.kind === "key" ? typicalCost(offer.company, work) : null;
      const o: RankedOffer = typical ? { ...offer, typical } : offer;
      return { o, i };
    })
    .sort((a, b) => entry(a.o) - entry(b.o) || a.i - b.i)
    .map(({ o }) => o);
}

/** The same work at every model whose price is known, the cheapest first. */
export function costOfWork(
  inputTokens: number,
  outputTokens: number,
  models: readonly ModelPrice[] = PRICE_LIST,
): { provider: string; model: string; usd: number; source: string; read: string }[] {
  return models
    .filter((m) => m.output > 0)
    .map((m) => ({
      provider: m.provider,
      model: m.model,
      usd: (inputTokens * m.input + outputTokens * m.output) / 1_000_000,
      source: m.source,
      read: m.read,
    }))
    .sort((a, b) => a.usd - b.usd);
}
