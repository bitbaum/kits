"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { IconX } from "./icons.js";
/** From this width the chat is a panel beside the page; below it, the whole screen. */
export const CORNER_PANEL_QUERY = "(min-width: 48rem)";
/**
 * The assistant's one place in every product: a button in the bottom right
 * corner, and behind it the whole chat. On a wide screen it stands beside the
 * page and the page stays usable; on a phone it is the whole screen. The
 * button steps aside while someone types on a touch screen, and carries
 * `data-fc-avoid`, so nothing else settles on it.
 */
export function ChatCorner({ open, onOpenChange, label, closeLabel = "Close", unread = false, hideButton = false, children, }) {
    const dialog = useRef(null);
    const button = useRef(null);
    const [wanted, setWanted] = useState(open);
    if (open && !wanted)
        setWanted(true);
    useEffect(() => {
        const d = dialog.current;
        if (!d)
            return;
        if (!open) {
            if (d.open)
                d.close();
            return;
        }
        const wide = window.matchMedia(CORNER_PANEL_QUERY);
        // Beside the page it must not lock the page; over the page it must. A
        // turned or resized screen changes which of the two it is.
        const show = () => {
            if (d.open)
                d.close();
            if (wide.matches)
                d.show();
            else
                d.showModal();
        };
        show();
        wide.addEventListener("change", show);
        return () => wide.removeEventListener("change", show);
    }, [open, wanted]);
    const close = () => {
        onOpenChange(false);
        // A panel that was not modal gives the focus back by hand.
        requestAnimationFrame(() => button.current?.focus());
    };
    return (_jsxs(_Fragment, { children: [!hideButton && !open && (_jsxs("button", { ref: button, type: "button", className: "ck-corner-button", "data-fc-avoid": "", "aria-haspopup": "dialog", "aria-expanded": false, "aria-label": label, onClick: () => onOpenChange(true), children: [_jsx("svg", { viewBox: "0 0 24 24", fill: "none", "aria-hidden": "true", children: _jsx("path", { d: "M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L4.5 20l1.2-3.7C4.3 15 3.5 13.1 3.5 11c0-3.900 3.8-7 8.5-7Z", stroke: "currentColor", strokeWidth: "1.8", strokeLinejoin: "round" }) }), _jsx("span", { className: "ck-corner-label", children: label }), unread && _jsx("span", { className: "ck-corner-dot", "aria-hidden": "true" })] })), wanted && (_jsxs("dialog", { ref: dialog, className: "ck-corner", "data-fc-avoid": "", "aria-label": label, onCancel: (e) => {
                    e.preventDefault();
                    close();
                }, onKeyDown: (e) => {
                    // A dialog shown beside the page gets no Escape from the browser.
                    if (e.key === "Escape" && !e.defaultPrevented && !dialog.current?.matches(":modal"))
                        close();
                }, children: [_jsxs("div", { className: "ck-corner-head", children: [_jsx("span", { className: "ck-corner-title", children: label }), _jsx("button", { type: "button", className: "ck-icon-btn ck-sheet-close", onClick: close, "aria-label": closeLabel, title: closeLabel, children: _jsx(IconX, {}) })] }), _jsx("div", { className: "ck-corner-chat", children: children })] }))] }));
}
//# sourceMappingURL=ChatCorner.js.map