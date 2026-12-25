"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { canWrite } from "@bitbaum/threadkit";
import { DEFAULT_ATTACHMENT_POLICY } from "../thread-rules.js";
import { plainTextForSpeech } from "../speech.js";
import { MESSAGE_FILES_ACCEPT, type AttachSource } from "../attachments.js";
import {
  agentsPresent,
  attachmentSummary,
  conversationTitle,
  failureText,
  listTime,
  otherPeople,
  participantOf,
  QUICK_REACTIONS,
  quoteOf,
  quoteText,
  reactionOf,
  reviveMessage,
  sessionDrafts,
  soleAgent,
  withMention,
  type MessengerAgent,
  type MessengerCard,
  type MessengerConversation,
  type MessengerDrafts,
  type MessengerMessage,
  type MessengerParticipant,
  type MessengerPerson,
  type MessengerTransport,
} from "../messenger.js";
import type { AttachExtra } from "./AttachMenu.js";
import {
  Composer,
  type ComposerHandle,
  type ComposerLabelOverrides,
  type ComposerVoice,
} from "./Composer.js";
import { ConversationList, type ConversationListProps } from "./ConversationList.js";
import { useViewportHeight } from "./hooks.js";
import {
  IconAgent,
  IconArrowLeft,
  IconCheck,
  IconCopy,
  IconFile,
  IconMore,
  IconPencil,
  IconReply,
  IconRetry,
  IconSearch,
  IconSpinner,
  IconBellOff,
  IconForward,
  IconInfo,
  IconPin,
  IconTrash,
  IconUsers,
  IconWaveform,
  IconVideo,
  IconX,
} from "./icons.js";
import type { RenderLink } from "./Markdown.js";
import { MessengerAvatar } from "./MessageAttachments.js";
import { ForwardSheet } from "./ForwardSheet.js";
import { MessageInfo } from "./MessageInfo.js";
import { MessageThread } from "./MessageThread.js";
import {
  messengerLabels,
  type MessengerLabelOverrides,
  type MessengerLabels,
} from "./messenger-labels.js";
import { Sheet, prefersSheet } from "./Sheet.js";
import { useMessenger, type MessengerInitial } from "./use-messenger.js";
import { VoiceBar, canRecordVoice } from "./VoiceRecorder.js";
import {
  useUploads,
  type UploadItem,
  type UploadOptions,
  type UploadsController,
} from "./use-uploads.js";

/** How many earlier pages are loaded to reach a found message. */
const REVEAL_MAX_PAGES = 20;

export type MessengerComposerOptions = {
  /** The microphone. Pass `{ transcribeUrl }` so it works where the browser's
   *  recogniser does not. */
  voice?: ComposerVoice | false;
  /** What may be attached and how photos are shrunk. `false` offers no files
   *  even when the transport can upload. */
  attach?: UploadOptions | false;
  /** Inside the box, above the words: a product's own line ("Sending as …"). */
  header?: ReactNode;
  /** Around the box: a menu that needs the keys before the box does. */
  wrap?: (box: ReactNode) => ReactNode;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  /** What a conversation's box holds when it is opened by a link that says
   *  what to write. Wins over a kept draft, once. */
  initialDraft?: (conversationId: string) => string | undefined;
  labels?: ComposerLabelOverrides;
};

/** "How much?", asked once, the same way for every action that needs it. */
function AmountSheet({
  action,
  onClose,
  onConfirm,
  labels,
}: {
  action: MessengerComposerAction | null;
  onClose: () => void;
  onConfirm: (amount: number, note: string) => void;
  labels: MessengerLabels;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    setAmount("");
    setNote("");
    setInvalid(false);
  }, [action]);
  const unit = action?.amount?.unit ?? "";
  return (
    <Sheet
      open={action !== null}
      onClose={onClose}
      title={action?.label ?? ""}
      closeLabel={labels.close}
    >
      <form
        className="ck-msgr-amount"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          // A comma is a decimal point for half of Europe.
          const value = Number(amount.replace(",", ".").trim());
          if (!Number.isFinite(value) || value <= 0) {
            setInvalid(true);
            return;
          }
          onConfirm(value, note.trim());
        }}
      >
        <label className="ck-msgr-amount-field">
          <span>{labels.amount}</span>
          <span className="ck-msgr-amount-box">
            <input
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              aria-invalid={invalid}
              onChange={(e) => {
                setAmount(e.target.value);
                setInvalid(false);
              }}
              placeholder="0"
            />
            <span className="ck-msgr-amount-unit">{unit}</span>
          </span>
        </label>
        {invalid && (
          <p className="ck-msgr-amount-error" role="alert">
            {labels.amountInvalid}
          </p>
        )}
        <label className="ck-msgr-amount-field">
          <span>{labels.note}</span>
          <input
            value={note}
            maxLength={action?.amount?.noteMaxLength ?? 140}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="ck-msgr-confirm">
          <button type="button" className="ck-msgr-btn" onClick={onClose}>
            {labels.cancel}
          </button>
          <button type="submit" className="ck-msgr-btn ck-msgr-btn-primary">
            {action?.amount?.confirm}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/**
 * Something the app lets people do from the box's "+": send money, ask for
 * it, send a gift, share a listing. The app owns what happens; the package
 * owns where it is offered and, with `amount`, the one sheet that asks how
 * much — so "Request money" looks the same in every product.
 */
