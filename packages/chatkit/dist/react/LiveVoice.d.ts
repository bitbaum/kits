import { type ReactNode } from "react";
import type { LiveVoiceEnd } from "../live-voice.js";
import { type UseLiveVoiceOptions } from "./use-live-voice.js";
export type LiveVoiceLabels = {
    title: string;
    /** Under the button, per state: what is happening and what a press does. */
    connecting: string;
    listening: string;
    muted: string;
    speaking: string;
    /** The big button's name for a screen reader. */
    pressConnecting: string;
    pressListening: string;
    pressMuted: string;
    pressSpeaking: string;
    end: string;
    again: string;
    /** Why the call is over. */
    ended: Record<Exclude<LiveVoiceEnd, "ended">, string>;
};
export declare const DEFAULT_LIVE_VOICE_LABELS: LiveVoiceLabels;
export type LiveVoiceProps = UseLiveVoiceOptions & {
    open: boolean;
    onClose: () => void;
    /** Who is being talked to, shown above the button. */
    name?: string;
    /** A line under the call for its whole length: whose key pays, and about how much. */
    note?: ReactNode;
    labels?: Partial<LiveVoiceLabels>;
};
/**
 * A live call, full screen: the same screen as `VoiceMode`, so a product's
 * two ways of talking look like one. Open it from a tap; closing it shuts
 * the microphone, the voice and the connection.
 */
export declare function LiveVoice({ open, onClose, name, note, labels: given, ...opts }: LiveVoiceProps): import("react").JSX.Element;
//# sourceMappingURL=LiveVoice.d.ts.map