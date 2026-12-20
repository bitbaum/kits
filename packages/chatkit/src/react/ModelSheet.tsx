"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet.js";
import { ProviderConnections, type ProviderConnectionsProps } from "./ProviderConnections.js";

/**
 * Which model answers, and the reader's own key: the button in a chat's
 * header and the sheet it opens.
 *
 * WHY IT IS HERE. Every product that offers "bring your own key" needs the
 * same three things on screen: which model answers now, where to get a key,
 * and a check that says at once whether the key works and which models it
 * reaches. Heidi built them for itself; a second product would have built
 * them again. The screen is the package's; what the key is checked against,
 * where it is kept and which vendors are allowed stay the product's (and
 * `@bitbaum/ai-kit`'s, whose `BYOK_VENDORS` and `probeByokKey` are what a
 * product normally passes in).
 *
 * WHAT IT DOES NOT DO. It never sends a key anywhere itself: `check` is the
 * product's, and so is storing what `onSave` is handed. It does not choose a
 * vendor list: an open base URL would be a server-side request forgery hole,
 * so the list is the product's allowlist.
 */

/** A vendor a key may be for. `@bitbaum/ai-kit`'s `BYOK_VENDORS` has this shape. */
export type ModelVendor = {
  id: string;
  label: string;
  /** Where the reader creates a key. */
  keyUrl?: string;
  /** A placeholder for the key field, e.g. `sk-or-…`. Not validation. */
  keyHint?: string;
  /** A placeholder for the model field when the vendor lists none. */
  modelExample?: string;
};

/** The reader's own model, as the product stores it. */
export type ModelChoice = { vendor: string; key: string; model: string };

/** What the product's check of a key found. */
export type ModelCheck = {
  ok: boolean;
  /** Models this key can use, best first. */
  models?: readonly string[];
  /** The one to preselect. */
  suggested?: string | null;
  /** The vendor's own words when it refused, e.g. "insufficient credits". */
  message?: string;
  /** False when the vendor could not be reached at all: not the key's fault. */
  reachable?: boolean;
};

export type ModelSheetLabels = {
  title: string;
  lead: string;
  close: string;
  /** Shown above the free models, e.g. "Without a key, these answer, in this order:". */
  freeNow: string;
  vendor: string;
  getKey: string;
  key: string;
  keyPlaceholder: string;
  pasteHint: string;
  checking: string;
  model: string;
  strongest: string;
  use: string;
  connected: string;
  connectedWith: string;
  failed: string;
  unreachable: string;
  vendorSaid: string;
  remove: string;
  /** With `onFreePick`: the free models as a choice. */
  pickTitle: string;
  pickHint: string;
  /** The choice that lets the product pick, in order. */
  auto: string;
  autoHint: string;
  /** The link to `compareHref`, where the free models are compared. */
  compare: string;
  /** The chip's title when `served` names the model that last answered. */
  answeredBy: string;
  /** Optional: where the key goes, said plainly above nothing else. */
  safetyTitle?: string;
  safetyBody?: string;
  whyTitle?: string;
  whyBody?: string;
  /**
   * Optional, under the free models: what a reader gives up with them, e.g.
   * "Free models answer simple questions well; a stronger one is more
   * accurate on a hard one." Said where the choice is made, not after a wrong answer.
   */
  freeNote?: string;
  /** Optional heading above the key fields, once the sheet holds more than one way. */
  ownTitle?: string;
  /** With `plan`: the product's own paid way to a stronger model. */
  planTitle: string;
  planBody: string;
  planAction: string;
  /** Said instead of the offer to a reader who holds the plan. */
  planActive: string;
};

/**
 * The product's own paid way to a stronger model: the third choice beside the
 * free models and the reader's own key. What it costs and what it buys are the
 * product's (its plan page, `@bitbaum/paykit`); the sheet only says it exists
 * and leads there. A product that sells nothing passes no `plan` and the sheet
 * does not mention one.
 */
