"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import {
  appendTranscript,
  composerCanSend,
  composerOutgoingText,
  shouldClearDraft,
  type ComposerMode,
  type ComposerSendResult,
} from "../composer.js";
import { DEFAULT_DICTATION_MESSAGES, isAudioFile, type DictationProblem } from "../dictation.js";
import {
  DEFAULT_ATTACHMENT_NOTES,
  type Attachment,
  type AttachOptions,
  type AttachmentNotes,
} from "../attachments.js";
import { useDictation, type UseDictationOptions } from "./use-dictation.js";
import { VoiceBar, VoiceProblem } from "./Voice.js";
import { useAttachments, type AttachmentsController } from "./use-attachments.js";
import { useAutoGrow } from "./hooks.js";
import {
  AttachMenu,
  DEFAULT_ATTACH_MENU_LABELS,
  type AttachExtra,
  type AttachMenuLabels,
} from "./AttachMenu.js";
import { IconArrowUp, IconFile, IconMic, IconSpinner, IconStop, IconX } from "./icons.js";

export type ComposerLabels = {
  send: string;
  stop: string;
  voice: string;
  voiceStop: string;
  cancelRecording: string;
  confirmRecording: string;
  listening: string;
  transcribing: string;
  attach: string;
  /** The Camera / Photos / Files sheet the paperclip opens on a phone. */
  attachMenu: Omit<AttachMenuLabels, "attach">;
  /** The placeholder while a turn runs and the next message will be queued. */
  queue: string;
  remove: (name: string) => string;
  dismiss: string;
  /** Re-send a take whose transcription failed (it is kept). */
  retryTake: string;
  dictation: Record<DictationProblem, string>;
  /** Why a file did not attach. */
  attachNotes: AttachmentNotes;
};

export const DEFAULT_COMPOSER_LABELS: ComposerLabels = {
  send: "Send",
  stop: "Stop generating",
  voice: "Speak instead of typing",
  voiceStop: "Stop recording",
  cancelRecording: "Cancel recording",
  confirmRecording: "Done — use what I said",
  listening: "Listening…",
  transcribing: "Transcribing…",
  attach: "Attach a screenshot or file",
  attachMenu: {
    title: DEFAULT_ATTACH_MENU_LABELS.title,
    close: DEFAULT_ATTACH_MENU_LABELS.close,
    sources: DEFAULT_ATTACH_MENU_LABELS.sources,
  },
  queue: "Queue a message…",
  remove: (name) => `Remove ${name}`,
  dismiss: "Dismiss",
  retryTake: "Try again",
  dictation: DEFAULT_DICTATION_MESSAGES,
  attachNotes: DEFAULT_ATTACHMENT_NOTES,
};

export type ComposerVoice = Omit<UseDictationOptions, "onText">;

/** What a page can do to a composer it does not type into (`handleRef`). */
export type ComposerHandle = {
  /** Replace the draft with these words. */
  setText: (text: string) => void;
  /** Stage files exactly as the paperclip would (limits, shrinking, notes). */
  addFiles: (files: FileList | File[]) => void;
  /** Put the cursor in the box. */
  focus: () => void;
  /** Press Send: what `Enter` does, with the same checks. */
  submit: () => Promise<void>;
};

/** Overrides: every label is optional, including each dictation and attachment note. */
export type ComposerLabelOverrides = Partial<
  Omit<ComposerLabels, "dictation" | "attachNotes" | "attachMenu">
> & {
  dictation?: Partial<ComposerLabels["dictation"]>;
  attachNotes?: Partial<AttachmentNotes>;
  attachMenu?: Partial<Omit<ComposerLabels["attachMenu"], "sources">> & {
    sources?: Partial<ComposerLabels["attachMenu"]["sources"]>;
  };
};

