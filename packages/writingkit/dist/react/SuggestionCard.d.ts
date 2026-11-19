import { type Suggestion } from "../suggest.js";
export interface SuggestionCardLabels {
    heading: (label: string) => string;
    accept: string;
    reject: string;
    pick: string;
    replaces: string;
    added: string;
    removed: string;
}
export declare const DEFAULT_SUGGESTION_LABELS: SuggestionCardLabels;
/**
 * A proposal from writing help, shown as what changes (or, when most of the
 * text changes, as the new text whole). Both buttons are equal cells: the
 * screen's one primary action stays Publish. Nothing reaches the
 * text until the writer taps "Use this"; "Keep mine" drops it. Options (a few
 * titles) are one list of equal rows, the first chosen. The host applies the
 * choice with `applySuggestion`, which refuses when the text moved on.
 */
export declare function SuggestionCard({ suggestion, onAccept, onReject, busy, labels: overrides, }: {
    suggestion: Suggestion;
    onAccept: (chosen: string) => void;
    onReject: () => void;
    busy?: boolean;
    labels?: Partial<SuggestionCardLabels>;
}): import("react").JSX.Element;
