/**
 * The browser side, headless. Audio is a Blob in memory: no storage, no object
 * URL, and nothing is uploaded until the app calls sendRecording().
 */
import { VoicekitError, type VoicekitErrorCode } from "./errors.ts";
import type { Consent, ExtractedFields, IntakeKind, Transcript } from "./types.ts";
export { VoicekitError, type VoicekitErrorCode };
export interface RecorderState {
    status: "idle" | "asking" | "recording" | "stopped" | "error";
    ms: number;
    /** 0..1, for a meter. */
    level: number;
    problem?: "mic" | "unsupported" | "too-long";
}
export interface Recorder {
    state(): RecorderState;
    subscribe(fn: (s: RecorderState) => void): () => void;
    start(): Promise<void>;
    stop(): Promise<Blob>;
    cancel(): void;
}
export declare function createRecorder(opts?: {
    maxMs?: number;
    mimeCandidates?: string[];
}): Recorder;
/** Upload one take to the app's own route. Call it from the person's own action. */
export declare function sendRecording(input: {
    audio: Blob;
    endpoint: string;
    locale: string;
    kind?: IntakeKind;
    extract?: boolean;
    consent?: Consent;
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
}): Promise<{
    transcript: Transcript;
    fields?: ExtractedFields;
}>;
//# sourceMappingURL=client.d.ts.map