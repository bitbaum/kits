import { VoicekitError } from "./errors.js";
/**
 * The ai-kit free chain (Groq, then OpenRouter). Imported inside the call, so the
 * package loads without the optional peer.
 */
export function aiKitLlm(opts = {}) {
    return async ({ system, user, maxTokens, signal }) => {
        const env = opts.env ?? process.env;
        const ai = await import("@bitbaum/ai-kit");
        const chain = ai.usableChain(ai.freeChain(), env);
        if (!chain.length)
            throw new VoicekitError("not-configured");
        const result = await ai.complete({
            chain,
            env,
            app: opts.app,
            feature: "voicekit",
            messages: [
                { role: "system", content: system },
                { role: "user", content: user },
            ],
            maxTokens,
            temperature: 0.1,
            signal,
        });
        return { text: result.text, link: result.id };
    };
}
//# sourceMappingURL=llm.js.map