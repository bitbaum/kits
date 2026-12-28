"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Markdown, defaultRenderLink, type CitationMap, type RenderLink } from "./Markdown.js";
import { useClipboard, useStickToBottom } from "./hooks.js";
import { BranchNavigator } from "./AgentPrimitives.js";
import { DictationField, type DictationFieldHandle } from "./DictationField.js";
import { dropReplyLabel, extractReplies } from "../replies.js";
import { DEFAULT_WAITING_LABELS, STILL_WORKING_AFTER_MS, waitingLabel } from "../waiting.js";
import type { Speaker } from "../speech.js";
import type { AlertKind } from "../markdown.js";
import {
  AnswerActions,
  DEFAULT_ANSWER_ACTIONS_LABELS,
  type AnswerActionsLabels,
} from "./AnswerActions.js";
import type { AnswerFeedback } from "../review.js";
import type { RichRenderers } from "./renderers.js";
import type { MessageAttachment } from "../conversations.js";
import {
  IconArrowDown,
  IconCheck,
  IconChevron,
  IconCopy,
  IconFile,
  IconPencil,
  IconRetry,
  IconSwap,
  IconX,
  IconStop,
} from "./icons.js";

export type ChatSpeaker = {
  /** Shown above the message when more than one agent can answer. */
  name: string;
  /** Stable id for styling (`ck-from-<id>`), e.g. "cat" or "loki". */
  id?: string;
  /**
   * An agent is a member of the conversation, not a feature of it: say so.
   * `"agent"` draws a small "Agent" mark beside the name, so a reader in a
   * room of people and agents always knows which is which.
   */
  kind?: "agent" | "person";
  /**
   * Whose request the agent is working on — the person who asked and who
   * answers for what it does ("Loki · for Georgy"). An agent's words are
   * never unattributed in a shared room.
   */
  onBehalfOf?: string;
};

export type ChatMessageData = {
  id: string;
  role: "user" | "assistant";
  content: string;
  speaker?: ChatSpeaker;
  citations?: CitationMap;
  /**
   * The ids of every version of this message, this one's among them, oldest
   * first: a question asked again in other words, an answer tried again. With
   * the thread's `onVersion` it shows "2 / 3" and the way to the others.
   */
  versions?: readonly string[];
  /** The turn failed: shown as a failure with Retry, never as silence. */
  failed?: boolean;
  /**
   * Said in a live call, not sent through the transport. A store whose server
   * writes the transport's turns itself (and so ignores `append`) saves these:
   * nothing else has.
   */
  spoken?: boolean;
  /** Why THIS turn failed, kept with it: `message` is shown in its bubble
   *  (else `content`, else the `failed` label), `kind` is the product's code
   *  for the reason (a footer can link the fix). Two failures in one chat
   *  each keep their own words. */
  failure?: ChatFailure;
  /** What the person sent with their words: pictures drawn small above the
   *  bubble, other files as their name. */
  attachments?: readonly MessageAttachment[];
  /** The product's own things that went with the person's words (one of
   *  their listings, a document the model reads), drawn as chips beside the
   *  pictures and files. Kept with the message, so they survive a reload. */
  chips?: readonly MessageChip[];
  /**
   * What the person is likely to say next, as one-tap buttons under the
   * latest answer. Leave it out and a `quick_replies` block in `content` is
   * used instead (see `REPLIES_INSTRUCTION`).
   */
  replies?: readonly string[];
  /**
   * What the model did before answering — "Thought for 3m 38s ›" with the
   * steps under it, the way the ChatGPT and Claude apps show it. Closed by
   * default; the answer is what the reader came for.
   */
  thinking?: Thinking;
};

/** Why a turn failed, as the transport said it (see `ChatTurnError`). */
export type ChatFailure = {
  kind?: string;
  message?: string;
  /**
   * The way on, when there is one the reader can take: "Get a pass" after a
   * spent allowance, "Connect a model" after a picture nothing can read.
   * Drawn as a link beside Retry (fleet AGENTS.md, "No dead ends").
   */
  action?: ChatFailureAction;
  /** False when trying again cannot work (an allowance that resets tomorrow): no Retry button. Default true. */
  retry?: boolean;
};

