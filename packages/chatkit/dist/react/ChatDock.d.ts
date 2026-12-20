import { type ReactNode } from "react";
import type { ScreenContextSnapshot, ScreenSuggestionItem } from "../agent-ui.js";
/** Wrap an app once so any screen can publish its live state to ChatDock. */
export declare function ScreenContextProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
/** Read the currently active screen snapshot inside ChatDock or a composer. */
export declare function useScreenContext(): ScreenContextSnapshot | null;
/** Publish the current screen's route, title, entity, and summary to ChatDock. */
export declare function useReportScreenContext(snapshot: ScreenContextSnapshot | null): void;
export interface ChatDockTurn {
    id: string;
    role: "user" | "assistant";
    content: string;
    suggestions?: readonly ScreenSuggestionItem[];
    modelLabel?: string;
    tier?: "small" | "standard" | "frontier";
}
export interface ChatDockReply {
    content: string;
    suggestions?: readonly ScreenSuggestionItem[];
    modelLabel?: string;
    tier?: "small" | "standard" | "frontier";
}
export interface ChatDockProps {
    /** Assistant display name (e.g. "Loki", "Tlonix", "OrangeCat"). */
    name?: string;
    /** Initial suggested questions shown when the dock is empty. */
    starters?: readonly string[];
    /** Send handler receiving text, history, and live ScreenContextSnapshot. */
    onSend: (input: {
        text: string;
        history: readonly ChatDockTurn[];
        screen: ScreenContextSnapshot | null;
        escalate?: boolean;
    }) => Promise<ChatDockReply>;
    /** Navigate when the user clicks a suggested screen card. */
    onNavigate?: (item: ScreenSuggestionItem) => void;
    /** Promote this conversation into the app's full-screen chat workspace. */
    onExpandWorkspace?: (turns: readonly ChatDockTurn[]) => void;
    /** Optional explicit screen snapshot override (defaults to ScreenContextProvider). */
    screen?: ScreenContextSnapshot | null;
    /** Keyboard toggle (default: Cmd/Ctrl + .). */
    hotkey?: boolean;
}
/**
 * Omnipresent contextual assistant dock available on every screen of every
 * Bitbaum product. Opens via Cmd/Ctrl+. or the calm corner trigger, reads
 * live screen context, proactively suggests the right screen, and supports
 * 1-click weak-to-frontier model escalation.
 */
export declare function ChatDock({ name, starters, onSend, onNavigate, onExpandWorkspace, screen: explicitScreen, hotkey, }: ChatDockProps): import("react").JSX.Element;
//# sourceMappingURL=ChatDock.d.ts.map