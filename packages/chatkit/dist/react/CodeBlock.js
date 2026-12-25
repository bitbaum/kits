"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { codeTokens, languageName } from "../code.js";
import { useClipboard } from "./hooks.js";
import { IconCheck, IconCopy } from "./icons.js";
export const DEFAULT_CODE_BLOCK_LABELS = {
    copyCode: "Copy code",
    copied: "Copied",
    code: "Code",
};
/**
 * Code in an answer: what language it is, one press to copy exactly the code,
 * and colours for what the eye looks for (`codeTokens`).
 */
export function CodeBlock({ code, lang = "", labels: overrides, }) {
    const labels = { ...DEFAULT_CODE_BLOCK_LABELS, ...overrides };
    const { copied, copy } = useClipboard();
    const said = copied ? labels.copied : labels.copyCode;
    return (_jsxs("figure", { className: "ck-codeblock", children: [_jsxs("figcaption", { className: "ck-codeblock-head", children: [_jsx("span", { children: languageName(lang) || labels.code }), _jsxs("button", { type: "button", className: "ck-codeblock-copy", onClick: () => copy(code), children: [copied ? _jsx(IconCheck, {}) : _jsx(IconCopy, {}), _jsx("span", { "aria-live": "polite", children: said })] })] }), _jsx("pre", { className: "ck-pre", "data-lang": lang || undefined, tabIndex: 0, children: _jsx("code", { children: codeTokens(code, languageId(lang)).map((t, i) => t.kind === "text" ? (t.text) : (_jsx("span", { className: `ck-tok-${t.kind}`, children: t.text }, i))) }) })] }));
}
const languageId = (lang) => lang.trim().split(/[\s{:]/)[0] ?? "";
//# sourceMappingURL=CodeBlock.js.map