"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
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

/**
 * What a product knows about a model: shown beside it in the list, so it can be
 * compared where it is chosen. The package knows none of this and invents
 * nothing: a fact the product does not have is left out.
 */
export type ModelFacts = {
  /** What people call it, e.g. "Claude Sonnet 5". The id stays readable below it. */
  name?: string;
  /** One line about it. */
  note?: string;
  /** Short facts, each already in words: "$2 in, $10 out", "1M context". */
  facts?: readonly string[];
};

export type ModelSheetLabels = {
  title: string;
  lead: string;
  close: string;
  /** Shown above the free models, e.g. "Without a key, these answer, in this order:". */
  freeNow: string;
  vendor: string;
  getKey: string;
  /** The first step with the company's name in it: "{vendor}" is replaced. */
  getKeyFrom: string;
  /** Said under the key field while the product already holds one (`keyKept`). */
  keyKept: string;
  /** The search over a long list of models. */
  search: string;
  /** Said when the search finds none. */
  noMatch: string;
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
/** From here on a list is quicker to search than to read. */
const SEARCH_FROM = 8;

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

export type ModelPickerProps = {
  /** False while it is out of sight (a closed sheet): a saved key is checked when it opens. */
  open?: boolean;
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
  /** What the product knows about a model: its name, a note, its price. Never invented here. */
  describe?: (vendor: string, model: string) => ModelFacts | undefined;
  /**
   * The product keeps the key and never hands it back (`current.key` is empty).
   * Then the field may stay empty: `check` and `onSave` are called with key ""
   * for that company, meaning "the one you have", so the model can be changed
   * without pasting the key again.
   */
  keyKept?: boolean;
  /** Starts the ids of the fields, for two of these on one page. */
  idPrefix?: string;
  labels?: Partial<ModelSheetLabels>;
};

/**
 * The choice itself, without a frame: `ModelSheet` puts it in a sheet, a
 * product's own page about models puts it on the page.
 */
export function ModelPicker({
  open = true,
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
  describe,
  keyKept = false,
  idPrefix = "ck-model",
  labels: overrides,
}: ModelPickerProps) {
  const t = { ...DEFAULT_MODEL_SHEET_LABELS, ...overrides };
  const [vendorId, setVendorId] = useState(current?.vendor ?? vendors[0]?.id ?? "");
  const [key, setKey] = useState(current?.key ?? "");
  const [model, setModel] = useState(current?.model ?? "");
  const [result, setResult] = useState<Result>(IDLE);
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);
  const [find, setFind] = useState("");
  const vendor = vendors.find((v) => v.id === vendorId);
  /** The product holds the key for the company on screen; the field may stay empty. */
  const kept = keyKept && Boolean(current) && current?.vendor === vendorId;
  const mayUse = (company: string, k: string) =>
    k.trim().length >= 8 || (!k.trim() && keyKept && current?.vendor === company);

  /** Check a key, debounced from the event that changed it; the newest check wins. */
  function schedule(nextVendor: string, nextKey: string, delay = CHECK_AFTER_MS) {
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

  /** Another company: its own steps, and nothing left over from the last one. */
  function chooseVendor(id: string) {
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
  const shown = result.models.filter(
    (m) => !wanted || `${m} ${describe?.(vendorId, m)?.name ?? ""}`.toLowerCase().includes(wanted),
  );
  const getKey =
    overrides?.getKeyFrom || !overrides?.getKey
      ? t.getKeyFrom.replace("{vendor}", vendor?.label ?? "")
      : t.getKey;

  const listed = result.state === "ok" && result.models.length > 0;

  function use() {
    if (!vendor || !mayUse(vendor.id, key) || !model.trim()) return;
    onSave({ vendor: vendor.id, key: key.trim(), model: model.trim() });
    setSaved(true);
  }

  return (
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
                (freePick ?? "") === name || (name === "" && !freeModels.includes(freePick ?? ""));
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
        <fieldset className="ck-model-group">
          <legend className="ck-model-label">{t.vendor}</legend>
          <div className="ck-model-vendors">
            {vendors.map((v) => (
              <label key={v.id} className="ck-model-vendor">
                <input
                  type="radio"
                  name={`${idPrefix}-vendor`}
                  value={v.id}
                  checked={v.id === vendorId}
                  onChange={() => chooseVendor(v.id)}
                />
                <span>{v.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {vendor?.keyUrl && (
          <a
            className="ck-model-link ck-model-get-key"
            href={vendor.keyUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            {getKey} ↗
          </a>
        )}

        <div>
          <label htmlFor={`${idPrefix}-key`} className="ck-model-label">
            {t.key}
          </label>
          <input
            id={`${idPrefix}-key`}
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
                ? kept
                  ? t.keyKept
                  : t.pasteHint
                : null}
          </p>
        </div>

        {listed && (
          <fieldset className="ck-model-group" data-model-list>
            <legend className="ck-model-label">{t.model}</legend>
            {result.models.length > SEARCH_FROM && (
              <input
                type="search"
                className="ck-model-input"
                value={find}
                spellCheck={false}
                autoComplete="off"
                aria-label={t.search}
                placeholder={t.search}
                onChange={(e) => setFind(e.target.value)}
              />
            )}
            <div className="ck-model-list">
              {shown.map((m) => (
                <ModelRow
                  key={m}
                  id={m}
                  name={`${idPrefix}-model`}
                  checked={m === model}
                  strongest={m === result.suggested ? t.strongest : null}
                  about={describe?.(vendorId, m)}
                  onChoose={() => {
                    setModel(m);
                    setSaved(false);
                  }}
                />
              ))}
              {shown.length === 0 && <p className="ck-model-hint">{t.noMatch}</p>}
            </div>
          </fieldset>
        )}
        {result.state === "ok" && !listed && (
          // The vendor answered and listed nothing: the reader types the id.
          <div>
            <label htmlFor={`${idPrefix}-model`} className="ck-model-label">
              {t.model}
            </label>
            <input
              id={`${idPrefix}-model`}
              className="ck-model-input ck-model-mono"
              value={model}
              spellCheck={false}
              placeholder={vendor?.modelExample}
              onChange={(e) => {
                setModel(e.target.value);
                setSaved(false);
              }}
            />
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
  );
}

/** One model in the list: its name, what the product knows about it, and the choice. */
function ModelRow({
  id,
  name,
  checked,
  strongest,
  about,
  onChoose,
}: {
  id: string;
  name: string;
  checked: boolean;
  strongest: ReactNode;
  about: ModelFacts | undefined;
  onChoose: () => void;
}) {
  return (
    <label className="ck-model-row">
      <input type="radio" name={name} value={id} checked={checked} onChange={onChoose} />
      <span className="ck-model-row-text">
        <span className="ck-model-row-name">
          {about?.name ? <b>{about.name}</b> : <span className="ck-model-id">{id}</span>}
          {strongest && <i className="ck-model-best">{strongest}</i>}
        </span>
        {about?.name && <span className="ck-model-id">{id}</span>}
        {about?.note && <span>{about.note}</span>}
        {about?.facts && about.facts.length > 0 && (
          <span className="ck-model-facts">
            {about.facts.map((fact) => (
              <span key={fact}>{fact}</span>
            ))}
          </span>
        )}
      </span>
    </label>
  );
}

/** The choice in a sheet, opened from a chat's header. */
export function ModelSheet({
  open,
  onClose,
  ...props
}: ModelPickerProps & { open: boolean; onClose: () => void }) {
  const t = { ...DEFAULT_MODEL_SHEET_LABELS, ...props.labels };
  return (
    <Sheet open={open} onClose={onClose} title={t.title} closeLabel={t.close}>
      <ModelPicker {...props} open={open} />
    </Sheet>
  );
}
