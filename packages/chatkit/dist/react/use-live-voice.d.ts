import { type LiveVoiceLine, type LiveVoiceState, type LiveVoiceTicket } from "../live-voice.js";
/**
 * Thrown by `connect` when the product has no call to give, with words for
 * the person: "Add your own key to talk live." They are shown as they are.
 */
export declare class LiveVoiceUnavailable extends Error {
    constructor(message: string);
}
export type UseLiveVoiceOptions = {
    /**
     * Ask the product's server for a ticket (`createLiveVoiceTicket` there).
     * Reject with `LiveVoiceUnavailable` to say why there is none.
     */
    connect: (signal: AbortSignal) => Promise<LiveVoiceTicket>;
    /** A finished line of the call, in the order it was spoken: for the chat. */
    onLine?: (line: LiveVoiceLine) => void;
    /**
     * End the call when nobody has spoken for this long (`LIVE_VOICE_IDLE_MS`,
     * three minutes, by default). A provider bills an open call by the minute,
     * whether or not anything is said in it.
     */
    idleMs?: number;
};
export type LiveVoiceController = {
    /** False where this device has no microphone, loudspeaker or socket. */
    supported: boolean;
    state: LiveVoiceState;
    /** Open the call. Must run inside a tap: a browser opens a microphone only then. */
    start: () => void;
    end: () => void;
    /** The one big button. While it speaks: cut in. While it listens: mute, and unmute. */
    press: () => void;
};
/**
 * A live call over a provider's speech model: the microphone stays open, the
 * answer is played as it comes, and speaking over it stops it. The rules are
 * `liveVoiceReducer`; the provider's messages are read by
 * `createLiveVoiceReader`; this joins them to a socket, a microphone and a
 * loudspeaker, and shuts all three when the call ends or the screen goes.
 */
export declare function useLiveVoice(opts: UseLiveVoiceOptions): LiveVoiceController;
//# sourceMappingURL=use-live-voice.d.ts.map