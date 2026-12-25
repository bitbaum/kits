"use client";
import { useState, type FormEvent } from "react";
import {
  DEFAULT_AUTH_LABELS,
  authErrorText,
  fill,
  type AuthError,
  type AuthLabels,
} from "./labels.js";
import { LightningLogin, lightningWords } from "./lightning-login.js";
import type { SignInMethods } from "./methods.js";
import type { AuthClasses, AuthClientLike } from "./react.js";
import { unbroken } from "./unbroken.js";

/**
 * Codes the server answers when a change asks for a younger session than this
 * one (15 minutes, ./server `freshAge`).
 */
export function needsFreshSession(error: AuthError): boolean {
  return (
    error?.code === "SESSION_NOT_FRESH" ||
    error?.code === "SESSION_IS_NOT_FRESH" ||
    error?.code === "SESSION_EXPIRED"
  );
}

/**
 * "First, confirm it is you", in the place where the change was asked for.
 *
 * Until 0.41 a person who had been signed in for more than 15 minutes and
 * pressed "Add a passkey" was told "That did not work. Try again, or choose
 * another way to sign in", above the fold, and trying again could never work.
 * Now the same press asks for one of the ways in this account has, and then
 * goes on with what was asked.
 */
export function ConfirmIdentity({
  client,
  methods,
  labels,
  classes: c,
  email,
  linked,
  hasPasskey,
  accountPath,
  signInPath,
  onConfirmed,
  onCancel,
}: {
  client: AuthClientLike;
  methods: SignInMethods;
  labels: AuthLabels;
  classes: AuthClasses;
  email: string | null;
  linked: string[];
  hasPasskey: boolean;
  accountPath: string;
  signInPath: string;
  /** A fresh session is there. `by` says how, so the caller can check whose. */
  onConfirmed: (by: "passkey" | "other") => void;
  onCancel: () => void;
}) {
  const words = { ...DEFAULT_AUTH_LABELS.confirm!, ...labels.confirm };
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<"code" | "link" | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [lightning, setLightning] = useState(false);

  /** One way in: its call, and what its answer means. */
  async function by(
    way: "passkey" | "other",
    call: () => Promise<unknown>,
  ): Promise<void> {
    setBusy(true);
    setError(null);
    const answer = (await call().catch(() => ({ error: {} }))) as
      { data?: unknown; error?: AuthError } | null | undefined;
    if (answer?.error) {
      setError(authErrorText(labels, answer.error));
      setBusy(false);
      return;
    }
    const data = answer?.data;
    if (
      data &&
      typeof data === "object" &&
      "twoFactorRedirect" in data &&
      data.twoFactorRedirect
    ) {
      // The second factor has one screen, the sign-in page's.
      window.location.assign(
        `${signInPath}?twoFactor=1&next=${encodeURIComponent(accountPath)}`,
      );
      return;
    }
    onConfirmed(way);
  }

  async function sendCode() {
    if (!email) return;
    setBusy(true);
    setError(null);
    const { data, error: e } = await client.signIn.magicLink({
      email,
      callbackURL: accountPath,
      errorCallbackURL: `${signInPath}?method=magic-link&next=${encodeURIComponent(accountPath)}`,
    });
    setBusy(false);
    if (e) return setError(authErrorText(labels, e));
    setSent(
      client.signIn.emailOtp && data && "code" in data && data.code === true
        ? "code"
        : "link",
    );
  }

  const redirects = [
    {
      id: "orangecat",
      label: labels.withOrangecat,
      on: methods.orangecat && linked.includes("orangecat"),
    },
    {
      id: "bitbaum-signin",
      label: labels.withSignin,
      on: methods.signin && linked.includes("bitbaum-signin"),
    },
    {
      id: "github",
      label: labels.withGithub ?? DEFAULT_AUTH_LABELS.withGithub!,
      on: Boolean(methods.github) && linked.includes("github"),
    },
  ].filter((way) => way.on);
  const byPassword =
    methods.password && linked.includes("credential") && email !== null;

  if (lightning && client.lightning)
    return (
      <div className="acct-auth-confirm">
        <LightningLogin
          client={client.lightning}
          labels={labels}
          classes={c}
          purpose="sign-in"
          onDone={() => onConfirmed("other")}
          onBack={() => setLightning(false)}
        />
      </div>
    );

  return (
    <div
      className="acct-auth-confirm"
      role="group"
      aria-label={words.title}
      tabIndex={-1}
      // What was pressed is replaced by this: the reader is taken to it.
      ref={(el) => {
        if (el && !el.contains(document.activeElement)) el.focus();
      }}
    >
      <p className="acct-auth-confirm-title">{words.title}</p>
      <p className={c.hint}>{words.why}</p>
      <p role="alert" className={c.error} hidden={!error}>
        {error}
      </p>
      {sent === "link" && (
        <p className={c.notice} role="status">
          {fill(labels.checkInbox, { email: email ?? "" })}
        </p>
      )}
      {sent === "code" ? (
        <form
          className={c.stack}
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void by("other", () =>
              client.signIn.emailOtp!({
                email: email!,
                otp: code.replace(/\s+/g, ""),
              }),
            );
          }}
        >
          <div className={c.field}>
            <label htmlFor="acct-confirm-code" className={c.label}>
              {fill(words.code, { email: email ?? "" })}
            </label>
            <input
              id="acct-confirm-code"
              className={c.input}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]*"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoFocus
              required
            />
          </div>
          <button type="submit" className={c.button} disabled={busy}>
            {unbroken(labels.verify)}
          </button>
        </form>
      ) : (
        <div className={c.stack}>
          {hasPasskey && methods.passkey && (
            <button
              type="button"
              className={c.button}
              disabled={busy}
              onClick={() => by("passkey", () => client.signIn.passkey())}
            >
              {unbroken(words.withPasskey)}
            </button>
          )}
          {byPassword && (
            <form
              className={c.stack}
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                void by("other", () =>
                  client.signIn.email({ email: email!, password }),
                );
              }}
            >
              <div className={c.field}>
                <label htmlFor="acct-confirm-password" className={c.label}>
                  {labels.password}
                </label>
                <input
                  id="acct-confirm-password"
                  type="password"
                  className={c.input}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className={c.buttonQuiet} disabled={busy}>
                {unbroken(labels.verify)}
              </button>
            </form>
          )}
          {methods.magicLink && email && sent === null && (
            <button
              type="button"
              className={hasPasskey ? c.buttonQuiet : c.button}
              disabled={busy}
              onClick={sendCode}
            >
              {unbroken(fill(words.byEmail, { email }))}
            </button>
          )}
          {redirects.map((way) => (
            <button
              key={way.id}
              type="button"
              className={c.buttonQuiet}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const { error: e } = await client.signIn.social({
                  provider: way.id,
                  callbackURL: accountPath,
                  errorCallbackURL: `${signInPath}?error=oidc&next=${encodeURIComponent(accountPath)}`,
                });
                if (e) {
                  setError(authErrorText(labels, e));
                  setBusy(false);
                }
              }}
            >
              {unbroken(way.label)}
            </button>
          ))}
          {methods.lightning &&
            client.lightning &&
            linked.includes("lightning") && (
              <button
                type="button"
                className={c.buttonQuiet}
                disabled={busy}
                onClick={() => setLightning(true)}
              >
                {unbroken(lightningWords(labels).withLightning)}
              </button>
            )}
        </div>
      )}
      <button type="button" className={c.textAction} onClick={onCancel}>
        {unbroken(words.cancel)}
      </button>
    </div>
  );
}
