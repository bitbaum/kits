import { type ReactNode } from "react";
import { type Attachment } from "../attachments.js";
import type { ConversationStore, ConversationSummary } from "../conversations.js";
import type { Speaker } from "../speech.js";
import type { AnswerFeedback } from "../review.js";
import { type ChatMessageData, type FooterInfo, type MessageChip, type Starter, type ThreadLabels } from "./Thread.js";
import { type ComposerProps } from "./Composer.js";
import type { RenderLink } from "./Markdown.js";
import type { RichRenderers } from "./renderers.js";
import { type VoiceModeLabels } from "./VoiceMode.js";
import { type LiveVoiceLabels } from "./LiveVoice.js";
import type { UseLiveVoiceOptions } from "./use-live-voice.js";
import { type ChatAppProblem, type ChatTransport, type SendOptions } from "./use-chat-app.js";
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
export declare const DEFAULT_CHAT_APP_LABELS: ChatAppLabels;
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
    send: (text: string, attachments?: readonly (Attachment | File)[], options?: SendOptions) => Promise<boolean>;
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
    makeTitle?: (first: {
        text: string;
        answer: string;
    }) => string | null | Promise<string | null>;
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
        renderBefore?: (m: ChatMessageData, info: {
            index: number;
            messages: readonly ChatMessageData[];
        }) => ReactNode;
        /** A long answer stays at its beginning; see ChatThread. */
        readFromQuestion?: boolean;
        /** Say who speaks above each answer; see ChatThread. Default: when more
         *  than one speaker appears in the thread. */
        showSpeakers?: boolean;
        /** After the last turn, inside the thread (a pending action, a picker). */
        after?: ReactNode | ((messages: readonly ChatMessageData[]) => ReactNode);
        renderers?: RichRenderers;
        speaker?: Speaker | null;
        share?: {
            title?: string;
            url?: string;
        } | false;
        onFeedback?: (feedback: AnswerFeedback & {
            conversationId: string | null;
        }) => void;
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
    onShare?: (chat: {
        id: string;
        title: string;
        messages: ChatMessageData[];
    }) => void;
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
    talk?: boolean | {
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
        live?: (UseLiveVoiceOptions & {
            labels?: Partial<LiveVoiceLabels>;
            /** Under the call: whose key pays, and about how much. */
            note?: ReactNode;
        }) | null;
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
export declare function takeDeepLink(href: string, param: string): {
    text: string;
    href: string;
} | null;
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
export declare const ChatApp: import("react").ForwardRefExoticComponent<ChatAppProps & import("react").RefAttributes<ChatAppHandle>>;
//# sourceMappingURL=ChatApp.d.ts.map