/** A link under a failed turn. */
export type ChatFailureAction = { label: string; href: string };

/** A product's thing on the person's message: a label, and where it opens. */
export type MessageChip = { label: string; href?: string; kind?: string };

/** What `renderFooter` knows about the answer it is drawn under. */
export type FooterInfo = {
  /** The newest answer in the thread — where "what next" belongs. */
  isLatest: boolean;
  /** The message's place in the thread, from 0. */
  index: number;
};

export type ThinkingStep = {
  label: string;
  detail?: string;
};
export type Thinking = {
  /** How long it took, in milliseconds. */
  durationMs?: number;
  /** The steps, in order: searches, tool calls, reasoning in one line each. */
  steps?: readonly ThinkingStep[];
  /** A short summary of the reasoning, if the model gives one. */
  summary?: string;
};

/** "3m 38s", "42s", "1h 02m" — the ChatGPT app's unit words, so a product
 *  translating the labels still gets one shape. */
export function formatThinkingDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

/**
 * The same question to another AI. The product says which there are and asks;
 * the row, the choice and its words are the package's.
 */
export type AnotherAnswer = {
  /** Who else can answer this one. Leave out the AI that wrote it. */
  choices: (answer: ChatMessageData) => readonly { id: string; label: string }[];
  /** Ask it: for this one answer. What the person usually uses stays. */
  onAsk: (answer: ChatMessageData, id: string) => void;
  /** Who wrote this answer, by name, shown at the end of the row. */
  by?: (answer: ChatMessageData) => string | null | undefined;
};

export type ThreadLabels = AnswerActionsLabels & {
  /** "Ask another AI", what stands before the choices, and the way back. */
  another?: string;
  anotherAsk?: string;
  anotherClose?: string;
  /** "Thought for {time}" — `{time}` is replaced; without a duration, `thought`. */
  thoughtFor: string;
  thought: string;
  thinking: string;
  working: string;
  /** The same line once a turn has been quiet for `STILL_WORKING_AFTER_MS` (`waiting.ts`). */
  stillWorking?: string;
  stopped: string;
  /** Under a question nothing answered: the page closed, or the turn was cut off. */
  unanswered: string;
  jump: string;
  failed: string;
  loading: string;
  replies: string;
  /** The mark beside an agent's name (`speaker.kind: "agent"`). */
  agent?: string;
  /** "for {name}" — whose request an agent is working on; `{name}` is replaced. */
  onBehalfOf?: string;
  /** The word over a `> [!CAUTION]` callout in an answer, in the product's language. */
  alerts?: Partial<Record<AlertKind, string>>;
  /** Over a block of code: its button, and its name when no language is given. */
  copyCode?: string;
  code?: string;
  /** Under the person's own message (`onEdit`), and in the box it opens. */
  edit?: string;
  editSend?: string;
  editCancel?: string;
  /** For a screen reader, on "2 / 3" (`onVersion`). */
  versions?: string;
  previousVersion?: string;
  nextVersion?: string;
};

export const DEFAULT_THREAD_LABELS: ThreadLabels = {
  ...DEFAULT_ANSWER_ACTIONS_LABELS,
  thoughtFor: "Thought for {time}",
  thought: "What it did",
  thinking: "Thinking",
  working: DEFAULT_WAITING_LABELS.working,
  stillWorking: DEFAULT_WAITING_LABELS.stillWorking,
  stopped: "Stopped. Send it again to retry.",
  unanswered: "This was not answered. The page closed or the answer stopped before it was done.",
  jump: "Jump to the latest message",
  failed: "That did not go through.",
  loading: "Loading conversation",
  replies: "Suggested replies",
  agent: "Agent",
  onBehalfOf: "for {name}",
  copyCode: "Copy code",
  code: "Code",
  edit: "Edit",
  editSend: "Send",
  editCancel: "Cancel",
  versions: "Versions",
  previousVersion: "Previous version",
  nextVersion: "Next version",
};

