"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { AccountSwitchTarget } from "../AccountMenu.js";
import {
  HETERONYM_KINDS,
  type CircleMember,
  type HeteronymKind,
} from "./types.js";
import {
  DEFAULT_HETERONYM_LABELS,
  heteronymLabelsFor,
  type HeteronymLabels,
} from "./labels.js";

export {
  DEFAULT_HETERONYM_LABELS,
  heteronymLabelsFor,
  type HeteronymLabels,
} from "./labels.js";

export interface UseHeteronymsOptions {
  /** Base auth path. Default `"/api/auth"`. */
  basePath?: string;
  /** Disable automatic fetching (e.g. while signed out). Default `true`. */
  enabled?: boolean;
}

export interface HeteronymCircleResponse {
  members: CircleMember[];
  targets: AccountSwitchTarget[];
  holderId: string | null;
  currentId: string | null;
  canCreate: boolean;
  max: number;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}

function errorCodeOf(data: Record<string, unknown>): string {
  if (typeof data.code === "string") return data.code;
  if (typeof data.error === "string") return data.error;
  return "failed";
}

/**
 * React hook for Heteronyms. Plugs directly into `<AccountMenu>`:
 *
 *   const { targets, switchTo } = useHeteronyms();
 *   <AccountMenu accounts={targets} onSwitchAccount={switchTo} ... />
 */
