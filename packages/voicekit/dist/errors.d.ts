export type VoicekitErrorCode = "too-large" | "empty" | "not-configured" | "local-unavailable" | "transcription-failed" | "privacy-refused" | "extraction-failed" | "bad-request" | "busy" | "unauthorized";
export declare function isVoicekitErrorCode(value: unknown): value is VoicekitErrorCode;
/** A code and a status, never a sentence for the person: the app owns the words. */
export declare class VoicekitError extends Error {
    code: VoicekitErrorCode;
    status: number;
    constructor(code: VoicekitErrorCode, status?: number);
}
//# sourceMappingURL=errors.d.ts.map