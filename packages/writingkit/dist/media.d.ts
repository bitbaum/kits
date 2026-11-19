/**
 * Where a picture or a chart would help a reader, read from the text alone.
 * An article that works with numbers gets a chart proposed beside the
 * paragraph that carries them; one that does not gets an illustration. This is
 * the cheap, local first answer; a model may refine it, never replace the rule
 * that a chart draws only numbers the writer wrote.
 */
export interface MediaParagraph {
    /** Index among the article's prose paragraphs (fences and images skipped). */
    readonly index: number;
    /** Offset in the body just after the paragraph: where a block would go. */
    readonly end: number;
    readonly text: string;
    /** Numbers that are not years on their own (2024 in "in 2024" counts as a label). */
    readonly figures: number;
}
export type MediaHint = {
    readonly kind: "chart";
    readonly paragraph: MediaParagraph;
} | {
    readonly kind: "illustration";
    readonly paragraph: MediaParagraph | null;
};
/** The prose paragraphs of a Markdown body with their positions. */
export declare function proseParagraphs(body: string): MediaParagraph[];
/** Three figures in one paragraph is a comparison a reader would rather see. */
export declare const CHART_FIGURE_THRESHOLD = 3;
export declare function suggestMedia(body: string): MediaHint;
/** Whether the text holds enough numbers for a chart at all. */
export declare function hasChartableNumbers(body: string): boolean;