export function useHeteronyms(options: UseHeteronymsOptions = {}) {
  const basePath = (options.basePath ?? "/api/auth").replace(/\/$/, "");
  const enabled = options.enabled ?? true;
  const [circle, setCircle] = useState<HeteronymCircleResponse>({
    members: [],
    targets: [],
    holderId: null,
    currentId: null,
    canCreate: false,
    max: 25,
  });
  const [loading, setLoading] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) return;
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
      const data = (await res.json()) as HeteronymCircleResponse;
      setCircle(data);
      setError(null);
    } catch {
      setError("load_failed");
    } finally {
      setLoading(false);
    }
  }, [basePath, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const switchTo = useCallback(
    async (targetUserId: string) => {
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
      } finally {
        setBusy(false);
      }
    },
    [basePath],
  );

  const createLife = useCallback(
    async (input: { name: string; kind?: HeteronymKind; note?: string }) => {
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
        return data.member as CircleMember;
      } finally {
        setBusy(false);
      }
    },
    [basePath, reload],
  );

  const removeLife = useCallback(
    async (identityUserId: string) => {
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
      } finally {
        setBusy(false);
      }
    },
    [basePath, reload],
  );

  const offerHandover = useCallback(
    async (identityUserId: string) => {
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
      } finally {
        setBusy(false);
      }
    },
    [basePath],
  );

  const cancelHandover = useCallback(
    async (identityUserId: string) => {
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
      } finally {
        setBusy(false);
      }
    },
    [basePath],
  );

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
    } finally {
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

export interface HeteronymPanelProps {
  /** Base auth path. Default `"/api/auth"`. */
  basePath?: string;
  /** Locale for built-in labels (`en`, `de`, `gsw`, `fr`, `it`, `ru`, `rm`). */
  locale?: string;
  informal?: boolean;
  labels?: HeteronymLabels;
  /** Path where `<HandoverAcceptForm />` lives, for building copyable handover URLs. */
  handoverPath?: string;
  /** Called after switching to another life. Defaults to `window.location.reload()`. */
  onSwitched?: (targetUserId: string) => void;
  /** Called after signing out all lives. Defaults to navigating to `homePath`. */
  onSignedOutAll?: () => void;
  homePath?: string;
  /** Hide outer heading when embedded inside an `<AccountPanel>` section. */
  embedded?: boolean;
}

/**
 * Self-contained heteronym management UI: view all lives in your circle,
 * switch between them in one click, create new independent lives, generate
 * single-use handover links, remove lives, or sign out the whole circle.
 */
export function HeteronymPanel({
  basePath = "/api/auth",
  locale,
  informal,
  labels: customLabels,
  handoverPath = "/handover",
  onSwitched,
  onSignedOutAll,
  homePath = "/",
  embedded = false,
}: HeteronymPanelProps) {
  const t =
    customLabels ??
    (locale
      ? heteronymLabelsFor(locale, { informal })
      : DEFAULT_HETERONYM_LABELS);
  const {
    members,
    holderId,
    currentId,
    canCreate,
    loading,
    busy,
    switchTo,
    createLife,
    removeLife,
    offerHandover,
    cancelHandover,
    signOutAll,
  } = useHeteronyms({ basePath });

  const [name, setName] = useState("");
  const [kind, setKind] = useState<HeteronymKind>("human");
  const [note, setNote] = useState("");
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [handover, setHandover] = useState<{
    id: string;
    url: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const isHolder = Boolean(holderId && currentId && holderId === currentId);

  async function handleSwitch(targetId: string) {
    setProblem(null);
    setSwitchingId(targetId);
    try {
      await switchTo(targetId);
      if (onSwitched) onSwitched(targetId);
      else window.location.reload();
    } catch {
      setProblem(t.errors.switchFailed);
      setSwitchingId(null);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setProblem(null);
    try {
      await createLife({ name: trimmed, kind, note: note.trim() });
      setName("");
      setNote("");
      setKind("human");
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setProblem(
        code === "limit-reached"
          ? t.errors.limitReached
          : t.errors.createFailed,
      );
    }
  }

  async function handleRemove(id: string) {
    setProblem(null);
    try {
      await removeLife(id);
      setConfirmRemoveId(null);
      if (handover?.id === id) setHandover(null);
    } catch {
      setProblem(t.errors.removeFailed);
    }
  }

  async function handleOfferHandover(id: string) {
    setProblem(null);
    setCopied(false);
    try {
      const offer = await offerHandover(id);
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const path = handoverPath.startsWith("/")
        ? handoverPath
        : `/${handoverPath}`;
      const url = `${origin}${path}?token=${encodeURIComponent(offer.token)}`;
      setHandover({ id, url });
    } catch {
      setProblem(t.errors.handoverFailed);
    }
  }

  async function handleCancelHandover(id: string) {
    setProblem(null);
    try {
      await cancelHandover(id);
      setHandover(null);
    } catch {
      setProblem(t.errors.handoverFailed);
    }
  }

  async function handleCopy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  async function handleSignOutAll() {
    setProblem(null);
    try {
      await signOutAll();
      if (onSignedOutAll) onSignedOutAll();
      else window.location.assign(homePath);
    } catch {
      setProblem(t.errors.switchFailed);
    }
  }

  return (
    <div className="acct-het-panel">
      {!embedded && (
        <div className="acct-het-head">
          <h2 className="acct-auth-section-title">{t.title}</h2>
        </div>
      )}
      <p className="acct-auth-hint">{t.lede}</p>

      {problem && (
        <p className="acct-auth-error" role="alert">
          {problem}
        </p>
      )}

      {!loading && members.length > 0 && (
        <ul className="acct-het-list">
          {members.map((member) => (
            <li
              key={member.id}
              className={`acct-het-row${member.isCurrent ? " acct-het-row-current" : ""}`}
            >
              <div className="acct-het-meta">
                <div className="acct-het-title-line">
                  <strong className="acct-het-name">{member.name}</strong>
                  <span className="acct-het-badge">
                    {member.isHolder ? t.rootBadge : t.kinds[member.kind]}
                  </span>
                  {member.isCurrent && (
                    <span className="acct-het-badge acct-het-badge-active">
                      {t.currentBadge}
                    </span>
                  )}
                </div>
                {member.note && (
                  <span className="acct-het-note">{member.note}</span>
                )}
              </div>

              <div className="acct-het-actions">
                {!member.isCurrent && (
                  <button
                    type="button"
                    className="acct-auth-button-quiet"
                    disabled={busy || switchingId !== null}
                    onClick={() => void handleSwitch(member.id)}
                  >
                    {switchingId === member.id ? t.switching : t.switchAction}
                  </button>
                )}

                {isHolder && !member.isHolder && (
                  <>
                    <button
                      type="button"
                      className="acct-auth-button-quiet"
                      disabled={busy}
                      onClick={() => void handleOfferHandover(member.id)}
                    >
                      {t.handoverAction}
                    </button>
                    {confirmRemoveId === member.id ? (
                      <>
                        <button
                          type="button"
                          className="acct-auth-button-quiet"
                          disabled={busy}
                          onClick={() => void handleRemove(member.id)}
                        >
                          {t.confirmRemove}
                        </button>
                        <button
                          type="button"
                          className="acct-auth-button-quiet"
                          disabled={busy}
                          onClick={() => setConfirmRemoveId(null)}
                        >
                          {t.cancelAction}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="acct-auth-button-quiet"
                        disabled={busy}
                        onClick={() => setConfirmRemoveId(member.id)}
                      >
                        {t.removeAction}
                      </button>
                    )}
                  </>
                )}
              </div>

              {handover?.id === member.id && (
                <div className="acct-het-handover" role="status">
                  <p className="acct-auth-hint">{t.handoverReady}</p>
                  <code className="acct-het-code">{handover.url}</code>
                  <div className="acct-het-actions">
                    <button
                      type="button"
                      className="acct-auth-button-quiet"
                      onClick={() => void handleCopy(handover.url)}
                    >
                      {copied ? t.copied : t.copyLink}
                    </button>
                    <button
                      type="button"
                      className="acct-auth-button-quiet"
                      disabled={busy}
                      onClick={() => void handleCancelHandover(member.id)}
                    >
                      {t.cancelHandover}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {canCreate && (
        <form
          className="acct-het-create"
          onSubmit={(e) => void handleCreate(e)}
        >
          <h3 className="acct-het-subhead">{t.createTitle}</h3>
          <div className="acct-auth-field">
            <label htmlFor="acct-het-name" className="acct-auth-label">
              {t.nameLabel}
            </label>
            <input
              id="acct-het-name"
              type="text"
              className="acct-auth-input"
              required
              maxLength={80}
              placeholder={t.namePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="acct-het-form-row">
            <div className="acct-auth-field">
              <label htmlFor="acct-het-kind" className="acct-auth-label">
                {t.kindLabel}
              </label>
              <select
                id="acct-het-kind"
                className="acct-auth-input"
                value={kind}
                onChange={(e) => setKind(e.target.value as HeteronymKind)}
              >
                {HETERONYM_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {t.kinds[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="acct-auth-field">
              <label htmlFor="acct-het-note" className="acct-auth-label">
                {t.noteLabel}
              </label>
              <input
                id="acct-het-note"
                type="text"
                className="acct-auth-input"
                maxLength={80}
                placeholder={t.notePlaceholder}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
          <button
            type="submit"
            className="acct-auth-button"
            disabled={busy || !name.trim()}
          >
            {busy ? t.creating : t.createAction}
          </button>
        </form>
      )}

      {members.length > 1 && (
        <div className="acct-het-footer">
          <button
            type="button"
            className="acct-auth-button-quiet"
            disabled={busy}
            onClick={() => void handleSignOutAll()}
          >
            {t.signOutAll}
          </button>
        </div>
      )}
    </div>
  );
}

export interface HandoverAcceptFormProps {
  token: string;
  basePath?: string;
  locale?: string;
  informal?: boolean;
  labels?: HeteronymLabels;
  signInPath?: string;
  onAccepted?: (result: {
    userId: string;
    email: string;
    name: string;
  }) => void;
}

/**
 * Drop-in form for accepting a single-use heteronym handover link.
 */
export function HandoverAcceptForm({
  token,
  basePath = "/api/auth",
  locale,
  informal,
  labels: customLabels,
  signInPath = "/sign-in",
  onAccepted,
}: HandoverAcceptFormProps) {
  const base = basePath.replace(/\/$/, "");
  const t =
    customLabels ??
    (locale
      ? heteronymLabelsFor(locale, { informal })
      : DEFAULT_HETERONYM_LABELS);
  const [preview, setPreview] = useState<{
    name: string;
    kind: HeteronymKind;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function peek() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(
          `${base}/heteronyms/handover/peek?token=${encodeURIComponent(token)}`,
          { method: "GET", headers: { accept: "application/json" } },
        );
        if (!res.ok) {
          if (active) setPreview(null);
          return;
        }
        const data = (await res.json()) as {
          preview?: { name: string; kind: HeteronymKind };
        };
        if (active && data.preview) {
          setPreview(data.preview);
          setName(data.preview.name);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void peek();
    return () => {
      active = false;
    };
  }, [base, token]);

  async function handleSubmit(e: FormEvent) {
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
        setError(
          code === "email-taken"
            ? t.errors.emailTaken
            : t.errors.handoverInvalid,
        );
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
    } catch {
      setError(t.errors.handoverInvalid);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="acct-auth-hint">{t.accept.loading}</p>;
  }
  if (done) {
    return (
      <div className="acct-auth-stack">
        <p className="acct-auth-hint" role="status">
          {t.accept.done}
        </p>
        <a href={signInPath} className="acct-auth-button">
          {t.accept.signInLink}
        </a>
      </div>
    );
  }
  if (!preview) {
    return (
      <p className="acct-auth-error" role="alert">
        {t.accept.invalid}
      </p>
    );
  }

  return (
    <form className="acct-auth-stack" onSubmit={(e) => void handleSubmit(e)}>
      <h2 className="acct-auth-section-title">{t.accept.title}</h2>
      <p className="acct-auth-hint">
        <strong>{preview.name}</strong> ({t.kinds[preview.kind]}) —{" "}
        {t.accept.lede}
      </p>
      {error && (
        <p className="acct-auth-error" role="alert">
          {error}
        </p>
      )}
      <div className="acct-auth-field">
        <label htmlFor="acct-handover-email" className="acct-auth-label">
          {t.accept.emailLabel}
        </label>
        <input
          id="acct-handover-email"
          type="email"
          required
          autoComplete="email"
          className="acct-auth-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="acct-auth-field">
        <label htmlFor="acct-handover-name" className="acct-auth-label">
          {t.accept.nameLabel}
        </label>
        <input
          id="acct-handover-name"
          type="text"
          maxLength={80}
          className="acct-auth-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <button
        type="submit"
        className="acct-auth-button"
        disabled={busy || !email.trim()}
      >
        {busy ? t.accept.submitting : t.accept.submit}
      </button>
    </form>
  );
}
