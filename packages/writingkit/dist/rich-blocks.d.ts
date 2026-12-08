/**
 * Lossless Markdown <-> visual block model shared across every product using
 * `@bitbaum/writingkit` (OrangeCat, BiasLens, Solon).
 *
 * Stored articles stay plain `bip-kit` Markdown (SSOT). Normal writers edit
 * visual blocks — paragraphs, headings, quotes, pull quotes, lists, photos,
 * stat strips, charts, and collapsible "Under the hood" folds — and serialize
 * back cleanly. Anything more exotic (tables, mermaid, math, code) rides in a
 * `raw` block so round-tripping never drops a single character.
 */
export type RichBlock = {
    id: string;
    type: "paragraph";
    text: string;
} | {
    id: string;
    type: "h2";
    text: string;
} | {
    id: string;
    type: "h3";
    text: string;
} | {
    id: string;
    type: "blockquote";
    text: string;
} | {
    id: string;
    type: "pullquote";
    text: string;
    cite?: string;
} | {
    id: string;
    type: "ul";
    items: string[];
} | {
    id: string;
    type: "ol";
    items: string[];
} | {
    id: string;
    type: "image";
    src: string;
    alt: string;
    caption?: string;
} | {
    id: string;
    type: "stats";
    items: {
        value: string;
        label: string;
    }[];
} | {
    id: string;
    type: "chart";
    source: string;
} | {
    id: string;
    type: "deep";
    title: string;
    body: string;
} | {
    id: string;
    type: "hr";
} | {
    id: string;
    type: "raw";
    markdown: string;
};
export type InsertBlockKind = "paragraph" | "h2" | "h3" | "blockquote" | "pullquote" | "ul" | "ol" | "stats" | "chart" | "deep" | "hr";
export declare function makeBlockId(): string;
export declare const DEFAULT_RICH_CHART_SPEC: string;
export declare const INSERT_BLOCK_OPTIONS: ReadonlyArray<readonly [InsertBlockKind, string]>;
export declare function createEmptyParagraph(text?: string): RichBlock;
export declare function createRichBlock(kind: InsertBlockKind): RichBlock;
/** Parse bip-kit Markdown into editable visual blocks. */
export declare function markdownToRichBlocks(markdown: string): RichBlock[];
/** Serialize visual blocks back into canonical bip-kit Markdown. */
export declare function richBlocksToMarkdown(blocks: RichBlock[]): string;
/** Convert inline Markdown (`**bold**`, `*italic*`, `` `code` ``, `[label](url)`) to safe HTML. */
export declare function inlineMarkdownToHtml(md: string): string;
