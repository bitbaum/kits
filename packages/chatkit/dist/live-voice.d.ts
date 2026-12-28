/**
 * Live voice: a spoken conversation with nothing to press. The microphone
 * stays open, the answer starts while the person's last word still hangs in
 * the air, and speaking over it stops it.
 *
 * Voice mode (voice-mode.ts) takes turns: listen, write it down, ask the
 * chat, read the answer. That works on any chat and costs almost nothing,
 * and it feels like a walkie-talkie. Live voice hands the sound itself to a
 * speech model at a provider. It is the provider that hears, answers and
 * decides when a turn is over, so what is here is small: the ticket a server
 * hands a browser, the provider's messages read into a handful of events,
 * and the rules of the call as one pure function. No socket, no microphone
 * and no loudspeaker: those are live-audio.ts and the hook, and everything
 * in this file runs in Node.
 *
 * Two providers speak the protocol read here (the "Realtime" one, over a
 * WebSocket): xAI and OpenAI. They differ in where a session setting sits
 * and in how a browser shows its token; that is all `LIVE_VOICE_PROVIDERS`
 * and the two session builders hold.
 *
 * Whose key pays is the product's decision, made on its server:
 * `createLiveVoiceTicket` takes a key and never sends it to a browser. The
 * browser gets a token that opens one call and is dead minutes later.
 */
export type LiveVoiceProvider = "xai" | "openai";
/** The sample rate both ways: 16-bit mono PCM, as both providers take by default. */
export declare const LIVE_VOICE_RATE = 24000;
/** What a product's server hands the browser to open one call. */
export type LiveVoiceTicket = {
    provider: LiveVoiceProvider;
    /** The provider's WebSocket, model named in it. */
    url: string;
    /** WebSocket subprotocols: how a browser shows the short-lived token. */
    protocols: string[];
    /** The session as the provider is told on connect: instructions, voice, formats. */
    session: Record<string, unknown>;
    /** Unix seconds after which the token opens nothing. */
    expiresAt?: number;
};
type ProviderFacts = {
    /** The REST base, as the provider's chat API has it. */
    base: string;
    /** Used when the product names none and the provider's list gives none. */
    model: string;
    voice: string;
    /** Rough price a minute in US cents, for words on screen; null where it is by the token. */
    centsPerMinute: number | null;
    protocols: (token: string) => string[];
};
export declare const LIVE_VOICE_PROVIDERS: Record<LiveVoiceProvider, ProviderFacts>;
/**
 * The speech model to call, out of the provider's own list of model ids for
 * this key (`GET /models`). A list kept here would be wrong the week it is
 * written; the provider's is not. Takes the provider's "latest" name where
 * it has one, else the newest full-size model, and null when the list holds
 * no speech model (the caller then uses the default and lets the call say).
 */
export declare function pickLiveVoiceModel(provider: LiveVoiceProvider, ids: readonly unknown[]): string | null;
export type LiveVoiceSessionOptions = {
    /** Who the voice is and how it should speak: the chat's own instructions. */
    instructions: string;
    voice?: string;
    /** The language the person speaks, when known ("de", "en"); the provider guesses otherwise. */
    language?: string;
};
/** Spoken answers are short and have no markup; said once here, for every product. */
export declare const LIVE_VOICE_MANNER: string;
/** The session message for a provider. The two differ only in where a setting sits. */
export declare function liveVoiceSession(provider: LiveVoiceProvider, opts: LiveVoiceSessionOptions): Record<string, unknown>;
/** Why a server could not get a ticket. Never carries the key. */
export type LiveVoiceTicketProblem = 
/** The provider does not take this key. */
"key"
/** The key is fine and has no money or no quota left. */
 | "funds"
/** The provider answered and said no for another reason. */
 | "refused"
/** The provider did not answer. */
 | "unreachable";
