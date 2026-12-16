import type { LlmFn } from "./types.ts";
/**
 * The ai-kit free chain (Groq, then OpenRouter). Imported inside the call, so the
 * package loads without the optional peer.
 */
export declare function aiKitLlm(opts?: {
    app?: string;
    env?: Record<string, string | undefined>;
}): LlmFn;
//# sourceMappingURL=llm.d.ts.map