function Versions({
  message,
  onVersion,
  labels,
}: {
  message: ChatMessageData;
  onVersion?: (id: string) => void;
  labels: ThreadLabels;
}) {
  const all = message.versions ?? [];
  if (!onVersion || all.length < 2) return null;
  return (
    <BranchNavigator
      index={Math.max(0, all.indexOf(message.id))}
      total={all.length}
      onChange={(i) => onVersion(all[i]!)}
      labels={{
        versions: labels.versions ?? "Versions",
        previous: labels.previousVersion ?? "Previous version",
        next: labels.nextVersion ?? "Next version",
      }}
    />
  );
}

/** What stands under the person's own words: Copy, Edit, and the other versions. */
function QuestionActions({
  message,
  onEdit,
  onVersion,
  labels,
}: {
  message: ChatMessageData;
  onEdit?: () => void;
  onVersion?: (id: string) => void;
  labels: ThreadLabels;
}) {
  const { copied, copy } = useClipboard();
  const said = copied ? labels.copied : labels.copy;
  return (
    <div className="ck-turn-actions ck-question-actions">
      <Versions message={message} onVersion={onVersion} labels={labels} />
      <button
        type="button"
        className="ck-action ck-action-icon"
        onClick={() => copy(message.content)}
        aria-label={said}
        title={said}
      >
        {copied ? <IconCheck /> : <IconCopy />}
      </button>
      {onEdit && (
        <button
          type="button"
          className="ck-action ck-action-icon"
          onClick={onEdit}
          aria-label={labels.edit}
          title={labels.edit}
        >
          <IconPencil />
        </button>
      )}
    </div>
  );
}

/** The person's message, open for other words. Escape leaves it as it was. */
function QuestionEditor({
  text,
  onSend,
  onCancel,
  labels,
}: {
  text: string;
  onSend: (text: string) => void;
  onCancel: () => void;
  labels: ThreadLabels;
}) {
  const [draft, setDraft] = useState(text);
  const field = useRef<DictationFieldHandle>(null);
  useEffect(() => field.current?.focus(), []);
  const words = draft.trim();
  const send = () => {
    if (words) onSend(words);
  };
  return (
    <div className="ck-edit">
      <DictationField
        handleRef={field}
        multiline
        rows={2}
        value={draft}
        onValueChange={setDraft}
        ariaLabel={labels.edit}
        onSubmit={send}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        }}
      />
      <div className="ck-edit-row">
        <button type="button" className="ck-edit-cancel" onClick={onCancel}>
          {labels.editCancel}
        </button>
        <button type="button" className="ck-edit-send" onClick={send} disabled={!words}>
          {labels.editSend}
        </button>
      </div>
    </div>
  );
}

/**
 * One turn. The asymmetry is deliberate: the person's own words get a pill —
 * a short aside they already know — and the answer gets the full column with
 * no box, because it is the thing being READ. Copy is on every answer; Retry
 * only on the last one, unless the product keeps versions (`onVersion`): then
 * a fork loses nothing.
 */
