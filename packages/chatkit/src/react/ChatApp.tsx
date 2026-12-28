"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_ATTACHMENT_LIMITS,
  acceptsImages,
  type Attachment,
  type AttachOptions,
} from "../attachments.js";
import type { ConversationStore, ConversationSummary } from "../conversations.js";
import { localConversationStore } from "../stores.js";
import { unansweredTurn } from "../send-queue.js";
import { spokenAnswer } from "../voice-turn.js";
import type { Speaker } from "../speech.js";
import type { AnswerFeedback } from "../review.js";
import { ChatScreen } from "./Screen.js";
import {
  ChatStarters,
  ChatThread,
  type ChatMessageData,
  type FooterInfo,
  type MessageChip,
  type Starter,
  type ThreadLabels,
} from "./Thread.js";
import { Composer, type ComposerHandle, type ComposerProps } from "./Composer.js";
import { readAttachmentFiles } from "./use-attachments.js";
import { ChatHistory } from "./ChatHistory.js";
import { useViewportHeight } from "./hooks.js";
import type { RenderLink } from "./Markdown.js";
import type { RichRenderers } from "./renderers.js";
import {
  IconCollapse,
  IconExpand,
  IconGhost,
  IconMenu,
  IconMore,
  IconNewChat,
  IconWaveform,
  IconX,
} from "./icons.js";
import { VoiceMode, type VoiceModeLabels } from "./VoiceMode.js";
import { LiveVoice, type LiveVoiceLabels } from "./LiveVoice.js";
import type { UseLiveVoiceOptions } from "./use-live-voice.js";
import { liveVoiceSupported } from "../live-audio.js";
import {
  useChatApp,
  type ChatAppProblem,
  type ChatTransport,
  type SendOptions,
} from "./use-chat-app.js";

export type ChatAppLabels = {
  chats: string;
  openChats: string;
  closeChats: string;
  newChat: string;
  /** The header button that opens a spoken conversation (`talk`). */
  talk: string;
  /** The title of a chat nobody has named and that has no words yet. */
  untitled: string;
  more: string;
  temporary: string;
  /** Under the title while a chat is temporary. */
  temporaryNote: string;
  share: string;
  rename: string;
  renameField: string;
  delete: string;
  deleteAsk: (title: string) => string;
  save: string;
  cancel: string;
  search: string;
  pinned: string;
  pin: string;
  unpin: string;
  today: string;
  yesterday: string;
  earlier: string;
  noChats: string;
  noMatch: (query: string) => string;
  loadingChats: string;
  listFailed: string;
  tryAgain: string;
  answering: string;
  chatActions: (title: string) => string;
  queued: string;
  unqueue: (text: string) => string;
  dismiss: string;
  /** The header button of an `expandable` chat, while it sits in the page. */
  expand: string;
  /** The same button while the chat fills the screen. */
  collapse: string;
  problems: Record<ChatAppProblem, string>;
};

export const DEFAULT_CHAT_APP_LABELS: ChatAppLabels = {
  chats: "Chats",
  openChats: "Open your chats",
  closeChats: "Close chats",
  newChat: "New chat",
  talk: "Talk",
  untitled: "New chat",
  more: "More for this chat",
  temporary: "Temporary chat",
  temporaryNote: "Not saved. Gone when you leave it.",
  share: "Share this chat",
  rename: "Rename",
  renameField: "Name of this chat",
  delete: "Delete",
  deleteAsk: (title) => `Delete “${title}”?`,
  save: "Save",
  cancel: "Cancel",
  search: "Search chats",
  pinned: "Pinned",
  pin: "Pin",
  unpin: "Unpin",
  today: "Today",
  yesterday: "Yesterday",
  earlier: "Earlier",
  noChats: "No chats yet. What you ask is kept here.",
  noMatch: (q) => `No chat is called “${q}”.`,
  loadingChats: "Loading your chats…",
  listFailed: "Your chats did not load.",
  tryAgain: "Try again",
  answering: "Answering…",
  chatActions: (title) => `Rename or delete “${title}”`,
  queued: "Sends when this answer is done",
  unqueue: (text) => `Do not send “${text}”`,
  dismiss: "Dismiss",
  expand: "Full screen",
  collapse: "Back to the page",
  problems: {
    load: "Your chats did not load.",
    save: "That was not saved. Check the connection and try again.",
    open: "That chat did not open. Try again.",
  },
};

