/**
 * Brings a stream of samples down to a lower rate, piece by piece. Each
 * output sample is the mean of the input samples it covers, which is also
 * the low-pass a voice needs. What is left over at the end of a piece is
 * carried into the next, so the pieces join without a click.
 */
export declare function createDownsampler(from: number, to: number): (input: Float32Array) => Float32Array;
/** Samples in -1…1 as base64 of 16-bit little-endian PCM. */
export declare function pcm16ToBase64(samples: Float32Array): string;
/** Base64 of 16-bit little-endian PCM as samples in -1…1. A stray last byte is dropped. */
export declare function pcm16FromBase64(text: string): Float32Array;
/** True where a live call can run at all: a microphone, a loudspeaker and a socket. */
export declare function liveVoiceSupported(): boolean;
export type LiveMic = {
    /** Close the microphone. The browser's recording light goes out. */
    stop: () => void;
};
export type LiveMicOptions = {
    /** A piece of sound: base64 PCM16 at `rate`, about `pieceMs` long. */
    onPiece: (pcm: string) => void;
    /** The microphone ended by itself (unplugged, taken by a call). */
    onLost?: () => void;
    rate?: number;
    pieceMs?: number;
};
/**
 * Opens the microphone and hands over what it hears. Call it inside a tap:
 * a browser asks for the microphone only then.
 *
 * The browser's echo cancelling is asked for, so the voice answering through
 * the loudspeaker is not heard as the person speaking. The audio graph runs
 * at the device's own rate and is brought down here: a graph forced to
 * another rate than its microphone does not start in Firefox.
 */
export declare function openLiveMic(opts: LiveMicOptions): Promise<LiveMic>;
export type LivePlayer = {
    /** Queue a piece (base64 PCM16) behind what is playing. */
    play: (pcm: string) => void;
    /** Fall silent now and forget what was queued. */
    stop: () => void;
    /** Stop and let the device go. */
    close: () => void;
};
export type LivePlayerOptions = {
    /** Sound started after silence. */
    onSound?: () => void;
    /** Everything queued has been played, or was stopped. */
    onQuiet?: () => void;
    rate?: number;
};
/**
 * Plays the pieces of an answer end to end. Make it inside a tap, or a phone
 * keeps it muted. `stop` is what makes speaking over an answer work: the
 * sound ends at once, not when the piece does.
 */
export declare function createLivePlayer(opts?: LivePlayerOptions): LivePlayer;
//# sourceMappingURL=live-audio.d.ts.map