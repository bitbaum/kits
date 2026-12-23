export const PAUSE_START = {
    floor: 0.004,
    spokeMs: 0,
    loudMs: 0,
    quietMs: 0,
    at: null,
};
/** Below this it is never speech, however quiet the room. */
const QUIETEST_SPEECH = 0.012;
/** No room is taken to be louder than this: it would hide soft speech. */
const LOUDEST_FLOOR = 0.02;
const OVER_THE_FLOOR = 3;
const FLOOR_RISES_IN_MS = 8000;
const A_KNOCK_MS = 150;
/** This much speech, and there is a take that can end. */
const SPOKE_MS = 250;
export function hearLevel(state, level, at) {
    // A page in the background is woken rarely; one late look is not a long pause.
    const dt = state.at === null ? 0 : Math.min(Math.max(at - state.at, 0), 250);
    const loud = level > Math.max(QUIETEST_SPEECH, state.floor * OVER_THE_FLOOR);
    const room = Math.min(level, LOUDEST_FLOOR);
    const floor = room < state.floor ? room : state.floor + (room - state.floor) * (dt / FLOOR_RISES_IN_MS);
    if (!loud)
        return { ...state, floor, loudMs: 0, quietMs: state.quietMs + dt, at };
    const loudMs = state.loudMs + dt;
    const speech = loudMs >= A_KNOCK_MS;
    return {
        floor,
        loudMs,
        spokeMs: state.spokeMs + (speech ? dt : 0),
        quietMs: speech ? 0 : state.quietMs + dt,
        at,
    };
}
/** True once somebody spoke and has then been quiet for `ms`. */
export function finishedSpeaking(state, ms) {
    return state.spokeMs >= SPOKE_MS && state.quietMs >= ms;
}
/** Loudness of one stretch of samples (RMS). */
export function levelOf(samples) {
    let sum = 0;
    for (let i = 0; i < samples.length; i++)
        sum += (samples[i] ?? 0) ** 2;
    return samples.length ? Math.sqrt(sum / samples.length) : 0;
}
//# sourceMappingURL=pause.js.map