/**
 * Writing help proposes; the writer decides. A suggestion carries the text it
 * was made from, so accepting it after the writer kept typing cannot overwrite
 * their newer words: `applySuggestion` answers `null` and the host says so.
 */
export type SuggestionField = "title" | "excerpt" | "body";
export interface Suggestion {
    readonly id: string;
    readonly field: SuggestionField;
    /** What the help was asked to do, in the writer's words ("Make it clearer"). */
    readonly label: string;
    /** The text it replaces: the whole field, or the part from `start` to `end`. */
    readonly before: string;
    readonly after: string;
    /** A part of the field (a selection, or an insertion point when start === end). */
    readonly start?: number;
    readonly end?: number;
    /** Several options to pick from (titles); `after` is the first. */
    readonly options?: readonly string[];
}
export type SuggestionFields = Record<SuggestionField, string>;
/**
 * The fields with the suggestion applied, or `null` when the text it was made
 * from is no longer there (the writer changed it in the meantime).
 */
export declare function applySuggestion(fields: SuggestionFields, suggestion: Suggestion, chosen?: string): SuggestionFields | null;
export type DiffPart = {
    kind: "same" | "added" | "removed";
    text: string;
};
/** Above this many words on a side, the diff is shown as removed + added. */
export declare const DIFF_WORD_LIMIT = 1500;
/**
 * A word-level diff for showing a suggestion: what goes, what comes. Plain
 * LCS on words with whitespace kept, so joining every part except `removed`
 * gives `after` exactly, and every part except `added` gives `before`.
 */
export declare function wordDiff(before: string, after: string): DiffPart[];
/**
 * Whether a diff is really a rewrite: more than half of the old text goes.
 * Then strike-through noise helps nobody; show the new text whole.
 */
export declare function isRewrite(parts: readonly DiffPart[]): boolean;
