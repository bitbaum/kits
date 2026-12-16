export type Lang = "de" | "en" | "fr" | "it" | "ru" | "es";
export declare const LANGS: readonly Lang[];
/**
 * standard   : audio may go to Groq, the transcript may go to the ai-kit free chain.
 * local-only : audio only to the local faster-whisper server on loopback;
 *              extraction by rules only. Nothing leaves the box.
 */
export type Privacy = "standard" | "local-only";
/** Filing kinds, same names as Solon's filing kinds. Open set. */
export type IntakeKind = "police_report" | "complaint" | "appeal" | "request" | "law_proposal" | (string & {});
export interface PrivacyPolicy {
    byKind?: Partial<Record<IntakeKind, Privacy>>;
    /** For kinds not named anywhere (default "standard"), and for a call with no kind. */
    fallback?: Privacy;
}
/** The person's on-screen opt-in. Only true when they pressed it in this session. */
export interface Consent {
    externalProcessing?: boolean;
}
export interface Transcript {
    /** "" when silence was detected. */
    text: string;
    lang: string;
    /** Local engine only. */
    langProbability?: number;
    engine: "groq" | "local";
    model: string;
    audioSeconds?: number;
    processingMs: number;
    /** The privacy that was applied, and why. */
    privacy: Privacy;
    privacyReason: string;
    /** Swiss German comes back as Standard German: the words are never verbatim. */
    verbatim: false;
}
export type FieldName = "who" | "what" | "when" | "where";
export declare const FIELD_NAMES: readonly FieldName[];
export interface WhenValue {
    /** As said. */
    text: string;
    /**
     * Only when unambiguous. "YYYY-MM-DD" for precision "day"; a full timestamp
     * with offset for "part-of-day" and "time".
     */
    iso?: string;
    precision?: "day" | "part-of-day" | "time" | "range";
}
export interface ExtractedFields {
    who: string | null;
    what: string | null;
    when: WhenValue | null;
    where: string | null;
    /** 0..1 per field; null fields have 0. */
    confidence: Record<FieldName, number>;
    /** Requested fields the speaker did not give. */
    missing: FieldName[];
    /** The quote from the transcript backing each non-null field. */
    evidence: Partial<Record<FieldName, string>>;
    raw: {
        mode: "llm" | "rules";
        transcript: string;
        modelText?: string;
        link?: string;
        /** Values removed by the evidence guard. */
        dropped?: FieldName[];
    };
}
export interface FieldSchema {
    /** Default: all four. */
    fields?: FieldName[];
    hints?: Partial<Record<FieldName, string>>;
    kind?: IntakeKind;
}
export type LlmFn = (input: {
    system: string;
    user: string;
    maxTokens: number;
    signal?: AbortSignal;
}) => Promise<{
    text: string;
    link?: string;
}>;
//# sourceMappingURL=types.d.ts.map