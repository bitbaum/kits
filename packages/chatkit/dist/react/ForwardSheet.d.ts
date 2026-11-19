import { type MessengerAgent, type MessengerConversation, type MessengerMessage } from "../messenger.js";
import type { MessengerLabels } from "./messenger-labels.js";
/** How many conversations one forward may go to: a copy is a message each. */
export declare const FORWARD_MAX = 5;
/**
 * Forward a message: choose conversations (the viewer's own, newest first,
 * searchable), then send one copy to each. Nothing is sent until Send.
 */
export declare function ForwardSheet({ message, conversations, viewerId, agents, labels, onClose, onSend, }: {
    message: MessengerMessage | null;
    conversations: readonly MessengerConversation[];
    viewerId: string;
    agents: readonly MessengerAgent[];
    labels: MessengerLabels;
    onClose: () => void;
    onSend: (message: MessengerMessage, conversationIds: string[]) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=ForwardSheet.d.ts.map