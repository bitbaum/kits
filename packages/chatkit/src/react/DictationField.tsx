"use client";

import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type HTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { clipToMaxLength, submitKeyAction } from "../composer.js";
import type { DictationProblem } from "../dictation.js";
import { useAutoGrow } from "./hooks.js";
import { useFieldFocus } from "./field-focus.js";
import type { ComposerVoice } from "./Composer.js";
import type { AttachOptions } from "../attachments.js";
import type { AttachmentsController } from "./use-attachments.js";
import type { AttachExtra } from "./AttachMenu.js";
import {
  DEFAULT_TYPING_ATTACH_LABELS,
  DEFAULT_TYPING_VOICE_LABELS,
  MicButton,
  PaperclipButton,
  TypingBox,
  addFilesThroughPaperclip,
  mergeAttachLabels,
  submitKeyOf,
  useTypingAttach,
  useTypingText,
  type TypingAttachLabelOverrides,
  type TypingAttachLabels,
  type TypingHandle,
} from "./typing.js";

export type DictationFieldLabels = TypingAttachLabels & {
  voice: string;
  voiceStop: string;
  cancelRecording: string;
  confirmRecording: string;
  transcribing: string;
  listening: string;
  retryTake: string;
  dismiss: string;
  dictation: Record<DictationProblem, string>;
  /** The button that opens the improve panel. */
  improve: string;
  /** Placeholder of the "what should change?" box. */
  improveWhat: string;
  improveApply: string;
  improveWorking: string;
  improveFailed: string;
  /** Shown after a change, beside Undo. */
  improved: string;
  undo: string;
};

export const DEFAULT_DICTATION_FIELD_LABELS: DictationFieldLabels = {
  // The microphone's and the paperclip's words are every box's (typing.tsx).
  ...DEFAULT_TYPING_VOICE_LABELS,
  improve: "Improve",
  improveWhat: "What should change?",
  improveApply: "Change it",
  improveWorking: "Working on it…",
  improveFailed:
    "That did not work just now. Your text is unchanged; try again, or edit it by hand.",
  improved: "Changed by writing help.",
  undo: "Undo",
  ...DEFAULT_TYPING_ATTACH_LABELS,
};

/**
 * Writing help for a field: given the text and what the person asked for,
 * resolve to the new text, or to `null` when it could not be done. Chatkit
 * ships no model call and no prompt — the app (or `@bitbaum/writingkit`)
 * owns those — only the way a person asks, sees and takes it back.
 */
/**
 * What a page can do to a field it does not type into (`handleRef`, 0.43):
 * `setText` replaces the words (kept within `maxLength`), `addFiles` stages
 * as the paperclip would, `focus`, and `submit` runs `onSubmit` with the same
 * checks as the submit key. The same shape as `ComposerHandle`.
 */
export type DictationFieldHandle = TypingHandle;

export type ImproveRun = (text: string, instruction: string) => Promise<string | null | undefined>;

/**
 * Props the component sets itself. `inputProps` cannot replace them: the
 * field's value, its label wiring, its error state, its 16px text and its
 * keys belong to the package.
 */
type ManagedInputKey =
  | "id"
  | "className"
  | "style"
  | "value"
  | "defaultValue"
  | "placeholder"
  | "children"
  | "dangerouslySetInnerHTML"
  | "onChange"
  | "onKeyDown"
  | "onFocus"
  | "onBlur"
  | "aria-label"
  | "aria-invalid";

/**
 * What an app may add to the text box itself: `spellCheck`, `autoComplete`,
 * `autoCapitalize`, `inputMode`, `enterKeyHint`, `minLength`, `aria-*` and
 * `data-*`. Spread before the managed props, so the managed ones win;
 * `aria-describedby` is joined with the hint and error ids, not replaced.
 */
export type DictationFieldInputProps = Omit<HTMLAttributes<HTMLElement>, ManagedInputKey> & {
  autoComplete?: string;
  minLength?: number;
} & { [data: `data-${string}`]: string | number | boolean | undefined };

/** The text box itself: a `<textarea>`, or an `<input>` when one line. */
export type DictationFieldElement = HTMLTextAreaElement | HTMLInputElement;

/**
 * What `onChange` and `onBlur` receive: a real React event when the person
 * types or leaves, or the same shape (`type`, `target`, `currentTarget`, the
 * text box with its new value already in it) when the words came from the
 * microphone, Improve, Undo, a form reset or `handleRef.setText`. Enough for
 * `react-hook-form`'s `register()` and `Controller`, and for any handler that
 * reads `event.target.value` or `event.target.name`.
 */