export type MessengerComposerAction = {
  id: string;
  label: string;
  detail?: string;
  icon?: ReactNode;
  /** Ask for an amount and a note first. `unit` is shown beside the number
   *  ("CHF"); `confirm` is the sheet's button ("Request"); `noteMaxLength` is
   *  how long a note the app can keep (140 when not given). */
  amount?: { unit: string; confirm: string; noteMaxLength?: number };
  /** Leave it out of conversations it makes no sense in (a group, an agent). */
  available?: (conversation: MessengerConversation) => boolean;
  onPick: (context: {
    conversation: MessengerConversation;
    /** Set when `amount` asked for them. */
    amount?: number;
    note?: string;
    /** Put a message in this conversation: words, a card, or both. */
    send: (body: string, card?: MessengerCard) => Promise<boolean>;
  }) => void | Promise<void>;
};

export type MessengerProps = {
  /** Who is using it. `id` is what their own messages carry as `authorId`. */
  viewer: { id: string };
  /** The app's backend (see `MessengerTransport`). */
  transport: MessengerTransport;
  /** Agents people can bring in by naming them. */
  agents?: readonly MessengerAgent[];
  /** The open conversation, when the app keeps it (the URL). */
  conversationId?: string | null;
  onConversationChange?: (id: string | null) => void;
  composer?: MessengerComposerOptions;
  /**
   * What the page already loaded on the server: shown at the first paint, with
   * no spinner in between. The transport is still asked once the browser has
   * taken over. Read once, when the Messenger starts.
   */
  initial?: MessengerInitial;
  /** Where unsent words are kept. Default: this tab (`sessionDrafts`). */
  drafts?: MessengerDrafts;
  /** Under the list's title. */
  listHeader?: ReactNode;
  /**
   * `false` for a page about ONE conversation (a client and their team, a
   * pair): no list beside it or behind it. Give `conversationId`, and `onBack`
   * if the page came from somewhere.
   */
  list?: boolean;
  /** With `list={false}`: the arrow in the top bar leads here, at every width. */
  onBack?: () => void;
  /** Under the top bar, for as long as the conversation is open: what everyone
   *  in it should know ("The coordination can read this"). */
  notice?: ReactNode;
  /** What the app adds to the box's "+" (see `MessengerComposerAction`). */
  actions?: readonly MessengerComposerAction[];
  /** At the end of a card, for this reader (a product's own control). */
  renderCardAction?: (card: MessengerCard, message: MessengerMessage) => ReactNode;
  /** At the end of a conversation's top bar: a product's own controls. */
  headerActions?: (conversation: MessengerConversation) => ReactNode;
  /** Where the name in the top bar leads (a profile), if anywhere. */
  profileHref?: (participant: MessengerParticipant) => string | undefined;
  search?: ConversationListProps["search"];
  renderLink?: RenderLink;
  /** The product's own mark for its agent, where it has no picture. */
  agentMark?: ReactNode;
  /**
   * `"parent"` (the default) fills the box it is given — give it a height.
   * `"viewport"` is the whole display and follows the visual viewport, so the
   * box rides above the phone keyboard.
   */
  fill?: "parent" | "viewport";
  locale?: string;
  timeZone?: string;
  agentPatienceMs?: number;
  labels?: MessengerLabelOverrides;
  className?: string;
};

function UploadTray({ uploads, labels }: { uploads: UploadsController; labels: MessengerLabels }) {
  if (uploads.items.length === 0) return null;
  return (
    <div className="ck-msgr-tray">
      {uploads.items.map((item) => (
        <UploadTile key={item.key} item={item} uploads={uploads} labels={labels} />
      ))}
    </div>
  );
}

function UploadTile({
  item,
  uploads,
  labels,
}: {
  item: UploadItem;
  uploads: UploadsController;
  labels: MessengerLabels;
}) {
  const busy = item.state === "preparing" || item.state === "uploading";
  return (
    <div
      className={`ck-msgr-upload ck-msgr-upload-${item.state}`}
      title={item.name}
      data-upload={item.state}
    >
      {item.previewUrl ? (
        <img src={item.previewUrl} alt={item.name} />
      ) : (
        <span className="ck-msgr-upload-file">
          {item.kind === "video" ? <IconVideo /> : <IconFile />}
          <span className="ck-truncate">{item.name}</span>
        </span>
      )}
      {busy && (
        <span
          className="ck-msgr-upload-bar"
          role="progressbar"
          aria-label={labels.uploading.replace("{name}", item.name)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(item.progress * 100)}
        >
          <span style={{ width: `${Math.round(item.progress * 100)}%` }} />
        </span>
      )}
      {item.state === "failed" && (
        <button
          type="button"
          className="ck-msgr-upload-retry"
          onClick={() => uploads.retry(item.key)}
          aria-label={`${labels.retryUpload}: ${item.name}`}
          title={labels.retryUpload}
        >
          <IconRetry />
        </button>
      )}
      <button
        type="button"
        className="ck-attach-remove"
        onClick={() => uploads.remove(item.key)}
        aria-label={labels.removeUpload(item.name)}
        title={labels.removeUpload(item.name)}
      >
        <IconX />
      </button>
    </div>
  );
}

/** A found message's words on a list row: an agent writes markdown, and a
 *  row of results is not where its asterisks belong. */
function foundText(message: MessengerMessage, conversation: MessengerConversation | null): string {
  const kind = participantOf(conversation ?? undefined, message.authorId)?.kind;
  return kind && kind !== "human" ? plainTextForSpeech(message.body) : message.body;
}

