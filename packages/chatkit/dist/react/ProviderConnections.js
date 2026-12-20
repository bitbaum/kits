"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useState } from "react";
import { ProviderAppLimit } from "./ProviderAppLimit.js";
export function ProviderConnections({ appName, connections, onChange, appLimit, }) {
    const headingId = useId();
    const [pending, setPending] = useState(null);
    const [failed, setFailed] = useState(null);
    if (!connections.length && !appLimit)
        return null;
    async function change(connection) {
        setPending(connection.id);
        setFailed(null);
        try {
            await onChange(connection.id, !connection.allowed);
        }
        catch {
            setFailed(connection.id);
        }
        finally {
            setPending(null);
        }
    }
    return (_jsxs("section", { className: "ck-model-connections", "aria-labelledby": headingId, children: [_jsx("h3", { id: headingId, className: "ck-model-label", children: "Provider access" }), _jsxs("p", { className: "ck-model-hint", children: ["Allow ", appName, " to use a connection. The key stays where you saved it and the provider may charge for usage."] }), appLimit && _jsx(ProviderAppLimit, { ...appLimit }), _jsx("ul", { children: connections.map((connection) => (_jsxs("li", { children: [_jsxs("div", { children: [_jsx("strong", { children: connection.provider }), _jsxs("p", { className: "ck-model-hint", children: ["Saved in ", connection.savedIn, ".", " ", connection.allowed ? "Allowed here." : "Approval required."] }), connection.allowed && connection.usageHref && (_jsxs("a", { className: "ck-model-link", href: connection.usageHref, children: ["View ", connection.provider, " usage"] }))] }), _jsx("button", { type: "button", className: connection.allowed ? "ck-model-remove" : "ck-model-use", disabled: pending !== null, onClick: () => void change(connection), children: pending === connection.id
                                ? "Saving…"
                                : connection.allowed
                                    ? `Revoke ${connection.provider} access`
                                    : `Allow ${connection.provider}` }), failed === connection.id && (_jsx("p", { className: "ck-model-error", role: "alert", children: "Access couldn\u2019t be updated. Try again." }))] }, connection.id))) })] }));
}
//# sourceMappingURL=ProviderConnections.js.map