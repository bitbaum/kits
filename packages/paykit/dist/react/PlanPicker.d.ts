/**
 * Choosing a plan: one switch for the tier, what that tier gives, how often
 * to pay, one button, and the fine print under it.
 *
 * WHY IT IS HERE. Every product that sells a subscription needs this screen,
 * and the shape people already know (a segmented switch, two period cards
 * side by side with the yearly saving on one, a single primary button and the
 * renewal terms right under it) is the same for all of them. The app passes
 * words, prices, benefits and where each button goes; the layout, the focus
 * order, the selection and the 320 px behaviour are here, once.
 *
 * WHAT IS COMPUTED, NOT TYPED. A period card prints what it is given; the
 * numbers on it (the year per month, the saving in percent) come from
 * `subscriptionPricing` in `@bitbaum/paykit/plans`, so a page cannot promise
 * a saving the prices do not give.
 *
 * TIERS OF EVERY KIND have the same parts in the same place (name, one line,
 * price, what is in it, one action): a subscription with periods, a free
 * tier, "your own key" (the product's AI is paid by the person's own key,
 * at no charge from the product), "pay as you go" (prepaid credit, with
 * `rates`: what each use costs), or "contact us". Only a subscription has
 * period cards.
 *
 * STYLE comes from `@bitbaum/paykit/styles.css` (`pk-*` classes) and the
 * `--pk-*` variables, which fall back to `--sk-*` and then to the system's
 * own light or dark colours. An app maps them to its tokens once.
 */
import { type ReactNode } from "react";
export type PickerPeriod = {
    /** The app's id for it, handed back to `onSelect`: `month`, `year`. */
    id: string;
    /** «Monthly», «Yearly». */
    label: string;
    /** The price as written, «CHF 12». */
    price: string;
    /** What it is per, «/ month». */
    per: string;
    /** A prominent line, e.g. the intro: «First 3 months CHF 6». */
    highlight?: string;
    /** A quieter line under it, e.g. «CHF 8.25 / month, billed yearly». */
    detail?: string;
    /** A small mark on the card, e.g. «Save 31%». */
    badge?: string;
};
export type PickerRate = {
    /** What is paid for: «A question», «A minute of audio». */
    label: string;
    /** «CHF 0.01». */
    price: string;
    /** «each», «per minute». */
    per?: string;
};
export type PickerAction = 
/** Go somewhere: a sign-up, a settings page, a contact form. */
{
    kind: "link";
    href: string;
    label: string;
}
/** The app's handler; for a tier with periods it receives the chosen period's id. */
 | {
    kind: "button";
    label: string;
    onSelect: (periodId: string | null) => void | Promise<void>;
    busyLabel?: string;
}
/** What the app draws in the action's place (a waitlist form while nothing is on sale). */
 | {
    kind: "custom";
    node: ReactNode;
}
/** The person already has this one. */
 | {
    kind: "current";
    label: string;
};
export type PickerTier = {
    id: string;
    /** In the switch and as the heading. */
    name: string;
    /** Who it is for, in one line. */
    tagline?: string;
    /** On the switch and over the heading: «Recommended». */
    badge?: string;
    /** Without periods: the price line, «CHF 0» or «Contact us». */
    price?: string;
    /** Under that price: «You pay your AI provider directly». */
    per?: string;
    /**
     * Pay as you go: what each use costs, drawn as a short price list under the
     * price line. «Question» «CHF 0.01» «each». The amounts are the app's,
     * written from its prices.
     */
    rates?: readonly PickerRate[];
    /** A heading over the rates: «What it costs». */
    ratesLabel?: string;
    /** How often to pay. Two or more draw period cards. */
    periods?: readonly PickerPeriod[];
    defaultPeriod?: string;
    /** A legend for the period cards, read by screen readers: «Billing period». */
    periodsLabel?: string;
    benefits: readonly string[];
    /** A heading over the benefits: «Included». */
    benefitsLabel?: string;
    action: PickerAction;
    /** Under the button: renewal and cancellation terms, taxes. */
    fine?: ReactNode;
};
export declare function PlanPicker({ tiers, defaultTier, label, className, }: {
    tiers: readonly PickerTier[];
    /** The tier selected first; default the first one. */
    defaultTier?: string;
    /** What the switch chooses, for screen readers: «Plan». */
    label: string;
    className?: string;
}): import("react").JSX.Element | null;
