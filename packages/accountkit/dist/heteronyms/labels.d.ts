import type { HeteronymKind } from "./types.js";
export interface HeteronymLabels {
    title: string;
    lede: string;
    rootBadge: string;
    currentBadge: string;
    switchAction: string;
    switching: string;
    createTitle: string;
    nameLabel: string;
    namePlaceholder: string;
    kindLabel: string;
    noteLabel: string;
    notePlaceholder: string;
    createAction: string;
    creating: string;
    removeAction: string;
    confirmRemove: string;
    cancelAction: string;
    handoverAction: string;
    handoverReady: string;
    copyLink: string;
    copied: string;
    cancelHandover: string;
    signOutAll: string;
    kinds: Record<HeteronymKind, string>;
    errors: {
        loadFailed: string;
        createFailed: string;
        switchFailed: string;
        removeFailed: string;
        handoverFailed: string;
        limitReached: string;
        emailTaken: string;
        handoverInvalid: string;
    };
    accept: {
        title: string;
        lede: string;
        emailLabel: string;
        nameLabel: string;
        submit: string;
        submitting: string;
        done: string;
        signInLink: string;
        invalid: string;
        loading: string;
    };
}
export declare const DEFAULT_HETERONYM_LABELS: HeteronymLabels;
export declare function heteronymLabelsFor(locale?: string, options?: {
    informal?: boolean;
}): HeteronymLabels;
//# sourceMappingURL=labels.d.ts.map