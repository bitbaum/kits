import { type ReactNode } from "react";
import { type ConversationSummary } from "../conversations.js";
import type { ChatAppLabels } from "./ChatApp.js";
export type ChatHistoryProps = {
    conversations: ConversationSummary[];
    state: "loading" | "ready" | "error";
    activeId: string | null;
    /** Conversations with a turn running: their row says so instead of a date. */
    busyIds: ReadonlySet<string>;
    onOpen: (id: string) => void;
    onNew: () => void;
    onRename: (id: string, title: string) => void;
    onRemove: (id: string) => void;
    /** Keep a chat at the top, or let it go. Without it the row offers no pin. */
    onPin?: (id: string, pinned: boolean) => void;
    onRetry: () => void;
    /** The drawer's close button; absent on the always-open rail. */
    onClose?: () => void;
    search?: (list: ConversationSummary[], query: string) => ConversationSummary[];
    locale?: string;
    labels: ChatAppLabels;
    /** The product's own line under the search box, above the chats (e.g.
     *  "Only in this browser · Sign in to keep it"). */
    slot?: ReactNode;
    /** Shown instead of `labels.noChats` when there are no chats yet. */
    empty?: ReactNode;
};
/**
 * The chat list — the same in every product: New chat, a search box, the
 * chats under Pinned / Today / Yesterday / Earlier. Every row has ONE anatomy: the
 * title, the date (or "Answering…"), and one "…" that opens the row's
 * actions, Pin (where a pin can be kept), Rename and Delete, as equal cells. A delete asks
 * once, in the row.
 */
export declare function ChatHistory({ conversations, state, activeId, busyIds, onOpen, onNew, onRename, onRemove, onPin, onRetry, onClose, search, locale, labels, slot, empty, }: ChatHistoryProps): import("react").JSX.Element;
//# sourceMappingURL=ChatHistory.d.ts.map