"use client";

import type { ReactNode } from "react";

/**
 * The market for AI, as one person stands in it: what they have, what it costs
 * them, and what else would do.
 *
 * WHY IT IS HERE. Loki, Tlonix and every product that lets people bring their
 * own AI has to answer the same questions (owner, 2026-12-28: "clear
 * understanding of what inference providers they have access to, how much that
 * costs them …, what are the alternatives …, and to be able to easily get
 * their hands on those"). The facts are `@bitbaum/ai-kit/market`'s: pass its
 * `aiAccounts` and `alternatives` straight in. This is only the screen.
 *
 * WHAT IT DOES NOT DO. It invents nothing: an unread price is not drawn, a
 * plan with an unknown name is shown in the tool's own word, and the order of
 * the offers is the one it was handed.
 */

export type MarketBalance =
  | {
      state: "told";
      left: readonly { amount: number; currency: string }[];
      spentThisMonth?: number;
      freeLeftToday?: number;
    }
  | { state: "no-answer" }
  | { state: "not-told"; page?: string };

export type MarketAccount = {
  company: {
    id: string;
    label: string;
    pages: { plan?: string; limits?: string; balance?: string; costs?: string };
  };
  plan: MarketOffer | null;
  /** The plans it can be, when the tool's word means several. */
  couldBe?: readonly MarketOffer[];
  planWord: string | null;
  saidBy: string | null;
  hasKey: boolean;
  credits: { usd: number; atLeast?: boolean; how: string; url: string } | null;
  balance: MarketBalance;
};

export type MarketOffer = {
  id: string;
  company: string;
  name: string;
  kind: "free" | "plan" | "key";
  price?: { amount: number; currency: string } | null;
  credits?: number;
  reach: string;
  note?: string;
  url: string;
  read: string;
  /** What one question costs with a key, from the cheapest model to the dearest. */
  typical?: { from: { model: string; usd: number }; to: { model: string; usd: number } };
};

export type AiMarketLabels = {
  yours: string;
  none: string;
  others: string;
  othersNote: string;
  free: string;
  perMonth: (price: string) => string;
  asUsed: string;
  readOn: (day: string) => string;
  signedIn: string;
  saidBy: (tool: string) => string;
  withKey: string;
  oneOf: (names: string) => string;
  credits: (money: string) => string;
  creditsAtLeast: (money: string) => string;
  claim: string;
  left: (money: string) => string;
  spent: (money: string) => string;
  freeLeft: (n: number) => string;
  noAnswer: string;
  notTold: string;
  pages: { plan: string; limits: string; balance: string; costs: string };
  question: (from: string, to: string) => string;
  /** A small amount in dollars, as people say it in this language. */
  small: (usd: number) => string;
  signIn: string;
  addKey: string;
  look: string;
};

export const DEFAULT_AI_MARKET_LABELS: AiMarketLabels = {
  yours: "What you have",
  none: "Nothing yet. A free model is enough to begin.",
  others: "What else there is",
  othersNote: "In the order of what it costs. No company can buy a better place.",
  free: "Free",
  perMonth: (price) => `${price} a month`,
  asUsed: "You pay for what you use",
  readOn: (day) => `Price read on ${day}`,
  signedIn: "Signed in. The tool does not say on which plan.",
  saidBy: (tool) => `As ${tool} says`,
  withKey: "Your key is here",
  oneOf: (names) => `One of: ${names}`,
  credits: (money) => `${money} of API money comes with it each month.`,
  creditsAtLeast: (money) => `At least ${money} of API money comes with it each month.`,
  claim: "Claim it, or see whether you did",
  left: (money) => `${money} left`,
  spent: (money) => `${money} spent this month`,
  freeLeft: (n) => `${n.toLocaleString("en")} free requests left today`,
  noAnswer: "The company did not answer just now.",
  notTold: "The company tells the balance to no program.",
  pages: { plan: "Plan", limits: "What is left", balance: "Balance", costs: "What it went to" },
  question: (from, to) =>
    from === to ? `A question costs about ${from}` : `A question costs about ${from} to ${to}`,
  small: smallMoney,
  signIn: "Sign in",
  addKey: "Add a key",
  look: "Look at it",
};

export type AiMarketProps = {
  accounts: readonly MarketAccount[];
  /** What the person does not have, in the order to show it. */
  offers: readonly MarketOffer[];
  /** Begin a sign-in with this company. Given, "sign-in" offers get the button. */
  onSignIn?: (company: string) => void;
  /** Open the product's own key form for this company. */
  onAddKey?: (company: string) => void;
  /** The product's own lines under an account, e.g. what is left of a plan's limits. */
  more?: (account: MarketAccount) => ReactNode;
  labels?: Partial<AiMarketLabels>;
};

