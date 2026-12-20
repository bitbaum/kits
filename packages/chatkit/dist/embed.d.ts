/**
 * @bitbaum/chatkit/embed — Zero-dependency drop-in Web Component (`<bitbaum-chat>`).
 *
 * Gives plain HTML / static / lightweight sites (like Tlonix) the exact same
 * omnipresent contextual chat dock, screen-suggestion cards, Ctrl+. hotkey,
 * and weak-to-frontier escalation UX as the full Next.js fleet — in two lines
 * of HTML, with zero React build step required.
 *
 * Usage:
 *   <script type="module" src="/chatkit-embed.js"></script>
 *   <bitbaum-chat
 *     name="Tlonix"
 *     endpoint="/api/chat"
 *     screens-url="/screens.json"
 *     starters="How do I install Tlonix?|What hardware works best?|Explain this page"
 *   ></bitbaum-chat>
 */
export interface EmbedScreenDef {
    id: string;
    label: string;
    href: string;
    whenToUse: string;
    keywords?: string[];
}
export interface EmbedSuggestion {
    id: string;
    label: string;
    href: string;
    reason: string;
}
export declare class BitbaumChatElement extends HTMLElement {
    private root;
    private open;
    private busy;
    private turns;
    private screens;
    constructor();
    connectedCallback(): void;
    disconnectedCallback(): void;
    private onGlobalKey;
    private pageSnapshot;
    private send;
    private render;
}
//# sourceMappingURL=embed.d.ts.map