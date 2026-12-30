"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useState } from "react";
import { HETERONYM_KINDS, } from "./types.js";
import { DEFAULT_HETERONYM_LABELS, heteronymLabelsFor, } from "./labels.js";
export { DEFAULT_HETERONYM_LABELS, heteronymLabelsFor, } from "./labels.js";
async function readJson(response) {
    return (await response.json().catch(() => ({})));
}
function errorCodeOf(data) {
    if (typeof data.code === "string")
        return data.code;
    if (typeof data.error === "string")
        return data.error;
    return "failed";
}
/**
 * React hook for Heteronyms. Plugs directly into `<AccountMenu>`:
 *
 *   const { targets, switchTo } = useHeteronyms();
 *   <AccountMenu accounts={targets} onSwitchAccount={switchTo} ... />
 */
export function useHeteronyms(options = {}) {
    const basePath = (options.basePath ?? "/api/auth").replace(/\/$/, "");
    const enabled = options.enabled ?? true;
    const [circle, setCircle] = useState({
        members: [],
        targets: [],
        holderId: null,
        currentId: null,
        canCreate: false,
        max: 25,
    });
    const [loading, setLoading] = useState(enabled);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const reload = useCallback(async () => {
        if (!enabled)
            return;
        setLoading(true);
        try {
            const res = await fetch(`${basePath}/heteronyms/circle`, {
                method: "GET",
                credentials: "include",
                headers: { accept: "application/json" },
            });
            if (!res.ok) {
                setCircle((prev) => ({ ...prev, members: [], targets: [] }));
                if (res.status !== 401 && res.status !== 404) {
                    setError("load_failed");
                }
                return;
            }
            const data = (await res.json());
            setCircle(data);
            setError(null);
        }
        catch {
            setError("load_failed");
        }
        finally {
            setLoading(false);
        }
    }, [basePath, enabled]);
    useEffect(() => {
        void reload();
    }, [reload]);
    const switchTo = useCallback(async (targetUserId) => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${basePath}/heteronyms/switch`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ targetUserId }),
            });
            if (!res.ok) {
                const data = await readJson(res);
                const code = errorCodeOf(data);
                setError(code);
                throw new Error(code);
            }
        }
        finally {
            setBusy(false);
        }
    }, [basePath]);
    const createLife = useCallback(async (input) => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${basePath}/heteronyms/create`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    name: input.name.trim(),
                    kind: input.kind ?? "human",
                    note: input.note?.trim() || null,
                }),
            });
            const data = await readJson(res);
            if (!res.ok) {
                const code = errorCodeOf(data);
                setError(code);
                throw new Error(code);
            }
            await reload();
            return data.member;
        }
        finally {
            setBusy(false);
        }
    }, [basePath, reload]);
    const removeLife = useCallback(async (identityUserId) => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${basePath}/heteronyms/remove`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ identityUserId }),
            });
            const data = await readJson(res);
            if (!res.ok) {
                const code = errorCodeOf(data);
                setError(code);
                throw new Error(code);
            }
            await reload();
        }
        finally {
            setBusy(false);
        }
    }, [basePath, reload]);
    const offerHandover = useCallback(async (identityUserId) => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${basePath}/heteronyms/handover/offer`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ identityUserId }),
            });
            const data = await readJson(res);
            if (!res.ok) {
                const code = errorCodeOf(data);
                setError(code);
                throw new Error(code);
            }
            return {
                token: String(data.token),
                expiresAt: String(data.expiresAt),
            };
        }
        finally {
            setBusy(false);
        }
    }, [basePath]);
    const cancelHandover = useCallback(async (identityUserId) => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${basePath}/heteronyms/handover/cancel`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ identityUserId }),
            });
            if (!res.ok) {
                const data = await readJson(res);
                const code = errorCodeOf(data);
                setError(code);
                throw new Error(code);
            }
        }
        finally {
            setBusy(false);
        }
    }, [basePath]);
    const signOutAll = useCallback(async () => {
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${basePath}/heteronyms/sign-out-all`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({}),
            });
            if (!res.ok) {
                const data = await readJson(res);
                const code = errorCodeOf(data);
                setError(code);
                throw new Error(code);
            }
        }
        finally {
            setBusy(false);
        }
    }, [basePath]);
    return {
        ...circle,
        loading,
        busy,
        error,
        reload,
        switchTo,
        createLife,
        removeLife,
        offerHandover,
        cancelHandover,
        signOutAll,
    };
}
/**
 * Self-contained heteronym management UI: view all lives in your circle,
 * switch between them in one click, create new independent lives, generate
 * single-use handover links, remove lives, or sign out the whole circle.
 */
