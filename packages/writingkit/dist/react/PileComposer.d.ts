import { type ComposerVoice } from "@bitbaum/chatkit/react";
import { type FailedSource, type PileItem } from "../compose.js";
/**
 * AI-first writing: the writer throws everything in — typed or spoken thoughts,
 * a pasted chat, links, documents, pictures — and asks for the article. No
 * title first, no clicking through tools. The model call, the link reader and
 * the picture store belong to the app (`transport`); the pile, its checks and
 * the one primary action belong here, so every product writes the same way.
 *
 * The result goes to the app (`onComposed`), which opens it in
 * `ArticleComposer` for changes, previews and publishing.
 */
export interface PileResult {
    title: string;
    excerpt?: string;
    body: string;
    /** Links that could not be read, with why. */
    failed?: FailedSource[];
}
export interface PileTransport {
    /** Compose the article; resolve `{ problem }` to say what to do instead. */
    compose: (items: PileItem[], options: {
        signal: AbortSignal;
    }) => Promise<PileResult | {
        problem: string;
    }>;
    /**
     * Store a picture; resolve its served address. Throw an Error whose message
     * says why (too large, wrong format) and it is shown to the writer.
     * Omit to accept no pictures.
     */
    uploadImage?: (file: File) => Promise<{
        src: string;
        description?: string;
    } | null>;
    /** Text of a PDF or other document the browser cannot read itself. */
    extractText?: (file: File) => Promise<string | null>;
}
export interface PileLabels {
    title: string;
    help: string;
    field: string;
    placeholder: string;
    add: string;
    links: string;
    remove: string;
    write: string;
    writing: string;
    cancel: string;
    needSomething: string;
    failed: string;
    unreadable: string;
    /** A picture that could not be stored, when the app gave no reason. */
    uploadFailed: string;
    tooMany: string;
}
export declare const DEFAULT_PILE_LABELS: PileLabels;
export interface PileComposerProps {
    transport: PileTransport;
    onComposed: (result: PileResult) => void;
    /** The microphone; `false` hides it. */
    voice?: ComposerVoice | false;
    labels?: Partial<PileLabels>;
}
export declare function PileComposer({ transport, onComposed, voice, labels: custom, }: PileComposerProps): import("react").JSX.Element;