export type DictationFieldEvent = Pick<
  ChangeEvent<DictationFieldElement>,
  "target" | "currentTarget"
> & { type: string };

export type DictationFieldProps = {
  /**
   * The words, held by the app (controlled). Leave it out, and the field
   * holds its own words from `defaultValue` (uncontrolled): give it a `name`
   * and a native `<form>` or a server action posts them, and a form reset
   * puts `defaultValue` back.
   */
  value?: string;
  /** The first words of an uncontrolled field. Ignored when `value` is given. */
  defaultValue?: string;
  /** Every change, as text: typed, said, improved, undone. */
  onValueChange?: (next: string) => void;
  /**
   * Every change, as an event (see `DictationFieldEvent`) — the shape a
   * form library reads. `{...register("note")}` from react-hook-form and a
   * `Controller`'s `{...field}` both spread straight onto the field.
   */
  onChange?: (event: DictationFieldEvent) => void;
  /** Visible label. Without one, `ariaLabel` is required for assistive tech. */
  label?: ReactNode;
  ariaLabel?: string;
  id?: string;
  placeholder?: string;
  /** `false`: a one-line field (a title, a summary). Default: a growing text area. */
  multiline?: boolean;
  /** Fewest rows a multiline field shows. Default 3. */
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
  required?: boolean;
  /** The field's name in a native `<form>` post (the real text box carries it). */
  name?: string;
  autoFocus?: boolean;
  /** Shown, selectable, not editable: no microphone, no Improve, no Undo. */
  readOnly?: boolean;
  /** The error state: `aria-invalid`, the frame in the danger colour. */
  invalid?: boolean;
  /** The error, in words, under the field (`role="alert"`). Implies `invalid`. */
  error?: ReactNode;
  /** Runs first; `event.preventDefault()` here stops `onSubmit`. */
  onKeyDown?: (event: ReactKeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => void;
  /**
   * The submit keys, the same in every app: Cmd+Enter or Ctrl+Enter in a
   * multi-line field, Enter in a one-line one. Never during an IME
   * composition, never while disabled or read-only, never while a take is
   * being recorded or transcribed.
   */
  onSubmit?: () => void;
  /** Focus entered the FIELD (text box, microphone, Improve and its panel). */
  onFocus?: () => void;
  /**
   * Focus left the whole field — not when it moves between its parts, so
   * pressing the microphone is not a blur. Leaving while a take is recorded
   * or transcribed is reported once the take has ended and its words have
   * been delivered through `onValueChange`. Receives a blur-shaped
   * `DictationFieldEvent` whose `target` is the text box (react-hook-form
   * reads its `name`).
   */
  onBlur?: (event: DictationFieldEvent) => void;
  /** Extra attributes for the text box; see `DictationFieldInputProps`. */
  inputProps?: DictationFieldInputProps;
  /** The microphone. Pass `{ transcribeUrl }` for the server leg; `false` hides it. */
  voice?: ComposerVoice | false;
  /** Give it, and a non-empty field offers "Improve". */
  improve?: { run: ImproveRun; suggestions?: readonly string[] };
  /**
   * The paperclip: the same as `Composer`'s (the Camera · Photos · Files
   * sheet, a pasted screenshot staged, a dropped file, previews with Remove,
   * the same limits and notes). Off by default. Pass `AttachOptions` for the
   * app's limits, `sources`, `accept`, `readFile` or `take`. A recording
   * picked as a file is transcribed into the words, as in the composer.
   */
  attach?: boolean | AttachOptions;
  /**
   * The staged files, held by the APP: `const files = useAttachments(opts)`,
   * passed here, read at the app's own submit (`files.toWire()`) and cleared
   * after (`files.clear()`). Without it the field stages into its own, which
   * the app cannot read — so an app that attaches passes one. Give
   * `useAttachments` the same options as `attach` (its limits and `readFile`
   * decide what stages; `attach` decides what the paperclip offers).
   */
  attachments?: AttachmentsController;
  /**
   * The app's own rows in the paperclip's sheet, under Camera · Photos ·
   * Files (one of the person's things, a saved note) — `Composer`'s
   * `attachExtras`, the same prop. With `attach: false` the paperclip opens a
   * sheet of only these rows. Never on a read-only field.
   */
  attachExtras?: readonly AttachExtra[];
  /** Fill, stage, focus or submit from outside the field (see `DictationFieldHandle`). */
  handleRef?: Ref<DictationFieldHandle>;
  /** Under the field: a count, a rule, an example. */
  hint?: ReactNode;
  /** The text box. The component's own `ref` reaches the same element. */
  inputRef?: Ref<DictationFieldElement>;
  labels?: Partial<Omit<DictationFieldLabels, "dictation" | "attachNotes" | "attachMenu">> & {
    dictation?: Partial<DictationFieldLabels["dictation"]>;
  } & TypingAttachLabelOverrides;
  className?: string;
};

/**
 * ANY text box a person types words into: the microphone is part of it.
 *
 * This is the rule from AGENTS.md ("The experience belongs to the package")
 * made a component: a field made by hand in an app has no microphone, 14px
 * text that makes iOS zoom the page, and no way to take a failed take back —
 * so there is one, and it is this. `Composer` is the same thing for a
 * conversation (it also sends); this is for everything else: a note, a title,
 * a bio, a message to a seller.
 *
 * Controlled (`value`) or uncontrolled (`defaultValue` + `name`, posted by a
 * native form). `ref`, `name`, `onChange(event)` and `onBlur(event)` make it
 * a drop-in for react-hook-form's `register()` and `Controller`.
 * Dictation appends to what is there. With `improve`, a field that
 * has text offers one more control: pick a suggestion or say or type what to
 * change, the text is replaced, and Undo puts it back until the next edit.
 */
export const DictationField = forwardRef<DictationFieldElement, DictationFieldProps>(
  function DictationField(props, ref) {
    return <Field {...props} forwardedRef={ref} />;
  },
);

const eventOf = (type: string, el: DictationFieldElement): DictationFieldEvent =>
  ({ type, target: el, currentTarget: el }) as DictationFieldEvent;

function Field({
  value: valueGiven,
  defaultValue,
  onValueChange,
  onChange: onChangeEvent,
  label,
  ariaLabel,
  id,
  placeholder,
  multiline = true,
  rows = 3,
  maxLength,
  disabled = false,
  required,
  name,
  autoFocus,
  readOnly = false,
  invalid = false,
  error,
  onKeyDown,
  onSubmit,
  onFocus,
  onBlur,
  inputProps,
  voice = {},
  improve,
  attach = false,
  attachments: attachmentsGiven,
  attachExtras,
  handleRef,
  hint,
  inputRef,
  labels: overrides,
  className,
  forwardedRef,
}: DictationFieldProps & { forwardedRef?: Ref<DictationFieldElement> }) {
  const labels: DictationFieldLabels = {
    ...DEFAULT_DICTATION_FIELD_LABELS,
    ...overrides,
    dictation: { ...DEFAULT_DICTATION_FIELD_LABELS.dictation, ...overrides?.dictation },
    ...mergeAttachLabels(DEFAULT_DICTATION_FIELD_LABELS, overrides),
  };
  const autoId = useId();
  const fieldId = id ?? `ck-field-${autoId}`;

  // Uncontrolled: the text box keeps its own words (so a native form posts
  // and resets them, and a form library may write them), mirrored here for
  // the microphone, Improve and the height.
  const controlled = valueGiven !== undefined;
  const [own, setOwn] = useState(defaultValue ?? "");
  const value = controlled ? valueGiven : own;
  const fieldRef = useRef<DictationFieldElement | null>(null);
  const changeRef = useRef({ onValueChange, onChangeEvent, controlled });
  useLayoutEffectSafe(() => {
    changeRef.current = { onValueChange, onChangeEvent, controlled };
  });
  // Words that did not come from a keystroke: put them in the box first, so
  // an event's `target.value` is already the new text.
  const commit = (next: string) => {
    const { onValueChange: text, onChangeEvent: event, controlled: held } = changeRef.current;
    const el = fieldRef.current;
    // Controlled with no event listener: React writes the box from `value`.
    if (el && (!held || event) && el.value !== next) el.value = next;
    if (!held) setOwn(next);
    text?.(next);
    if (el) event?.(eventOf("change", el));
  };

  // The words and the microphone that adds to them: every box's (typing.tsx).
  // `valueRef` is the latest text, for a take that finishes after more typing.
  const {
    textRef: valueRef,
    setText: set,
    dictation,
  } = useTypingText({
    text: value,
    commit,
    voice,
    maxLength,
    onSaid: () => setUndo(null),
  });

  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  useAutoGrow(areaRef, multiline ? value : "");
  const voiceOn = voice !== false && dictation.supported && !readOnly;
  const listening = dictation.status === "listening";
  const transcribing = dictation.status === "transcribing";
  // The paperclip, the same as the composer's (typing.tsx). Never on a
  // read-only field: there is nothing to add to.
  const paperclip = useTypingAttach({
    attach: readOnly ? false : attach,
    controller: attachmentsGiven,
    notes: labels.attachNotes,
    dictation,
    voiceOn: voice !== false,
    disabled,
  });
  const attachOn = paperclip.on;
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  // Improve at work disables its own box and button, so focus falls off them
  // with nowhere to go: the person is still in the field, waiting.
  const focus = useFieldFocus({
    busy: dictation.status !== "idle" || working,
    onFocus,
    onBlur: onBlur
      ? () => {
          const el = fieldRef.current;
          if (el) onBlur(eventOf("blur", el));
        }
      : undefined,
  });
  // Uncontrolled: something else may have written the box (a form library's
  // reset, autofill). Read it back before the person adds to it.
  const syncFromBox = () => {
    const el = fieldRef.current;
    if (!controlled && el && el.value !== valueRef.current) {
      valueRef.current = el.value;
      setOwn(el.value);
    }
  };
  // A native form reset puts the box back to `defaultValue`; follow it.
  useEffect(() => {
    const form = fieldRef.current?.form;
    if (!form) return;
    const onReset = () =>
      setTimeout(() => {
        setUndo(null);
        const el = fieldRef.current;
        if (!el) return;
        if (!controlled) syncFromBox();
        else if (el.value !== valueRef.current) commit(el.value);
      }, 0);
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  });
  // An error with no words (`error=""` from a `?? ""`, a `0` from `n && msg`)
  // is no error: colour must never be the only sign.
  const hasError =
    error !== undefined && error !== null && error !== false && error !== "" && error !== 0;
  const isInvalid = invalid || hasError;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const errorId = hasError ? `${fieldId}-error` : undefined;
  const describedBy =
    [inputProps?.["aria-describedby"], errorId, hintId].filter(Boolean).join(" ") || undefined;

  const [failed, setFailed] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [undo, setUndo] = useState<string | null>(null);

  const run = async (what: string) => {
    if (!improve || working || !what.trim()) return;
    setWorking(true);
    setFailed(false);
    const before = valueRef.current;
    try {
      const next = await improve.run(before, what.trim());
      if (typeof next === "string" && next.trim()) {
        setUndo(before);
        set(clipToMaxLength(next, maxLength));
        setOpen(false);
        setInstruction("");
      } else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  };

  const canImprove = Boolean(improve) && !readOnly && value.trim().length > 0;
  const common = {
    id: fieldId,
    className: "ck-field-input",
    style: undefined,
    ...(controlled ? { value } : { defaultValue: defaultValue ?? "" }),
    placeholder: listening ? labels.listening : placeholder,
    maxLength,
    required,
    name,
    autoFocus,
    readOnly: readOnly || undefined,
    disabled: disabled || transcribing,
    "aria-label": label ? undefined : (ariaLabel ?? placeholder),
    "aria-invalid": isInvalid ? true : undefined,
    "aria-describedby": describedBy,
    // The app's own paste handler runs first; the paperclip's only when on.
    ...(attachOn
      ? {
          onPaste: (e: ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
            inputProps?.onPaste?.(e);
            if (!e.defaultPrevented) paperclip.onPaste(e);
          },
        }
      : {}),
  } as const;
  const locked = disabled || readOnly;
  const busy = dictation.status !== "idle";
  const handleKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    onKeyDown?.(e);
    if (!onSubmit || e.defaultPrevented) return;
    // The one submit-key rule (composer.ts). A key that would submit and may
    // not is still the package's: in a one-line field the browser would
    // otherwise send the native form, mid-take, without the words.
    const action = submitKeyAction(submitKeyOf(e), {
      shape: multiline ? "multiline" : "single",
      busy,
      locked,
    });
    if (action === "type") return;
    e.preventDefault();
    if (action === "submit") onSubmit();
  };

  const extras = readOnly ? [] : (attachExtras ?? []);
  // The handle submits with the CURRENT props, never the first render's.
  const submitRef = useRef(async () => {});
  useEffect(() => {
    submitRef.current = async () => {
      if (!onSubmit || locked || busy) return;
      onSubmit();
    };
  });
  useImperativeHandle(handleRef, () => ({
    setText: (next: string) => {
      if (readOnly) return;
      setUndo(null);
      set(clipToMaxLength(next, maxLength));
    },
    addFiles: (files: FileList | File[]) => addFilesThroughPaperclip(paperclip, files),
    focus: () => fieldRef.current?.focus(),
    submit: () => submitRef.current(),
  }));
  // A keystroke: the box already holds the words; the app gets the real event.
  const onChange = (e: ChangeEvent<DictationFieldElement>) => {
    const next = e.target.value;
    setUndo(null);
    valueRef.current = next;
    if (!controlled) setOwn(next);
    onValueChange?.(next);
    onChangeEvent?.(e);
  };

  const setRefs = (el: DictationFieldElement | null) => {
    fieldRef.current = el;
    if (multiline) areaRef.current = el as HTMLTextAreaElement | null;
    for (const r of [inputRef, forwardedRef]) {
      if (typeof r === "function") r(el);
      else if (r) (r as { current: unknown }).current = el;
    }
  };

  const input = multiline ? (
    <textarea
      {...inputProps}
      {...common}
      ref={setRefs}
      rows={rows}
      onChange={onChange}
      onKeyDown={handleKeyDown}
    />
  ) : (
    <input
      {...inputProps}
      {...common}
      ref={setRefs}
      type="text"
      enterKeyHint={inputProps?.enterKeyHint ?? "done"}
      onChange={onChange}
      onKeyDown={handleKeyDown}
    />
  );

  return (
    <TypingBox
      wrapRef={focus.wrapRef}
      wrapClassName={["ck-field-wrap", isInvalid && "ck-field-invalid", className]
        .filter(Boolean)
        .join(" ")}
      onWrapFocus={() => {
        syncFromBox();
        focus.onFocus();
      }}
      onWrapBlur={focus.onBlur}
      frameClassName="ck-field-frame"
      boxClassName={multiline ? "ck-field" : "ck-field ck-field-single"}
      dictation={dictation}
      voiceLabels={labels}
      paperclip={paperclip}
      removeLabel={labels.remove}
      above={
        label && (
          <label className="ck-field-label" htmlFor={fieldId}>
            {label}
          </label>
        )
      }
      input={input}
      tools={
        // `ck-tools`: the composer's tools row, so the paperclip and the
        // microphone look the same in every box.
        <div className="ck-field-actions ck-tools">
          <PaperclipButton
            paperclip={paperclip}
            extras={extras}
            disabled={disabled}
            labels={labels}
          />
          {canImprove && (
            <button
              type="button"
              className="ck-field-improve"
              aria-expanded={open}
              disabled={disabled || working}
              onClick={() => setOpen((o) => !o)}
            >
              {labels.improve}
            </button>
          )}
          {voiceOn && <MicButton dictation={dictation} disabled={disabled} labels={labels} />}
        </div>
      }
      below={
        <>
          {errorId && (
            <p id={errorId} className="ck-field-error" role="alert">
              {error}
            </p>
          )}

          {open && improve && !readOnly && (
            <div className="ck-field-improve-panel">
              {improve.suggestions && improve.suggestions.length > 0 && (
                <div className="ck-field-suggestions" role="group">
                  {improve.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="ck-field-suggestion"
                      disabled={working}
                      onClick={() => void run(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <div className="ck-field-improve-row">
                <DictationField
                  value={instruction}
                  onValueChange={setInstruction}
                  multiline={false}
                  placeholder={labels.improveWhat}
                  ariaLabel={labels.improveWhat}
                  voice={voice}
                  disabled={working}
                  labels={overrides}
                  onSubmit={() => void run(instruction)}
                />
                <button
                  type="button"
                  className="ck-field-apply"
                  disabled={working || !instruction.trim()}
                  onClick={() => void run(instruction)}
                >
                  {working ? labels.improveWorking : labels.improveApply}
                </button>
              </div>
              {failed && (
                <p className="ck-problem" role="alert">
                  <span>{labels.improveFailed}</span>
                </p>
              )}
            </div>
          )}

          {undo !== null && !readOnly && (
            <p className="ck-field-undo" role="status">
              <span>{labels.improved}</span>
              <button
                type="button"
                className="ck-problem-retry"
                onClick={() => {
                  set(undo);
                  setUndo(null);
                }}
              >
                {labels.undo}
              </button>
            </p>
          )}
        </>
      }
      after={
        hint && (
          <div id={hintId} className="ck-field-hint">
            {hint}
          </div>
        )
      }
    />
  );
}

// The server has no layout; an effect is enough there.
const useLayoutEffectSafe = typeof window === "undefined" ? useEffect : useLayoutEffect;
