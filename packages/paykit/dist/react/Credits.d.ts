/**
 * Prepaid credit on screen: the balance, buying more, buying more
 * automatically, and what it was spent on.
 *
 * WHY IT IS HERE. Every product that charges by use needs these four, and
 * the shape people know from pay-as-you-go services (a balance with one
 * button to add to it, a few amounts to pick from, the fee written out before
 * paying, a threshold and an amount for automatic top-up, a list of what was
 * spent that can be narrowed to one key) is the same for all of them. The
 * app passes words and its own handlers; the layout, focus order and 320 px
 * behaviour are here, once, styled by `@bitbaum/paykit/styles.css`.
 *
 * WHAT IS COMPUTED, NOT TYPED. Amounts are `Money` in the smallest unit and
 * are written with `formatMoney`; the fee and the total are `topUpQuote` from
 * `@bitbaum/paykit/credits`, from the fee rule the app passes per way of
 * paying. A page cannot show a fee the rule does not charge.
 */
import { type ReactNode } from "react";
import type { Money } from "../checkout/types.js";
import { type CreditEntry, type CreditKind } from "../credits/ledger.js";
import { type FeeRule, type TopUpQuote } from "../credits/quote.js";
type Format = (money: Money) => string;
export type CreditAction = {
    label: string;
    href?: string;
    onSelect?: () => void | Promise<void>;
};
/** The balance, what is reserved, a word when it is low or below zero, and the way to add to it. */
export declare function CreditBalance({ label, balance, held, heldLabel, low, negative, action, locale, format, className, }: {
    /** «Credits». */
    label: string;
    balance: Money;
    /** Reserved by uses still running. */
    held?: Money;
    /** «reserved». */
    heldLabel?: string;
    /** Below `below` (smallest unit) the balance is marked low and `message` shown. */
    low?: {
        below: number;
        message: ReactNode;
    };
    /** Shown when the balance is below zero: uses are refused until it is topped up. */
    negative?: ReactNode;
    /** «Add credits». */
    action?: CreditAction;
    locale?: string;
    format?: Format;
    className?: string;
}): import("react").JSX.Element;
export type TopUpRail = {
    /** The app's id for it, handed back in the quote: `card`, `bitcoin`. */
    id: string;
    /** «Card or TWINT», «Bitcoin». */
    label: string;
    /** The purchase fee on this rail. Null: none. */
    fee?: FeeRule | null;
    /** One quiet line under the choice: «Not refundable». */
    note?: string;
};
export type TopUpChoice = {
    amount: number;
    rail: string;
    quote: TopUpQuote;
    saveForAutoTopUp: boolean;
};
/** Buying credit: an amount (a few choices and, optionally, one typed), a way to pay, the fee and total, one button. */
export declare function TopUp({ title, currency, amounts, defaultAmount, amountLabel, custom, rails, railLabel, defaultRail, mode, minimum, maximum, words, save, onPay, fine, error, locale, format, className, }: {
    title?: string;
    /** The credit currency. */
    currency: string;
    /** The choices, in the smallest unit. */
    amounts: readonly number[];
    defaultAmount?: number;
    /** «Amount». */
    amountLabel: string;
    /** A field for another amount: «Other amount». */
    custom?: {
        label: string;
        placeholder?: string;
    };
    rails: readonly TopUpRail[];
    /** «Pay with». */
    railLabel: string;
    defaultRail?: string;
    /** `added` (default): the fee is on top; `included`: it comes out of the credit. */
    mode?: "added" | "included";
    minimum?: number;
    maximum?: number;
    words: {
        /** «Credit». */
        credit: string;
        /** «Purchase fee». */
        fee: string;
        /** «Total». */
        total: string;
        /** The button. `{total}` is replaced with the total. «Pay {total}». */
        pay: string;
        busy?: string;
        /** Why the amount cannot be bought; `{limit}` is replaced. */
        belowMinimum?: string;
        aboveMaximum?: string;
        invalid?: string;
    };
    /** A box to save the method for automatic top-up. */
    save?: {
        label: ReactNode;
        defaultChecked?: boolean;
    };
    onPay: (choice: TopUpChoice) => void | Promise<void>;
    fine?: ReactNode;
    error?: ReactNode;
    locale?: string;
    format?: Format;
    className?: string;
}): import("react").JSX.Element;
export type AutoTopUpSettings = {
    enabled: boolean;
    threshold: number;
    amount: number;
};
/** Automatic top-up: on or off, below which balance, how much, with which saved method. */
export declare function AutoTopUp({ title, currency, enabled, threshold, amount, thresholds, amounts, words, method, fee, status, onSave, locale, format, className, }: {
    title?: string;
    currency: string;
    enabled: boolean;
    threshold: number;
    amount: number;
    /** Choices, smallest unit. */
    thresholds: readonly number[];
    amounts: readonly number[];
    words: {
        /** «Top up automatically». */
        enable: string;
        /** «When the balance falls below». */
        threshold: string;
        /** «Add». */
        amount: string;
        /** «Save». */
        save: string;
        busy?: string;
        /** The rule in a sentence; {threshold}, {amount} and {total} are replaced. «Below {threshold} we add {amount} and charge {total}.» */
        summary?: string;
        /** Shown instead of the settings when no method is saved: «Top up once by card and tick "save" to turn this on.» */
        noMethod?: ReactNode;
    };
    /** The saved method: «Visa ending 4242», and where to change it. Null: none saved. */
    method: {
        label: string;
        change?: CreditAction;
    } | null;
    /** The fee rule of the saved method's rail, for the total in the summary. */
    fee?: FeeRule | null;
    /** The last attempt, in the app's words: «The last top-up was declined». */
    status?: {
        tone: "ok" | "warning";
        text: ReactNode;
    };
    onSave: (settings: AutoTopUpSettings) => void | Promise<void>;
    locale?: string;
    format?: Format;
    className?: string;
}): import("react").JSX.Element;
/** What credit was bought and spent on, newest first, narrowed to one key or one kind. */
export declare function CreditActivity({ title, entries, kinds, keys, words, describe, locale, format, dateFormat, limit, className, }: {
    title?: string;
    /** The account's entries, in any order the ledger gives (oldest first). */
    entries: readonly CreditEntry[];
    /** A word for each kind shown: { top_up: «Top-up», charge: «Use», … }. Kinds without a word are not offered as a filter. */
    kinds: Partial<Record<CreditKind, string>>;
    /** The spending keys to filter by, with their names. */
    keys?: readonly {
        id: string;
        label: string;
    }[];
    words: {
        kind: string;
        key?: string;
        all: string;
        empty: ReactNode;
    };
    /** What one row was for (the model, the feature). Default: nothing beyond the kind. */
    describe?: (entry: CreditEntry) => ReactNode;
    locale?: string;
    format?: Format;
    dateFormat?: Intl.DateTimeFormatOptions;
    limit?: number;
    className?: string;
}): import("react").JSX.Element;
export {};
