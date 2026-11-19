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
 * Since 0.43 the whole box is here too: the frame (`TypingBox`), the text and
 * the microphone that adds to it (`useTypingText`), and the submit key
 * (`submitKeyAction` in composer.ts). `Composer` and `DictationField` are two
 * shapes of this one box: they differ only in what they put in its slots.
 *
 * Internal: not exported from the package. The public pieces stay where they
 * were (`AttachMenu`, `useAttachments`, `AttachOptions`, `submitKeyAction`).
 */
import {
  useEffect,
  useRef,
  type ClipboardEvent,
  type DragEvent,
  type FocusEventHandler,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { appendTranscript, clipToMaxLength, type SubmitKeyEvent } from "../composer.js";
import { DEFAULT_DICTATION_MESSAGES, isAudioFile, type DictationProblem } from "../dictation.js";
import {
  DEFAULT_ATTACHMENT_NOTES,
  type AttachOptions,
  type AttachSource,
  type AttachmentNotes,
} from "../attachments.js";
import { useAttachments, type AttachmentsController } from "./use-attachments.js";
import {
  useDictation,
  type DictationController,
  type UseDictationOptions,
} from "./use-dictation.js";
import {
  AttachMenu,
  DEFAULT_ATTACH_MENU_LABELS,
  type AttachExtra,
  type AttachMenuLabels,
} from "./AttachMenu.js";
import { VoiceBar, VoiceProblem, type VoiceLabels } from "./Voice.js";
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

/**
 * What a page can do to a box it does not type into: `Composer`'s and
 * `DictationField`'s `handleRef`, one shape.
 */
export type TypingHandle = {
  /** Replace the words with these. */
  setText: (text: string) => void;
  /** Stage files exactly as the paperclip would (limits, shrinking, notes). */
  addFiles: (files: FileList | File[]) => void;
  /** Put the cursor in the box. */
  focus: () => void;
  /** Press submit: what the submit key does, with the same checks. */
  submit: () => Promise<void>;
};

/** A key press as the submit rule reads it (`submitKeyAction`). */
export function submitKeyOf(e: KeyboardEvent): SubmitKeyEvent {
  return {
    key: e.key,
    shiftKey: e.shiftKey,
    altKey: e.altKey,
    metaKey: e.metaKey,
    ctrlKey: e.ctrlKey,
    isComposing: e.nativeEvent.isComposing,
    keyCode: e.keyCode,
  };
}

/** `handleRef`'s `addFiles`: what the paperclip would do with these files. */
export function addFilesThroughPaperclip(paperclip: TypingAttach, files: FileList | File[]) {
  if (!paperclip.on) return;
  if (paperclip.take) paperclip.take(Array.from(files));
  else paperclip.attachments.addFiles(files);
}

/**
 * The text of a box and the microphone that adds to it: one hookup for every
 * box. What was said joins the words with one space (`appendTranscript`) and
 * stays within `maxLength` (`clipToMaxLength`); a take that ends after more
 * typing joins the LATEST words, never the ones the take started on.
 *
 * `commit` applies a new text (the box's own state, the app's
 * `onValueChange`); `setText` is the only way the box changes its words.
 */
export function useTypingText({
  text,
  commit,
  voice,
  maxLength,
  onSaid,
}: {
  text: string;
  commit: (next: string) => void;
  voice: Omit<UseDictationOptions, "onText"> | false;
  maxLength?: number;
  /** Runs before what was said lands (a field drops its Undo). */
  onSaid?: () => void;
}) {
  // Mirrored so a take or an async send reads the CURRENT words, not the ones
  // its closure captured. Written in an effect, never during render.
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  });
  const setText = (next: string | ((prev: string) => string)) => {
    const resolved = typeof next === "function" ? next(textRef.current) : next;
    textRef.current = resolved;
    commit(resolved);
  };
  const dictation = useDictation({
    ...(voice || {}),
    onText: (said) => {
      onSaid?.();
      setText(clipToMaxLength(appendTranscript(textRef.current, said), maxLength));
    },
  });
  return { textRef, setText, dictation };
}

/** THE paperclip button: the same sheet, sources and app rows in every box. */
export function PaperclipButton({
  paperclip,
  extras,
  disabled,
  labels,
}: {
  paperclip: TypingAttach;
  extras: readonly AttachExtra[];
  disabled: boolean;
  labels: Pick<TypingAttachLabels, "attach" | "attachMenu">;
}) {
  if (!paperclip.on && extras.length === 0) return null;
  return (
    <AttachMenu
      onFiles={paperclip.onFiles}
      disabled={disabled || (paperclip.attachments.full && extras.length === 0)}
      labels={{ attach: labels.attach, ...labels.attachMenu }}
      sources={paperclip.on ? paperclip.sources : []}
      accept={paperclip.accept}
      rows={extras}
    />
  );
}

/**
 * THE box a person types in, drawn once for `Composer` and `DictationField`:
 *
 *   wrap
 *     above            (composer: suggestion chips; field: its label)
 *     frame
 *       voice bar      (covers the box while a take is live)
 *       box            (a dropped file is a file picked)
 *         header       (composer: modes, the app's header)
 *         strip        (staged files, when `stagedPosition` is "above")
 *         input        (the textarea or one-line input)
 *         strip        (staged files, below: the default)
 *         tools        (the tools row: paperclip, microphone, the rest)
 *         footer
 *     below            (field: its error, Improve's panel, Undo)
 *     the take's problem, in words
 *     after            (field: its hint)
 *
 * The class names are each shape's public hooks (`ck-composer…`, `ck-field…`)
 * and stay as they were; the tools row is `ck-tools` in both, so a tool looks
 * the same in every box.
 */
export function TypingBox({
  wrapClassName,
  wrapRef,
  onWrapFocus,
  onWrapBlur,
  frameClassName,
  boxClassName,
  dictation,
  voiceLabels,
  paperclip,
  removeLabel,
  stagedPosition = "below",
  above,
  header,
  input,
  tools,
  footer,
  below,
  after,
}: {
  wrapClassName: string;
  wrapRef?: Ref<HTMLDivElement>;
  onWrapFocus?: FocusEventHandler<HTMLDivElement>;
  onWrapBlur?: FocusEventHandler<HTMLDivElement>;
  frameClassName: string;
  boxClassName: string;
  dictation: DictationController;
  voiceLabels: VoiceLabels;
  paperclip: TypingAttach;
  removeLabel: (name: string) => string;
  stagedPosition?: "above" | "below";
  above?: ReactNode;
  header?: ReactNode;
  input: ReactNode;
  tools: ReactNode;
  footer?: ReactNode;
  below?: ReactNode;
  after?: ReactNode;
}) {
  const strip = paperclip.on && (
    <AttachmentStrip attachments={paperclip.attachments} remove={removeLabel} />
  );
  return (
    <div ref={wrapRef} className={wrapClassName} onFocus={onWrapFocus} onBlur={onWrapBlur}>
      {above}
      <div className={frameClassName}>
        <VoiceBar dictation={dictation} labels={voiceLabels} />
        <div
          className={boxClassName}
          // A file dragged onto the box is a file picked: the same path, the
          // same limits. Only files are taken; dragged text lands in the text
          // box as the browser always did.
          onDragOver={paperclip.onDragOver}
          onDrop={paperclip.onDrop}
        >
          {header}
          {stagedPosition === "above" && strip}
          {input}
          {stagedPosition === "below" && strip}
          {tools}
          {footer}
        </div>
      </div>
      {below}
      <VoiceProblem dictation={dictation} labels={voiceLabels} />
      {after}
    </div>
  );
}
