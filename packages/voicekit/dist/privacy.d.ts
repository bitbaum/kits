import type { Consent, IntakeKind, Lang, Privacy, PrivacyPolicy } from "./types.ts";
export declare const DEFAULT_PRIVACY_BY_KIND: Readonly<Record<string, Privacy>>;
export type PrivacyReason = "kind-default" | "policy" | "caller-strict" | "consent" | "no-kind-fail-closed";
/**
 * The effective privacy of one call. A stricter ask from the caller always wins;
 * only the person's on-screen consent moves a local-only kind to standard.
 */
export declare function resolvePrivacy(input: {
    kind?: IntakeKind;
    privacy?: Privacy;
    consent?: Consent;
    policy?: PrivacyPolicy;
}): {
    privacy: Privacy;
    reason: PrivacyReason;
};
/**
 * The shared wording for a product's privacy text. The product shows the note
 * for the mode that actually applies.
 */
export declare const PRIVACY_NOTE: Readonly<Record<Lang, Readonly<Record<Privacy, string>>>>;
//# sourceMappingURL=privacy.d.ts.map