export function ChatMessage({
  message,
  onRetry,
  another,
  renderLink = defaultRenderLink,
  showSpeaker = true,
  footer,
  last = false,
  onReply,
  speaker,
  share,
  onFeedback,
  renderers,
  onEdit,
  onVersion,
  labels = DEFAULT_THREAD_LABELS,
}: {
  message: ChatMessageData;
  /** The person's own message, sent again in other words. */
  onEdit?: (text: string) => void;
  /** Show another version of this message (`message.versions`). */
  onVersion?: (id: string) => void;
  /** Thumbs under the answer; the product keeps and exports what it learns. */
  onFeedback?: (feedback: AnswerFeedback) => void;
  /** The app's drawing for chart blocks (`{ chart }`); without it, a table. */
  renderers?: RichRenderers;
  /** The app's voice for Listen (the browser's without it). */
  speaker?: Speaker | null;
  /** What Share hands to the system sheet. `false` hides Share. */
  share?: { title?: string; url?: string } | false;
  /** Send a suggested reply. Without it no reply buttons are shown. */
  onReply?: (text: string) => void;
  /** The latest answer: its actions stay visible (they are what you want next). */
  last?: boolean;
  onRetry?: () => void;
  /** "Ask another AI" in the row under this answer. */
  another?: AnotherAnswer;
  renderLink?: RenderLink;
  /** Hide the name when only one agent ever speaks. */
  showSpeaker?: boolean;
  /** Under the answer: provenance, sources, an action card. */
  footer?: ReactNode;
  labels?: ThreadLabels;
}) {
  const [editing, setEditing] = useState(false);
  if (message.role === "user") {
    return (
      <div className={editing ? "ck-turn ck-turn-user ck-turn-editing" : "ck-turn ck-turn-user"}>
        {((message.attachments && message.attachments.length > 0) ||
          (message.chips && message.chips.length > 0)) && (
          <div className="ck-turn-files">
            {message.attachments?.map((a, i) =>
              a.kind === "image" && a.previewUrl ? (
                <img key={i} src={a.previewUrl} alt={a.name} className="ck-attach-thumb" />
              ) : (
                <span key={i} className="ck-attach-file">
                  <IconFile />
                  <span className="ck-truncate">{a.name}</span>
                </span>
              ),
            )}
            {message.chips?.map((c, i) =>
              c.href ? (
                <a key={`c${i}`} href={c.href} className="ck-attach-file ck-turn-chip">
                  <IconFile />
                  <span className="ck-truncate">{c.label}</span>
                </a>
              ) : (
                <span key={`c${i}`} className="ck-attach-file ck-turn-chip">
                  <IconFile />
                  <span className="ck-truncate">{c.label}</span>
                </span>
              ),
            )}
          </div>
        )}
        {editing && onEdit ? (
          <QuestionEditor
            text={message.content}
            labels={labels}
            onCancel={() => setEditing(false)}
            onSend={(text) => {
              setEditing(false);
              if (text !== message.content) onEdit(text);
            }}
          />
        ) : (
          message.content && <div className="ck-bubble">{message.content}</div>
        )}
        {!editing && message.content && (onEdit || (onVersion && message.versions)) && (
          <QuestionActions
            message={message}
            onEdit={onEdit && (() => setEditing(true))}
            onVersion={onVersion}
            labels={labels}
          />
        )}
      </div>
    );
  }

  const parsed = extractReplies(message.content);
  const replies = message.replies ?? parsed.replies;
  // Replies handed in by the app still get no heading drawn over them.
  if (message.replies && message.replies.length > 0) parsed.text = dropReplyLabel(parsed.text);
  const cls = ["ck-turn", "ck-turn-answer"];
  if (message.speaker?.id) cls.push(`ck-from-${message.speaker.id}`);
  // A failed turn and the latest answer never hide their buttons: Retry after
  // a failure is the one thing the reader needs, and a hover it cannot do on
  // a phone must not stand between them.
  if (last || message.failed) cls.push("ck-turn-pinned");
  if (message.failed) cls.push("ck-turn-failed");
  return (
    <div className={cls.join(" ")}>
      {showSpeaker && message.speaker && <SpeakerLine speaker={message.speaker} labels={labels} />}
      {message.thinking && <ThinkingRow thinking={message.thinking} labels={labels} />}
      {message.failed ? (
        <p className="ck-failed" role="status" data-ck-failure={message.failure?.kind}>
          {message.failure?.message || message.content || labels.failed}
        </p>
      ) : (
        <Markdown
          text={parsed.text}
          citations={message.citations}
          renderLink={renderLink}
          onReply={last ? onReply : undefined}
          renderers={renderers}
          alertLabels={labels.alerts}
          codeLabels={codeLabels(labels)}
        />
      )}
      {footer}
      {message.failed ? (
        (message.failure?.action || another || (onRetry && message.failure?.retry !== false)) && (
          <div className="ck-turn-actions">
            {message.failure?.action && (
              <a className="ck-action ck-failure-action" href={message.failure.action.href}>
                {message.failure.action.label}
              </a>
            )}
            {onRetry && message.failure?.retry !== false && (
              <button type="button" className="ck-action" onClick={onRetry}>
                <IconRetry />
                <span>{labels.retry}</span>
              </button>
            )}
            {another && <Another message={message} another={another} labels={labels} />}
          </div>
        )
      ) : (
        <AnswerActions
          text={parsed.text}
          onRetry={onRetry}
          speaker={speaker}
          share={share}
          labels={labels}
          messageId={message.id}
          onFeedback={onFeedback}
        >
          <Versions message={message} onVersion={onVersion} labels={labels} />
          {another && <Another message={message} another={another} labels={labels} />}
        </AnswerActions>
      )}
      {last && onReply && !message.failed && replies.length > 0 && (
        <ChatReplies replies={replies} onPick={onReply} label={labels.replies} />
      )}
    </div>
  );
}

