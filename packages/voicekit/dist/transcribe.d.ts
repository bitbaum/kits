import { type Consent, type IntakeKind, type Lang, type Privacy, type PrivacyPolicy, type Transcript } from "./types.ts";
export declare const DEFAULT_MAX_BYTES: number;
export interface TranscribeOptions {
    /** From request.formData(); never a path. */
    audio: Blob;
    filename?: string;
    /** Default "de". */
    lang?: Lang | "auto";
    kind?: IntakeKind;
    privacy?: Privacy;
    consent?: Consent;
    policy?: PrivacyPolicy;
    /** Default "auto": Groq then local (standard), local only (local-only). */
    engine?: "auto" | "groq" | "local";
    /** Default 8 MiB. */
    maxBytes?: number;
    /** Per engine. Default 30s for Groq, 60s for the local server. */
    timeoutMs?: number;
    /** Must be loopback. Default VOICEKIT_LOCAL_URL, else http://127.0.0.1:5111. */
    localUrl?: string;
    env?: Record<string, string | undefined>;
    /** App id for ai-kit's usage log. */
    app?: string;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    /** OFF by default. The only way audio is kept: the caller owns what happens. */
    retainAudio?: (audio: Blob, meta: {
        engine: string;
        bytes: number;
    }) => Promise<void>;
}
export declare function transcribe(options: TranscribeOptions): Promise<Transcript>;
//# sourceMappingURL=transcribe.d.ts.map