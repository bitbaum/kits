import { type TranscribeOptions } from "./transcribe.ts";
import { type FieldSchema, type LlmFn, type PrivacyPolicy } from "./types.ts";
export interface IntakeHandlerConfig {
    authorize: (req: Request) => Promise<{
        ok: true;
        userId: string;
    } | {
        ok: false;
        status: 401 | 403 | 429;
    }>;
    policy?: PrivacyPolicy;
    schema?: FieldSchema;
    now?: () => Date;
    zone?: string;
    /** Never used when the effective privacy is local-only. */
    llm?: LlmFn;
    /** ai-kit usage/budget app id, e.g. "SOLON". */
    app?: string;
    /** Server-side engine settings, passed through to transcribe(). */
    transcribe?: Pick<TranscribeOptions, "engine" | "maxBytes" | "timeoutMs" | "localUrl" | "env" | "fetchImpl" | "retainAudio">;
}
/**
 * POST multipart { audio, locale, kind?, extract?: "1", consent?: "1" }.
 * Same-origin checks and rate limits belong to authorize().
 */
export declare function createIntakeHandler(config: IntakeHandlerConfig): (req: Request) => Promise<Response>;
//# sourceMappingURL=handler.d.ts.map