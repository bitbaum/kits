/**
 * Compose an article from a pile: whatever the writer dumped (notes, a pasted
 * chat, half-sentences, links) becomes one cohesive, titled article, grounded
 * in the pages those links point to and citing them as [S1], [S2], ….
 *
 * WHY HERE
 * --------
 * On 15 Nov 2026 a writer pasted a chat and links into OrangeCat's article
 * brief and was refused; once the length cap was fixed, the draft would still
 * have treated the links as plain text — no product read them. BiasLens had
 * the pieces (a source reader, numbered evidence, citation clean-up, repair
 * once) spread over its investigation and rewrite code. This module is the one
 * copy every product uses.
 *
 * No provider, endpoint or fetch lives here (README "Ownership"): the host
 * passes `read(url)` (ai-kit's `readPage`, or BiasLens's PDF-aware reader) and
 * `complete(messages)` (its ai-kit chain). Everything else — splitting the
 * pile, numbering sources, the prompt contract, checking the answer, dropping
 * citations to sources that do not exist, one repair — is pure and tested here.
 */
export declare const COMPOSE_LIMITS: {
    /** Characters of pile read; past this the pile is clipped (never refused). */
    readonly pile: 60000;
    /** Links read per compose. */
    readonly sources: 8;
    /** Characters of each source given to the model. */
    readonly sourceChars: 8000;
    readonly body: 60000;
    readonly title: 160;
    readonly excerpt: 300;
};
export interface PileParts {
    /** The writer's own words, links removed where they stood alone on a line. */
    notes: string;
    /** Distinct http(s) links in the order they appeared, at most `COMPOSE_LIMITS.sources`. */
    urls: string[];
    /** Links found beyond the limit (not read). */
    skippedUrls: string[];
}
/** Split a dump into the writer's notes and the links to read. */
export declare function splitPile(pile: string): PileParts;
/** What the host's reader returns for one link. */
export type SourceRead = {
    ok: true;
    url: string;
    title?: string;
    text: string;
} | {
    ok: false;
    url: string;
    reason: string;
};
export interface Source {
    /** Citation key, "S1"… */
    key: string;
    url: string;
    title: string;
    text: string;
}
export interface FailedSource {
    url: string;
    /** In words, from the reader ("the site needs a login", "timed out"). */
    reason: string;
}
/** Number the sources that were read; keep the ones that failed, with why. */
export declare function numberSources(reads: readonly SourceRead[]): {
    sources: Source[];
    failed: FailedSource[];
};
export interface ComposeInput {
    /** The writer's notes (from `splitPile`). */
    notes: string;
    sources: readonly Source[];
    /** Output language label, e.g. "English". */
    language?: string;
    /** Host context about the writer: voice samples, profile. Material, not facts to state. */
    voice?: string;
    /** Desired length or style, if the writer said one ("short", "1500 words"). */
    length?: string;
    /** A working title the writer already typed. */
    title?: string;
}
export declare function composeMessages(input: ComposeInput): ({
    role: "system";
    content: string;
} | {
    role: "user";
    content: string;
})[];
export interface ComposedDraft {
    title: string;
    excerpt: string;
    body: string;
    /** Sources the body actually cites, in key order. */
    cited: Source[];
}
/**
 * The model's answer, checked. Citations to keys that are not sources are
 * removed (a made-up [S9] is worse than none); null when it is not an article.
 */
export declare function parseComposeAnswer(raw: string, sources: readonly Source[], fallbackTitle?: string): ComposedDraft | null;
/** Markdown list of the cited sources, to append under the article. */
export declare function sourcesSection(cited: readonly Source[], heading?: string): string;
export type ComposeMessage = ReturnType<typeof composeMessages>[number];
export interface ComposeDeps {
    /** Read one link. Should never throw; a throw is recorded as a failed source. */
    read: (url: string, signal?: AbortSignal) => Promise<SourceRead>;
    /** One model call; returns the raw text, or null when no model answered. */
    complete: (messages: ComposeMessage[], signal?: AbortSignal) => Promise<string | null>;
}
export type ComposeResult = {
    ok: true;
    draft: ComposedDraft;
    sources: Source[];
    failed: FailedSource[];
    skippedUrls: string[];
    /** Model calls made (2 means the first answer was repaired). */
    attempts: number;
} | {
    ok: false;
    /** In words, with what to do next. */
    problem: string;
    failed: FailedSource[];
};
/**
 * The whole flow: split the pile, read the links in parallel, compose, check,
 * repair once. Never throws for a model or reader failure; the result says
 * what happened and what the writer can do.
 */
export declare function composeArticle(pile: string, deps: ComposeDeps, opts?: Omit<ComposeInput, "notes" | "sources"> & {
    signal?: AbortSignal;
}): Promise<ComposeResult>;