/** "Ask another AI" in the row under an answer, and who wrote this one. */
function Another({
  message,
  another,
  labels,
}: {
  message: ChatMessageData;
  another: AnotherAnswer;
  labels: ThreadLabels;
}) {
  const [open, setOpen] = useState(false);
  const choices = another.choices(message);
  const by = message.failed ? null : another.by?.(message);
  return (
    <>
      {choices.length > 0 && (
        <button
          type="button"
          className="ck-action"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <IconSwap />
          <span>{labels.another ?? "Ask another AI"}</span>
        </button>
      )}
      {by && <span className="ck-another-by">{by}</span>}
      {open && choices.length > 0 && (
        <div className="ck-another" role="group" aria-label={labels.another ?? "Ask another AI"}>
          <span>{labels.anotherAsk ?? "Ask"}</span>
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              className="ck-another-choice"
              onClick={() => {
                setOpen(false);
                another.onAsk(message, c.id);
              }}
            >
              {c.label}
            </button>
          ))}
          <button
            type="button"
            className="ck-action"
            aria-label={labels.anotherClose ?? "Close"}
            title={labels.anotherClose ?? "Close"}
            onClick={() => setOpen(false)}
          >
            <IconX />
          </button>
        </div>
      )}
    </>
  );
}

const codeLabels = (l: ThreadLabels) => ({
  ...(l.copyCode ? { copyCode: l.copyCode } : {}),
  ...(l.code ? { code: l.code } : {}),
  copied: l.copied,
});

/** Who is speaking: the name, an "Agent" mark, and whom it works for. */
function SpeakerLine({ speaker, labels }: { speaker: ChatSpeaker; labels: ThreadLabels }) {
  const agent = speaker.kind === "agent";
  return (
    <span className={agent ? "ck-speaker ck-speaker-agent" : "ck-speaker"}>
      {speaker.name}
      {agent && (
        <span className="ck-speaker-kind">{labels.agent ?? DEFAULT_THREAD_LABELS.agent}</span>
      )}
      {speaker.onBehalfOf && (
        <span className="ck-speaker-for">
          {" · "}
          {(labels.onBehalfOf ?? DEFAULT_THREAD_LABELS.onBehalfOf ?? "for {name}").replace(
            "{name}",
            speaker.onBehalfOf,
          )}
        </span>
      )}
    </span>
  );
}

/**
 * The replies under an answer. Exported for apps that render their own
 * thread, so the buttons look and behave the same in every product.
 */
