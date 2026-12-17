import { VoicekitError } from "./errors.js";
import { localBase, localTranscribe, oneAtATime } from "./local.js";
import { resolvePrivacy } from "./privacy.js";
import { LANGS, } from "./types.js";
export const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
async function aiKit() {
    try {
        return await import("@bitbaum/ai-kit");
    }
    catch {
        return null;
    }
}
async function viaGroq(o, lang, filename) {
    const env = o.env ?? process.env;
    const ai = await aiKit();
    if (!ai || !ai.speechConfigured(env))
        return null;
    const result = await ai.transcribe({
        audio: o.audio,
        filename,
        language: lang === "auto" ? undefined : lang,
        chain: ai.speechChain(),
        env,
        app: o.app,
        feature: "voicekit",
        timeoutMs: o.timeoutMs ?? 30_000,
        signal: o.signal,
        fetchImpl: o.fetchImpl,
    });
    return {
        text: result.text,
        lang: lang === "auto" ? "" : lang,
        engine: "groq",
        model: result.link.model,
    };
}
async function viaLocal(o, base, lang, filename) {
    const result = await oneAtATime(() => localTranscribe({
        base,
        audio: o.audio,
        filename,
        language: lang,
        timeoutMs: o.timeoutMs ?? 60_000,
        signal: o.signal,
        fetchImpl: o.fetchImpl,
    }), o.signal);
    return {
        text: result.text,
        lang: result.language,
        langProbability: result.language_probability,
        engine: "local",
        model: result.model,
        audioSeconds: result.duration_audio,
    };
}
/** Numbers and names of engines only: never audio, transcript or fields. */
function log(entry) {
    console.info("[voicekit]", JSON.stringify(entry));
}
export async function transcribe(options) {
    const { privacy, reason } = resolvePrivacy(options);
    const engine = options.engine ?? "auto";
    if (privacy === "local-only" && engine === "groq")
        throw new VoicekitError("privacy-refused");
    const lang = options.lang ?? "de";
    if (lang !== "auto" && !LANGS.includes(lang))
        throw new VoicekitError("bad-request");
    const bytes = options.audio.size;
    if (!bytes)
        throw new VoicekitError("empty");
    if (bytes > (options.maxBytes ?? DEFAULT_MAX_BYTES))
        throw new VoicekitError("too-large");
    const base = engine === "groq" ? null : localBase(options.localUrl, options.env ?? process.env);
    const filename = options.filename ?? "take.webm";
    const started = Date.now();
    let heard = null;
    try {
        let groqFailed = false;
        // Groq is reachable from one place only, and only in standard mode.
        if (privacy === "standard" && engine !== "local") {
            try {
                heard = await viaGroq(options, lang, filename);
            }
            catch {
                groqFailed = true;
            }
            if (!heard && engine === "groq") {
                throw new VoicekitError(groqFailed ? "transcription-failed" : "not-configured");
            }
        }
        if (!heard) {
            if (options.signal?.aborted)
                throw new VoicekitError("transcription-failed");
            try {
                heard = await viaLocal(options, base, lang, filename);
            }
            catch (error) {
                const down = error instanceof VoicekitError && error.code === "local-unavailable";
                if (down && groqFailed)
                    throw new VoicekitError("transcription-failed");
                throw error;
            }
        }
    }
    catch (error) {
        const code = error instanceof VoicekitError ? error.code : "transcription-failed";
        log({ bytes, ms: Date.now() - started, outcome: code, privacy });
        throw error instanceof VoicekitError ? error : new VoicekitError("transcription-failed");
    }
    const ai = await aiKit();
    const silent = ai ? ai.looksLikeSilence(heard.text) : !heard.text.trim();
    const processingMs = Date.now() - started;
    log({
        engine: heard.engine,
        model: heard.model,
        bytes,
        ms: processingMs,
        outcome: silent ? "silence" : "ok",
        privacy,
    });
    if (options.retainAudio) {
        // A failing hook must not cost the person their transcript.
        await options
            .retainAudio(options.audio, { engine: heard.engine, bytes })
            .catch(() => log({ bytes, outcome: "retain-failed", privacy }));
    }
    return {
        ...heard,
        text: silent ? "" : heard.text.trim(),
        processingMs,
        privacy,
        privacyReason: reason,
        verbatim: false,
    };
}
//# sourceMappingURL=transcribe.js.map