/**
 * What a page can do to the chat it holds (`<ChatApp ref={chat}>`): send for
 * the person ("Check this", `/chat?q=`, a message handed over from a home
 * box), put words in the box for them to finish, and move between chats.
 */
export type ChatAppHandle = {
  /**
   * Send now, exactly as if typed and sent: queued behind a running answer,
   * a new chat created when none is open (or always, with `newChat`). Files
   * are read like the paperclip's (limits, shrinking); if one cannot be
   * attached, nothing is sent — the words and files go into the box with the
   * reason, for the person to decide. Resolves whether it was sent.
   */
  send: (
    text: string,
    attachments?: readonly (Attachment | File)[],
    options?: SendOptions,
  ) => Promise<boolean>;
  /** Put words (and files) in the box and the cursor after them; nothing is sent. */
  fill: (text: string, files?: readonly File[]) => void;
  focus: () => void;
  newChat: () => void;
  openConversation: (id: string) => void;
};

/** A message the page arrives with (see `initialMessage`). */
export type InitialMessage = {
  text: string;
  /** Pictures and files with it: `File`s as picked, or wire attachments. */
  attachments?: readonly (Attachment | File)[];
  chips?: readonly MessageChip[];
  /** Send it (the default), or only put it in the box (`false`). */
  send?: boolean;
};

/** What `thread.renderFooter` gets beside the message. */
export type ChatAppFooterInfo = FooterInfo & {
  /** Send for the person — a chip whose label differs from what it says. */
  send: (text: string, options?: SendOptions) => void;
  /** Put words in the box for the person to finish. */
  fill: (text: string) => void;
};