export function HeteronymPanel({ basePath = "/api/auth", locale, informal, labels: customLabels, handoverPath = "/handover", onSwitched, onSignedOutAll, homePath = "/", embedded = false, }) {
    const t = customLabels ??
        (locale
            ? heteronymLabelsFor(locale, { informal })
            : DEFAULT_HETERONYM_LABELS);
    const { members, holderId, currentId, canCreate, loading, busy, switchTo, createLife, removeLife, offerHandover, cancelHandover, signOutAll, } = useHeteronyms({ basePath });
    const [name, setName] = useState("");
    const [kind, setKind] = useState("human");
    const [note, setNote] = useState("");
    const [switchingId, setSwitchingId] = useState(null);
    const [confirmRemoveId, setConfirmRemoveId] = useState(null);
    const [handover, setHandover] = useState(null);
    const [copied, setCopied] = useState(false);
    const [problem, setProblem] = useState(null);
    const isHolder = Boolean(holderId && currentId && holderId === currentId);
    async function handleSwitch(targetId) {
        setProblem(null);
        setSwitchingId(targetId);
        try {
            await switchTo(targetId);
            if (onSwitched)
                onSwitched(targetId);
            else
                window.location.reload();
        }
        catch {
            setProblem(t.errors.switchFailed);
            setSwitchingId(null);
        }
    }
    async function handleCreate(e) {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed)
            return;
        setProblem(null);
        try {
            await createLife({ name: trimmed, kind, note: note.trim() });
            setName("");
            setNote("");
            setKind("human");
        }
        catch (err) {
            const code = err instanceof Error ? err.message : "";
            setProblem(code === "limit-reached"
                ? t.errors.limitReached
                : t.errors.createFailed);
        }
    }
    async function handleRemove(id) {
        setProblem(null);
        try {
            await removeLife(id);
            setConfirmRemoveId(null);
            if (handover?.id === id)
                setHandover(null);
        }
        catch {
            setProblem(t.errors.removeFailed);
        }
    }
    async function handleOfferHandover(id) {
        setProblem(null);
        setCopied(false);
        try {
            const offer = await offerHandover(id);
            const origin = typeof window !== "undefined" ? window.location.origin : "";
            const path = handoverPath.startsWith("/")
                ? handoverPath
                : `/${handoverPath}`;
            const url = `${origin}${path}?token=${encodeURIComponent(offer.token)}`;
            setHandover({ id, url });
        }
        catch {
            setProblem(t.errors.handoverFailed);
        }
    }
    async function handleCancelHandover(id) {
        setProblem(null);
        try {
            await cancelHandover(id);
            setHandover(null);
        }
        catch {
            setProblem(t.errors.handoverFailed);
        }
    }
    async function handleCopy(url) {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        }
        catch {
            setCopied(false);
        }
    }
    async function handleSignOutAll() {
        setProblem(null);
        try {
            await signOutAll();
            if (onSignedOutAll)
                onSignedOutAll();
            else
                window.location.assign(homePath);
        }
        catch {
            setProblem(t.errors.switchFailed);
        }
    }
    return (_jsxs("div", { className: "acct-het-panel", children: [!embedded && (_jsx("div", { className: "acct-het-head", children: _jsx("h2", { className: "acct-auth-section-title", children: t.title }) })), _jsx("p", { className: "acct-auth-hint", children: t.lede }), problem && (_jsx("p", { className: "acct-auth-error", role: "alert", children: problem })), !loading && members.length > 0 && (_jsx("ul", { className: "acct-het-list", children: members.map((member) => (_jsxs("li", { className: `acct-het-row${member.isCurrent ? " acct-het-row-current" : ""}`, children: [_jsxs("div", { className: "acct-het-meta", children: [_jsxs("div", { className: "acct-het-title-line", children: [_jsx("strong", { className: "acct-het-name", children: member.name }), _jsx("span", { className: "acct-het-badge", children: member.isHolder ? t.rootBadge : t.kinds[member.kind] }), member.isCurrent && (_jsx("span", { className: "acct-het-badge acct-het-badge-active", children: t.currentBadge }))] }), member.note && (_jsx("span", { className: "acct-het-note", children: member.note }))] }), _jsxs("div", { className: "acct-het-actions", children: [!member.isCurrent && (_jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy || switchingId !== null, onClick: () => void handleSwitch(member.id), children: switchingId === member.id ? t.switching : t.switchAction })), isHolder && !member.isHolder && (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy, onClick: () => void handleOfferHandover(member.id), children: t.handoverAction }), confirmRemoveId === member.id ? (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy, onClick: () => void handleRemove(member.id), children: t.confirmRemove }), _jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy, onClick: () => setConfirmRemoveId(null), children: t.cancelAction })] })) : (_jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy, onClick: () => setConfirmRemoveId(member.id), children: t.removeAction }))] }))] }), handover?.id === member.id && (_jsxs("div", { className: "acct-het-handover", role: "status", children: [_jsx("p", { className: "acct-auth-hint", children: t.handoverReady }), _jsx("code", { className: "acct-het-code", children: handover.url }), _jsxs("div", { className: "acct-het-actions", children: [_jsx("button", { type: "button", className: "acct-auth-button-quiet", onClick: () => void handleCopy(handover.url), children: copied ? t.copied : t.copyLink }), _jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy, onClick: () => void handleCancelHandover(member.id), children: t.cancelHandover })] })] }))] }, member.id))) })), canCreate && (_jsxs("form", { className: "acct-het-create", onSubmit: (e) => void handleCreate(e), children: [_jsx("h3", { className: "acct-het-subhead", children: t.createTitle }), _jsxs("div", { className: "acct-auth-field", children: [_jsx("label", { htmlFor: "acct-het-name", className: "acct-auth-label", children: t.nameLabel }), _jsx("input", { id: "acct-het-name", type: "text", className: "acct-auth-input", required: true, maxLength: 80, placeholder: t.namePlaceholder, value: name, onChange: (e) => setName(e.target.value) })] }), _jsxs("div", { className: "acct-het-form-row", children: [_jsxs("div", { className: "acct-auth-field", children: [_jsx("label", { htmlFor: "acct-het-kind", className: "acct-auth-label", children: t.kindLabel }), _jsx("select", { id: "acct-het-kind", className: "acct-auth-input", value: kind, onChange: (e) => setKind(e.target.value), children: HETERONYM_KINDS.map((k) => (_jsx("option", { value: k, children: t.kinds[k] }, k))) })] }), _jsxs("div", { className: "acct-auth-field", children: [_jsx("label", { htmlFor: "acct-het-note", className: "acct-auth-label", children: t.noteLabel }), _jsx("input", { id: "acct-het-note", type: "text", className: "acct-auth-input", maxLength: 80, placeholder: t.notePlaceholder, value: note, onChange: (e) => setNote(e.target.value) })] })] }), _jsx("button", { type: "submit", className: "acct-auth-button", disabled: busy || !name.trim(), children: busy ? t.creating : t.createAction })] })), members.length > 1 && (_jsx("div", { className: "acct-het-footer", children: _jsx("button", { type: "button", className: "acct-auth-button-quiet", disabled: busy, onClick: () => void handleSignOutAll(), children: t.signOutAll }) }))] }));
}
/**
 * Drop-in form for accepting a single-use heteronym handover link.
 */
