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
export type MarketBalance = {
    state: "told";
    left: readonly {
        amount: number;
        currency: string;
    }[];
    spentThisMonth?: number;
    freeLeftToday?: number;
} | {
    state: "no-answer";
} | {
    state: "not-told";
    page?: string;
};
export type MarketAccount = {
    company: {
        id: string;
        label: string;
        pages: {
            plan?: string;
            limits?: string;
            balance?: string;
            costs?: string;
        };
    };
    plan: MarketOffer | null;
    /** The plans it can be, when the tool's word means several. */
    couldBe?: readonly MarketOffer[];
    planWord: string | null;
    saidBy: string | null;
    hasKey: boolean;
    credits: {
        usd: number;
        atLeast?: boolean;
        how: string;
        url: string;
    } | null;
    balance: MarketBalance;
};
export type MarketOffer = {
    id: string;
    company: string;
    name: string;
    kind: "free" | "plan" | "key";
    price?: {
        amount: number;
        currency: string;
    } | null;
    credits?: number;
    reach: string;
    note?: string;
    url: string;
    read: string;
    /** What one question costs with a key, from the cheapest model to the dearest. */
    typical?: {
        from: {
            model: string;
            usd: number;
        };
        to: {
            model: string;
            usd: number;
        };
    };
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
    pages: {
        plan: string;
        limits: string;
        balance: string;
        costs: string;
    };
    question: (from: string, to: string) => string;
    /** A small amount in dollars, as people say it in this language. */
    small: (usd: number) => string;
    signIn: string;
    addKey: string;
    look: string;
};
export declare const DEFAULT_AI_MARKET_LABELS: AiMarketLabels;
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
export declare function moneyWords(amount: number, currency: string): string;
/** A small amount as people say it: "0.1 cent", "8 cents", "$1.20". */
export declare function smallMoney(usd: number): string;
export declare function AiMarket({ accounts, offers, onSignIn, onAddKey, more, labels }: AiMarketProps): import("react").JSX.Element;
//# sourceMappingURL=AiMarket.d.ts.map