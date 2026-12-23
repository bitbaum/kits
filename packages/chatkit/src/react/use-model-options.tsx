"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { ProviderConnectionsProps } from "./ProviderConnections.js";
import {
  ModelChip,
  ModelSheet,
  type ModelCheck,
  type ModelChoice,
  type ModelFacts,
  type ModelPlan,
  type ModelSheetLabels,
  type ModelVendor,
} from "./ModelSheet.js";

/**
 * The whole of "which model answers" for a product's chat, in one call.
 *
 * WHY IT IS HERE. `ModelChip` and `ModelSheet` are the screen. Around them
 * Heidi wrote the rest for itself: where the reader's key is kept, the call
 * that checks it, the call that lists the free models, and what each request
 * carries. Solon then needed the same four (owner, 2026-11-30: "We need to
 * package this stuff. Those all should be options"). They are here once:
 *
 *   const model = useModelOptions({ storageKey: "solon.model", vendors });
 *   <ChatApp headerEnd={model.chip} … />
 *   {model.sheet}
 *   body: JSON.stringify({ messages, ...model.fields() })   // in the transport
 *
 * and the server reads `own` and `prefer` with `@bitbaum/ai-kit/choice`'s
 * `chooseChain`.
 *
 * THE READER'S KEY stays in this browser (localStorage) and travels only with
 * the reader's own questions, to the product's own server. Nothing here sends
 * it anywhere else. A browser that keeps nothing still works for the page it
 * is on.
 */

/** What is kept in the browser: the reader's own key and model, and the free model they picked. */
export type StoredModelChoice = { own: ModelChoice | null; pick: string };

const NOTHING: StoredModelChoice = { own: null, pick: "" };

type Store = {
  read: () => StoredModelChoice;
  write: (next: StoredModelChoice) => void;
  subscribe: (listener: () => void) => () => void;
};

const stores = new Map<string, Store>();

function parse(raw: string | null): StoredModelChoice {
  if (!raw) return NOTHING;
  try {
    const v = JSON.parse(raw) as { own?: Partial<ModelChoice> | null; pick?: unknown };
    const o = v?.own;
    const own =
      o &&
      typeof o.vendor === "string" &&
      typeof o.key === "string" &&
      typeof o.model === "string" &&
      o.key &&
      o.model
        ? { vendor: o.vendor, key: o.key, model: o.model }
        : null;
    const pick = typeof v?.pick === "string" ? v.pick.slice(0, 200) : "";
    return own || pick ? { own, pick } : NOTHING;
  } catch {
    return NOTHING;
  }
}

/**
 * The store behind one `storageKey`: one per key and page, so the chip in a
 * header, the sheet and a transport all read the same thing. Never throws:
 * storage that is missing, blocked or full degrades to memory for this page.
 */
export function modelChoiceStore(storageKey: string): Store {
  const existing = stores.get(storageKey);
  if (existing) return existing;
  const listeners = new Set<() => void>();
  let raw: string | null | undefined;
  let value: StoredModelChoice = NOTHING;
  const storage = () => {
    try {
      return (globalThis as { localStorage?: Storage }).localStorage ?? null;
    } catch {
      return null;
    }
  };
  const load = () => {
    let now: string | null;
    try {
      now = storage()?.getItem(storageKey) ?? null;
    } catch {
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
  const store: Store = {
    read: () => (raw === undefined ? load() : value),
    write(next) {
      const empty = !next.own && !next.pick;
      const text = empty ? null : JSON.stringify(next);
      raw = text;
      value = empty ? NOTHING : next;
      try {
        if (text === null) storage()?.removeItem(storageKey);
        else storage()?.setItem(storageKey, text);
      } catch {
        // Kept for this page only.
      }
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      // Another tab connected or removed a key.
      const onStorage = (e: StorageEvent) => {
        if (e.key !== null && e.key !== storageKey) return;
        raw = undefined;
        load();
        listener();
      };
      const w = (globalThis as { window?: Window }).window;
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
export function modelChoiceFields(storageKey: string): { own?: ModelChoice; prefer?: string } {
  const { own, pick } = modelChoiceStore(storageKey).read();
  if (own) return { own };
  return pick ? { prefer: pick } : {};
}

async function postCheck(url: string, vendor: string, key: string): Promise<ModelCheck> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ vendor, key }),
    });
    return (await res.json()) as ModelCheck;
  } catch {
    return { ok: false, reachable: false };
  }
}

/** One line under an answer a free model wrote: there is a stronger way, and the button to it. */
export function ModelNudge({
  text,
  action,
  onOpen,
}: {
  text: string;
  action: string;
  onOpen: () => void;
}) {
  return (
    <p className="ck-model-nudge" data-model-nudge>
      <span>{text}</span>
      <button type="button" onClick={onOpen}>
        {action}
      </button>
    </p>
  );
}

