import { type MessengerConversation, type MessengerMessage, type MessengerTransport } from "../messenger.js";
import type { MessengerLabels } from "./messenger-labels.js";
/** "14:02" today, "12 Nov, 14:02" before: a receipt is read at a glance. */
export declare function receiptTime(at: Date, locale?: string, timeZone?: string, now?: Date): string;
/**
 * "Info" on a message: for the viewer's own, who has it on their device and
 * who has read it, each with the time; for an edited message, what it said
 * before. Read on opening, never kept: a receipt changes while you look away.
 */
export declare function MessageInfo({ message, conversation, viewerId, transport, labels, locale, timeZone, onClose, }: {
    message: MessengerMessage | null;
    conversation: MessengerConversation | undefined;
    viewerId: string;
    transport: MessengerTransport;
    labels: MessengerLabels;
    locale?: string;
    timeZone?: string;
    onClose: () => void;
}): import("react").JSX.Element;
//# sourceMappingURL=MessageInfo.d.ts.map