export type ModelPlan = {
  /** This reader holds it: the sheet says so and offers nothing. */
  active?: boolean;
  /** Where the plan is bought or managed. */
  href?: string;
  /** Instead of `href`: the product opens its own checkout. */
  onOpen?: () => void;
};

export const DEFAULT_MODEL_SHEET_LABELS: ModelSheetLabels = {
  title: "Connect your own model",
  lead: "Add your own API key and choose the model that answers. The calls are billed by your provider.",
  close: "Close",
  freeNow: "Without a key, these free models answer, in this order:",
  vendor: "Provider",
  getKey: "Get a key",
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
  unreachable:
    "The provider could not be reached just now. Your key may well be fine; try again in a moment.",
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

type Result = {
  state: "idle" | "checking" | "ok" | "error";
  models: string[];
  suggested: string | null;
  message: string;
  reachable: boolean;
};
const IDLE: Result = { state: "idle", models: [], suggested: null, message: "", reachable: true };
/** Long enough to finish pasting, short enough to feel immediate. */
const CHECK_AFTER_MS = 600;

/**
 * The button in a chat's header. Everybody gets it, not only somebody who has
 * connected a key: without one it was nowhere, and the only way to the sheet
 * was a settings page. It names the reader's own model, or says `label`
 * ("Model") while the product's answers.
 */
export function ModelChip({
  model,
  label,
  onOpen,
  picked,
  served,
  format = (id: string) => id,
  answeredBy = DEFAULT_MODEL_SHEET_LABELS.answeredBy,
  className = "",
}: {
  /** The reader's own model (a connected key), if any. */
  model: string | null | undefined;
  label: string;
  onOpen: () => void;
  /** The free model the reader picked in the sheet (`onFreePick`); "" or absent = automatic. */
  picked?: string | null;
  /** The model that wrote the last answer, so "automatic" still names who answered. */
  served?: string | null;
  /** How an id is shown, e.g. without its vendor prefix. Titles keep the full id. */
  format?: (id: string) => string;
  answeredBy?: string;
  className?: string;
}) {
  const state = model ? "own" : picked ? "picked" : "free";
  const name = model || (picked ? format(picked) : served ? format(served) : label);
  const title = model ? model : picked ? picked : served ? `${answeredBy} ${served}` : label;
  return (
    <button
      type="button"
      className={`ck-glass ck-model-chip${model ? " ck-model-own" : ""}${className ? ` ${className}` : ""}`}
      data-model-chip={state}
      onClick={onOpen}
      title={title}
      aria-label={name === label ? label : `${label}: ${name}`}
    >
      {model && <span aria-hidden="true" className="ck-model-dot" />}
      <span className="ck-model-name">{name}</span>
    </button>
  );
}

export function ModelSheet({
  open,
  onClose,
  vendors,
  current,
  check,
  onSave,
  onClear,
  freeModels,
  freePick,
  onFreePick,
  compareHref,
  plan,
  providerAccess,
  format = (id: string) => id,
  labels: overrides,
}: {
  open: boolean;
  onClose: () => void;
  /** The vendors a key may be for: the product's allowlist. */
  vendors: readonly ModelVendor[];
  current: ModelChoice | null;
  /** The product's check of a key, normally its own route around ai-kit's `probeByokKey`. */
  check: (vendor: string, key: string) => Promise<ModelCheck>;
  onSave: (choice: ModelChoice) => void;
  onClear: () => void;
  /** What answers without a key, in order, so the choice has two sides. */
  freeModels?: readonly string[];
  /**
   * The free model the reader picked ("" = automatic). With `onFreePick` the
   * free models are a CHOICE (tap one and it is asked first), not a list to read.
   * Where the pick is kept is the product's.
   */
  freePick?: string;
  onFreePick?: (model: string) => void;
  /** A page comparing the free models, linked under the choice. */
  compareHref?: string;
  /** The product's paid way to a stronger model, if it sells one. */
  plan?: ModelPlan;
  /** Server-held connections and the app-specific approval action. */
  providerAccess?: ProviderConnectionsProps;
  /** How a free model's id is shown (e.g. without its vendor prefix). */
  format?: (id: string) => string;
  labels?: Partial<ModelSheetLabels>;
}) {
  const t = { ...DEFAULT_MODEL_SHEET_LABELS, ...overrides };
  const [vendorId, setVendorId] = useState(current?.vendor ?? vendors[0]?.id ?? "");
  const [key, setKey] = useState(current?.key ?? "");
  const [model, setModel] = useState(current?.model ?? "");
  const [result, setResult] = useState<Result>(IDLE);
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);
  const vendor = vendors.find((v) => v.id === vendorId);

  /** Check a key, debounced from the event that changed it; the newest check wins. */
  function schedule(nextVendor: string, nextKey: string, delay = CHECK_AFTER_MS) {
    clearTimeout(timer.current);
    setSaved(false);
    if (nextKey.trim().length < 8) {
      setResult(IDLE);
      return;
    }
    timer.current = setTimeout(() => {
      const n = ++seq.current;
      setResult({ ...IDLE, state: "checking" });
      check(nextVendor, nextKey.trim())
        .then((data) => {
          if (n !== seq.current) return;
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
    if (open && current) schedule(current.vendor, current.key, 0);
    if (!open) clearTimeout(timer.current);
    // On opening only: `current` is the saved choice at that moment.
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const listed = result.state === "ok" && result.models.length > 0;

  function use() {
    if (!vendor || !key.trim() || !model.trim()) return;
    onSave({ vendor: vendor.id, key: key.trim(), model: model.trim() });
    setSaved(true);
  }

  return (
    <Sheet open={open} onClose={onClose} title={t.title} closeLabel={t.close}>
      <div className="ck-model-sheet" data-model-sheet>
        <p className="ck-model-lead">{t.lead}</p>

        {current && (
          <p className="ck-model-current">
            <span className="ck-model-tag">{t.connected}</span>
            <span className="ck-model-id">
              {t.connectedWith} {current.model}
            </span>
          </p>
        )}

        {!current && freeModels && freeModels.length > 0 && onFreePick && (
          <fieldset className="ck-model-free ck-model-pick" data-model-free>
            <legend className="ck-model-label">{t.pickTitle}</legend>
            <p>{t.pickHint}</p>
            <div role="radiogroup" aria-label={t.pickTitle}>
              {["", ...freeModels].map((name) => {
                const on =
                  (freePick ?? "") === name ||
                  (name === "" && !freeModels.includes(freePick ?? ""));
                return (
                  <button
                    key={name || "auto"}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-model-pick={name || "auto"}
                    className="ck-model-option"
                    onClick={() => onFreePick(name)}
                  >
                    <span aria-hidden="true" className="ck-model-radio" />
                    <span className="ck-model-option-text">
                      <span className="ck-model-id">{name ? format(name) : t.auto}</span>
                      {!name && <span className="ck-model-hint">{t.autoHint}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
            {t.freeNote && <p className="ck-model-hint">{t.freeNote}</p>}
            {compareHref && (
              <a className="ck-model-link" href={compareHref}>
                {t.compare}
              </a>
            )}
          </fieldset>
        )}

        {!current && freeModels && freeModels.length > 0 && !onFreePick && (
          <div className="ck-model-free" data-model-free>
            <p>{t.freeNow}</p>
            <ol>
              {freeModels.map((name) => (
                <li key={name} className="ck-model-id">
                  {name}
                </li>
              ))}
            </ol>
            {t.freeNote && <p className="ck-model-hint">{t.freeNote}</p>}
          </div>
        )}

        {plan && !current && (
          <div className="ck-model-plan" data-model-plan={plan.active ? "active" : "offer"}>
            <h3 className="ck-model-label">{t.planTitle}</h3>
            <p>{plan.active ? t.planActive : t.planBody}</p>
            {!plan.active && plan.href && (
              <a className="ck-model-use ck-model-plan-go" href={plan.href}>
                {t.planAction}
              </a>
            )}
            {!plan.active && !plan.href && plan.onOpen && (
              <button type="button" className="ck-model-use ck-model-plan-go" onClick={plan.onOpen}>
                {t.planAction}
              </button>
            )}
          </div>
        )}

        {providerAccess && <ProviderConnections {...providerAccess} />}

        {t.ownTitle && <h3 className="ck-model-label ck-model-own-title">{t.ownTitle}</h3>}

        <div className="ck-model-fields">
          <div>
            <label htmlFor="ck-model-vendor" className="ck-model-label">
              {t.vendor}
            </label>
            <select
              id="ck-model-vendor"
              className="ck-model-input"
              value={vendorId}
              onChange={(e) => {
                setVendorId(e.target.value);
                setModel("");
                schedule(e.target.value, key);
              }}
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
            {vendor?.keyUrl && (
              <a
                className="ck-model-link"
                href={vendor.keyUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                {t.getKey} ↗
              </a>
            )}
          </div>

          <div>
            <label htmlFor="ck-model-key" className="ck-model-label">
              {t.key}
            </label>
            <input
              id="ck-model-key"
              className="ck-model-input ck-model-mono"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              placeholder={vendor?.keyHint || t.keyPlaceholder}
              onChange={(e) => {
                setKey(e.target.value);
                schedule(vendorId, e.target.value);
              }}
            />
            <p className="ck-model-hint" role="status">
              {result.state === "checking"
                ? t.checking
                : result.state === "idle"
                  ? t.pasteHint
                  : null}
            </p>
          </div>

          {result.state === "ok" && (
            <div>
              <label htmlFor="ck-model-model" className="ck-model-label">
                {t.model}
              </label>
              {listed ? (
                <select
                  id="ck-model-model"
                  className="ck-model-input ck-model-mono"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setSaved(false);
                  }}
                >
                  {result.models.map((m) => (
                    <option key={m} value={m}>
                      {m === result.suggested ? `${m} — ${t.strongest}` : m}
                    </option>
                  ))}
                </select>
              ) : (
                // The vendor answered and listed nothing: the reader types the id.
                <input
                  id="ck-model-model"
                  className="ck-model-input ck-model-mono"
                  value={model}
                  spellCheck={false}
                  placeholder={vendor?.modelExample}
                  onChange={(e) => {
                    setModel(e.target.value);
                    setSaved(false);
                  }}
                />
              )}
            </div>
          )}
        </div>

        <div className="ck-model-actions">
          {result.state === "ok" && (
            <button type="button" className="ck-model-use" onClick={use} disabled={!model.trim()}>
              {t.use}
            </button>
          )}
          {current && (
            <button
              type="button"
              className="ck-model-remove"
              onClick={() => {
                onClear();
                setKey("");
                setModel("");
                setResult(IDLE);
                setSaved(false);
              }}
            >
              {t.remove}
            </button>
          )}
        </div>

        {saved && (
          <p role="status" className="ck-model-saved ck-model-id">
            {t.connected} · {model}
          </p>
        )}
        {result.state === "error" && (
          <div role="alert" className="ck-model-error">
            {/* Our sentence first, in the reader's language; then the vendor's own words, marked as theirs. */}
            <p>{result.reachable ? t.failed : t.unreachable}</p>
            {result.reachable && result.message && (
              <p className="ck-model-vendor-said">
                {t.vendorSaid} <q>{result.message}</q>
              </p>
            )}
          </div>
        )}

        {(t.safetyBody || t.whyBody) && (
          <div className="ck-model-notes">
            {t.safetyBody && (
              <>
                {t.safetyTitle && <h3>{t.safetyTitle}</h3>}
                <p>{t.safetyBody}</p>
              </>
            )}
            {t.whyBody && (
              <>
                {t.whyTitle && <h3>{t.whyTitle}</h3>}
                <p>{t.whyBody}</p>
              </>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
