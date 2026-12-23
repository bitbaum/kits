"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet.js";
import { ProviderConnections } from "./ProviderConnections.js";
export const DEFAULT_MODEL_SHEET_LABELS = {
    title: "Connect your own model",
    lead: "Add your own API key and choose the model that answers. The calls are billed by your provider.",
    close: "Close",
    freeNow: "Without a key, these free models answer, in this order:",
    vendor: "Provider",
    getKey: "Get a key",
    getKeyFrom: "Get a key from {vendor}",
    keyKept: "Your key is saved. Paste another one to replace it.",
    search: "Search the models",
    noMatch: "No model with that name.",
    key: "API key",
    keyPlaceholder: "sk-…",
    pasteHint: "Paste a key. It is checked at once, and the models it can use are listed.",
    checking: "Checking …",
    model: "Model",
    strongest: "strongest",
    use: "Use this model",
    connected: "Connected",
    connectedWith: "Connected with",
    failed: "That did not work",
    unreachable: "The provider could not be reached just now. Your key may well be fine; try again in a moment.",
    vendorSaid: "The provider says:",
    remove: "Remove key",
    pickTitle: "Model",
    pickHint: "Without a key, a free model answers. Tap one to ask it first.",
    auto: "Automatic",
    autoHint: "The best free model that is up, in this order.",
    compare: "Compare the free models",
    answeredBy: "Answered by",
    planTitle: "A stronger model, without a key",
    planBody: "With a plan, a stronger model answers you here. Nothing to set up.",
    planAction: "See the plans",
    planActive: "Your plan is active: a stronger model answers you.",
};
const IDLE = { state: "idle", models: [], suggested: null, message: "", reachable: true };
/** Long enough to finish pasting, short enough to feel immediate. */
const CHECK_AFTER_MS = 600;
/** From here on a list is quicker to search than to read. */
const SEARCH_FROM = 8;
/**
 * The button in a chat's header. Everybody gets it, not only somebody who has
 * connected a key: without one it was nowhere, and the only way to the sheet
 * was a settings page. It names the reader's own model, or says `label`
 * ("Model") while the product's answers.
 */
export function ModelChip({ model, label, onOpen, picked, served, format = (id) => id, answeredBy = DEFAULT_MODEL_SHEET_LABELS.answeredBy, className = "", }) {
    const state = model ? "own" : picked ? "picked" : "free";
    const name = model || (picked ? format(picked) : served ? format(served) : label);
    const title = model ? model : picked ? picked : served ? `${answeredBy} ${served}` : label;
    return (_jsxs("button", { type: "button", className: `ck-glass ck-model-chip${model ? " ck-model-own" : ""}${className ? ` ${className}` : ""}`, "data-model-chip": state, onClick: onOpen, title: title, "aria-label": name === label ? label : `${label}: ${name}`, children: [model && _jsx("span", { "aria-hidden": "true", className: "ck-model-dot" }), _jsx("span", { className: "ck-model-name", children: name })] }));
}
/**
 * The choice itself, without a frame: `ModelSheet` puts it in a sheet, a
 * product's own page about models puts it on the page.
 */
