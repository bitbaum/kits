"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { createContext, useCallback, useContext, useEffect, useRef, useState, } from "react";
import { ModelEscalationBar, ScreenSuggestionCard } from "./AgentPrimitives.js";
const ScreenCtx = createContext({
    snapshot: null,
    setSnapshot: () => { },
});
/** Wrap an app once so any screen can publish its live state to ChatDock. */
export function ScreenContextProvider({ children }) {
    const [snapshot, setSnapshot] = useState(null);
    return _jsx(ScreenCtx.Provider, { value: { snapshot, setSnapshot }, children: children });
}
/** Read the currently active screen snapshot inside ChatDock or a composer. */
export function useScreenContext() {
    return useContext(ScreenCtx).snapshot;
}
/** Publish the current screen's route, title, entity, and summary to ChatDock. */
export function useReportScreenContext(snapshot) {
    const { setSnapshot } = useContext(ScreenCtx);
    const route = snapshot?.route;
    const title = snapshot?.title;
    const entity = snapshot?.entity;
    const summary = snapshot?.summary;
    useEffect(() => {
        if (!route) {
            setSnapshot(null);
            return;
        }
        setSnapshot({ route, title, entity, summary });
        return () => setSnapshot(null);
    }, [route, title, entity, summary, setSnapshot]);
}
/**
 * Omnipresent contextual assistant dock available on every screen of every
 * Bitbaum product. Opens via Cmd/Ctrl+. or the calm corner trigger, reads
 * live screen context, proactively suggests the right screen, and supports
 * 1-click weak-to-frontier model escalation.
 */
export function ChatDock({ name = "Assistant", starters = [], onSend, onNavigate, onExpandWorkspace, screen: explicitScreen, hotkey = true, }) {
    const ctxScreen = useScreenContext();
    const screen = explicitScreen ?? ctxScreen;
    const [open, setOpen] = useState(false);
    const [turns, setTurns] = useState([]);
    const [draft, setDraft] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const inputRef = useRef(null);
    useEffect(() => {
        if (!hotkey)
            return;
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === ".") {
                e.preventDefault();
                setOpen((v) => !v);
            }
            else if (e.key === "Escape" && open) {
                setOpen(false);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [hotkey, open]);
    useEffect(() => {
        if (open)
            setTimeout(() => inputRef.current?.focus(), 20);
    }, [open]);
    const sendMessage = useCallback(async (text, escalate = false) => {
        const clean = text.trim();
        if (!clean || busy)
            return;
        setBusy(true);
        setError(null);
        const nextHistory = escalate
            ? turns
            : [...turns, { id: `u-${Date.now()}`, role: "user", content: clean }];
        if (!escalate) {
            setTurns(nextHistory);
            setDraft("");
        }
        try {
            const reply = await onSend({
                text: clean,
                history: nextHistory,
                screen,
                escalate,
            });
            setTurns((prev) => [
                ...prev,
                {
                    id: `a-${Date.now()}`,
                    role: "assistant",
                    content: reply.content,
                    suggestions: reply.suggestions,
                    modelLabel: reply.modelLabel,
                    tier: reply.tier,
                },
            ]);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : "Could not reach assistant.");
        }
        finally {
            setBusy(false);
        }
    }, [busy, onSend, screen, turns]);
    const lastUserMessage = [...turns].reverse().find((t) => t.role === "user")?.content ?? "";
    if (!open) {
        return (_jsxs("button", { type: "button", className: "ck-dock-trigger", onClick: () => setOpen(true), "aria-label": `Ask ${name} (Ctrl+.)`, title: `Ask ${name} (Ctrl+.)`, children: [_jsx("span", { className: "ck-dock-trigger-dot", "aria-hidden": "true" }), _jsxs("span", { children: ["Ask ", name] }), _jsx("kbd", { className: "ck-dock-kbd", children: "Ctrl+." })] }));
    }
    return (_jsxs("aside", { className: "ck-dock", role: "dialog", "aria-label": `${name} assistant`, children: [_jsxs("header", { className: "ck-dock-header", children: [_jsxs("div", { className: "ck-dock-title-group", children: [_jsx("span", { className: "ck-dock-title", children: name }), screen && (_jsxs("span", { className: "ck-dock-screen-chip", title: screen.route, children: ["@", screen.title || screen.route] }))] }), _jsxs("div", { className: "ck-dock-header-actions", children: [onExpandWorkspace && (_jsx("button", { type: "button", className: "ck-dock-icon-btn", onClick: () => onExpandWorkspace(turns), title: "Open in full workspace", children: "\u2197" })), _jsx("button", { type: "button", className: "ck-dock-icon-btn", onClick: () => setOpen(false), "aria-label": "Close assistant", children: "\u00D7" })] })] }), _jsxs("div", { className: "ck-dock-body", children: [turns.length === 0 ? (_jsxs("div", { className: "ck-dock-empty", children: [_jsxs("p", { className: "ck-dock-empty-lead", children: ["Ask anything about ", screen?.title ? `"${screen.title}"` : "this app", " \u2014 or where to go next."] }), starters.length > 0 && (_jsx("div", { className: "ck-dock-starters", children: starters.map((s) => (_jsx("button", { type: "button", className: "ck-dock-starter", onClick: () => void sendMessage(s), children: s }, s))) }))] })) : (_jsxs("div", { className: "ck-dock-turns", children: [turns.map((turn) => (_jsxs("div", { className: "ck-dock-turn", "data-role": turn.role, children: [_jsx("div", { className: "ck-dock-bubble", children: turn.content }), turn.suggestions && turn.suggestions.length > 0 && (_jsx(ScreenSuggestionCard, { suggestions: turn.suggestions, onNavigate: onNavigate })), turn.role === "assistant" && turn.modelLabel && turn.tier && (_jsx(ModelEscalationBar, { modelLabel: turn.modelLabel, tier: turn.tier, escalating: busy, onEscalate: lastUserMessage ? () => void sendMessage(lastUserMessage, true) : undefined }))] }, turn.id))), busy && _jsx("div", { className: "ck-dock-thinking", children: "Thinking\u2026" })] })), error && (_jsx("p", { className: "ck-dock-error", role: "alert", children: error }))] }), _jsxs("form", { className: "ck-dock-composer", onSubmit: (e) => {
                    e.preventDefault();
                    void sendMessage(draft);
                }, children: [_jsx("textarea", { ref: inputRef, rows: 1, value: draft, onChange: (e) => setDraft(e.target.value), onKeyDown: (e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                void sendMessage(draft);
                            }
                        }, placeholder: `Ask ${name}…`, "aria-label": `Message ${name}`, className: "ck-dock-input" }), _jsx("button", { type: "submit", className: "ck-dock-send", disabled: busy || !draft.trim(), children: "Send" })] })] }));
}
//# sourceMappingURL=ChatDock.js.map