export type ChatAppProps = {
  /** Send a turn and resolve with the answer (stream through `turn.update`). */
  transport: ChatTransport;
  /** Where chats live. Default: on this device (`localConversationStore`). */
  store?: ConversationStore;
  /** The composer's placeholder. */
  placeholder?: string;
  /** Over a new chat, where a chat's title goes (the product's name). */
  name?: string;
  /** Name a chat after its first answer. Without it, the first message names it. */
  makeTitle?: (first: { text: string; answer: string }) => string | null | Promise<string | null>;
  /** Starters on an empty chat; or your own `empty`. */
  starters?: readonly Starter[];
  startersTitle?: ReactNode;
  empty?: ReactNode;
  /** Composer options: `voice` (give it `transcribeUrl`), `attach` (on by
   *  default; `false` only when the product's API takes no files), `tools`,
   *  `labels`… Sending, Stop and the queue are ChatApp's. */
  composer?: Partial<Omit<ComposerProps, "onSend" | "sending" | "onStop" | "queue" | "handleRef">>;
  /** Thread options, passed to ChatThread. */
  thread?: {
    renderLink?: RenderLink;
    renderFooter?: (m: ChatMessageData, info: ChatAppFooterInfo) => ReactNode;
    /** Between turns, before this message (`ThreadDivider`); see ChatThread. */
    renderBefore?: (
      m: ChatMessageData,
      info: { index: number; messages: readonly ChatMessageData[] },
    ) => ReactNode;
    /** A long answer stays at its beginning; see ChatThread. */
    readFromQuestion?: boolean;
    /** Say who speaks above each answer; see ChatThread. Default: when more
     *  than one speaker appears in the thread. */
    showSpeakers?: boolean;
    /** After the last turn, inside the thread (a pending action, a picker). */
    after?: ReactNode | ((messages: readonly ChatMessageData[]) => ReactNode);
    renderers?: RichRenderers;
    speaker?: Speaker | null;
    share?: { title?: string; url?: string } | false;
    onFeedback?: (feedback: AnswerFeedback & { conversationId: string | null }) => void;
    labels?: Partial<ThreadLabels>;
  };
  /** One quiet line under the composer; it sits in a `div`, so a product may put block content (a panel, a form) in it. */
  footnote?: ReactNode;
  /** "viewport" (default) follows the visual viewport, above the phone keyboard. */
  fill?: "viewport" | "parent";
  /**
   * A chat that sits in a page (`fill="parent"`) gets a header button that
   * opens it over the whole screen and puts it back: the same chat, the same
   * words in the box, nothing reloaded. Open, it follows the visual viewport
   * like `fill="viewport"`, the page behind does not scroll, and Escape
   * returns it to the page. It is drawn with `position: fixed`, so an ancestor
   * with a transform, a filter or `contain` would hold it in; `--ck-expanded-z`
   * sets its layer (default 1000). Default false.
   */
  expandable?: boolean;
  /** The chat went over the whole screen (true) or back into the page (false). */
  onExpandedChange?: (expanded: boolean) => void;
  /** Offer Temporary chat. Default true. */
  temporaryChats?: boolean;
  /** Offer "Share this chat" in the header's menu. */
  onShare?: (chat: { id: string; title: string; messages: ChatMessageData[] }) => void;
  /** The open chat, when the product keeps it in its URL; `null` = a new chat. */
  conversationId?: string | null;
  onConversationChange?: (id: string | null) => void;
  /** Device key that remembers the open chat across a reload; `null` = never. */
  rememberKey?: string | null;
  /** Your own list search (e.g. `@bitbaum/searchkit`); default: every word in the title. */
  search?: (list: ConversationSummary[], query: string) => ConversationSummary[];
  /**
   * A spoken conversation over this chat: a header button opens `VoiceMode`,
   * and every turn spoken there is an ordinary turn of the open chat (sent,
   * shown, stored and answered like a typed one). The microphone takes the
   * composer's `voice` options, so a product sets `transcribeUrl` once.
   * `true` reads answers in the browser's voice; give `speaker` for a studio
   * voice and `labels` for a translated screen.
   */
  talk?:
    | boolean
    | {
        speaker?: Speaker | null;
        labels?: Partial<VoiceModeLabels>;
        /**
         * A live call instead of turns (`LiveVoice`): the microphone stays
         * open and speaking over the answer stops it. Give `connect` (it asks
         * your server for a ticket, `createLiveVoiceTicket` there) where the
         * person may have one; leave it out, or null, and the button opens
         * the turn-taking voice mode as before. What is said lands in the
         * chat and its store; `onLine` is told too, for a server that keeps
         * its own transcript.
         */
        live?:
          | (UseLiveVoiceOptions & {
              labels?: Partial<LiveVoiceLabels>;
              /** Under the call: whose key pays, and about how much. */
              note?: ReactNode;
            })
          | null;
      };
  /** Product controls in the header: before the title, and before New chat. */
  headerStart?: ReactNode;
  headerEnd?: ReactNode;
  /** Dates in the list. Default: the browser's. */
  locale?: string;
  /** When the chat list stops being a drawer and stays open beside the chat. */
  railQuery?: string;
  labels?: Partial<ChatAppLabels>;
  className?: string;
  /** A message to start with, in a NEW chat, once the list has loaded — the
   *  home box handing its words and pictures to `/chat`. Used once per mount
   *  (StrictMode's double mount included); clear it from your URL or state
   *  yourself so a reload does not send it again. */
  initialMessage?: InitialMessage | null;
  /** Read this query parameter (e.g. `"q"`) into a new chat's box, then take
   *  it off the address. The words are only put in the box: a link can never
   *  send for someone unless `deepLinkAutoSend` is set too. */
  deepLinkParam?: string;
  /** Send the `deepLinkParam` words instead of filling the box. Off by default. */
  deepLinkAutoSend?: boolean;
  /** Stop keeps the half answer that had arrived. Default true; a transport
   *  can decide per turn with `turn.stopKeepsPartial(keep)`. */
  stopKeepsPartial?: boolean;
  /** The words for a failed turn whose error is not a `ChatTurnError`
   *  (return null for the thread's `failed` label). */
  failureMessage?: (error: unknown) => string | null | undefined;
  /** A temporary chat ended (left, page hidden, unmounted): delete what the
   *  server kept for it. Gets `turn.chatId`; called once per chat. */
  onTemporaryEnd?: (chatId: string) => void;
  /** The product's things shown on the person's message when it is sent
   *  from the box (the ones staged with `heldAttachments`). */
  chipsFor?: (turn: {
    text: string;
    attachments: Attachment[];
  }) => readonly MessageChip[] | null | undefined;
  /** In the chat list, under the search box: the product's own line. */
  historySlot?: ReactNode;
  /** In the chat list, instead of "No chats yet…" when there are none. */
  historyEmpty?: ReactNode;
  /** The product draws the chat list itself, in its own sidebar (one lane
   *  for bots and their chats): no rail, no drawer and no Chats button here.
   *  Read the list from `onListChange`; open and start chats through the
   *  handle (`openConversation`, `newChat`). Default false. */
  hostList?: boolean;
  /**
   * One conversation and no others: a group, a room, a thread under a thing.
   * `conversationId` names it and the store answers for it. There is no chat
   * list, no New chat and no Temporary chat here, and renaming or deleting it
   * is the product's (its own details screen), not this header's menu.
   * Default false.
   */
  single?: boolean;
  /** The chat list as it changes: rows, load state, the open chat and the
   *  chats with a turn running. Called on every change, `hostList` or not. */
  onListChange?: (list: ChatListState) => void;
};