export type ComposerProps = {
  /** Deliver what was written. Return `false` (or resolve to it) to keep the
   *  draft — a failed send is retried from the same box, not retyped. */
  onSend: (
    text: string,
    attachments: Attachment[],
  ) => ComposerSendResult | Promise<ComposerSendResult>;
  placeholder: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Typing is fine, sending is not — shown as the send button's title. */
  sendBlockedReason?: string | null;
  sending?: boolean;
  /** Given, the send slot becomes Stop while `sending`: a turn you cannot
   *  cancel is what makes a slow answer feel broken. */
  onStop?: () => void;
  /** What an attachments-only send says. Omit and empty text cannot send. */
  attachmentOnlyText?: string;
  /** Attachments the APP holds rather than the composer — things chatkit has
   *  no model for (orangecat's references to the person's own listings, a
   *  photo already shrunk and staged by the app) and shows in `header`. They
   *  count toward "may this send?" exactly like the composer's own, so a
   *  message that is only such an attachment can be sent; without this the
   *  send button stayed dead for it. Pair with `attachmentOnlyText`. */
  heldAttachments?: number;
  /** The app takes a message while a turn runs and sends it when the turn
   *  ends. Then Send stays live beside Stop and the placeholder says the
   *  message will be queued — the next thought is typed while the last one is
   *  still being answered, never held until a spinner stops. */
  queue?: boolean;
  /** Attachments on, optionally with the app's own limits and `readFile`, its
   *  own reading of a file chatkit would refuse or read differently (a PDF —
   *  see `@bitbaum/chatkit/pdf`). Off by default: only offer what the app's
   *  API accepts. */
  attach?: boolean | AttachOptions;
  /** The app's own rows in the same attach sheet, under Camera · Photos ·
   *  Files (one of the person's things, a saved note). With `attach: false`
   *  the paperclip opens a sheet of only these rows. */
  attachExtras?: readonly AttachExtra[];
  /** Fill, stage, focus or send from outside the box (see `ComposerHandle`). */
  handleRef?: Ref<ComposerHandle>;
  /** The microphone. On by default. Pass `transcribeUrl` (or `transcribe`) so
   *  it still works where the browser recogniser does not — that fallback is
   *  what makes the mic never a dead button. `false` only for a surface that
   *  truly cannot take speech. */
  voice?: ComposerVoice | false;
  modes?: readonly ComposerMode[];
  mode?: string;
  onModeChange?: (id: string) => void;
  /** "/" typed into an empty composer — open a library instead of typing. */
  onEmptySlash?: () => void;
  value?: string;
  onValueChange?: (text: string) => void;
  defaultValue?: string;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  density?: "comfortable" | "compact";
  /**
   * `"stacked"` (the default) is the box of an assistant: the words on top,
   * the tools in a row under them. `"inline"` is the box of a messenger: one
   * row — attach, the words, the microphone, send — that grows upward as the
   * text does. A conversation between people is mostly short lines, and a box
   * two rows tall under each of them is a fifth of a phone given to chrome.
   */
  layout?: "stacked" | "inline";
  /** A message of only attachments goes out with no words at all (a
   *  messenger: a photo needs no caption). `attachmentOnlyText` is the other
   *  answer, for a model that must be told something. */
  attachmentsAlone?: boolean;
  /** Outside the box, above it (suggestion chips). */
  above?: ReactNode;
  /** Inside the box, above the text (scope pills, an error). */
  header?: ReactNode;
  /** Extra tools after attach and voice (a model picker, a library). */
  tools?: ReactNode;
  /** Just before the send button. */
  trailing?: ReactNode;
  /**
   * What the send slot does while there is nothing to send (a messenger: record
   * a voice message). Without it the slot is a disabled arrow. The slot never
   * moves: the same place sends words, or a voice.
   */
  emptyAction?: { label: string; icon: ReactNode; onPress: () => void };
  /** Inside the box, under the controls. */
  footer?: ReactNode;
  hint?: string;
  /** Where staged pictures and files sit: under the text (the default) or
   *  above it, as the ChatGPT and Claude apps draw them. ChatApp uses above. */
  stagedPosition?: "above" | "below";
  labels?: ComposerLabelOverrides;
  autoFocus?: boolean;
};

