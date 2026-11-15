/**
 * The one way a person types, shared by `Composer` and `DictationField`.
 *
 * Both boxes carry the same microphone and, when the app asks, the same
 * paperclip: the same sheet (Camera · Photos · Files), the same staging with
 * the same limits and notes, the same paste-to-attach, the same drop, the same
 * strip of staged previews with Remove, and a recording that arrives as a file
 * transcribed into the words rather than staged. Everything here is wiring the
 * two components used to keep twice; it lives once, so they cannot drift.
 *
 * Internal: not exported from the package. The public pieces stay where they
 * were (`AttachMenu`, `useAttachments`, `AttachOptions`).
 */
import type { ClipboardEvent, DragEvent } from "react";
import { type DictationProblem } from "../dictation.js";
import { type AttachOptions, type AttachSource, type AttachmentNotes } from "../attachments.js";
import { type AttachmentsController } from "./use-attachments.js";
import type { DictationController } from "./use-dictation.js";
import { type AttachMenuLabels } from "./AttachMenu.js";
/** The words of the microphone and its take, the same in every box. */
export type TypingVoiceLabels = {
    voice: string;
    voiceStop: string;
    cancelRecording: string;
    confirmRecording: string;
    listening: string;
    transcribing: string;
    dismiss: string;
    /** Re-send a take whose transcription failed (it is kept). */
    retryTake: string;
    dictation: Record<DictationProblem, string>;
};
export declare const DEFAULT_TYPING_VOICE_LABELS: TypingVoiceLabels;
/** The words of the paperclip and its staged files, the same in every box. */
export type TypingAttachLabels = {
    attach: string;
    /** The Camera / Photos / Files sheet the paperclip opens on a phone. */
    attachMenu: Omit<AttachMenuLabels, "attach">;
    remove: (name: string) => string;
    /** Why a file did not attach. */
    attachNotes: AttachmentNotes;
};
export declare const DEFAULT_TYPING_ATTACH_LABELS: TypingAttachLabels;
/** Overrides for the nested attach labels: each note and source optional. */
export type TypingAttachLabelOverrides = {
    attachNotes?: Partial<AttachmentNotes>;
    attachMenu?: Partial<Omit<TypingAttachLabels["attachMenu"], "sources">> & {
        sources?: Partial<TypingAttachLabels["attachMenu"]["sources"]>;
    };
};
/** The nested attach labels with an app's overrides, one level deep each. */
export declare function mergeAttachLabels(defaults: Pick<TypingAttachLabels, "attachNotes" | "attachMenu">, overrides: TypingAttachLabelOverrides | undefined): Pick<TypingAttachLabels, "attachNotes" | "attachMenu">;
export type TypingAttach = {
    /** The paperclip is offered (`attach` is not `false`). */
    on: boolean;
    /** The staged files: the app's controller when it gave one, else the box's own. */
    attachments: AttachmentsController;
    /** The app takes files itself (`attach.take`): nothing is staged here. */
    take: ((files: File[]) => void) | undefined;
    /** Sources and accept for `AttachMenu`, from the app's options. */
    sources: readonly AttachSource[] | undefined;
    accept: Partial<Record<AttachSource, string>> | undefined;
    /** Everything picked, dropped or handed over: staged, taken, or (a
     *  recording, where the microphone has a server leg) transcribed. */
    onFiles: (files: FileList | File[] | null) => void;
    /** Paste-to-attach: a pasted picture (or, with `take`, any pasted file) is
     *  attached; pasted text stays text. */
    onPaste: (e: ClipboardEvent) => void;
    /** A file dragged onto the box is a file picked. */
    onDragOver: (e: DragEvent) => void;
    onDrop: (e: DragEvent) => void;
};
/**
 * The paperclip's behaviour for a box: one implementation for `Composer` and
 * `DictationField`. `controller` is an `AttachmentsController` the APP owns
 * (`useAttachments`), so it can read the staged files at its own submit and
 * clear them after; without one the box stages into its own.
 */
export declare function useTypingAttach({ attach, controller, notes, dictation, voiceOn, disabled, }: {
    attach: boolean | AttachOptions;
    controller?: AttachmentsController;
    notes: Partial<AttachmentNotes>;
    dictation: DictationController;
    /** The microphone is on (not `voice: false`); recordings go to its server leg. */
    voiceOn: boolean;
    disabled: boolean;
}): TypingAttach;
/** The staged files: a thumbnail or a name, each with Remove; and the note
 *  that says why a file did not attach. */
export declare function AttachmentStrip({ attachments, remove, }: {
    attachments: AttachmentsController;
    remove: (name: string) => string;
}): import("react").JSX.Element | null;
/** THE microphone button: one look, one set of states, in every box. */
export declare function MicButton({ dictation, disabled, labels, }: {
    dictation: DictationController;
    disabled: boolean;
    labels: {
        voice: string;
        voiceStop: string;
    };
}): import("react").JSX.Element;
//# sourceMappingURL=typing.d.ts.map