/** What `onListChange` hands the product. */
export type ChatListState = {
  conversations: readonly ConversationSummary[];
  state: "loading" | "ready" | "error";
  activeId: string | null;
  busyIds: ReadonlySet<string>;
};

/** The words a `?q=`-style link carries, and the address without them. Pure. */
export function takeDeepLink(href: string, param: string): { text: string; href: string } | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const raw = url.searchParams.get(param);
  if (raw === null) return null;
  url.searchParams.delete(param);
  const text = raw.trim().slice(0, DEEP_LINK_MAX);
  return { text, href: url.toString() };
}
const DEEP_LINK_MAX = 4000;

function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const sync = () => setMatch(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [query]);
  return match;
}

let fallbackStore: ConversationStore | null = null;

/**
 * The whole chat app, the way the Claude, ChatGPT and Grok phone apps are
 * laid out: the conversation edge to edge, a frosted header (Chats · title ·
 * New chat · More), the chat list in a drawer on a phone and a rail beside
 * the chat from a wide screen, and the composer floating at the bottom with
 * the microphone, Camera · Photos · Files and the queue.
 *
 * A product gives it two things — a `transport` that answers a turn, and a
 * `store` that keeps chats (or nothing: the device then keeps them) — plus
 * its words. Everything a person sees and does is the same in every product.
 */