function AttachmentStrip({
  attachments,
  labels,
}: {
  attachments: AttachmentsController;
  labels: ComposerLabels;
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
              aria-label={labels.remove(a.name)}
              title={labels.remove(a.name)}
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

/**
 * THE composer: write words — or say them, or paste a screenshot — and send
 * them. Enter sends, Shift+Enter breaks the line, an IME composition never
 * sends half a word. 16px text, so iOS never zooms the page on focus.
 *
 * Extracted from loki `components/composer/Composer.tsx` (itself the merge of
 * four composers in one app), with heidi's microphone and orangecat's lessons.
 */
export function Composer({
  onSend,
  placeholder,
  ariaLabel,
  disabled = false,
  sendBlockedReason = null,
  emptyAction,
  sending = false,
  onStop,
  attachmentOnlyText,
  heldAttachments = 0,
  queue = false,
  attach = false,
  attachExtras,
  handleRef,
  voice = {},
  modes,
  mode,
  onModeChange,
  onEmptySlash,
  value,
  onValueChange,
  defaultValue = "",
  inputRef,
  density = "comfortable",
  layout = "stacked",
  attachmentsAlone = false,
  above,
  header,
  tools,
  trailing,
  footer,
  hint,
  stagedPosition = "below",
  labels: labelOverrides,
  autoFocus,
}: ComposerProps) {
  const labels: ComposerLabels = {
    ...DEFAULT_COMPOSER_LABELS,
    ...labelOverrides,
    dictation: { ...DEFAULT_COMPOSER_LABELS.dictation, ...labelOverrides?.dictation },
    attachNotes: { ...DEFAULT_COMPOSER_LABELS.attachNotes, ...labelOverrides?.attachNotes },
    attachMenu: {
      ...DEFAULT_COMPOSER_LABELS.attachMenu,
      ...labelOverrides?.attachMenu,
      sources: {
        ...DEFAULT_COMPOSER_LABELS.attachMenu.sources,
        ...labelOverrides?.attachMenu?.sources,
      },
    },
  };
  const [ownText, setOwnText] = useState(defaultValue);
  const controlled = value !== undefined;
  const text = controlled ? value : ownText;
  // Mirrored so an async send compares against the CURRENT draft, not the one
  // its closure captured. Written in an effect, never during render.
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  });
  const setText = (next: string | ((prev: string) => string)) => {
    const resolved = typeof next === "function" ? next(textRef.current) : next;
    textRef.current = resolved;
    if (!controlled) setOwnText(resolved);
    onValueChange?.(resolved);
  };

  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? localRef;
  useAutoGrow(textareaRef, text);

  const attachOn = attach !== false;
  const attachments = useAttachments(typeof attach === "object" ? attach : {}, labels.attachNotes);
  // The app takes the files itself (`attach.take`): nothing is staged here.
  const take = typeof attach === "object" ? attach.take : undefined;

  const dictation = useDictation({
    ...(voice || {}),
    onText: (said) => setText((prev) => appendTranscript(prev, said)),
  });
  const voiceOn = voice !== false && dictation.supported;
  const listening = dictation.status === "listening";
  const transcribing = dictation.status === "transcribing";

  const attachCount =
    (attachOn ? attachments.attachments.length : 0) + Math.max(0, heldAttachments);
  // A message of only attachments may go out wordless: to the rule below that
  // is "the app has said what such a message means", and it means nothing.
  const wordless = attachmentsAlone && !attachmentOnlyText;
  const canSend = composerCanSend({
    text,
    attachmentCount: attachCount,
    attachmentOnlyText: wordless ? "\u2060" : attachmentOnlyText,
    sending,
    disabled,
    blocked: Boolean(sendBlockedReason),
    queue,
  });

  const submit = async () => {
    if (!canSend) return;
    const sent = text;
    const outgoing = composerOutgoingText(
      sent,
      attachCount,
      wordless ? undefined : attachmentOnlyText,
    );
    const result = await onSend(outgoing, attachOn ? attachments.toWire() : []);
    if (!shouldClearDraft(result)) return;
    // Only clear what was sent: words typed while a slow send was in flight
    // are the next message.
    if (textRef.current === sent) setText("");
    attachments.clear();
  };

  // The handle presses the CURRENT Send, never the one its first render saw.
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });
  useImperativeHandle(handleRef, () => ({
    setText: (next: string) => setText(next),
    addFiles: (files: FileList | File[]) => {
      if (!attachOn) return;
      if (take) take(Array.from(files));
      else attachments.addFiles(files);
    },
    focus: () => textareaRef.current?.focus(),
    submit: () => submitRef.current(),
  }));

  const showModes = Boolean(modes && modes.length > 1);
  const inline = layout === "inline";
  const extras = attachExtras ?? [];

  // The paperclip takes recordings too (through Files), when there is
  // somewhere to send them. A voice memo is not an attachment the model reads —
  // it is words the person said, so it goes to the same server leg as the mic
  // and lands in the box. Recordings are transcribed in the order picked;
  // everything else is staged.
  const takesAudio = voice !== false && dictation.canTranscribeFile;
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

  // One microphone, drawn where the layout puts it: among the tools of a
  // stacked box, beside Send in an inline one (where the thumb is).
  const mic = (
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

  return (
    <div className="ck-composer-wrap">
      {above}
      <div className="ck-composer-frame">
        <VoiceBar dictation={dictation} labels={labels} />

        <div
          className={[
            "ck-composer",
            density === "compact" ? "ck-composer-compact" : "",
            inline ? "ck-composer-inline" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          // A file dragged onto the box is a file picked: the same path, the
          // same limits. Only files are taken; dragged text lands in the
          // textarea as the browser always did.
          onDragOver={(e) => {
            if (attachOn && !disabled && e.dataTransfer.types.includes("Files")) e.preventDefault();
          }}
          onDrop={(e) => {
            if (!attachOn || disabled || e.dataTransfer.files.length === 0) return;
            e.preventDefault();
            onFiles(e.dataTransfer.files);
          }}
        >
          {showModes && (
            <div className="ck-modes" role="group">
              {modes!.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="ck-mode"
                  aria-pressed={m.id === mode}
                  title={m.hint}
                  onClick={() => onModeChange?.(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
          {header}
          {attachOn && stagedPosition === "above" && (
            <AttachmentStrip attachments={attachments} labels={labels} />
          )}

          <textarea
            ref={textareaRef}
            className="ck-input"
            rows={1}
            value={text}
            autoFocus={autoFocus}
            disabled={disabled || transcribing}
            placeholder={
              listening ? labels.listening : sending && queue ? labels.queue : placeholder
            }
            aria-label={ariaLabel ?? placeholder}
            enterKeyHint="send"
            onChange={(e) => {
              const next = e.target.value;
              if (onEmptySlash && next === "/" && text === "") {
                onEmptySlash();
                return;
              }
              setText(next);
            }}
            onPaste={(e) => {
              if (!attachOn) return;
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
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
          />

          {attachOn && stagedPosition === "below" && (
            <AttachmentStrip attachments={attachments} labels={labels} />
          )}

          <div className="ck-actions">
            <div className="ck-tools">
              {(attachOn || extras.length > 0) && (
                <AttachMenu
                  onFiles={onFiles}
                  disabled={disabled || (attachments.full && extras.length === 0)}
                  labels={{ attach: labels.attach, ...labels.attachMenu }}
                  sources={
                    attachOn ? (typeof attach === "object" ? attach.sources : undefined) : []
                  }
                  accept={typeof attach === "object" ? attach.accept : undefined}
                  rows={extras}
                />
              )}
              {voiceOn && !inline && mic}
              {tools}
              {hint && <span className="ck-hint">{hint}</span>}
            </div>
            <div className="ck-submit">
              {trailing}
              {voiceOn && inline && mic}
              {/* Send and Stop share ONE slot, so the button you want never
                  moves depending on state. With `queue`, a message typed
                  while a turn runs keeps its Send, before Stop. */}
              {sending && onStop ? (
                <>
                  {queue && canSend && (
                    <button
                      type="button"
                      className="ck-send"
                      onClick={() => void submit()}
                      aria-label={labels.send}
                      title={labels.send}
                    >
                      <IconArrowUp />
                    </button>
                  )}
                  <button
                    type="button"
                    className="ck-send ck-send-stop"
                    onClick={onStop}
                    aria-label={labels.stop}
                    title={labels.stop}
                  >
                    <IconStop />
                  </button>
                </>
              ) : (
                !listening &&
                (emptyAction && !canSend && !sending && !text.trim() ? (
                  <button
                    type="button"
                    className="ck-send ck-send-empty"
                    disabled={disabled}
                    onClick={emptyAction.onPress}
                    aria-label={emptyAction.label}
                    title={emptyAction.label}
                  >
                    {emptyAction.icon}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ck-send"
                    disabled={!canSend}
                    onClick={() => void submit()}
                    aria-label={labels.send}
                    title={sendBlockedReason ?? labels.send}
                  >
                    {sending ? <IconSpinner /> : <IconArrowUp />}
                  </button>
                ))
              )}
            </div>
          </div>
          {footer}
        </div>
      </div>
      <VoiceProblem dictation={dictation} labels={labels} />
    </div>
  );
}