export type ModelOptions = {
  /** The header button: `<ChatApp headerEnd={model.chip} />`. */
  chip: ReactNode;
  /** The sheet; render it once, anywhere. */
  sheet: ReactNode;
  open: () => void;
  /** The reader's own key and model, if connected. Null until the page has read its storage. */
  own: ModelChoice | null;
  /** The free model the reader picked; "" is automatic. */
  pick: string;
  /** Spread into a request's body: `{ own }`, `{ prefer }` or nothing. */
  fields: () => { own?: ModelChoice; prefer?: string };
  /**
   * The line under an answer, or null for a reader who already has a stronger
   * model (their own key, or the plan): `renderFooter: () => model.nudge(text, action)`.
   */
  nudge: (text: string, action: string) => ReactNode;
};

export function useModelOptions({
  storageKey,
  vendors,
  checkUrl = "/api/model/check",
  freeUrl = "/api/model/free",
  check,
  plan,
  providerAccess,
  compareHref,
  served,
  format,
  describe,
  chipLabel = "Model",
  labels,
}: {
  /** Where the choice is kept in this browser, e.g. "solon.model.v1". */
  storageKey: string;
  /** The vendors a key may be for: the product's allowlist (`BYOK_VENDORS` from `@bitbaum/ai-kit/byok`). */
  vendors: readonly ModelVendor[];
  /** The product's route around `checkOwnKey` (`@bitbaum/ai-kit/choice`). Sent `{ vendor, key }`. */
  checkUrl?: string;
  /** The product's route that answers `{ models: string[] }`: what answers without a key. Null: no list. */
  freeUrl?: string | null;
  /** Instead of `checkUrl`: the product's own check. */
  check?: (vendor: string, key: string) => Promise<ModelCheck>;
  /** The product's paid way to a stronger model, if it sells one. */
  plan?: ModelPlan;
  providerAccess?: ProviderConnectionsProps;
  compareHref?: string;
  /** The model that wrote the last answer, so "automatic" still names who answered. */
  served?: string | null;
  format?: (id: string) => string;
  /** What the product knows about a model, shown beside it in the list. */
  describe?: (vendor: string, model: string) => ModelFacts | undefined;
  chipLabel?: string;
  labels?: Partial<ModelSheetLabels>;
}): ModelOptions {
  const store = useMemo(() => modelChoiceStore(storageKey), [storageKey]);
  // The server and the first client render agree on "nothing"; storage is read after.
  const stored = useSyncExternalStore(store.subscribe, store.read, () => NOTHING);
  const allowed = useMemo(() => new Set(vendors.map((v) => v.id)), [vendors]);
  // A vendor since removed from the product's list must not come back out of an
  // old browser's storage: the list is the product's allowlist.
  const own = stored.own && allowed.has(stored.own.vendor) ? stored.own : null;
  const pick = stored.pick;
  const [isOpen, setOpen] = useState(false);
  const [free, setFree] = useState<string[]>([]);

  // What answers without a key, asked when the sheet first opens.
  useEffect(() => {
    if (!isOpen || !freeUrl || free.length) return;
    let gone = false;
    fetch(freeUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { models?: unknown } | null) => {
        if (gone || !Array.isArray(body?.models)) return;
        setFree(body.models.filter((m): m is string => typeof m === "string").slice(0, 12));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [isOpen, freeUrl, free.length]);

  const open = useCallback(() => setOpen(true), []);
  const fields = useCallback(() => {
    const now = store.read();
    if (now.own && allowed.has(now.own.vendor)) return { own: now.own };
    return now.pick ? { prefer: now.pick } : {};
  }, [store, allowed]);
  const runCheck = useMemo(
    () => check ?? ((vendor: string, key: string) => postCheck(checkUrl, vendor, key)),
    [check, checkUrl],
  );
  const strong = Boolean(own) || Boolean(plan?.active);

  return {
    chip: (
      <ModelChip
        model={own?.model}
        label={chipLabel}
        picked={pick}
        served={served}
        format={format}
        answeredBy={labels?.answeredBy}
        onOpen={open}
      />
    ),
    sheet: isOpen ? (
      <ModelSheet
        open
        onClose={() => setOpen(false)}
        vendors={vendors}
        current={own}
        check={runCheck}
        onSave={(choice) => store.write({ own: choice, pick: store.read().pick })}
        onClear={() => store.write({ own: null, pick: store.read().pick })}
        freeModels={free}
        freePick={pick}
        onFreePick={(model) => store.write({ own: store.read().own, pick: model })}
        compareHref={compareHref}
        plan={plan}
        providerAccess={providerAccess}
        format={format}
        describe={describe}
        labels={labels}
      />
    ) : null,
    open,
    own,
    pick,
    fields,
    nudge: (text, action) =>
      strong ? null : <ModelNudge text={text} action={action} onOpen={open} />,
  };
}
