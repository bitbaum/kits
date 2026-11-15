"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { DEFAULT_DICTATION_MESSAGES, isAudioFile } from "../dictation.js";
import { DEFAULT_ATTACHMENT_NOTES, } from "../attachments.js";
import { useAttachments } from "./use-attachments.js";
import { DEFAULT_ATTACH_MENU_LABELS } from "./AttachMenu.js";
import { IconFile, IconMic, IconSpinner, IconX } from "./icons.js";
export const DEFAULT_TYPING_VOICE_LABELS = {
    voice: "Speak instead of typing",
    voiceStop: "Stop recording",
    cancelRecording: "Cancel recording",
    confirmRecording: "Done — use what I said",
    listening: "Listening…",
    transcribing: "Transcribing…",
    dismiss: "Dismiss",
    retryTake: "Try again",
    dictation: DEFAULT_DICTATION_MESSAGES,
};
export const DEFAULT_TYPING_ATTACH_LABELS = {
    attach: DEFAULT_ATTACH_MENU_LABELS.attach,
    attachMenu: {
        title: DEFAULT_ATTACH_MENU_LABELS.title,
        close: DEFAULT_ATTACH_MENU_LABELS.close,
        sources: DEFAULT_ATTACH_MENU_LABELS.sources,
    },
    remove: (name) => `Remove ${name}`,
    attachNotes: DEFAULT_ATTACHMENT_NOTES,
};
/** The nested attach labels with an app's overrides, one level deep each. */
export function mergeAttachLabels(defaults, overrides) {
    return {
        attachNotes: { ...defaults.attachNotes, ...overrides?.attachNotes },
        attachMenu: {
            ...defaults.attachMenu,
            ...overrides?.attachMenu,
            sources: { ...defaults.attachMenu.sources, ...overrides?.attachMenu?.sources },
        },
    };
}
/**
 * The paperclip's behaviour for a box: one implementation for `Composer` and
 * `DictationField`. `controller` is an `AttachmentsController` the APP owns
 * (`useAttachments`), so it can read the staged files at its own submit and
 * clear them after; without one the box stages into its own.
 */
export function useTypingAttach({ attach, controller, notes, dictation, voiceOn, disabled, }) {
    const options = typeof attach === "object" ? attach : undefined;
    const own = useAttachments(options ?? {}, notes);
    const attachments = controller ?? own;
    const on = attach !== false;
    const take = options?.take;
    // The paperclip takes recordings too (through Files), when there is
    // somewhere to send them. A voice memo is not an attachment the model reads —
    // it is words the person said, so it goes to the same server leg as the mic
    // and lands in the box. Recordings are transcribed in the order picked;
    // everything else is staged.
    const takesAudio = voiceOn && dictation.canTranscribeFile;
    const onFiles = (files) => {
        if (!files)
            return;
        const all = Array.from(files);
        if (all.length === 0)
            return;
        if (take) {
            take(all);
            return;
        }
        const audio = takesAudio ? all.filter(isAudioFile) : [];
        const rest = all.filter((f) => !audio.includes(f));
        if (rest.length > 0)
            attachments.addFiles(rest);
        if (audio.length > 0) {
            void (async () => {
                for (const file of audio)
                    await dictation.transcribeFile(file);
            })();
        }
    };
    const onPaste = (e) => {
        if (!on)
            return;
        if (take) {
            // Whatever the clipboard holds as a file is the app's to take;
            // pasted text stays text.
            const pasted = Array.from(e.clipboardData.files);
            if (pasted.length > 0) {
                e.preventDefault();
                take(pasted);
            }
            return;
        }
        if (attachments.addFromPaste(e))
            e.preventDefault();
    };
    // Only files are taken; dragged text lands in the text box as the browser
    // always did.
    const onDragOver = (e) => {
        if (on && !disabled && e.dataTransfer.types.includes("Files"))
            e.preventDefault();
    };
    const onDrop = (e) => {
        if (!on || disabled || e.dataTransfer.files.length === 0)
            return;
        e.preventDefault();
        onFiles(e.dataTransfer.files);
    };
    return {
        on,
        attachments,
        take,
        sources: options?.sources,
        accept: options?.accept,
        onFiles,
        onPaste,
        onDragOver,
        onDrop,
    };
}
/** The staged files: a thumbnail or a name, each with Remove; and the note
 *  that says why a file did not attach. */
export function AttachmentStrip({ attachments, remove, }) {
    if (attachments.attachments.length === 0 && !attachments.note)
        return null;
    return (_jsxs("div", { className: "ck-attach-strip", children: [attachments.attachments.map((a) => {
                const key = attachments.keyOf(a);
                return (_jsxs("div", { className: "ck-attach-item", children: [a.kind === "image" && a.previewUrl ? (_jsx("img", { src: a.previewUrl, alt: a.name, className: "ck-attach-thumb" })) : (_jsxs("span", { className: "ck-attach-file", children: [_jsx(IconFile, {}), _jsx("span", { className: "ck-truncate", children: a.name })] })), _jsx("button", { type: "button", className: "ck-attach-remove", onClick: () => attachments.remove(key), "aria-label": remove(a.name), title: remove(a.name), children: _jsx(IconX, {}) })] }, key));
            }), attachments.note && (_jsx("button", { type: "button", className: "ck-note", onClick: attachments.clearNote, children: attachments.note }))] }));
}
/** THE microphone button: one look, one set of states, in every box. */
export function MicButton({ dictation, disabled, labels, }) {
    const listening = dictation.status === "listening";
    const transcribing = dictation.status === "transcribing";
    return (_jsx("button", { type: "button", className: listening ? "ck-icon-btn ck-mic ck-mic-on" : "ck-icon-btn ck-mic", onClick: dictation.toggle, disabled: disabled || transcribing, "aria-label": listening ? labels.voiceStop : labels.voice, "aria-pressed": listening, title: listening ? labels.voiceStop : labels.voice, children: transcribing ? _jsx(IconSpinner, {}) : _jsx(IconMic, {}) }));
}
//# sourceMappingURL=typing.js.map