/** "$200", "CHF 20", "110.50 CNY": the currency as the company names it. */
export function moneyWords(amount: number, currency: string): string {
  const n = amount.toFixed(2).replace(/\.00$/, "");
  return currency === "USD" ? `$${n}` : currency === "CHF" ? `CHF ${n}` : `${n} ${currency}`;
}

/** A small amount as people say it: "0.1 cent", "8 cents", "$1.20". */
export function smallMoney(usd: number): string {
  if (usd >= 1) return moneyWords(usd, "USD");
  const cents = usd * 100;
  const n = cents >= 1 ? String(Math.round(cents)) : cents.toFixed(1);
  return cents < 0.05 ? "less than 0.1 cent" : `${n} ${n === "1" || cents < 1 ? "cent" : "cents"}`;
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="ck-market-link" href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

export function AiMarket({ accounts, offers, onSignIn, onAddKey, more, labels }: AiMarketProps) {
  const l = { ...DEFAULT_AI_MARKET_LABELS, ...labels };
  const price = (o: MarketOffer) =>
    o.price === undefined
      ? null
      : o.price === null
        ? l.asUsed
        : o.price.amount === 0
          ? l.free
          : l.perMonth(moneyWords(o.price.amount, o.price.currency));
  const balance = (b: MarketBalance): string[] =>
    b.state === "told"
      ? [
          ...b.left.map((x) => l.left(moneyWords(x.amount, x.currency))),
          ...(b.spentThisMonth === undefined ? [] : [l.spent(moneyWords(b.spentThisMonth, "USD"))]),
          ...(b.freeLeftToday === undefined ? [] : [l.freeLeft(b.freeLeftToday)]),
        ]
      : [b.state === "no-answer" ? l.noAnswer : l.notTold];
  return (
    <div className="ck-market">
      <section aria-label={l.yours}>
        <h2>{l.yours}</h2>
        {accounts.length === 0 ? <p className="ck-market-quiet">{l.none}</p> : null}
        <ul>
          {accounts.map((a) => (
            <li key={a.company.id} data-company={a.company.id}>
              <p className="ck-market-head">
                <b>
                  {a.plan?.name ??
                    (a.couldBe?.length
                      ? l.oneOf(a.couldBe.map((o) => o.name).join(", "))
                      : (a.planWord ?? a.company.label))}
                </b>
                {a.plan && price(a.plan) ? <span>{price(a.plan)}</span> : null}
              </p>
              <p className="ck-market-quiet">
                {[
                  a.plan || a.planWord ? a.company.label : null,
                  a.saidBy ? (a.planWord ? l.saidBy(a.saidBy) : l.signedIn) : null,
                  a.hasKey ? l.withKey : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {more?.(a)}
              {a.credits ? (
                <p>
                  {(a.credits.atLeast ? l.creditsAtLeast : l.credits)(
                    moneyWords(a.credits.usd, "USD"),
                  )}{" "}
                  {a.credits.how} <Out href={a.credits.url}>{l.claim}</Out>
                </p>
              ) : null}
              {a.hasKey ? (
                <p className={a.balance.state === "told" ? undefined : "ck-market-quiet"}>
                  {balance(a.balance).join(" · ")}
                </p>
              ) : null}
              <p className="ck-market-pages">
                {(["plan", "limits", "balance", "costs"] as const).map((k) =>
                  a.company.pages[k] ? (
                    <Out key={k} href={a.company.pages[k]}>
                      {l.pages[k]}
                    </Out>
                  ) : null,
                )}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {offers.length ? (
        <section aria-label={l.others}>
          <h2>{l.others}</h2>
          <p className="ck-market-quiet">{l.othersNote}</p>
          <ul>
            {offers.map((o) => {
              const act =
                o.kind === "key" && onAddKey
                  ? { says: l.addKey, go: () => onAddKey(o.company) }
                  : o.reach === "sign-in" && onSignIn
                    ? { says: l.signIn, go: () => onSignIn(o.company) }
                    : null;
              return (
                <li key={o.id} data-offer={o.id}>
                  <p className="ck-market-head">
                    <b>{o.name}</b>
                    {price(o) ? <span>{price(o)}</span> : null}
                  </p>
                  {o.typical ? (
                    <p title={`${o.typical.from.model} – ${o.typical.to.model}`}>
                      {l.question(l.small(o.typical.from.usd), l.small(o.typical.to.usd))}
                    </p>
                  ) : null}
                  {o.credits ? <p>{l.credits(moneyWords(o.credits, "USD"))}</p> : null}
                  {o.note ? <p className="ck-market-quiet">{o.note}</p> : null}
                  <p className="ck-market-pages">
                    {act ? (
                      <button type="button" className="ck-market-act" onClick={act.go}>
                        {act.says}
                      </button>
                    ) : null}
                    <Out href={o.url}>{l.look}</Out>
                    {o.price ? <small>{l.readOn(o.read)}</small> : null}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
