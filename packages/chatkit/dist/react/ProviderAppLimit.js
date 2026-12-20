"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from "react";
export function ProviderAppLimit({ monthlyLimitCents, onSave }) {
    const id = useId();
    const [state, setState] = useState("ready");
    return (_jsxs("form", { className: "ck-model-app-limit", onSubmit: async (event) => {
            event.preventDefault();
            const raw = String(new FormData(event.currentTarget).get("limit") ?? "").trim();
            const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(raw);
            if (raw && !match) {
                setState("invalid");
                return;
            }
            const cents = match
                ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"))
                : null;
            setState("saving");
            try {
                await onSave(cents);
                setState("saved");
            }
            catch {
                setState("failed");
            }
        }, children: [_jsx("label", { htmlFor: id, children: "Monthly app limit (USD)" }), _jsxs("div", { children: [_jsx("input", { className: "ck-model-input", id: id, name: "limit", type: "text", inputMode: "decimal", maxLength: 10, defaultValue: monthlyLimitCents === null ? "" : (monthlyLimitCents / 100).toFixed(2), placeholder: "No dollar limit", "aria-describedby": `${id}-hint`, "aria-invalid": state === "invalid" || undefined, onChange: () => setState("ready"), disabled: state === "saving" }, monthlyLimitCents ?? "none"), _jsx("button", { type: "submit", className: "ck-model-use", disabled: state === "saving", children: state === "saving" ? "Saving…" : "Save limit" })] }), _jsx("p", { id: `${id}-hint`, className: "ck-model-hint", children: "Covers calls through this app across its connected AI tools. Enter 0 to stop paid calls." }), state === "saved" && _jsx("p", { role: "status", children: "Monthly limit saved." }), (state === "failed" || state === "invalid") && (_jsx("p", { role: "alert", className: "ck-model-error", children: state === "invalid"
                    ? "Enter an amount with no more than two decimal places."
                    : "The limit couldn’t be saved. Try again." }))] }));
}
//# sourceMappingURL=ProviderAppLimit.js.map