export const ChatApp = forwardRef<ChatAppHandle, ChatAppProps>(function ChatApp(
  {
    transport,
    store: givenStore,
    placeholder = "Ask anything",
    name = "",
    makeTitle,
    starters,
    startersTitle,
    empty,
    composer,
    thread,
    footnote,
    fill = "viewport",
    expandable = false,
    onExpandedChange,
    temporaryChats = true,
    onShare,
    conversationId,
    onConversationChange,
    rememberKey = "ck-chat:open",
    search,
    talk,
    headerStart,
    headerEnd,
    locale,
    railQuery = "(min-width: 64rem)",
    labels: labelOverrides,
    className,
    initialMessage,
    deepLinkParam,
    deepLinkAutoSend = false,
    stopKeepsPartial,
    failureMessage,
    onTemporaryEnd,
    chipsFor,
    historySlot,
    historyEmpty,
    hostList = false,
    single = false,
    onListChange,
  }: ChatAppProps,
  ref,
) {
  const labels: ChatAppLabels = {
    ...DEFAULT_CHAT_APP_LABELS,
    ...labelOverrides,
    problems: { ...DEFAULT_CHAT_APP_LABELS.problems, ...labelOverrides?.problems },
  };
  const store = useMemo(
    () => givenStore ?? (fallbackStore ??= localConversationStore()),
    [givenStore],
  );
  // What the page arrived with, read once: a message handed over, or a
  // `?q=` link. Either starts a new chat, so the reload's chat is not reopened.
  const readLink = (): InitialMessage | null => {
    if (!deepLinkParam || typeof window === "undefined") return null;
    const link = takeDeepLink(window.location.href, deepLinkParam);
    return link?.text ? { text: link.text, send: deepLinkAutoSend } : null;
  };
  const [arrivedWith] = useState<InitialMessage | null>(() => initialMessage ?? readLink());
  const app = useChatApp({
    store,
    transport,
    makeTitle,
    conversationId,
    onConversationChange,
    rememberKey,
    stopKeepsPartial,
    failureMessage,
    onTemporaryEnd,
    restore: !arrivedWith,
  });
  const composerRef = useRef<ComposerHandle | null>(null);
  const attachOptions: AttachOptions = typeof composer?.attach === "object" ? composer.attach : {};

  const fillBox = (text: string, files?: readonly File[]) => {
    const box = composerRef.current;
    if (!box) return;
    box.setText(text);
    if (files && files.length > 0) box.addFiles([...files]);
    box.focus();
  };
  const sendFor = async (
    text: string,
    given: readonly (Attachment | File)[] = [],
    options?: SendOptions,
  ): Promise<boolean> => {
    await app.whenReady();
    const files = given.filter((a): a is File => typeof File !== "undefined" && a instanceof File);
    const wire = given.filter(
      (a): a is Attachment => !(typeof File !== "undefined" && a instanceof File),
    );
    // One at a time, like the box: a reader that makes pictures out of a PDF
    // must see how many the files before it left room for.
    const { readFile, sources, ...limits } = attachOptions;
    const read: { attachments: Attachment[]; note?: string }[] = [];
    let images = wire.filter((a) => a.kind === "image").length;
    let room = (limits.maxFiles ?? DEFAULT_ATTACHMENT_LIMITS.maxFiles) - wire.length;
    for (const f of files) {
      const r = await readAttachmentFiles(f, limits, composer?.labels?.attachNotes, {
        readFile,
        noImages: !acceptsImages(sources),
        images,
        room,
      });
      images += r.attachments.filter((a) => a.kind === "image").length;
      room -= r.attachments.length;
      read.push(r);
    }
    if (read.some((r) => r.note !== undefined && r.attachments.length === 0)) {
      // One file cannot go: send nothing behind the person's back. The box
      // gets the words and the files, and says why (the composer's own note).
      if (options?.newChat) app.newChat();
      fillBox(text, files);
      return false;
    }
    const attachments = [...wire, ...read.flatMap((r) => r.attachments.map(stripPreview))];
    return app.send(text, attachments, options);
  };
  const handle: ChatAppHandle = {
    send: sendFor,
    fill: fillBox,
    focus: () => composerRef.current?.focus(),
    newChat: app.newChat,
    openConversation: app.open,
  };
  useImperativeHandle(ref, () => handle);

  // Voice mode's turn: sent like a typed one, answered from the thread.
  const [talking, setTalking] = useState(false);
  const spoken = useRef<{
    known: Set<string>;
    wasBusy: boolean;
    resolve: (answer: string) => void;
    reject: (why: Error) => void;
  } | null>(null);
  const appNow = useRef(app);
  appNow.current = app;
  const speakTurn = useRef((text: string) => {
    spoken.current?.reject(new Error("superseded"));
    return new Promise<string>((resolve, reject) => {
      const now = appNow.current;
      spoken.current = {
        known: new Set(now.messages.map((m) => m.id)),
        wasBusy: false,
        resolve,
        reject,
      };
      void now.send(text).then((sent) => {
        if (sent || !spoken.current) return;
        spoken.current = null;
        reject(new Error("not sent"));
      });
    });
  }).current;
  const queuedCount = app.queued.length;
  useEffect(() => {
    const turn = spoken.current;
    if (!turn) return;
    const busy = app.busy || queuedCount > 0;
    if (busy) turn.wasBusy = true;
    const answer = spokenAnswer(app.messages, turn.known, busy, turn.wasBusy);
    if (answer === undefined) return;
    spoken.current = null;
    if (answer === null) turn.reject(new Error("no answer"));
    else turn.resolve(answer);
  }, [app.messages, app.busy, queuedCount]);
  const endTalk = useRef(() => {
    spoken.current?.reject(new Error("ended"));
    spoken.current = null;
    setTalking(false);
  }).current;
  const talkOptions = typeof talk === "object" ? talk : {};
  // A live call where the product offers one and the device can hold one.
  const [canLive, setCanLive] = useState(false);
  useEffect(() => setCanLive(liveVoiceSupported()), []);
  const liveTalk = (canLive && talkOptions.live) || null;
  const liveNow = useRef(liveTalk);
  liveNow.current = liveTalk;
  const liveLine = useRef((line: { role: "user" | "assistant"; text: string; cut?: boolean }) => {
    void appNow.current.say(line.role, line.text);
    liveNow.current?.onLine?.(line);
  }).current;

  // The arrival, once — StrictMode's rehearsal mount included (`taken` is
  // kept across it), and only after the list is in so nothing moves it.
  const taken = useRef(false);
  useEffect(() => {
    if (!app.ready || taken.current) return;
    // A router that moves without a page load (Next's) draws this screen
    // before it changes the address: the link is there only by now.
    const arrival = arrivedWith ?? readLink();
    if (!arrival) return;
    taken.current = true;
    if (deepLinkParam && !initialMessage && typeof window !== "undefined") {
      const link = takeDeepLink(window.location.href, deepLinkParam);
      if (link) window.history.replaceState(window.history.state, "", link.href);
    }
    if (arrival.send === false) {
      app.newChat();
      fillBox(
        arrival.text,
        (arrival.attachments ?? []).filter(
          (a): a is File => typeof File !== "undefined" && a instanceof File,
        ),
      );
    } else {
      void sendFor(arrival.text, arrival.attachments, { newChat: true, chips: arrival.chips });
    }
    // Read once, when the list is in; the rest is read when it fires.
  }, [app.ready]);
  const rootRef = useRef<HTMLDivElement | null>(null);
  // Over the whole screen and back (`expandable`). The chat is not remounted:
  // only its box changes, so the thread, the draft and a running answer stay.
  const [expanded, setExpandedState] = useState(false);
  const setExpanded = (next: boolean) => {
    setExpandedState(next);
    onExpandedChange?.(next);
  };
  const collapseRef = useRef(() => {});
  collapseRef.current = () => setExpanded(false);
  useEffect(() => {
    if (!expanded) return;
    // The page behind stays where it was.
    const page = document.documentElement;
    const before = page.style.overflow;
    page.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      // Escape closes the innermost thing first: a sheet, a menu or the chat
      // list handles its own and marks the event; an open dialog owns the key.
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector('dialog[open], .ck-app [role="menu"]')) return;
      collapseRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      page.style.overflow = before;
      document.removeEventListener("keydown", onKey);
    };
  }, [expanded]);
  useViewportHeight(rootRef, fill === "viewport" || expanded);
  const railWide = useMediaQuery(railQuery);
  // A host-drawn list, or one conversation with no list at all: neither rail
  // nor drawer, as if always wide.
  const noList = hostList || single;
  const wide = noList || railWide;

  // `app.busyIds` is a new Set every render: the effect keys on its members,
  // so a host that stores the list in state does not render forever.
  const listChange = useRef(onListChange);
  listChange.current = onListChange;
  const busyKey = [...app.busyIds].sort().join("\n");
  useEffect(() => {
    listChange.current?.({
      conversations: app.list,
      state: app.listState,
      activeId: app.activeId,
      busyIds: new Set(busyKey ? busyKey.split("\n") : []),
    });
  }, [app.list, app.listState, app.activeId, busyKey]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const d = drawerRef.current;
    if (!d) return;
    if (drawerOpen && !d.open && typeof d.showModal === "function") {
      d.showModal();
      // Focus the close button, never the search box: on a phone that would
      // throw the keyboard over the list the person came to read.
      d.querySelector<HTMLElement>("[data-ck-initial-focus]")?.focus();
    } else if (!drawerOpen && d.open) d.close();
  }, [drawerOpen]);
  useEffect(() => {
    if (wide) setDrawerOpen(false);
  }, [wide]);

  const current = app.list.find((c) => c.id === app.activeId);
  const title = app.temporary
    ? labels.temporary
    : current
      ? current.title.trim() || labels.untitled
      : app.activeId
        ? labels.untitled
        : name;
  const inStored = !!app.stored && !!current;

  const history = (
    <ChatHistory
      conversations={app.list}
      state={app.listState}
      activeId={app.activeId}
      busyIds={app.busyIds}
      onOpen={(id) => {
        setDrawerOpen(false);
        app.open(id);
      }}
      onNew={() => {
        setDrawerOpen(false);
        app.newChat();
      }}
      onRename={(id, t) => void app.rename(id, t)}
      onRemove={(id) => void app.remove(id)}
      onPin={app.pin && ((id, pinned) => void app.pin?.(id, pinned))}
      onRetry={app.reloadList}
      onClose={wide ? undefined : () => setDrawerOpen(false)}
      search={search}
      locale={locale}
      labels={labels}
      slot={historySlot}
      empty={historyEmpty}
    />
  );

  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const menu: MenuItem[] = [];
  if (temporaryChats && !single)
    menu.push({
      label: labels.temporary,
      checked: app.temporary,
      onSelect: app.toggleTemporary,
    });
  if (onShare && app.activeId && app.messages.length > 0)
    menu.push({
      label: labels.share,
      onSelect: () => onShare({ id: app.activeId!, title, messages: app.messages }),
    });
  if (inStored && !single) {
    if (app.pin)
      menu.push({
        label: current.pinned ? labels.unpin : labels.pin,
        onSelect: () => void app.pin?.(current.id, !current.pinned),
      });
    menu.push({ label: labels.rename, onSelect: () => setRenaming(true) });
    menu.push({ label: labels.delete, danger: true, onSelect: () => setDeleting(true) });
  }

  const header = (
    <>
      {!wide && (
        <button
          type="button"
          className="ck-glass ck-app-icon"
          aria-label={labels.openChats}
          title={labels.openChats}
          aria-haspopup="dialog"
          onClick={() => setDrawerOpen(true)}
        >
          <IconMenu />
        </button>
      )}
      {headerStart}
      <div className="ck-app-title">
        {renaming && current ? (
          <form
            className="ck-app-rename"
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(new FormData(e.currentTarget).get("title") ?? "").trim();
              if (v) void app.rename(current.id, v);
              setRenaming(false);
            }}
          >
            <input
              name="title"
              defaultValue={current.title}
              aria-label={labels.renameField}
              autoFocus
              onBlur={(e) => e.currentTarget.form?.requestSubmit()}
              onKeyDown={(e) => {
                if (e.key === "Escape") setRenaming(false);
              }}
            />
          </form>
        ) : (
          <>
            <span className="ck-app-title-text">
              {app.temporary && <IconGhost />}
              <span className="ck-truncate">{title}</span>
            </span>
            {app.temporary && <span className="ck-app-title-note">{labels.temporaryNote}</span>}
          </>
        )}
      </div>
      {headerEnd}
      {talk && (
        <button
          type="button"
          className="ck-glass ck-app-icon ck-app-talk"
          aria-label={labels.talk}
          title={labels.talk}
          onClick={() => setTalking(true)}
        >
          <IconWaveform />
        </button>
      )}
      {expandable && (
        <button
          type="button"
          className="ck-glass ck-app-icon ck-app-expand"
          aria-label={expanded ? labels.collapse : labels.expand}
          title={expanded ? labels.collapse : labels.expand}
          aria-pressed={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <IconCollapse /> : <IconExpand />}
        </button>
      )}
      {!single && (
        <button
          type="button"
          className="ck-glass ck-app-icon"
          aria-label={labels.newChat}
          title={labels.newChat}
          onClick={app.newChat}
        >
          <IconNewChat />
        </button>
      )}
      {menu.length > 0 && <HeaderMenu label={labels.more} items={menu} />}
    </>
  );

  const above =
    deleting && current ? (
      <div className="ck-app-confirm" role="group" aria-label={labels.deleteAsk(title)}>
        <p>{labels.deleteAsk(title)}</p>
        <div className="ck-history-pair">
          <button
            type="button"
            className="ck-history-danger"
            onClick={() => {
              setDeleting(false);
              void app.remove(current.id);
            }}
          >
            {labels.delete}
          </button>
          <button type="button" onClick={() => setDeleting(false)}>
            {labels.cancel}
          </button>
        </div>
      </div>
    ) : null;

  const dock = (
    <>
      {above}
      {app.problem && (
        <p className="ck-problem" role="status">
          <span>{labels.problems[app.problem]}</span>
          <button
            type="button"
            className="ck-problem-x"
            onClick={app.clearProblem}
            aria-label={labels.dismiss}
          >
            <IconX />
          </button>
        </p>
      )}
      {app.queued.length > 0 && (
        <ul className="ck-app-queue" aria-label={labels.queued}>
          {app.queued.map((q) => (
            <li key={q.id}>
              <span className="ck-app-queue-text">
                <span className="ck-truncate">{q.text}</span>
                <small>{labels.queued}</small>
              </span>
              <button
                type="button"
                className="ck-icon-btn"
                onClick={() => app.unqueue(q.id)}
                aria-label={labels.unqueue(q.text)}
                title={labels.unqueue(q.text)}
              >
                <IconX />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Composer
        placeholder={placeholder}
        attach
        stagedPosition="above"
        {...composer}
        handleRef={composerRef}
        onSend={(text, attachments) => {
          const chips = chipsFor?.({ text, attachments });
          return app.send(text, attachments, chips ? { chips } : undefined);
        }}
        sending={app.busy}
        onStop={app.stop}
        queue
      />
    </>
  );

  const lastFailed = app.messages[app.messages.length - 1]?.failed;
  // A question a reload (or a dropped connection) left with nothing under it.
  const unanswered =
    unansweredTurn(app.messages, {
      sending: app.busy,
      loading: app.loading,
      queued: app.queued.length,
    }) !== null;
  const renderFooter = thread?.renderFooter;
  const onFeedback = thread?.onFeedback;
  const cls = ["ck-app"];
  if (fill === "viewport") cls.push("ck-app-viewport");
  if (expanded) cls.push("ck-app-expanded");
  if (wide) cls.push("ck-app-wide");
  if (className) cls.push(className);

  return (
    <div ref={rootRef} className={cls.join(" ")}>
      {noList ? null : wide ? (
        <aside className="ck-app-rail">{history}</aside>
      ) : (
        <dialog
          ref={drawerRef}
          className="ck-app-drawer"
          aria-label={labels.chats}
          onClose={() => setDrawerOpen(false)}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          {drawerOpen && <div className="ck-app-drawer-panel">{history}</div>}
        </dialog>
      )}
      <ChatScreen
        fill="parent"
        className="ck-app-screen"
        header={header}
        composer={dock}
        footnote={footnote}
        renderers={thread?.renderers}
      >
        <ChatThread
          key={app.activeId ?? (app.temporary ? "temporary" : "new")}
          messages={app.messages}
          loading={app.loading}
          live={app.live}
          stopped={app.stopped}
          onStop={app.stop}
          unanswered={unanswered}
          onRetry={lastFailed || app.stopped || unanswered ? app.retry : undefined}
          onReply={(text) => void app.send(text)}
          renderLink={thread?.renderLink}
          renderFooter={
            renderFooter
              ? (m, info) =>
                  renderFooter(m, {
                    ...info,
                    send: (text, options) => void app.send(text, [], options),
                    fill: (text) => fillBox(text),
                  })
              : undefined
          }
          renderBefore={thread?.renderBefore}
          readFromQuestion={thread?.readFromQuestion}
          showSpeakers={thread?.showSpeakers}
          speaker={thread?.speaker}
          share={thread?.share}
          onFeedback={
            onFeedback ? (f) => onFeedback({ ...f, conversationId: app.stored }) : undefined
          }
          labels={thread?.labels}
          empty={
            empty ??
            (starters && starters.length > 0 ? (
              <ChatStarters
                starters={starters}
                title={startersTitle}
                onPick={(text) => void app.send(text)}
              />
            ) : (
              <div className="ck-starters">
                {startersTitle && <div className="ck-starters-title">{startersTitle}</div>}
              </div>
            ))
          }
        >
          {typeof thread?.after === "function" ? thread.after(app.messages) : thread?.after}
        </ChatThread>
      </ChatScreen>
      {talk && liveTalk && (
        <LiveVoice
          open={talking}
          onClose={endTalk}
          name={name || undefined}
          connect={liveTalk.connect}
          onLine={liveLine}
          idleMs={liveTalk.idleMs}
          note={liveTalk.note}
          labels={liveTalk.labels}
        />
      )}
      {talk && !liveTalk && (
        <VoiceMode
          open={talking}
          onClose={endTalk}
          name={name || undefined}
          onTurn={speakTurn}
          dictation={typeof composer?.voice === "object" ? composer.voice : undefined}
          speaker={talkOptions.speaker}
          labels={talkOptions.labels}
        />
      )}
    </div>
  );
});

/** The wire shape only: a preview URL never leaves the page. */
function stripPreview(a: Attachment & { previewUrl?: string }): Attachment {
  if (!("previewUrl" in a)) return a;
  const { previewUrl: _preview, ...wire } = a;
  void _preview;
  return wire as Attachment;
}

type MenuItem = {
  label: string;
  onSelect: () => void;
  checked?: boolean;
  danger?: boolean;
};

/** The header's "…": a small menu under the button. Escape and a tap
 *  outside close it and give focus back to the button; arrows move. */
function HeaderMenu({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const first = wrap.current?.querySelector<HTMLElement>("[role^=menuitem]");
    first?.focus();
    const outside = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div
      ref={wrap}
      className="ck-app-menu-wrap"
      onKeyDown={(e) => {
        if (!open) return;
        if (e.key === "Escape") {
          e.preventDefault();
          close();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const all = [...(wrap.current?.querySelectorAll<HTMLElement>("[role^=menuitem]") ?? [])];
          const i = all.indexOf(document.activeElement as HTMLElement);
          const next = all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length];
          next?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="ck-glass ck-app-icon"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <IconMore />
      </button>
      {open && (
        <div className="ck-app-menu" role="menu" aria-label={label}>
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
              aria-checked={item.checked}
              className={item.danger ? "ck-app-menu-item ck-history-danger" : "ck-app-menu-item"}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              <span>{item.label}</span>
              {item.checked && <span className="ck-app-menu-check" aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
