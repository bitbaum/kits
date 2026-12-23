import { type ReactNode } from "react";
import type { ProviderConnectionsProps } from "./ProviderConnections.js";
import { type ModelCheck, type ModelChoice, type ModelFacts, type ModelPlan, type ModelSheetLabels, type ModelVendor } from "./ModelSheet.js";
/**
 * The whole of "which model answers" for a product's chat, in one call.
 *
 * WHY IT IS HERE. `ModelChip` and `ModelSheet` are the screen. Around them
 * Heidi wrote the rest for itself: where the reader's key is kept, the call
 * that checks it, the call that lists the free models, and what each request
 * carries. Solon then needed the same four (owner, 2026-11-30: "We need to
 * package this stuff. Those all should be options"). They are here once:
 *
 *   const model = useModelOptions({ storageKey: "solon.model", vendors });
 *   <ChatApp headerEnd={model.chip} … />
 *   {model.sheet}
 *   body: JSON.stringify({ messages, ...model.fields() })   // in the transport
 *
 * and the server reads `own` and `prefer` with `@bitbaum/ai-kit/choice`'s
 * `chooseChain`.
 *
 * THE READER'S KEY stays in this browser (localStorage) and travels only with
 * the reader's own questions, to the product's own server. Nothing here sends
 * it anywhere else. A browser that keeps nothing still works for the page it
 * is on.
 */
/** What is kept in the browser: the reader's own key and model, and the free model they picked. */
export type StoredModelChoice = {
    own: ModelChoice | null;
    pick: string;
};
type Store = {
    read: () => StoredModelChoice;
    write: (next: StoredModelChoice) => void;
    subscribe: (listener: () => void) => () => void;
};
/**
 * The store behind one `storageKey`: one per key and page, so the chip in a
 * header, the sheet and a transport all read the same thing. Never throws:
 * storage that is missing, blocked or full degrades to memory for this page.
 */
export declare function modelChoiceStore(storageKey: string): Store;
/**
 * What a request carries so the server can choose: the reader's own key
 * (`own`), or the free model they picked (`prefer`). Empty when neither.
 * For a transport built outside React; inside, use the hook's `fields`.
 */
export declare function modelChoiceFields(storageKey: string): {
    own?: ModelChoice;
    prefer?: string;
};
/** One line under an answer a free model wrote: there is a stronger way, and the button to it. */
export declare function ModelNudge({ text, action, onOpen, }: {
    text: string;
    action: string;
    onOpen: () => void;
}): import("react").JSX.Element;
export type ModelOptions = {
    /** The header button: `<ChatApp headerEnd={model.chip} />`. */
    chip: ReactNode;
    /** The sheet; render it once, anywhere. */
    sheet: ReactNode;
    open: () => void;
    /** The reader's own key and model, if connected. Null until the page has read its storage. */
    own: ModelChoice | null;
    /** The free model the reader picked; "" is automatic. */
    pick: string;
    /** Spread into a request's body: `{ own }`, `{ prefer }` or nothing. */
    fields: () => {
        own?: ModelChoice;
        prefer?: string;
    };
    /**
     * The line under an answer, or null for a reader who already has a stronger
     * model (their own key, or the plan): `renderFooter: () => model.nudge(text, action)`.
     */
    nudge: (text: string, action: string) => ReactNode;
};
export declare function useModelOptions({ storageKey, vendors, checkUrl, freeUrl, check, plan, providerAccess, compareHref, served, format, describe, chipLabel, labels, }: {
    /** Where the choice is kept in this browser, e.g. "solon.model.v1". */
    storageKey: string;
    /** The vendors a key may be for: the product's allowlist (`BYOK_VENDORS` from `@bitbaum/ai-kit/byok`). */
    vendors: readonly ModelVendor[];
    /** The product's route around `checkOwnKey` (`@bitbaum/ai-kit/choice`). Sent `{ vendor, key }`. */
    checkUrl?: string;
    /** The product's route that answers `{ models: string[] }`: what answers without a key. Null: no list. */
    freeUrl?: string | null;
    /** Instead of `checkUrl`: the product's own check. */
    check?: (vendor: string, key: string) => Promise<ModelCheck>;
    /** The product's paid way to a stronger model, if it sells one. */
    plan?: ModelPlan;
    providerAccess?: ProviderConnectionsProps;
    compareHref?: string;
    /** The model that wrote the last answer, so "automatic" still names who answered. */
    served?: string | null;
    format?: (id: string) => string;
    /** What the product knows about a model, shown beside it in the list. */
    describe?: (vendor: string, model: string) => ModelFacts | undefined;
    chipLabel?: string;
    labels?: Partial<ModelSheetLabels>;
}): ModelOptions;
export {};
//# sourceMappingURL=use-model-options.d.ts.map