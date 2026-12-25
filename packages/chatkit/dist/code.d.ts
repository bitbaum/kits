/**
 * Code in an answer, coloured. Not a grammar of any language: comments,
 * strings, numbers, the words most languages share and a name before "(" are
 * what the eye looks for, and they are read the same way in nearly all of
 * them. So it weighs nothing, never fails on a language it does not know, and
 * is right while the code is still being written.
 */
export type CodeToken = {
    kind: "text" | "comment" | "string" | "number" | "keyword" | "name" | "added" | "removed";
    text: string;
};
/** The pieces of `code`, in order; joined they are the code again, letter for letter. */
export declare function codeTokens(code: string, lang?: string): CodeToken[];
/** "ts" as people call it: "TypeScript". An unknown one stays as it was written. */
export declare function languageName(lang: string): string;
//# sourceMappingURL=code.d.ts.map