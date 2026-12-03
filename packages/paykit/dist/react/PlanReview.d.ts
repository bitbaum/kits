/**
 * The last step before the payment page: what is being bought, what to know
 * about it, which account it goes on, and the terms the buyer agrees to.
 *
 * WHY A STEP AT ALL. A subscription charges again by itself. Saying so on the
 * button's own screen, and asking for a tick that the buyer read it, is what
 * a buyer is owed before a renewing charge (and what the subscription pages
 * people trust already do). The button stays off until every required term
 * is ticked, and says why above it.
 *
 * NO SECOND PLAN BY MISTAKE. When the app says the person already holds a
 * plan that overlaps (`overlap`), the button to buy is replaced by the way to
 * manage the one they have.
 *
 * The app passes words, links and callbacks; it decides which terms exist
 * (never invented here) and what an opt-in switches on.
 */
import { type ReactNode } from "react";
export type ReviewNote = {
    id: string;
    /** One or two characters in the round mark, or an icon. */
    icon?: ReactNode;
    title: string;
    /** One line, always shown. */
    line: string;
    /** More, shown when the row is opened. Without it the row does not open. */
    more?: ReactNode;
};
export type ReviewTerm = {
    id: string;
    /** May hold a link to the terms. */
    label: ReactNode;
    required: boolean;
    defaultChecked?: boolean;
};
export type ReviewOverlap = {
    title: string;
    body: string;
    /** Where the plan they hold is managed. */
    manage?: {
        label: string;
        href?: string;
        onSelect?: () => void | Promise<void>;
        busyLabel?: string;
    };
};
export declare function PlanReview({ step, title, summary, notes, account, terms, requiredHint, confirm, back, overlap, error, className, }: {
    /** «Step 2 of 2». */
    step?: string;
    /** «Review your plan». */
    title: string;
    summary: {
        name: string;
        /** «CHF 12». */
        price: string;
        /** «per month». */
        per: string;
        /** «First 3 months CHF 6, then CHF 12 a month». */
        detail?: string;
        /** «Prices in CHF. VAT is not charged.» — whatever is true for the seller. */
        tax?: string;
    };
    notes?: readonly ReviewNote[];
    account?: {
        label: string;
        value: string;
        hint?: string;
    };
    terms?: readonly ReviewTerm[];
    /** Above the disabled button: «Tick the {n} required boxes to continue». `{n}` is replaced. */
    requiredHint?: string;
    confirm: {
        label: string;
        busyLabel?: string;
        /** Receives every term's state, the optional ones included. */
        onConfirm: (accepted: Record<string, boolean>) => void | Promise<void>;
    };
    back?: {
        label: string;
        href?: string;
        onSelect?: () => void;
    };
    overlap?: ReviewOverlap | null;
    /** Shown when the last confirm did not go through. */
    error?: string | null;
    className?: string;
}): import("react").JSX.Element;