export declare class LiveVoiceTicketError extends Error {
    readonly problem: LiveVoiceTicketProblem;
    readonly status: number | null;
    constructor(problem: LiveVoiceTicketProblem, status: number | null, detail?: string);
}
export type CreateLiveVoiceTicketOptions = LiveVoiceSessionOptions & {
    provider: LiveVoiceProvider;
    /** The key that pays for the call. Stays on the server. */
    apiKey: string;
    /** The speech model; `pickLiveVoiceModel` or the provider's default otherwise. */
    model?: string;
    /** How long the token can open a call, in seconds. Default 120: the call itself outlives it. */
    seconds?: number;
    /** The provider's REST base, where a product reaches it another way. */
    baseUrl?: string;
    fetch?: typeof fetch;
    signal?: AbortSignal;
};
/**
 * On the product's server: trade a key for a token that opens one call, and
 * say how the call is to be set up. The key goes to the provider and nowhere
 * else; what comes back is safe to hand to the person's browser.
 */
export declare function createLiveVoiceTicket(opts: CreateLiveVoiceTicketOptions): Promise<LiveVoiceTicket>;
/** One finished line of a call, for the chat it belongs to. */
export type LiveVoiceLine = {
    role: "user" | "assistant";
    text: string;
    /** The person spoke over it: this is as far as it got. */
    cut?: boolean;
};
export type LiveVoiceSignal = 
/** The session is set up: the call is on. */
{
    type: "ready";
}
/** The person began to speak. Whatever is being said stops. */
 | {
    type: "speech";
}
/** A piece of the answer's sound: base64 PCM16 at `LIVE_VOICE_RATE`. */
 | {
    type: "audio";
    pcm: string;
}
/** The answer's words so far. */
 | {
    type: "saying";
    text: string;
}
/** The answer is complete; its sound may still be playing. */
 | {
    type: "said";
}
/** A line for the chat, in the order it was spoken. */
 | {
    type: "line";
    line: LiveVoiceLine;
}
/** The provider reports a fault. Most pass; one before `ready` ends the call. */
 | {
    type: "fault";
    code: string;
    message: string;
};
export type LiveVoiceReader = {
    /** Read one message off the socket (the parsed JSON). */
    read: (message: unknown) => LiveVoiceSignal[];
    /** The socket closed: hand over whatever was still held back. */
    close: () => LiveVoiceSignal[];
};
/**
 * Reads the provider's stream into signals, and puts the lines in the order
 * they were spoken. That order is not the order they arrive in: what the
 * person said is written down on the side and often lands after the answer
 * to it has begun. An answer is therefore held until the question before it
 * is known, or known to be lost.
 */
export declare function createLiveVoiceReader(): LiveVoiceReader;
export type LiveVoicePhase = "off" | "connecting" | "listening" | "speaking";
export type LiveVoiceEnd = 
/** The person ended it. */
"ended"
/** The microphone could not be opened, or stopped. */
 | "microphone"
/** The product's server gave no ticket: no key, no money, not allowed. */
 | "unavailable"
/** The provider would not open the call, or dropped it. */
 | "connection"
/** Nobody spoke for a while. A call costs by the minute, so it is not left open. */
 | "idle";
/** A call in which nobody speaks ends after this long, unless the product says otherwise. */
export declare const LIVE_VOICE_IDLE_MS: number;
export type LiveVoiceState = {
    phase: LiveVoicePhase;
    /** Why the call is over, when it is. */
    ended: LiveVoiceEnd | null;
    /** The product's own words for why there is no call, when it gave any. */
    reason: string;
    /** What the person last said. */
    said: string;
    /** What is being said back. */
    answer: string;
    /** The microphone is open and nothing of it is sent. */
    muted: boolean;
};
export type LiveVoiceEvent = {
    type: "start";
} | {
    type: "ready";
}
/** The person began to speak. */
 | {
    type: "speech";
} | {
    type: "heard";
    text: string;
} | {
    type: "saying";
    text: string;
}
/** Sound of the answer started to play. */
 | {
    type: "sound";
}
/** The answer's sound has all been played, or was stopped. */
 | {
    type: "quiet";
} | {
    type: "mute";
    muted: boolean;
} | {
    type: "problem";
    end: Exclude<LiveVoiceEnd, "ended">;
    reason?: string;
} | {
    type: "end";
};
export declare const LIVE_VOICE_OFF: LiveVoiceState;
export declare function liveVoiceReducer(state: LiveVoiceState, event: LiveVoiceEvent): LiveVoiceState;
export {};
//# sourceMappingURL=live-voice.d.ts.map