/** Find a message in the open conversation by its words. */
function ConversationSearch({
  open,
  onClose,
  conversation,
  viewerId,
  search,
  onPick,
  locale,
  timeZone,
  labels,
}: {
  open: boolean;
  onClose: () => void;
  conversation: MessengerConversation | null;
  viewerId: string;
  search: NonNullable<MessengerTransport["search"]>;
  onPick: (message: MessengerMessage) => void;
  locale?: string;
  timeZone?: string;
  labels: MessengerLabels;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<MessengerMessage[]>([]);
  const [state, setState] = useState<"idle" | "searching" | "failed">("idle");
  const id = conversation?.id;

  useEffect(() => {
    if (!open) {
      setQuery("");
      setFound([]);
      setState("idle");
    }
  }, [open]);

  useEffect(() => {
    const asked = query.trim();
    if (!open || !id || !asked) {
      setFound([]);
      setState("idle");
      return;
    }
    const request = new AbortController();
    setState("searching");
    const timer = setTimeout(() => {
      search(id, asked, { signal: request.signal })
        .then((list) => {
          if (request.signal.aborted) return;
          setFound(list.map(reviveMessage));
          setState("idle");
        })
        .catch(() => {
          if (!request.signal.aborted) setState("failed");
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [open, id, query, search]);

  const now = new Date();
  return (
    <Sheet open={open} onClose={onClose} title={labels.searchMessages} closeLabel={labels.close}>
      <div className="ck-msgr-new">
        <label className="ck-msgr-search">
          <IconSearch />
          <span className="ck-msgr-sr">{labels.searchMessages}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.searchMessagesPlaceholder}
            enterKeyHint="search"
          />
        </label>
        <div className="ck-msgr-new-body" aria-live="polite">
          {found.length === 0 && (
            <p className="ck-msgr-hint">
              {state === "searching" ? (
                <IconSpinner />
              ) : state === "failed" ? (
                labels.searchMessagesFailed
              ) : query.trim() ? (
                labels.searchMessagesEmpty
              ) : (
                labels.searchMessagesHint
              )}
            </p>
          )}
          {found.length > 0 && (
            <ul className="ck-msgr-rows">
              {found.map((message) => (
                <li key={message.id}>
                  <button type="button" className="ck-msgr-row" onClick={() => onPick(message)}>
                    <span className="ck-msgr-row-text">
                      <span className="ck-msgr-row-top">
                        <span className="ck-msgr-row-name ck-truncate">
                          {message.authorId === viewerId
                            ? labels.you
                            : (participantOf(conversation ?? undefined, message.authorId)?.name ??
                              "")}
                        </span>
                        <time dateTime={message.createdAt.toISOString()}>
                          {listTime(message.createdAt, now, labels.days, locale, timeZone)}
                        </time>
                      </span>
                      <span className="ck-msgr-found-text">
                        {foundText(message, conversation) ||
                          attachmentSummary(
                            (message.attachments ?? []).map((a) => a.kind),
                            labels.preview,
                          )}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Sheet>
  );
}

/** Find people and start a conversation with them. */
function NewConversation({
  open,
  onClose,
  transport,
  onStart,
  labels,
}: {
  open: boolean;
  onClose: () => void;
  transport: MessengerTransport;
  onStart: (ids: readonly string[]) => Promise<boolean>;
  labels: MessengerLabels;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<MessengerPerson[]>([]);
  const [state, setState] = useState<"idle" | "searching" | "failed">("idle");
  const [picked, setPicked] = useState<MessengerPerson[]>([]);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setFound([]);
      setPicked([]);
      setProblem(null);
      setState("idle");
    }
  }, [open]);

  useEffect(() => {
    const people = transport.people;
    const suggest = transport.suggestions;
    const asked = query.trim();
    if (!open || !people || (!asked && !suggest)) {
      setFound([]);
      setState("idle");
      return;
    }
    const request = new AbortController();
    // Nothing typed: who the app suggests, at once and without a spinner (an
    // empty sheet that fills in is calmer than one that starts by waiting).
    if (asked) setState("searching");
    // A pause in typing, not every letter, is a question worth asking.
    const timer = setTimeout(
      () => {
        (asked ? people(asked, { signal: request.signal }) : suggest!({ signal: request.signal }))
          .then((list) => {
            if (request.signal.aborted) return;
            setFound(list);
            setState("idle");
          })
          .catch(() => {
            if (request.signal.aborted) return;
            // Suggestions that could not be read leave the hint: the search
            // still works, and nothing was asked for that failed.
            if (asked) setState("failed");
            else setFound([]);
          });
      },
      asked ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [open, query, transport.people, transport.suggestions]);

  const toggle = (person: MessengerPerson) =>
    setPicked((current) =>
      current.some((p) => p.id === person.id)
        ? current.filter((p) => p.id !== person.id)
        : [...current, person],
    );
  const rows = [...picked, ...found.filter((f) => !picked.some((p) => p.id === f.id))];

  return (
    <Sheet open={open} onClose={onClose} title={labels.newTitle} closeLabel={labels.close}>
      <div className="ck-msgr-new">
        <label className="ck-msgr-search">
          <IconSearch />
          <span className="ck-msgr-sr">{labels.peopleSearch}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.peoplePlaceholder}
            enterKeyHint="search"
          />
        </label>
        <div className="ck-msgr-new-body" aria-live="polite">
          {rows.length === 0 && (
            <p className="ck-msgr-hint">
              {state === "searching" ? (
                <IconSpinner />
              ) : state === "failed" ? (
                labels.peopleFailed
              ) : query.trim() ? (
                labels.peopleEmpty
              ) : (
                labels.peopleHint
              )}
            </p>
          )}
          {rows.length > 0 && (
            <ul className="ck-msgr-rows">
              {rows.map((person) => {
                const on = picked.some((p) => p.id === person.id);
                return (
                  <li key={person.id}>
                    <button
                      type="button"
                      className="ck-msgr-row"
                      aria-pressed={on}
                      onClick={() => toggle(person)}
                    >
                      <span className="ck-msgr-row-face">
                        <MessengerAvatar
                          name={person.name}
                          src={person.avatarUrl}
                          agent={person.kind === "agent"}
                          size="lg"
                        />
                      </span>
                      <span className="ck-msgr-row-text">
                        <span className="ck-msgr-row-name ck-truncate">{person.name}</span>
                        {person.kind === "agent" ? (
                          // An agent is offered as one: nobody picks a bot
                          // believing it is a person.
                          <span className="ck-msgr-row-preview ck-truncate">{labels.agent}</span>
                        ) : (
                          person.handle && (
                            <span className="ck-msgr-row-preview ck-truncate">
                              @{person.handle}
                            </span>
                          )
                        )}
                      </span>
                      <span className="ck-msgr-pick" aria-hidden="true">
                        {on && <IconCheck />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {problem && (
          <p className="ck-msgr-problem" role="alert">
            {problem}
          </p>
        )}
        <button
          type="button"
          className="ck-msgr-btn ck-msgr-btn-primary ck-msgr-btn-wide"
          disabled={picked.length === 0 || starting}
          onClick={async () => {
            setStarting(true);
            setProblem(null);
            const ok = await onStart(picked.map((p) => p.id));
            setStarting(false);
            if (ok) onClose();
            else setProblem(labels.startFailed);
          }}
        >
          {starting && <IconSpinner />}
          {labels.start}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * The messenger, whole: the list of conversations, the conversation, the box.
 * On a phone it is one screen at a time — the list, then the conversation
 * with its own way back — and from 48rem of its own width the two sit side
 * by side. The app gives it a `transport` and a place to live; it has no
 * database, no websocket and no storage of its own.
 *
 *   <Messenger viewer={{ id }} transport={transport} agents={[cat]}
 *     conversationId={id} onConversationChange={setId}
 *     composer={{ voice: { transcribeUrl: "/api/transcribe" } }} />
 *
 * An app that needs its own arrangement uses the parts it is made of:
 * `useMessenger`, `ConversationList`, `MessageThread`.
 */
export function Messenger({
  viewer,
  transport,
  agents = [],
  conversationId,
  onConversationChange,
  initial: seeded,
  composer = {},
  drafts,
  listHeader,
  list = true,
  onBack,
  notice: standing,
  actions = [],
  renderCardAction,
  headerActions,
  profileHref,
  search,
  renderLink,
  agentMark,
  fill = "parent",
  locale,
  timeZone,
  agentPatienceMs,
  labels: labelOverrides,
  className,
}: MessengerProps) {
  const labels = useMemo(() => messengerLabels(labelOverrides), [labelOverrides]);
  const controller = useMessenger({
    viewerId: viewer.id,
    transport,
    agents,
    conversationId,
    onConversationChange,
    initial: seeded,
    agentPatienceMs,
  });
  const { state, open, thread } = controller;
  const openId = state.openId;

  const rootRef = useRef<HTMLDivElement | null>(null);
  useViewportHeight(rootRef, fill === "viewport");

  // ── the box's words ──
  const draftStore = useMemo(() => drafts ?? sessionDrafts(), [drafts]);
  const [draft, setDraftState] = useState("");
  const [editing, setEditing] = useState<MessengerMessage | null>(null);
  const [replying, setReplying] = useState<MessengerMessage | null>(null);
  const [asking, setAsking] = useState<MessengerComposerAction | null>(null);
  const beforeEdit = useRef("");
  const handle = useRef<ComposerHandle | null>(null);
  const initial = composer.initialDraft;
  const initialRef = useRef(initial);
  useEffect(() => {
    initialRef.current = initial;
  });
  useEffect(() => {
    setEditing(null);
    setReplying(null);
    setAsking(null);
    setRecordingVoice(false);
    setSearching(false);
    setReveal(null);
    wanted.current = null;
    if (!openId) {
      setDraftState("");
      return;
    }
    setDraftState(initialRef.current?.(openId) ?? draftStore.get(openId));
    // A keyboard that springs up on every tap of a row hides the messages
    // the person opened the conversation to read.
    if (!prefersSheet()) setTimeout(() => handle.current?.focus(), 0);
  }, [openId, draftStore]);
  const setDraft = (text: string) => {
    setDraftState(text);
    if (openId && !editing) draftStore.set(openId, text);
    if (text.trim() && !editing) controller.typed();
  };

  // ── files ──
  const canUpload = Boolean(transport.upload) && composer.attach !== false;
  const uploadOptions = composer.attach || undefined;
  const uploads = useUploads({
    transport,
    conversationId: openId,
    options: uploadOptions,
    labels: labels.refusal,
    failedText: labels.uploadFailed,
  });
  const policy = uploadOptions?.policy ?? DEFAULT_ATTACHMENT_POLICY;
  const sources = useMemo(() => {
    const list: AttachSource[] = [];
    if (policy.maxBytes.image > 0) list.push("camera", "photos");
    if (policy.maxBytes.video > 0) list.push("videos");
    if (policy.maxBytes.file > 0) list.push("files");
    return list;
  }, [policy]);

  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => setNotice(null), [openId]);
  const shownNotice = notice ?? uploads.note;

  // ── what can be done to a message, and to the conversation ──
  const [acting, setActing] = useState<MessengerMessage | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Which delete is being confirmed: for the viewer only, or for everyone.
  const [deleteScope, setDeleteScope] = useState<"me" | "everyone">("everyone");
  const [infoFor, setInfoFor] = useState<MessengerMessage | null>(null);
  const [forwarding, setForwarding] = useState<MessengerMessage | null>(null);
  const [menu, setMenu] = useState(false);
  const [creating, setCreating] = useState(false);
  const closeActions = () => {
    setActing(null);
    setConfirming(false);
  };

  const title = open ? conversationTitle(open, viewer.id, labels.titles, agents) : "";
  const people = open ? otherPeople(open, viewer.id, agents) : [];
  const present = open ? agentsPresent(open, agents) : [];
  const one = people.length === 1 ? people[0] : undefined;
  const writable = open ? canWrite(open, viewer.id) : true;

  const agentHere =
    present.length > 0
      ? labels.agentHere.replace("{name}", present.map((p) => p.name).join(", "))
      : null;
  // The "Agent" mark sits under the title, so it says what the title is. It
  // is drawn only where the title IS an agent: under a person's name it read
  // as "this person is an agent" (OrangeCat, 2026-11-15, "Penguin · Agent").
  // With people here, the agent's presence is said in words after theirs.
  const peopleLine = one
    ? one.online
      ? labels.online
      : one.handle
        ? `@${one.handle}`
        : null
    : people.length > 1
      ? // Who is in it, the viewer only if they are: a supervisor who reads a
        // pair's messages does not make it three.
        labels.people.replace(
          "{n}",
          String(people.length + (participantOf(open, viewer.id) ? 1 : 0)),
        )
      : null;
  const subtitle = !open ? null : agentHere && people.length === 0 ? (
    <span className="ck-msgr-top-agent">
      <span className="ck-speaker-kind">{labels.agent}</span>
      <span className="ck-truncate">{agentHere}</span>
    </span>
  ) : (
    [peopleLine, agentHere].filter(Boolean).join(" · ") || null
  );

  const sendCard = (body: string, card?: MessengerCard) =>
    controller.send(body, [], card ? { card } : undefined);
  const appExtras: AttachExtra[] = open
    ? actions
        .filter((action) => action.available?.(open) ?? true)
        .map((action) => ({
          id: `action-${action.id}`,
          label: action.label,
          detail: action.detail,
          icon: action.icon,
          onPick: () => {
            if (action.amount) setAsking(action);
            else void action.onPick({ conversation: open, send: sendCard });
          },
        }))
    : [];
  // A voice message: recorded here, then a file like any other.
  // Search inside the conversation, and the way to a found message: it is
  // revealed where it is loaded, and earlier pages are loaded until it is.
  const [searching, setSearching] = useState(false);
  const [reveal, setReveal] = useState<{ id: string } | null>(null);
  const wanted = useRef<{ id: string; pages: number } | null>(null);
  const [wantedTick, setWantedTick] = useState(0);
  const loadedIds = thread?.messages;
  const olderLeft = thread ? thread.before !== null : false;
  const loadingOlder = thread?.loadingOlder ?? false;
  useEffect(() => {
    const want = wanted.current;
    if (!want || !loadedIds) return;
    if (loadedIds.some((m) => m.id === want.id)) {
      wanted.current = null;
      setReveal({ id: want.id });
      return;
    }
    if (loadingOlder) return;
    if (!olderLeft || want.pages >= REVEAL_MAX_PAGES) {
      wanted.current = null;
      setNotice(labels.searchTooFar);
      return;
    }
    want.pages += 1;
    controller.loadOlder();
    // `controller` and `labels` are read, not watched: this runs when the
    // thread changes or a new message is asked for.
  }, [loadedIds, olderLeft, loadingOlder, wantedTick]);

  // A voice message: recorded in the box's place, sent with one tap. The
  // empty box's send slot starts it (as in every messenger people know); the
  // "+" offers it too, for whoever looks there.
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  useEffect(() => setVoiceSupported(canRecordVoice()), []);
  const canVoice = canUpload && voiceSupported && policy.maxBytes.audio > 0;
  const voiceExtras: AttachExtra[] = canVoice
    ? [
        {
          id: "voice-message",
          label: labels.voiceMessage,
          detail: labels.voiceHint,
          icon: <IconWaveform />,
          onPick: () => setRecordingVoice(true),
        },
      ]
    : [];
  // The voice goes as soon as it is uploaded. Until then it is in the tray,
  // with its progress; a failed upload stays there with Try again.
  const sendingVoice = useRef(false);
  const sendStaged = useRef<() => Promise<void>>(async () => undefined);
  useEffect(() => {
    if (!sendingVoice.current || uploads.busy) return;
    sendingVoice.current = false;
    if (uploads.items.some((i) => i.state === "failed")) return;
    if (uploads.attachments.length > 0) void sendStaged.current();
  }, [uploads.busy, uploads.items, uploads.attachments.length]);
  // Alone with an agent there is nobody to bring in: it answers every message.
  const alone = soleAgent(open, viewer.id, agents);
  const agentExtras: AttachExtra[] = agents
    .filter((agent) => agent.id !== alone?.actorId)
    .map((agent) => ({
      id: `agent-${agent.id}`,
      label: labels.askAgent.replace("{name}", agent.name),
      detail: agent.hint,
      icon: agentMark ?? <IconAgent />,
      onPick: () => {
        setDraft(withMention(draft, agent.mention));
        setTimeout(() => handle.current?.focus(), 0);
      },
    }));

  const extras = [...voiceExtras, ...appExtras, ...agentExtras];
  const replyName = !replying
    ? ""
    : replying.authorId === viewer.id
      ? labels.you
      : (participantOf(open ?? undefined, replying.authorId)?.name ??
        agents.find((a) => a.id === replying.authorId)?.name ??
        "");

  const header =
    editing || replying || composer.header || uploads.items.length > 0 ? (
      <>
        {replying && !editing && (
          <div className="ck-msgr-editing ck-msgr-replying">
            <IconReply />
            <span className="ck-msgr-replying-text">
              <span className="ck-truncate">{labels.replyingTo.replace("{name}", replyName)}</span>
              <span className="ck-truncate ck-msgr-replying-quote">
                {quoteText(quoteOf(replying), labels.preview)}
              </span>
            </span>
            <button type="button" onClick={() => setReplying(null)}>
              {labels.cancel}
            </button>
          </div>
        )}
        {editing && (
          <div className="ck-msgr-editing">
            <IconPencil />
            <span className="ck-truncate">{labels.editing}</span>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setDraftState(beforeEdit.current);
              }}
            >
              {labels.cancel}
            </button>
          </div>
        )}
        {composer.header}
        <UploadTray uploads={uploads} labels={labels} />
      </>
    ) : undefined;

  // What is in the box and the tray goes, as a reply if one is being written.
  const sendNow = async (body: string) => {
    const sent = await controller.send(
      body,
      uploads.attachments,
      replying ? { replyTo: quoteOf(replying) } : undefined,
    );
    if (!sent) {
      setNotice(labels.sendFailed);
      return false;
    }
    uploads.clear();
    setReplying(null);
    if (openId) draftStore.set(openId, "");
    return true;
  };
  sendStaged.current = async () => {
    await sendNow(draft.trim());
    setDraftState("");
  };

  const box = (
    <Composer
      layout="inline"
      value={draft}
      onValueChange={setDraft}
      inputRef={composer.inputRef}
      handleRef={handle}
      placeholder={labels.placeholder}
      ariaLabel={labels.composer}
      voice={composer.voice}
      attach={
        canUpload && !editing
          ? { take: uploads.add, sources, accept: { files: MESSAGE_FILES_ACCEPT } }
          : false
      }
      attachExtras={editing ? undefined : extras}
      heldAttachments={editing ? 0 : uploads.attachments.length}
      attachmentsAlone
      sendBlockedReason={uploads.busy ? labels.waitForUploads : null}
      header={header}
      labels={{ send: labels.send, attach: labels.attach, ...composer.labels }}
      onSend={async (text) => {
        setNotice(null);
        const body = text.trim();
        if (editing) {
          if (!body || body === editing.body) {
            setEditing(null);
            setDraftState(beforeEdit.current);
            return false;
          }
          const ok = await controller.edit(editing, body);
          if (!ok) {
            setNotice(labels.editFailed);
            return false;
          }
          setEditing(null);
          setDraftState(beforeEdit.current);
          return false;
        }
        return sendNow(body);
      }}
      emptyAction={
        // Only for a box with nothing in it: a file in the tray, sent or failed,
        // keeps the slot a Send button.
        canVoice && !editing && uploads.items.length === 0
          ? {
              label: labels.voiceRecord,
              icon: <IconWaveform />,
              onPress: () => setRecordingVoice(true),
            }
          : undefined
      }
    />
  );

  const ownActing = acting?.authorId === viewer.id;
  const canEdit = Boolean(acting && ownActing && transport.edit && acting.body);
  const canRemove = Boolean(acting && ownActing && transport.remove);
  const canHide = Boolean(acting && transport.hide);
  const canInfo = Boolean(
    acting && ((ownActing && transport.receipts) || (acting.editedAt && transport.edits)),
  );

  return (
    <div
      ref={rootRef}
      className={["ck-msgr", fill === "viewport" ? "ck-msgr-viewport" : "", className ?? ""]
        .filter(Boolean)
        .join(" ")}
      data-pane={openId ? "thread" : "list"}
    >
      {list && (
        <div className="ck-msgr-side">
          <ConversationList
            conversations={state.conversations}
            viewerId={viewer.id}
            agents={agents}
            status={state.status}
            selectedId={openId}
            onSelect={controller.select}
            onNew={transport.people && transport.open ? () => setCreating(true) : undefined}
            onReload={controller.reload}
            typing={state.typing}
            search={search}
            header={listHeader}
            agentMark={agentMark}
            locale={locale}
            timeZone={timeZone}
            labels={labels}
          />
        </div>
      )}

      <section
        className="ck-msgr-main"
        aria-label={open ? labels.thread.replace("{name}", title) : undefined}
      >
        {!openId ? (
          <div className="ck-msgr-state ck-msgr-nothing">
            <p>{labels.pickOne}</p>
          </div>
        ) : (
          <>
            <header className="ck-msgr-top">
              {(list || onBack) && (
                <button
                  type="button"
                  className={list ? "ck-icon-btn ck-msgr-back" : "ck-icon-btn"}
                  onClick={() => (list ? controller.select(null) : onBack?.())}
                  aria-label={labels.back}
                  title={labels.back}
                >
                  <IconArrowLeft />
                </button>
              )}
              {open && (
                <>
                  {one ? (
                    <MessengerAvatar name={one.name} src={one.avatarUrl} online={one.online} />
                  ) : people.length === 0 && present[0] ? (
                    <MessengerAvatar
                      name={present[0].name}
                      src={present[0].avatarUrl}
                      agent
                      fallback={agentMark ?? <IconAgent />}
                    />
                  ) : (
                    <MessengerAvatar
                      name={title}
                      fallback={people.length > 1 ? <IconUsers /> : <IconPencil />}
                    />
                  )}
                  <div className="ck-msgr-top-text">
                    {one && profileHref?.(one) ? (
                      <a className="ck-msgr-top-name ck-truncate" href={profileHref(one)}>
                        {title}
                      </a>
                    ) : (
                      <h2 className="ck-msgr-top-name ck-truncate">{title}</h2>
                    )}
                    {subtitle && <p className="ck-msgr-top-sub ck-truncate">{subtitle}</p>}
                  </div>
                  {headerActions?.(open)}
                  {transport.search && (
                    <button
                      type="button"
                      className="ck-icon-btn"
                      onClick={() => setSearching(true)}
                      aria-label={labels.searchMessages}
                      aria-haspopup="dialog"
                      title={labels.searchMessages}
                    >
                      <IconSearch />
                    </button>
                  )}
                  {(transport.leave || transport.pin || transport.mute) && (
                    <button
                      type="button"
                      className="ck-icon-btn ck-msgr-top-more"
                      onClick={() => setMenu(true)}
                      aria-label={labels.more}
                      aria-haspopup="dialog"
                      title={labels.more}
                    >
                      <IconMore />
                    </button>
                  )}
                </>
              )}
            </header>

            {standing && <div className="ck-msgr-banner">{standing}</div>}

            {state.connection !== "online" && (
              <p className="ck-msgr-banner" role="status">
                {state.connection === "offline" ? labels.offline : labels.reconnecting}
              </p>
            )}

            {open ? (
              <MessageThread
                key={open.id}
                conversation={open}
                viewerId={viewer.id}
                messages={thread?.messages ?? []}
                agents={agents}
                status={thread?.status ?? "loading"}
                onReload={controller.reloadThread}
                hasOlder={thread ? thread.before !== null : false}
                loadingOlder={thread?.loadingOlder}
                olderFailed={thread?.olderFailed}
                onLoadOlder={controller.loadOlder}
                unreadFrom={thread?.unreadFrom}
                typing={state.typing[open.id]}
                awaited={state.awaited[open.id]}
                onDismissAgent={controller.dismissAgent}
                onRetry={controller.retry}
                onDiscard={controller.discard}
                onAction={setActing}
                onInfo={transport.receipts || transport.edits ? setInfoFor : undefined}
                transcribe={transport.transcribe ? (a) => transport.transcribe!(a) : undefined}
                onReact={
                  transport.react
                    ? async (message, emoji) => {
                        const ok = await controller.react(message, emoji);
                        if (!ok) setNotice(labels.reactFailed);
                      }
                    : undefined
                }
                renderCardAction={renderCardAction}
                onSeen={controller.seen}
                onFollowingChange={controller.setFollowing}
                reveal={reveal}
                renderLink={renderLink}
                agentMark={agentMark}
                locale={locale}
                timeZone={timeZone}
                labels={labels}
              />
            ) : (
              <div className="ck-msgr-thread-wrap">
                <div className="ck-msgr-state" role="status">
                  {state.status === "failed" ? (
                    <>
                      <p>{labels.threadFailed}</p>
                      <button type="button" className="ck-msgr-btn" onClick={controller.reload}>
                        {labels.retry}
                      </button>
                    </>
                  ) : (
                    <>
                      <IconSpinner />
                      <span className="ck-msgr-sr">{labels.loading}</span>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="ck-msgr-dock">
              {shownNotice && (
                <button
                  type="button"
                  className="ck-note"
                  onClick={() => {
                    setNotice(null);
                    uploads.clearNote();
                  }}
                >
                  {shownNotice}
                </button>
              )}
              {writable && recordingVoice ? (
                // In the box's place, so the thumb that started it ends it in
                // the same spot. Unmounting it closes the microphone.
                <VoiceBar
                  labels={labels}
                  onClose={() => setRecordingVoice(false)}
                  onTooShort={() => setNotice(labels.voiceTooShort)}
                  onSend={(take) => {
                    sendingVoice.current = true;
                    uploads.add([take.file], { durationMs: take.durationMs });
                  }}
                />
              ) : writable ? (
                composer.wrap ? (
                  composer.wrap(box)
                ) : (
                  box
                )
              ) : (
                <p className="ck-msgr-closed">{labels.cannotWrite}</p>
              )}
            </div>
          </>
        )}
      </section>

      <Sheet
        open={acting !== null}
        onClose={closeActions}
        title={labels.actions}
        closeLabel={labels.close}
      >
        <div className="ck-sheet-extra ck-sheet-only">
          {transport.react && acting && !confirming && (
            <div
              className="ck-msgr-react-row"
              role="group"
              aria-label={labels.react.replace("{emoji}", "")}
            >
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="ck-msgr-react"
                  aria-pressed={reactionOf(acting.reactions, viewer.id) === emoji}
                  aria-label={labels.react.replace("{emoji}", emoji)}
                  onClick={async () => {
                    const message = acting;
                    closeActions();
                    const ok = await controller.react(message, emoji);
                    if (!ok) setNotice(labels.reactFailed);
                  }}
                >
                  <span aria-hidden>{emoji}</span>
                </button>
              ))}
            </div>
          )}
          {acting && writable && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                setEditing(null);
                setReplying(acting);
                closeActions();
                setTimeout(() => handle.current?.focus(), 0);
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconReply />
              </span>
              <span className="ck-attach-extra-text">{labels.reply}</span>
            </button>
          )}
          {acting?.body && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                void navigator.clipboard?.writeText(acting.body).catch(() => undefined);
                closeActions();
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconCopy />
              </span>
              <span className="ck-attach-extra-text">{labels.copy}</span>
            </button>
          )}
          {canEdit && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                if (!acting) return;
                beforeEdit.current = editing ? beforeEdit.current : draft;
                setEditing(acting);
                setDraftState(acting.body);
                closeActions();
                setTimeout(() => handle.current?.focus(), 0);
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconPencil />
              </span>
              <span className="ck-attach-extra-text">{labels.edit}</span>
            </button>
          )}
          {acting && transport.forward && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                setForwarding(acting);
                closeActions();
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconForward />
              </span>
              <span className="ck-attach-extra-text">{labels.forward}</span>
            </button>
          )}
          {canInfo && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                setInfoFor(acting);
                closeActions();
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconInfo />
              </span>
              <span className="ck-attach-extra-text">{labels.info}</span>
            </button>
          )}
          {canHide && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                setDeleteScope("me");
                setConfirming(true);
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconTrash />
              </span>
              <span className="ck-attach-extra-text">{labels.hide}</span>
            </button>
          )}
          {canRemove && !confirming && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={() => {
                setDeleteScope("everyone");
                setConfirming(true);
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconTrash />
              </span>
              <span className="ck-attach-extra-text">{labels.remove}</span>
            </button>
          )}
          {confirming && (
            <div className="ck-msgr-confirm">
              <button type="button" className="ck-msgr-btn" onClick={() => setConfirming(false)}>
                {labels.cancel}
              </button>
              <button
                type="button"
                className="ck-msgr-btn ck-msgr-btn-danger"
                onClick={async () => {
                  const message = acting;
                  const scope = deleteScope;
                  closeActions();
                  if (!message) return;
                  const ok =
                    scope === "me"
                      ? await controller.hide(message)
                      : await controller.remove(message);
                  if (!ok) setNotice(labels.removeFailed);
                }}
              >
                {deleteScope === "me" ? labels.hideConfirm : labels.removeConfirm}
              </button>
            </div>
          )}
        </div>
      </Sheet>

      <ForwardSheet
        message={forwarding}
        conversations={state.conversations}
        viewerId={viewer.id}
        agents={agents}
        labels={labels}
        onClose={() => setForwarding(null)}
        onSend={async (message, ids) => {
          setForwarding(null);
          const ok = await controller.forward(message, ids);
          setNotice(ok ? labels.forwardDone : labels.forwardFailed);
        }}
      />

      <MessageInfo
        message={infoFor}
        conversation={open ?? undefined}
        viewerId={viewer.id}
        transport={transport}
        labels={labels}
        locale={locale}
        timeZone={timeZone}
        onClose={() => setInfoFor(null)}
      />

      <Sheet
        open={menu}
        onClose={() => {
          setMenu(false);
          setConfirming(false);
        }}
        title={title || labels.more}
        closeLabel={labels.close}
      >
        <div className="ck-sheet-extra ck-sheet-only">
          {!confirming && open && transport.pin && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={async () => {
                setMenu(false);
                const ok = await controller.setPinned(open.id, !open.pinned);
                if (!ok) setNotice(labels.settingFailed);
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconPin />
              </span>
              <span className="ck-attach-extra-text">
                {open.pinned ? labels.unpin : labels.pin}
              </span>
            </button>
          )}
          {!confirming && open && transport.mute && (
            <button
              type="button"
              className="ck-attach-extra"
              onClick={async () => {
                setMenu(false);
                const ok = await controller.setMuted(open.id, !open.muted);
                if (!ok) setNotice(labels.settingFailed);
              }}
            >
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconBellOff />
              </span>
              <span className="ck-attach-extra-text">
                {open.muted ? labels.unmute : labels.mute}
              </span>
            </button>
          )}
          {!confirming && transport.leave ? (
            <button type="button" className="ck-attach-extra" onClick={() => setConfirming(true)}>
              <span className="ck-attach-extra-icon" aria-hidden>
                <IconTrash />
              </span>
              <span className="ck-attach-extra-text">{labels.leave}</span>
            </button>
          ) : !confirming ? null : (
            <>
              <p className="ck-msgr-hint">{labels.leaveConfirm}</p>
              <div className="ck-msgr-confirm">
                <button type="button" className="ck-msgr-btn" onClick={() => setConfirming(false)}>
                  {labels.cancel}
                </button>
                <button
                  type="button"
                  className="ck-msgr-btn ck-msgr-btn-danger"
                  onClick={async () => {
                    const id = openId;
                    setMenu(false);
                    setConfirming(false);
                    if (!id) return;
                    const ok = await controller.leave(id);
                    if (!ok) setNotice(failureText(null, labels.leaveFailed));
                  }}
                >
                  {labels.leave}
                </button>
              </div>
            </>
          )}
        </div>
      </Sheet>

      <AmountSheet
        action={asking}
        onClose={() => setAsking(null)}
        labels={labels}
        onConfirm={(amount, note) => {
          const action = asking;
          setAsking(null);
          if (action && open) {
            void action.onPick({ conversation: open, amount, note, send: sendCard });
          }
        }}
      />

      {transport.search && (
        <ConversationSearch
          open={searching}
          onClose={() => setSearching(false)}
          conversation={open}
          viewerId={viewer.id}
          search={transport.search}
          locale={locale}
          timeZone={timeZone}
          labels={labels}
          onPick={(message) => {
            setSearching(false);
            wanted.current = { id: message.id, pages: 0 };
            setWantedTick((n) => n + 1);
          }}
        />
      )}

      <NewConversation
        open={creating}
        onClose={() => setCreating(false)}
        transport={transport}
        onStart={controller.start}
        labels={labels}
      />
    </div>
  );
}
