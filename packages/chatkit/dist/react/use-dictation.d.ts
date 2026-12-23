import { type DictationPreference, type DictationProblem } from "../dictation.js";
export type DictationStatus = "idle" | "listening" | "transcribing";
export type UseDictationOptions = {
    /** Receives what was said, once, when the take ends. */
    onText: (text: string) => void;
    /** BCP-47 language for the browser recogniser. Defaults to the page's
     *  `<html lang>`, then the browser's. The server leg receives its first part
     *  as `locale` and may detect the language itself. */
    lang?: string;
    /** Which path first. Default `server` when there is a server leg (the take
     *  lasts until the person presses done), `browser` when there is not. The
     *  browser recogniser is free and instant but ends the take at the first
     *  pause on Android. Each falls back to the other when it cannot work. */
    prefer?: DictationPreference;
    /** Server leg: POST multipart `{ audio, locale }` → `{ text }`. */
    transcribeUrl?: string;
    /** Or bring your own server leg (a widget token, a different body). */
    transcribe?: (audio: Blob, locale: string) => Promise<string>;
    /** Show the server's own sentence beside the problem. Off by default: a
     *  server's words are in the server's language, not the page's. Turn on only
     *  when the server's text is localized. */
    showServerDetail?: boolean;
    /**
     * End a recording by itself once the person has spoken and then been quiet
     * for this long. Off by default: the take lasts until they press done. Read
     * while the take runs, so it can be off for as long as a key is held. 1500
     * suits a short wish; give a long thought more. A room too loud to tell, or a
     * browser without Web Audio, leaves it to the person as before.
     */
    endAfterPauseMs?: number | null;
    maxRecordingMs?: number;
    /** Largest recording `transcribeFile` will upload. */
    maxAudioFileBytes?: number;
    /** Where a dead recogniser is remembered (localStorage). `null` to never
     *  store anything on the device. */
    rememberKey?: string | null;
};
export type DictationController = {
    /** False only when neither path can work here — the mic is then hidden. */
    supported: boolean;
    status: DictationStatus;
    /** When the current take began (ms epoch), for the timer. */
    startedAt: number | null;
    /**
     * What has been heard so far, while the take is live — the browser
     * recogniser's running transcript, finals then the current guess. Empty
     * when nothing has been heard yet or no recogniser runs here. A preview:
     * on the server leg the server's words are what is delivered.
     */
    liveText: string;
    problem: DictationProblem | null;
    /** The server's own words for a failed transcription ("busy, try again in a
     *  moment"), when it gave any. Shown beside the problem, never instead. */
    problemDetail: string | null;
    /** A take whose transcription failed is KEPT: `retry` sends it again, so
     *  the person does not have to say it all a second time. */
    canRetry: boolean;
    retry: () => Promise<void>;
    clearProblem: () => void;
    start: () => void;
    /** End the take and deliver what was said. */
    stop: () => void;
    /** End the take and throw it away. */
    cancel: () => void;
    toggle: () => void;
    /** True when a recording that already exists can be transcribed here —
     *  that is, when there is a server leg. Needs no microphone. */
    canTranscribeFile: boolean;
    /** A recording handed over as a file (a voice memo, a taped meeting): the
     *  server transcribes it and the words are delivered like a mic take.
     *  Resolves when the words have landed or the problem has been shown. */
    transcribeFile: (audio: Blob) => Promise<void>;
};
/**
 * Speaking instead of typing — with a microphone that is never a dead button.
 *
 * With a server leg, a press RECORDS until the person presses done and the
 * server transcribes (`dictationLeg`). Without one, or with `prefer:
 * "browser"`, the browser recogniser listens; when it is missing, or accepts
 * `start()` and then says nothing (heidi measured nine silent seconds on a
 * real Chromium), the same press records instead. A
 * failure always ends as a `problem` the composer shows in words.
 *
 * Every microphone track is stopped on every exit path. A mic left open on
 * someone's device because a request failed is the worst bug a chat can have.
 */
export declare function useDictation(opts: UseDictationOptions): DictationController;
//# sourceMappingURL=use-dictation.d.ts.map