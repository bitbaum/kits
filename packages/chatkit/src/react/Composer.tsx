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
  composerCanSend,
  composerOutgoingText,
  shouldClearDraft,
  submitKeyAction,
  type ComposerMode,
  type ComposerSendResult,
} from "../composer.js";
import type { DictationProblem } from "../dictation.js";
import type { Attachment, AttachOptions, AttachmentNotes } from "../attachments.js";
import type { UseDictationOptions } from "./use-dictation.js";
import type { AttachmentsController } from "./use-attachments.js";
import { useAutoGrow } from "./hooks.js";
import type { AttachExtra, AttachMenuLabels } from "./AttachMenu.js";
import {
  DEFAULT_TYPING_ATTACH_LABELS,
  DEFAULT_TYPING_VOICE_LABELS,
  MicButton,
  PaperclipButton,
  TypingBox,
  submitKeyOf,
  addFilesThroughPaperclip,
  mergeAttachLabels,
  useTypingAttach,
  useTypingText,
  type TypingAttachLabelOverrides,
  type TypingHandle,
} from "./typing.js";
import { IconArrowUp, IconSpinner, IconStop } from "./icons.js";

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
  // The microphone's and the paperclip's words are every box's (typing.tsx).
  ...DEFAULT_TYPING_VOICE_LABELS,
  ...DEFAULT_TYPING_ATTACH_LABELS,
  queue: "Queue a message…",
};

export type ComposerVoice = Omit<UseDictationOptions, "onText">;

/** What a page can do to a composer it does not type into (`handleRef`):
 *  `setText` replaces the draft, `addFiles` stages as the paperclip would,
 *  `focus`, and `submit` presses Send with the same checks as `Enter`. The
 *  same shape as `DictationFieldHandle`. */
export type ComposerHandle = TypingHandle;

/** Overrides: every label is optional, including each dictation and attachment note. */
export type ComposerLabelOverrides = Partial<
  Omit<ComposerLabels, "dictation" | "attachNotes" | "attachMenu">
> & {
  dictation?: Partial<ComposerLabels["dictation"]>;
} & TypingAttachLabelOverrides;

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
  /** The staged files, held by the APP (0.43): `const files =
   *  useAttachments(opts)`, passed here, so the app can read or stage them
   *  outside the box. The composer still sends them with `onSend` and clears
   *  them after a send it may clear. Without it the composer stages into its
   *  own — `DictationField`'s `attachments`, the same prop. */
  attachments?: AttachmentsController;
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
  attachments: attachmentsGiven,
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
    ...mergeAttachLabels(DEFAULT_COMPOSER_LABELS, labelOverrides),
  };
  const [ownText, setOwnText] = useState(defaultValue);
  const controlled = value !== undefined;
  const text = controlled ? value : ownText;
  // The words and the microphone that adds to them: every box's (typing.tsx).
  // `textRef` is the CURRENT draft, for an async send.
  const { textRef, setText, dictation } = useTypingText({
    text,
    commit: (next) => {
      if (!controlled) setOwnText(next);
      onValueChange?.(next);
    },
    voice,
  });

  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = inputRef ?? localRef;
  useAutoGrow(textareaRef, text);

  const voiceOn = voice !== false && dictation.supported;
  const listening = dictation.status === "listening";
  const transcribing = dictation.status === "transcribing";

  // The paperclip, the same as every other box's (typing.tsx). `take`: the
  // app takes the files itself, nothing is staged here.
  const paperclip = useTypingAttach({
    attach,
    controller: attachmentsGiven,
    notes: labels.attachNotes,
    dictation,
    voiceOn: voice !== false,
    disabled,
  });
  const { on: attachOn, attachments } = paperclip;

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
    addFiles: (files: FileList | File[]) => addFilesThroughPaperclip(paperclip, files),
    focus: () => textareaRef.current?.focus(),
    submit: () => submitRef.current(),
  }));

  const showModes = Boolean(modes && modes.length > 1);
  const inline = layout === "inline";
  const extras = attachExtras ?? [];

  // One microphone, drawn where the layout puts it: among the tools of a
  // stacked box, beside Send in an inline one (where the thumb is).
  const mic = <MicButton dictation={dictation} disabled={disabled} labels={labels} />;

  const input = (
    <textarea
      ref={textareaRef}
      className="ck-input"
      rows={1}
      value={text}
      autoFocus={autoFocus}
      disabled={disabled || transcribing}
      placeholder={listening ? labels.listening : sending && queue ? labels.queue : placeholder}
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
      onPaste={paperclip.onPaste}
      onKeyDown={(e) => {
        // The one submit-key rule (composer.ts): Enter sends, Shift+Enter
        // breaks the line, never mid-word in an IME, never mid-take.
        const action = submitKeyAction(submitKeyOf(e), {
          shape: "composer",
          busy: dictation.status !== "idle",
        });
        if (action === "type") return;
        e.preventDefault();
        if (action === "submit") void submit();
      }}
    />
  );

  const boxHeader = (showModes || header) && (
    <>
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
    </>
  );

  return (
    <TypingBox
      wrapClassName="ck-composer-wrap"
      frameClassName="ck-composer-frame"
      boxClassName={[
        "ck-composer",
        density === "compact" ? "ck-composer-compact" : "",
        inline ? "ck-composer-inline" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      dictation={dictation}
      voiceLabels={labels}
      paperclip={paperclip}
      removeLabel={labels.remove}
      stagedPosition={stagedPosition}
      above={above}
      header={boxHeader}
      input={input}
      footer={footer}
      tools={
        <div className="ck-actions">
          <div className="ck-tools">
            <PaperclipButton
              paperclip={paperclip}
              extras={extras}
              disabled={disabled}
              labels={labels}
            />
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
      }
    />
  );
}
