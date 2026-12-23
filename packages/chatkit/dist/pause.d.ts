/**
 * Knowing when somebody has finished speaking, from loudness alone.
 *
 * A take that ends by itself must never cut a person off, so the rules lean
 * one way: nothing ends before speech was really heard, a knock does not count
 * as speech, and a room too loud to tell leaves the take open for the person
 * to end. What counts as quiet follows the room: the floor falls at once and
 * rises slowly, so a fan that starts is learned and a pause is still a pause.
 *
 * Pure, so the rules are tests; the hook feeds it from the microphone.
 */
export type PauseState = {
    /** The room when nobody speaks (RMS, 0 to 1). */
    floor: number;
    /** Speech heard so far, in ms. */
    spokeMs: number;
    /** This stretch of sound, in ms; short ones are knocks and clicks. */
    loudMs: number;
    /** Quiet since the last speech, in ms. */
    quietMs: number;
    /** When the last level was heard. */
    at: number | null;
};
export declare const PAUSE_START: PauseState;
export declare function hearLevel(state: PauseState, level: number, at: number): PauseState;
/** True once somebody spoke and has then been quiet for `ms`. */
export declare function finishedSpeaking(state: PauseState, ms: number): boolean;
/** Loudness of one stretch of samples (RMS). */
export declare function levelOf(samples: ArrayLike<number>): number;
//# sourceMappingURL=pause.d.ts.map