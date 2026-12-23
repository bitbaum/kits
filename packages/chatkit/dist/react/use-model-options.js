"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, } from "react";
import { ModelChip, ModelSheet, } from "./ModelSheet.js";
const NOTHING = { own: null, pick: "" };
const stores = new Map();
function parse(raw) {
    if (!raw)
        return NOTHING;
    try {
        const v = JSON.parse(raw);
        const o = v?.own;
        const own = o &&
            typeof o.vendor === "string" &&
            typeof o.key === "string" &&
            typeof o.model === "string" &&
            o.key &&
            o.model
            ? { vendor: o.vendor, key: o.key, model: o.model }
            : null;
        const pick = typeof v?.pick === "string" ? v.pick.slice(0, 200) : "";
        return own || pick ? { own, pick } : NOTHING;
    }
    catch {
        return NOTHING;
    }
}
/**
 * The store behind one `storageKey`: one per key and page, so the chip in a
 * header, the sheet and a transport all read the same thing. Never throws:
 * storage that is missing, blocked or full degrades to memory for this page.
 */
export function modelChoiceStore(storageKey) {
    const existing = stores.get(storageKey);
    if (existing)
        return existing;
    const listeners = new Set();
    let raw;
    let value = NOTHING;
    const storage = () => {
        try {
            return globalThis.localStorage ?? null;
        }
        catch {
            return null;
        }
    };
    const load = () => {
        let now;
        try {
            now = storage()?.getItem(storageKey) ?? null;
        }
        catch {
            // Blocked storage: what this page was told stands.
            return value;
        }
        // The same text is the same object, so a snapshot is stable between renders.
        if (now !== raw) {
            raw = now;
            value = parse(now);
        }
        return value;
    };
    const store = {
        read: () => (raw === undefined ? load() : value),
        write(next) {
            const empty = !next.own && !next.pick;
            const text = empty ? null : JSON.stringify(next);
            raw = text;
            value = empty ? NOTHING : next;
            try {
                if (text === null)
                    storage()?.removeItem(storageKey);
                else
                    storage()?.setItem(storageKey, text);
            }
            catch {
                // Kept for this page only.
            }
            listeners.forEach((l) => l());
        },
        subscribe(listener) {
            listeners.add(listener);
            // Another tab connected or removed a key.
            const onStorage = (e) => {
                if (e.key !== null && e.key !== storageKey)
                    return;
                raw = undefined;
                load();
                listener();
            };
            const w = globalThis.window;
            w?.addEventListener("storage", onStorage);
            return () => {
                listeners.delete(listener);
                w?.removeEventListener("storage", onStorage);
            };
        },
    };
    stores.set(storageKey, store);
    return store;
}
/**
 * What a request carries so the server can choose: the reader's own key
 * (`own`), or the free model they picked (`prefer`). Empty when neither.
 * For a transport built outside React; inside, use the hook's `fields`.
 */
export function modelChoiceFields(storageKey) {
    const { own, pick } = modelChoiceStore(storageKey).read();
    if (own)
        return { own };
    return pick ? { prefer: pick } : {};
}
async function postCheck(url, vendor, key) {
    try {
        const res = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ vendor, key }),
        });
        return (await res.json());
    }
    catch {
        return { ok: false, reachable: false };
    }
}
/** One line under an answer a free model wrote: there is a stronger way, and the button to it. */
export function ModelNudge({ text, action, onOpen, }) {
    return (_jsxs("p", { className: "ck-model-nudge", "data-model-nudge": true, children: [_jsx("span", { children: text }), _jsx("button", { type: "button", onClick: onOpen, children: action })] }));
}
export function useModelOptions({ storageKey, vendors, checkUrl = "/api/model/check", freeUrl = "/api/model/free", check, plan, providerAccess, compareHref, served, format, describe, chipLabel = "Model", labels, }) {
    const store = useMemo(() => modelChoiceStore(storageKey), [storageKey]);
    // The server and the first client render agree on "nothing"; storage is read after.
    const stored = useSyncExternalStore(store.subscribe, store.read, () => NOTHING);
    const allowed = useMemo(() => new Set(vendors.map((v) => v.id)), [vendors]);
    // A vendor since removed from the product's list must not come back out of an
    // old browser's storage: the list is the product's allowlist.
    const own = stored.own && allowed.has(stored.own.vendor) ? stored.own : null;
    const pick = stored.pick;
    const [isOpen, setOpen] = useState(false);
    const [free, setFree] = useState([]);
    // What answers without a key, asked when the sheet first opens.
    useEffect(() => {
        if (!isOpen || !freeUrl || free.length)
            return;
        let gone = false;
        fetch(freeUrl)
            .then((r) => (r.ok ? r.json() : null))
            .then((body) => {
            if (gone || !Array.isArray(body?.models))
                return;
            setFree(body.models.filter((m) => typeof m === "string").slice(0, 12));
        })
            .catch(() => undefined);
        return () => {
            gone = true;
        };
    }, [isOpen, freeUrl, free.length]);
    const open = useCallback(() => setOpen(true), []);
    const fields = useCallback(() => {
        const now = store.read();
        if (now.own && allowed.has(now.own.vendor))
            return { own: now.own };
        return now.pick ? { prefer: now.pick } : {};
    }, [store, allowed]);
    const runCheck = useMemo(() => check ?? ((vendor, key) => postCheck(checkUrl, vendor, key)), [check, checkUrl]);
    const strong = Boolean(own) || Boolean(plan?.active);
    return {
        chip: (_jsx(ModelChip, { model: own?.model, label: chipLabel, picked: pick, served: served, format: format, answeredBy: labels?.answeredBy, onOpen: open })),
        sheet: isOpen ? (_jsx(ModelSheet, { open: true, onClose: () => setOpen(false), vendors: vendors, current: own, check: runCheck, onSave: (choice) => store.write({ own: choice, pick: store.read().pick }), onClear: () => store.write({ own: null, pick: store.read().pick }), freeModels: free, freePick: pick, onFreePick: (model) => store.write({ own: store.read().own, pick: model }), compareHref: compareHref, plan: plan, providerAccess: providerAccess, format: format, describe: describe, labels: labels })) : null,
        open,
        own,
        pick,
        fields,
        nudge: (text, action) => strong ? null : _jsx(ModelNudge, { text: text, action: action, onOpen: open }),
    };
}
//# sourceMappingURL=use-model-options.js.map