export function ChatReplies({
  replies,
  onPick,
  label = DEFAULT_THREAD_LABELS.replies,
  disabled = false,
}: {
  replies: readonly string[];
  onPick: (text: string) => void;
  label?: string;
  disabled?: boolean;
}) {
  if (replies.length === 0) return null;
  return (
    <div className="ck-replies" role="group" aria-label={label}>
      {replies.map((r, i) => (
        // The first reply is the model's recommendation — what the person
        // would most likely say next — and is drawn as the lead, so "what do
        // I do now?" always has an answer under the answer.
        <button
          key={r}
          type="button"
          className={i === 0 ? "ck-reply ck-reply-lead" : "ck-reply"}
          disabled={disabled}
          onClick={() => onPick(r)}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

/**
 * The dots and one line while no word has arrived. The line changes once,
 * after `STILL_WORKING_AFTER_MS`, so a slow answer does not read as a page
 * that hung (`waiting.ts`). Mounted per live turn: the clock starts with it.
 */
function LiveWaiting({
  status,
  since,
  labels,
}: {
  status?: string;
  since?: number;
  labels: ThreadLabels;
}) {
  const [slow, setSlow] = useState(false);
  // The clock is read in the effect, never while rendering: the server and
  // the first paint agree on the first line whatever the time is.
  useEffect(() => {
    const waited = since === undefined ? 0 : Date.now() - since;
    const timer = setTimeout(() => setSlow(true), Math.max(0, STILL_WORKING_AFTER_MS - waited));
    return () => clearTimeout(timer);
  }, [since]);
  return (
    <p className="ck-live" role="status" aria-live="polite" data-ck-waiting={slow ? "slow" : "new"}>
      <span className="ck-dots" aria-hidden>
        <span />
        <span />
        <span />
      </span>
      {waitingLabel(
        slow ? STILL_WORKING_AFTER_MS : 0,
        {
          working: labels.working,
          ...(labels.stillWorking ? { stillWorking: labels.stillWorking } : {}),
        },
        status,
      )}
    </p>
  );
}

export type LiveTurn = {
  /** What has streamed in so far. */
  text?: string;
  /** What it is doing before the first word ("Reading the fleet map"). */
  status?: string;
  /** When the turn began (ms since the epoch), if the app knows: a thread
   *  mounted late still says "still working" on time. Without it the clock
   *  starts when the waiting line appears. */
  since?: number;
  /** The steps so far, newest last; shown open while the turn runs. */
  steps?: readonly ThinkingStep[];
  speaker?: ChatSpeaker;
};

/**
 * "Thought for 3m 38s ›" above an answer, opening to the steps; while a turn
 * runs, the same row open with the steps arriving and the newest one marked.
 */
export function ThinkingRow({
  thinking,
  live = false,
  labels = DEFAULT_THREAD_LABELS,
}: {
  thinking: Thinking;
  live?: boolean;
  labels?: ThreadLabels;
}) {
  const steps = thinking.steps ?? [];
  if (!live && steps.length === 0 && !thinking.summary && thinking.durationMs === undefined)
    return null;
  const title = live
    ? labels.thinking
    : thinking.durationMs !== undefined
      ? labels.thoughtFor.replace("{time}", formatThinkingDuration(thinking.durationMs))
      : labels.thought;
  const body =
    steps.length > 0 || thinking.summary ? (
      <div className="ck-thinking-body">
        {thinking.summary && <p>{thinking.summary}</p>}
        {steps.length > 0 && (
          <ol className="ck-thinking-steps">
            {steps.map((step, i) => (
              <li
                key={i}
                className={live && i === steps.length - 1 ? "ck-thinking-now" : undefined}
              >
                <span>{step.label}</span>
                {step.detail && <small>{step.detail}</small>}
              </li>
            ))}
          </ol>
        )}
      </div>
    ) : null;
  if (live)
    return (
      <div className="ck-thinking ck-thinking-live" role="status" aria-live="polite">
        <span className="ck-thinking-title">
          <span className="ck-dots" aria-hidden>
            <span />
            <span />
            <span />
          </span>
          {title}
        </span>
        {body}
      </div>
    );
  if (!body)
    return (
      <p className="ck-thinking">
        <span className="ck-thinking-title">{title}</span>
      </p>
    );
  return (
    <details className="ck-thinking">
      <summary className="ck-thinking-title">
        {title}
        <IconChevron />
      </summary>
      {body}
    </details>
  );
}

/**
 * The conversation. Follows new tokens only while the reader is at the
 * bottom, with a button back down once they are not; a turn in flight can be
 * stopped from where it is being written.
 */
export function ChatThread({
  messages,
  live = null,
  loading = false,
  stopped = false,
  unanswered = false,
  onStop,
  onRetry,
  another,
  onReply,
  onEdit,
  onVersion,
  renderLink = defaultRenderLink,
  renderFooter,
  renderBefore,
  readFromQuestion,
  showSpeakers,
  speaker,
  share,
  onFeedback,
  renderers,
  empty,
  children,
  labels: labelOverrides,
}: {
  messages: ChatMessageData[];
  /** Thumbs under every answer (chatkit's feedback loop, README). */
  onFeedback?: (feedback: AnswerFeedback) => void;
  /**
   * The app's drawing for chart blocks: `{ chart: (block) => <Chart … /> }`.
   * Without it (or when it returns null) chatkit shows the caption and a
   * table of the data. `ChatScreen renderers` sets the same for every answer.
   */
  renderers?: RichRenderers;
  /** The app's voice for Listen under every answer (the browser's without it). */
  speaker?: Speaker | null;
  /** What Share hands to the system sheet. `false` hides Share. */
  share?: { title?: string; url?: string } | false;
  live?: LiveTurn | null;
  loading?: boolean;
  /** The person stopped the last turn themselves. */
  stopped?: boolean;
  /**
   * The last message is the person's and nothing is answering it
   * (`unansweredTurn`): the thread says so and, with `onRetry`, offers to ask
   * again. Without this a reload mid-answer left a question with nothing
   * under it and no way forward.
   */
  unanswered?: boolean;
  onStop?: () => void;
  /**
   * Retry an answer: the last one, or, with `onVersion`, any (its message is
   * handed over). A failed one is always offered.
   */
  onRetry?: (answer?: ChatMessageData) => void;
  /** "Ask another AI" beside Try again, on the same answers; also on a failed one. */
  another?: AnotherAnswer;
  /**
   * The person sends one of their messages again in other words. The product
   * asks anew from there; with `onVersion` the first wording stays reachable.
   */
  onEdit?: (message: ChatMessageData, text: string) => void;
  /** Show the version with this id (`ChatMessageData.versions`). */
  onVersion?: (id: string) => void;
  /**
   * Send a suggested reply — usually the same function the Composer's
   * `onSend` calls. Buttons appear under the latest answer only, and never
   * while a turn is in flight.
   */
  onReply?: (text: string) => void;
  renderLink?: RenderLink;
  /** App-specific content under an answer (sources, an action card); the
   *  second argument says whether it is the latest answer, and where it is. */
  renderFooter?: (m: ChatMessageData, info: FooterInfo) => ReactNode;
  /**
   * Something between turns, drawn before this message (usually a
   * `ThreadDivider`: "From here: Talk", a day, someone joining). Null for
   * none. The thread decides where it sits; the app decides when.
   */
  renderBefore?: (
    m: ChatMessageData,
    info: { index: number; messages: readonly ChatMessageData[] },
  ) => ReactNode;
  /**
   * A long answer stays at its beginning: following stops once the question
   * stands at the top, and the button offers the way down. For answers one
   * reads (a few suggestions with their reasons), not a feed one watches.
   */
  readFromQuestion?: boolean;
  /** Default: shown when more than one speaker appears in the thread. */
  showSpeakers?: boolean;
  /** Shown instead of the thread before the first message (starters). */
  empty?: ReactNode;
  /** After the last turn (a note, a picker). */
  children?: ReactNode;
  labels?: Partial<ThreadLabels>;
}) {
  const labels = { ...DEFAULT_THREAD_LABELS, ...labelOverrides };
  const { scrollRef, endRef, following, pageScroll, onScroll, jumpToBottom } = useStickToBottom(
    [messages.length, live?.text, live?.status, live?.steps?.length, stopped],
    messages.filter((message) => message.role === "user").length,
    readFromQuestion,
  );

  if (loading) {
    return (
      <div className="ck-thread-loading" role="status">
        {labels.loading}
      </div>
    );
  }
  if (messages.length === 0 && !live && !stopped) return <>{empty ?? null}</>;

  const speakers = new Set(
    [...messages.map((m) => m.speaker?.name), live?.speaker?.name].filter(Boolean),
  );
  const named = showSpeakers ?? speakers.size > 1;
  const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <div className="ck-thread-wrap">
      <div ref={scrollRef} className="ck-thread" onScroll={onScroll}>
        <div className="ck-thread-inner">
          {messages.map((m, index) => (
            <Fragment key={m.id}>
              {renderBefore?.(m, { index, messages }) ?? null}
              <ChatMessage
                message={m}
                onRetry={
                  onRetry && (onVersion || m.id === lastAnswer?.id) && !live
                    ? () => onRetry(m)
                    : undefined
                }
                another={(onVersion || m.id === lastAnswer?.id) && !live ? another : undefined}
                onEdit={onEdit && !live ? (text) => onEdit(m, text) : undefined}
                onVersion={live ? undefined : onVersion}
                renderLink={renderLink}
                showSpeaker={named}
                footer={renderFooter?.(m, { isLatest: m.id === lastAnswer?.id, index })}
                last={m.id === lastAnswer?.id}
                onReply={live || stopped ? undefined : onReply}
                speaker={speaker}
                share={share}
                onFeedback={onFeedback}
                renderers={renderers}
                labels={labels}
              />
            </Fragment>
          ))}
          {live && (
            <div className="ck-turn ck-turn-answer">
              {named && live.speaker && <SpeakerLine speaker={live.speaker} labels={labels} />}
              {live.steps && live.steps.length > 0 && (
                <ThinkingRow thinking={{ steps: live.steps }} live labels={labels} />
              )}
              {live.text ? (
                <Markdown
                  text={extractReplies(live.text, { streaming: true }).text}
                  renderLink={renderLink}
                  renderers={renderers}
                  alertLabels={labels.alerts}
                  codeLabels={codeLabels(labels)}
                />
              ) : live.steps && live.steps.length > 0 ? null : (
                <LiveWaiting status={live.status} since={live.since} labels={labels} />
              )}
              {onStop && (
                <button type="button" className="ck-stop" onClick={onStop}>
                  <IconStop />
                  {labels.stop}
                </button>
              )}
            </div>
          )}
          {stopped && !live && (
            <p className="ck-stopped" role="status">
              {labels.stopped}
            </p>
          )}
          {unanswered && !stopped && !live && !loading && (
            <div className="ck-unanswered" role="status">
              <p>{labels.unanswered}</p>
              {onRetry && (
                <button type="button" className="ck-action" onClick={() => onRetry()}>
                  <IconRetry />
                  <span>{labels.retry}</span>
                </button>
              )}
            </div>
          )}
          {children}
          <div ref={endRef} />
        </div>
      </div>
      {!following && (
        <button
          type="button"
          className={`ck-jump${pageScroll ? " ck-jump-page" : ""}`}
          onClick={jumpToBottom}
          aria-label={labels.jump}
          title={labels.jump}
        >
          <IconArrowDown />
        </button>
      )}
    </div>
  );
}

/**
 * A starter: the words it sends, or an object when the button says something
 * else (`label`) or is in another language than the page (`lang`, set on the
 * button, so a screen reader and the font read it right).
 */
export type Starter =
  | string
  | { label: string; prompt?: string; text?: string; lang?: string }
  | { text: string; label?: string; prompt?: string; lang?: string };

/** What a starter shows, what it sends, and its language. */
export function starterParts(s: Starter): { label: string; prompt: string; lang?: string } {
  if (typeof s === "string") return { label: s, prompt: s };
  const prompt = s.prompt ?? s.text ?? s.label ?? "";
  return { label: s.label ?? prompt, prompt, lang: s.lang };
}

/** The empty state that starts a conversation. It disappears once one has. */
export function ChatStarters({
  starters,
  onPick,
  title,
}: {
  starters: readonly Starter[];
  onPick: (prompt: string) => void;
  title?: ReactNode;
}) {
  return (
    <div className="ck-starters">
      {title && <div className="ck-starters-title">{title}</div>}
      <div className="ck-starters-list">
        {starters.map((s, i) => {
          const { label, prompt, lang } = starterParts(s);
          return (
            <button
              key={i}
              type="button"
              className="ck-starter"
              lang={lang}
              onClick={() => onPick(prompt)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * A thin rule with a word in it, between two turns: where the conversation
 * changed (a mode, a day, a participant). Quiet on purpose; it is read in
 * passing, not acted on. Put it in `renderBefore`, or after the last turn.
 */
export function ThreadDivider({ label }: { label: string }) {
  return (
    <p className="ck-divider" role="separator" aria-label={label}>
      <span aria-hidden>{label}</span>
    </p>
  );
}
