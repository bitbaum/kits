export type CodeBlockLabels = {
    copyCode: string;
    copied: string;
    code: string;
};
export declare const DEFAULT_CODE_BLOCK_LABELS: CodeBlockLabels;
/**
 * Code in an answer: what language it is, one press to copy exactly the code,
 * and colours for what the eye looks for (`codeTokens`).
 */
export declare function CodeBlock({ code, lang, labels: overrides, }: {
    code: string;
    lang?: string;
    labels?: Partial<CodeBlockLabels>;
}): import("react").JSX.Element;
//# sourceMappingURL=CodeBlock.d.ts.map