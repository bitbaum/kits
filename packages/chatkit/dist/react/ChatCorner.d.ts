import { type ReactNode } from "react";
/** From this width the chat is a panel beside the page; below it, the whole screen. */
export declare const CORNER_PANEL_QUERY = "(min-width: 48rem)";
export interface ChatCornerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** What the button says and the panel is named: "Ask Loki". Read aloud everywhere, shown from 48rem. */
    label: string;
    closeLabel?: string;
    /** Something arrived while the chat was closed. */
    unread?: boolean;
    /** No button: the page draws the chat itself, or offers its own way in. The panel still opens. */
    hideButton?: boolean;
    /** The chat, `<ChatApp fill="parent" … />`. Mounted on the first opening and kept, so it never starts over. */
    children: ReactNode;
}
/**
 * The assistant's one place in every product: a button in the bottom right
 * corner, and behind it the whole chat. On a wide screen it stands beside the
 * page and the page stays usable; on a phone it is the whole screen. The
 * button steps aside while someone types on a touch screen, and carries
 * `data-fc-avoid`, so nothing else settles on it.
 */
export declare function ChatCorner({ open, onOpenChange, label, closeLabel, unread, hideButton, children, }: ChatCornerProps): import("react").JSX.Element;
//# sourceMappingURL=ChatCorner.d.ts.map