export function ModelPicker({ open = true, vendors, current, check, onSave, onClear, freeModels, freePick, onFreePick, compareHref, plan, providerAccess, format = (id) => id, describe, keyKept = false, idPrefix = "ck-model", labels: overrides, }) {
    const t = { ...DEFAULT_MODEL_SHEET_LABELS, ...overrides };
    const [vendorId, setVendorId] = useState(current?.vendor ?? vendors[0]?.id ?? "");
    const [key, setKey] = useState(current?.key ?? "");
    const [model, setModel] = useState(current?.model ?? "");
    const [result, setResult] = useState(IDLE);
    const [saved, setSaved] = useState(false);
    const timer = useRef(undefined);
    const seq = useRef(0);
    const [find, setFind] = useState("");
    const vendor = vendors.find((v) => v.id === vendorId);
    /** The product holds the key for the company on screen; the field may stay empty. */
    const kept = keyKept && Boolean(current) && current?.vendor === vendorId;
    const mayUse = (company, k) => k.trim().length >= 8 || (!k.trim() && keyKept && current?.vendor === company);
    /** Check a key, debounced from the event that changed it; the newest check wins. */
    function schedule(nextVendor, nextKey, delay = CHECK_AFTER_MS) {
        clearTimeout(timer.current);
        setSaved(false);
        seq.current++; // an answer about another company or key is no longer wanted
        if (!mayUse(nextVendor, nextKey)) {
            setResult(IDLE);
            return;
        }
        timer.current = setTimeout(() => {
            const n = ++seq.current;
            setResult({ ...IDLE, state: "checking" });
            check(nextVendor, nextKey.trim())
                .then((data) => {
                if (n !== seq.current)
                    return;
                const models = [...(data.models ?? [])];
                setResult({
                    state: data.ok ? "ok" : "error",
                    models,
                    suggested: data.suggested ?? null,
                    message: data.message ?? "",
                    reachable: data.reachable !== false,
                });
                // Keep the saved choice when this key still reaches it; else the strongest.
                if (data.ok)
                    setModel((m) => (models.includes(m) ? m : (data.suggested ?? models[0] ?? m)));
            })
                .catch(() => n === seq.current && setResult({ ...IDLE, state: "error", reachable: false }));
        }, delay);
    }
    // A key already saved is checked once when the sheet opens, so its models are there.
    useEffect(() => {
        if (open && current)
            schedule(current.vendor, current.key, 0);
        if (!open)
            clearTimeout(timer.current);
        // On opening only: `current` is the saved choice at that moment.
    }, [open]);
    useEffect(() => () => clearTimeout(timer.current), []);
    /** Another company: its own steps, and nothing left over from the last one. */
    function chooseVendor(id) {
        setVendorId(id);
        setModel(current?.vendor === id ? current.model : "");
        setFind("");
        // A key one company accepted is that company's: it is never sent to another.
        // One that was refused may only have been tried at the wrong door.
        const theirs = result.state === "ok" || (Boolean(current?.key) && key === current?.key);
        const next = current?.vendor === id ? current.key : theirs ? "" : key;
        setKey(next);
        schedule(id, next);
    }
    const wanted = find.trim().toLowerCase();
    const shown = result.models.filter((m) => !wanted || `${m} ${describe?.(vendorId, m)?.name ?? ""}`.toLowerCase().includes(wanted));
    const getKey = overrides?.getKeyFrom || !overrides?.getKey
        ? t.getKeyFrom.replace("{vendor}", vendor?.label ?? "")
        : t.getKey;
    const listed = result.state === "ok" && result.models.length > 0;
    function use() {
        if (!vendor || !mayUse(vendor.id, key) || !model.trim())
            return;
        onSave({ vendor: vendor.id, key: key.trim(), model: model.trim() });
        setSaved(true);
    }
    return (_jsxs("div", { className: "ck-model-sheet", "data-model-sheet": true, children: [_jsx("p", { className: "ck-model-lead", children: t.lead }), current && (_jsxs("p", { className: "ck-model-current", children: [_jsx("span", { className: "ck-model-tag", children: t.connected }), _jsxs("span", { className: "ck-model-id", children: [t.connectedWith, " ", current.model] })] })), !current && freeModels && freeModels.length > 0 && onFreePick && (_jsxs("fieldset", { className: "ck-model-free ck-model-pick", "data-model-free": true, children: [_jsx("legend", { className: "ck-model-label", children: t.pickTitle }), _jsx("p", { children: t.pickHint }), _jsx("div", { role: "radiogroup", "aria-label": t.pickTitle, children: ["", ...freeModels].map((name) => {
                            const on = (freePick ?? "") === name || (name === "" && !freeModels.includes(freePick ?? ""));
                            return (_jsxs("button", { type: "button", role: "radio", "aria-checked": on, "data-model-pick": name || "auto", className: "ck-model-option", onClick: () => onFreePick(name), children: [_jsx("span", { "aria-hidden": "true", className: "ck-model-radio" }), _jsxs("span", { className: "ck-model-option-text", children: [_jsx("span", { className: "ck-model-id", children: name ? format(name) : t.auto }), !name && _jsx("span", { className: "ck-model-hint", children: t.autoHint })] })] }, name || "auto"));
                        }) }), t.freeNote && _jsx("p", { className: "ck-model-hint", children: t.freeNote }), compareHref && (_jsx("a", { className: "ck-model-link", href: compareHref, children: t.compare }))] })), !current && freeModels && freeModels.length > 0 && !onFreePick && (_jsxs("div", { className: "ck-model-free", "data-model-free": true, children: [_jsx("p", { children: t.freeNow }), _jsx("ol", { children: freeModels.map((name) => (_jsx("li", { className: "ck-model-id", children: name }, name))) }), t.freeNote && _jsx("p", { className: "ck-model-hint", children: t.freeNote })] })), plan && !current && (_jsxs("div", { className: "ck-model-plan", "data-model-plan": plan.active ? "active" : "offer", children: [_jsx("h3", { className: "ck-model-label", children: t.planTitle }), _jsx("p", { children: plan.active ? t.planActive : t.planBody }), !plan.active && plan.href && (_jsx("a", { className: "ck-model-use ck-model-plan-go", href: plan.href, children: t.planAction })), !plan.active && !plan.href && plan.onOpen && (_jsx("button", { type: "button", className: "ck-model-use ck-model-plan-go", onClick: plan.onOpen, children: t.planAction }))] })), providerAccess && _jsx(ProviderConnections, { ...providerAccess }), t.ownTitle && _jsx("h3", { className: "ck-model-label ck-model-own-title", children: t.ownTitle }), _jsxs("div", { className: "ck-model-fields", children: [_jsxs("fieldset", { className: "ck-model-group", children: [_jsx("legend", { className: "ck-model-label", children: t.vendor }), _jsx("div", { className: "ck-model-vendors", children: vendors.map((v) => (_jsxs("label", { className: "ck-model-vendor", children: [_jsx("input", { type: "radio", name: `${idPrefix}-vendor`, value: v.id, checked: v.id === vendorId, onChange: () => chooseVendor(v.id) }), _jsx("span", { children: v.label })] }, v.id))) })] }), vendor?.keyUrl && (_jsxs("a", { className: "ck-model-link ck-model-get-key", href: vendor.keyUrl, target: "_blank", rel: "noreferrer noopener", children: [getKey, " \u2197"] })), _jsxs("div", { children: [_jsx("label", { htmlFor: `${idPrefix}-key`, className: "ck-model-label", children: t.key }), _jsx("input", { id: `${idPrefix}-key`, className: "ck-model-input ck-model-mono", type: "password", autoComplete: "off", spellCheck: false, value: key, placeholder: vendor?.keyHint || t.keyPlaceholder, onChange: (e) => {
                                    setKey(e.target.value);
                                    schedule(vendorId, e.target.value);
                                } }), _jsx("p", { className: "ck-model-hint", role: "status", children: result.state === "checking"
                                    ? t.checking
                                    : result.state === "idle"
                                        ? kept
                                            ? t.keyKept
                                            : t.pasteHint
                                        : null })] }), listed && (_jsxs("fieldset", { className: "ck-model-group", "data-model-list": true, children: [_jsx("legend", { className: "ck-model-label", children: t.model }), result.models.length > SEARCH_FROM && (_jsx("input", { type: "search", className: "ck-model-input", value: find, spellCheck: false, autoComplete: "off", "aria-label": t.search, placeholder: t.search, onChange: (e) => setFind(e.target.value) })), _jsxs("div", { className: "ck-model-list", children: [shown.map((m) => (_jsx(ModelRow, { id: m, name: `${idPrefix}-model`, checked: m === model, strongest: m === result.suggested ? t.strongest : null, about: describe?.(vendorId, m), onChoose: () => {
                                            setModel(m);
                                            setSaved(false);
                                        } }, m))), shown.length === 0 && _jsx("p", { className: "ck-model-hint", children: t.noMatch })] })] })), result.state === "ok" && !listed && (_jsxs("div", { children: [_jsx("label", { htmlFor: `${idPrefix}-model`, className: "ck-model-label", children: t.model }), _jsx("input", { id: `${idPrefix}-model`, className: "ck-model-input ck-model-mono", value: model, spellCheck: false, placeholder: vendor?.modelExample, onChange: (e) => {
                                    setModel(e.target.value);
                                    setSaved(false);
                                } })] }))] }), _jsxs("div", { className: "ck-model-actions", children: [result.state === "ok" && (_jsx("button", { type: "button", className: "ck-model-use", onClick: use, disabled: !model.trim(), children: t.use })), current && (_jsx("button", { type: "button", className: "ck-model-remove", onClick: () => {
                            onClear();
                            setKey("");
                            setModel("");
                            setResult(IDLE);
                            setSaved(false);
                        }, children: t.remove }))] }), saved && (_jsxs("p", { role: "status", className: "ck-model-saved ck-model-id", children: [t.connected, " \u00B7 ", model] })), result.state === "error" && (_jsxs("div", { role: "alert", className: "ck-model-error", children: [_jsx("p", { children: result.reachable ? t.failed : t.unreachable }), result.reachable && result.message && (_jsxs("p", { className: "ck-model-vendor-said", children: [t.vendorSaid, " ", _jsx("q", { children: result.message })] }))] })), (t.safetyBody || t.whyBody) && (_jsxs("div", { className: "ck-model-notes", children: [t.safetyBody && (_jsxs(_Fragment, { children: [t.safetyTitle && _jsx("h3", { children: t.safetyTitle }), _jsx("p", { children: t.safetyBody })] })), t.whyBody && (_jsxs(_Fragment, { children: [t.whyTitle && _jsx("h3", { children: t.whyTitle }), _jsx("p", { children: t.whyBody })] }))] }))] }));
}
/** One model in the list: its name, what the product knows about it, and the choice. */
function ModelRow({ id, name, checked, strongest, about, onChoose, }) {
    return (_jsxs("label", { className: "ck-model-row", children: [_jsx("input", { type: "radio", name: name, value: id, checked: checked, onChange: onChoose }), _jsxs("span", { className: "ck-model-row-text", children: [_jsxs("span", { className: "ck-model-row-name", children: [about?.name ? _jsx("b", { children: about.name }) : _jsx("span", { className: "ck-model-id", children: id }), strongest && _jsx("i", { className: "ck-model-best", children: strongest })] }), about?.name && _jsx("span", { className: "ck-model-id", children: id }), about?.note && _jsx("span", { children: about.note }), about?.facts && about.facts.length > 0 && (_jsx("span", { className: "ck-model-facts", children: about.facts.map((fact) => (_jsx("span", { children: fact }, fact))) }))] })] }));
}
/** The choice in a sheet, opened from a chat's header. */
export function ModelSheet({ open, onClose, ...props }) {
    const t = { ...DEFAULT_MODEL_SHEET_LABELS, ...props.labels };
    return (_jsx(Sheet, { open: open, onClose: onClose, title: t.title, closeLabel: t.close, children: _jsx(ModelPicker, { ...props, open: open }) }));
}
//# sourceMappingURL=ModelSheet.js.map