export function HandoverAcceptForm({ token, basePath = "/api/auth", locale, informal, labels: customLabels, signInPath = "/sign-in", onAccepted, }) {
    const base = basePath.replace(/\/$/, "");
    const t = customLabels ??
        (locale
            ? heteronymLabelsFor(locale, { informal })
            : DEFAULT_HETERONYM_LABELS);
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [email, setEmail] = useState("");
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState(false);
    const [error, setError] = useState(null);
    useEffect(() => {
        let active = true;
        async function peek() {
            if (!token) {
                setLoading(false);
                return;
            }
            try {
                const res = await fetch(`${base}/heteronyms/handover/peek?token=${encodeURIComponent(token)}`, { method: "GET", headers: { accept: "application/json" } });
                if (!res.ok) {
                    if (active)
                        setPreview(null);
                    return;
                }
                const data = (await res.json());
                if (active && data.preview) {
                    setPreview(data.preview);
                    setName(data.preview.name);
                }
            }
            finally {
                if (active)
                    setLoading(false);
            }
        }
        void peek();
        return () => {
            active = false;
        };
    }, [base, token]);
    async function handleSubmit(e) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
            const res = await fetch(`${base}/heteronyms/handover/accept`, {
                method: "POST",
                credentials: "include",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    token,
                    email: email.trim(),
                    name: name.trim() || undefined,
                }),
            });
            const data = await readJson(res);
            if (!res.ok) {
                const code = errorCodeOf(data);
                setError(code === "email-taken"
                    ? t.errors.emailTaken
                    : t.errors.handoverInvalid);
                return;
            }
            setDone(true);
            if (onAccepted) {
                onAccepted({
                    userId: String(data.userId),
                    email: String(data.email),
                    name: String(data.name),
                });
            }
        }
        catch {
            setError(t.errors.handoverInvalid);
        }
        finally {
            setBusy(false);
        }
    }
    if (loading) {
        return _jsx("p", { className: "acct-auth-hint", children: t.accept.loading });
    }
    if (done) {
        return (_jsxs("div", { className: "acct-auth-stack", children: [_jsx("p", { className: "acct-auth-hint", role: "status", children: t.accept.done }), _jsx("a", { href: signInPath, className: "acct-auth-button", children: t.accept.signInLink })] }));
    }
    if (!preview) {
        return (_jsx("p", { className: "acct-auth-error", role: "alert", children: t.accept.invalid }));
    }
    return (_jsxs("form", { className: "acct-auth-stack", onSubmit: (e) => void handleSubmit(e), children: [_jsx("h2", { className: "acct-auth-section-title", children: t.accept.title }), _jsxs("p", { className: "acct-auth-hint", children: [_jsx("strong", { children: preview.name }), " (", t.kinds[preview.kind], ") \u2014", " ", t.accept.lede] }), error && (_jsx("p", { className: "acct-auth-error", role: "alert", children: error })), _jsxs("div", { className: "acct-auth-field", children: [_jsx("label", { htmlFor: "acct-handover-email", className: "acct-auth-label", children: t.accept.emailLabel }), _jsx("input", { id: "acct-handover-email", type: "email", required: true, autoComplete: "email", className: "acct-auth-input", value: email, onChange: (e) => setEmail(e.target.value) })] }), _jsxs("div", { className: "acct-auth-field", children: [_jsx("label", { htmlFor: "acct-handover-name", className: "acct-auth-label", children: t.accept.nameLabel }), _jsx("input", { id: "acct-handover-name", type: "text", maxLength: 80, className: "acct-auth-input", value: name, onChange: (e) => setName(e.target.value) })] }), _jsx("button", { type: "submit", className: "acct-auth-button", disabled: busy || !email.trim(), children: busy ? t.accept.submitting : t.accept.submit })] }));
}
//# sourceMappingURL=react.js.map