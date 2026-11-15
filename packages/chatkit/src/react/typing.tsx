"use client";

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
import { DEFAULT_DICTATION_MESSAGES, isAudioFile, type DictationProblem } from "../dictation.js";
import {
  DEFAULT_ATTACHMENT_NOTES,
  type AttachOptions,
  type AttachSource,
  type AttachmentNotes,
} from "../attachments.js";
import { useAttachments, type AttachmentsController } from "./use-attachments.js";
import type { DictationController } from "./use-dictation.js";
import { DEFAULT_ATTACH_MENU_LABELS, type AttachMenuLabels } from "./AttachMenu.js";
import { IconFile, IconMic, IconSpinner, IconX } from "./icons.js";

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

export const DEFAULT_TYPING_VOICE_LABELS: TypingVoiceLabels = {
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

/** The words of the paperclip and its staged files, the same in every box. */
export type TypingAttachLabels = {
  attach: string;
  /** The Camera / Photos / Files sheet the paperclip opens on a phone. */
  attachMenu: Omit<AttachMenuLabels, "attach">;
  remove: (name: string) => string;
  /** Why a file did not attach. */
  attachNotes: AttachmentNotes;
};

export const DEFAULT_TYPING_ATTACH_LABELS: TypingAttachLabels = {
  attach: DEFAULT_ATTACH_MENU_LABELS.attach,
  attachMenu: {
    title: DEFAULT_ATTACH_MENU_LABELS.title,
    close: DEFAULT_ATTACH_MENU_LABELS.close,
    sources: DEFAULT_ATTACH_MENU_LABELS.sources,
  },
  remove: (name) => `Remove ${name}`,
  attachNotes: DEFAULT_ATTACHMENT_NOTES,
};

/** Overrides for the nested attach labels: each note and source optional. */
export type TypingAttachLabelOverrides = {
  attachNotes?: Partial<AttachmentNotes>;
  attachMenu?: Partial<Omit<TypingAttachLabels["attachMenu"], "sources">> & {
    sources?: Partial<TypingAttachLabels["attachMenu"]["sources"]>;
  };
};

/** The nested attach labels with an app's overrides, one level deep each. */
export function mergeAttachLabels(
  defaults: Pick<TypingAttachLabels, "attachNotes" | "attachMenu">,
  overrides: TypingAttachLabelOverrides | undefined,
): Pick<TypingAttachLabels, "attachNotes" | "attachMenu"> {
  return {
    attachNotes: { ...defaults.attachNotes, ...overrides?.attachNotes },
    attachMenu: {
      ...defaults.attachMenu,
      ...overrides?.attachMenu,
      sources: { ...defaults.attachMenu.sources, ...overrides?.attachMenu?.sources },
    },
  };
}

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
export function useTypingAttach({
  attach,
  controller,
  notes,
  dictation,
  voiceOn,
  disabled,
}: {
  attach: boolean | AttachOptions;
  controller?: AttachmentsController;
  notes: Partial<AttachmentNotes>;
  dictation: DictationController;
  /** The microphone is on (not `voice: false`); recordings go to its server leg. */
  voiceOn: boolean;
  disabled: boolean;
}): TypingAttach {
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
  const onFiles = (files: FileList | File[] | null) => {
    if (!files) return;
    const all = Array.from(files);
    if (all.length === 0) return;
    if (take) {
      take(all);
      return;
    }
    const audio = takesAudio ? all.filter(isAudioFile) : [];
    const rest = all.filter((f) => !audio.includes(f));
    if (rest.length > 0) attachments.addFiles(rest);
    if (audio.length > 0) {
      void (async () => {
        for (const file of audio) await dictation.transcribeFile(file);
      })();
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    if (!on) return;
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
    if (attachments.addFromPaste(e)) e.preventDefault();
  };

  // Only files are taken; dragged text lands in the text box as the browser
  // always did.
  const onDragOver = (e: DragEvent) => {
    if (on && !disabled && e.dataTransfer.types.includes("Files")) e.preventDefault();
  };
  const onDrop = (e: DragEvent) => {
    if (!on || disabled || e.dataTransfer.files.length === 0) return;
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
export function AttachmentStrip({
  attachments,
  remove,
}: {
  attachments: AttachmentsController;
  remove: (name: string) => string;
}) {
  if (attachments.attachments.length === 0 && !attachments.note) return null;
  return (
    <div className="ck-attach-strip">
      {attachments.attachments.map((a) => {
        const key = attachments.keyOf(a);
        return (
          <div key={key} className="ck-attach-item">
            {a.kind === "image" && a.previewUrl ? (
              <img src={a.previewUrl} alt={a.name} className="ck-attach-thumb" />
            ) : (
              <span className="ck-attach-file">
                <IconFile />
                <span className="ck-truncate">{a.name}</span>
              </span>
            )}
            <button
              type="button"
              className="ck-attach-remove"
              onClick={() => attachments.remove(key)}
              aria-label={remove(a.name)}
              title={remove(a.name)}
            >
              <IconX />
            </button>
          </div>
        );
      })}
      {attachments.note && (
        <button type="button" className="ck-note" onClick={attachments.clearNote}>
          {attachments.note}
        </button>
      )}
    </div>
  );
}

/** THE microphone button: one look, one set of states, in every box. */
export function MicButton({
  dictation,
  disabled,
  labels,
}: {
  dictation: DictationController;
  disabled: boolean;
  labels: { voice: string; voiceStop: string };
}) {
  const listening = dictation.status === "listening";
  const transcribing = dictation.status === "transcribing";
  return (
    <button
      type="button"
      className={listening ? "ck-icon-btn ck-mic ck-mic-on" : "ck-icon-btn ck-mic"}
      onClick={dictation.toggle}
      disabled={disabled || transcribing}
      aria-label={listening ? labels.voiceStop : labels.voice}
      aria-pressed={listening}
      title={listening ? labels.voiceStop : labels.voice}
    >
      {transcribing ? <IconSpinner /> : <IconMic />}
    </button>
  );
}
