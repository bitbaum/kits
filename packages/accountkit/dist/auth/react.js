"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState, } from "react";
import { PasswordRecoveryForm } from "./recovery.js";
import { unbroken } from "./unbroken.js";
import { UI_LOCALES_PROVIDERS, uiLocalesFor } from "./ui-locales.js";
import { DEFAULT_AUTH_LABELS, authErrorText, fill, linkButtons, providerName, signinButtonLabel, signinButtons, signinProvidersBeside, } from "./labels.js";
import { ConfirmIdentity, needsFreshSession } from "./confirm.js";
import { deviceName } from "./device.js";
import { PasswordField } from "./password-field.js";
import { PictureField } from "./picture-field.js";
import { MoreWays, ProviderMark, knownProviderId } from "./providers.js";
import { idpByRow } from "./ways-rows.js";
import { QrCode } from "./qr.js";
import { LightningLogin, lightningWords, } from "./lightning-login.js";
import { HeteronymPanel, heteronymLabelsFor, } from "../heteronyms/react.js";
/** Class names styled by @bitbaum/accountkit/styles.css on --acct-* variables. */
export const DEFAULT_AUTH_CLASSES = {
    button: "acct-auth-button",
    buttonQuiet: "acct-auth-button-quiet",
    input: "acct-auth-input",
    label: "acct-auth-label",
    hint: "acct-auth-hint",
    notice: "acct-auth-notice",
    error: "acct-auth-error",
    section: "acct-auth-section",
    sectionTitle: "acct-auth-section-title",
    divider: "acct-auth-divider",
    link: "acct-auth-link",
    stack: "acct-auth-stack",
    field: "acct-auth-field",
    check: "acct-auth-check",
    inputWrap: "acct-auth-input-wrap",
    reveal: "acct-auth-reveal",
    textAction: "acct-auth-text-action",
};
const merge = (c) => ({
    ...DEFAULT_AUTH_CLASSES,
    ...c,
});
function ErrorLine({ message, className, }) {
    if (!message)
        return null;
    return (_jsx("p", { role: "alert", className: className, children: message }));
}
const hasOidc = (methods) => methods.signin || methods.orangecat || Boolean(methods.github);
function Divider({ label, className }) {
    return (_jsx("div", { className: className, role: "separator", children: _jsx("span", { children: label }) }));
}
async function post(client, path, body) {
    if (!client.$fetch)
        return { ok: false, status: 0, code: "" };
    try {
        const answer = (await client.$fetch(path, { method: "POST", body }));
        if (answer?.error)
            return {
                ok: false,
                status: answer.error.status ?? 0,
                code: answer.error.code ?? "",
            };
        return { ok: true, data: answer?.data ?? {} };
    }
    catch {
        return { ok: false, status: 0, code: "" };
    }
}
function codeWords(labels) {
    return { ...DEFAULT_AUTH_LABELS.code, ...labels.code };
}
function claimWords(labels) {
    return { ...DEFAULT_AUTH_LABELS.claim, ...labels.claim };
}
/** The code door's own form: one field, the product's words, AccountKit's refusals. */
function CodeSignIn({ client, door, labels, classes: c, onDone, onBack, initialCode, }) {
    const w = codeWords(labels);
    const [code, setCode] = useState(initialCode ?? "");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const tried = useRef(false);
    const submit = useCallback(async (value) => {
        const credential = value.trim();
        if (!credential)
            return;
        setBusy(true);
        setError(null);
        const answer = await post(client, "/sign-in/domain", { credential });
        if (answer.ok)
            return onDone();
        setBusy(false);
        setError(answer.code === "DOMAIN_CREDENTIAL_REQUIRES_ANOTHER_METHOD"
            ? w.needsAnotherMethod
            : answer.status === 429
                ? labels.errors.rateLimited
                : answer.status === 0
                    ? labels.errors.unavailable
                    : w.invalid);
    }, [client, labels, onDone, w.invalid, w.needsAnotherMethod]);
    // A personal link signs in at once, once: a refusal leaves the field for a retry by hand.
    useEffect(() => {
        if (!initialCode || tried.current)
            return;
        tried.current = true;
        void submit(initialCode);
    }, [initialCode, submit]);
    return (_jsxs("form", { onSubmit: (event) => {
            event.preventDefault();
            void submit(code);
        }, className: c.stack, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-domain-code", className: c.label, children: door.label }), _jsx("input", { id: "acct-domain-code", className: c.input, autoComplete: "off", autoCapitalize: door.uppercase ? "characters" : undefined, spellCheck: false, placeholder: door.placeholder, value: code, onChange: (e) => setCode(door.uppercase ? e.target.value.toUpperCase() : e.target.value), required: true }), door.hint && _jsx("p", { className: c.hint, children: door.hint })] }), _jsx(ErrorLine, { message: error, className: c.error }), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(labels.signIn) }), _jsx("button", { type: "button", className: c.buttonQuiet, onClick: onBack, disabled: busy, children: unbroken(w.useEmail) })] }));
}
/**
 * "Continue with …" for each OIDC method this deployment has switched on.
 * OrangeCat, the fleet's own account, comes first; the shared sign-in
 * ("Continue with Google or GitHub") follows it. In the other order the
 * shared button read as a heading over the OrangeCat one (BiasLens sign-in,
 * 2026-11-12).
 */
export function OidcButtons({ client, methods, labels = DEFAULT_AUTH_LABELS, classes, callbackURL, errorCallbackURL, onError, locale, }) {
    const c = merge(classes);
    const [busy, setBusy] = useState(null);
    // One button for each provider the shared sign-in publishes. A single
    // button reading "Continue with Google or GitHub" left people unsure which
    // of the two they were using, and after one visit it went to the same one
    // every time (tlonix.com, 2026-12-26). Each button names one provider and
    // tells the shared sign-in so (`idp_hint`), which then goes straight there.
    const shared = methods.signin
        ? signinButtons(labels, signinProvidersBeside(methods.signinProviders, {
            github: methods.github,
        })).map((b) => ({ ...b, id: "bitbaum-signin" }))
        : [];
    const providers = [
        ...(methods.orangecat
            ? [{ key: "orangecat", id: "orangecat", label: labels.withOrangecat }]
            : []),
        ...shared,
        ...(methods.github
            ? [
                {
                    key: "github",
                    id: "github",
                    label: labels.withGithub ?? DEFAULT_AUTH_LABELS.withGithub,
                },
            ]
            : []),
    ];
    if (providers.length === 0)
        return null;
    return (_jsx("div", { className: c.stack, children: providers.map((provider) => (_jsxs("button", { type: "button", className: c.buttonQuiet, disabled: busy !== null, onClick: async () => {
                setBusy(provider.key);
                const uiLocales = UI_LOCALES_PROVIDERS.includes(provider.id)
                    ? uiLocalesFor(locale)
                    : undefined;
                const { error } = await client.signIn.social({
                    provider: provider.id,
                    callbackURL,
                    errorCallbackURL,
                    ...(uiLocales || provider.hint
                        ? {
                            additionalParams: {
                                ...(uiLocales ? { ui_locales: uiLocales } : {}),
                                ...(provider.hint ? { idp_hint: provider.hint } : {}),
                            },
                        }
                        : {}),
                });
                if (error) {
                    onError(error);
                    setBusy(null);
                }
            }, children: [provider.id === "github" && _jsx(ProviderMark, { id: "github" }), provider.hint && knownProviderId(provider.hint) && (_jsx(ProviderMark, { id: knownProviderId(provider.hint) })), unbroken(provider.label)] }, provider.key))) }));
}
/**
 * Every way in, on one screen: password, passkey, a link by email, and the
 * OIDC buttons this deployment has switched on. A second factor, when the
 * account has one, is asked for on the same card.
 */
export function SignInForm({ client, methods, labels = DEFAULT_AUTH_LABELS, classes, locale, next, signInPath, signUpLink, initialError = false, codeDoor, moreWays = true, }) {
    const c = merge(classes);
    const [step, setStep] = useState(codeDoor?.first ? "code" : "start");
    const [linkedCode, setLinkedCode] = useState();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [code, setCode] = useState("");
    const [useBackup, setUseBackup] = useState(false);
    const [trustDevice, setTrustDevice] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(initialError ? labels.errors.generic : null);
    const [unverified, setUnverified] = useState(false);
    // The link's email also carries a code when the server says so (./sign-in-code).
    const [codeSent, setCodeSent] = useState(false);
    const [signInCode, setSignInCode] = useState("");
    const passkeyHere = usePasskeyHere();
    const [recovery, setRecovery] = useState(null);
    useEffect(() => {
        const query = new URLSearchParams(window.location.search);
        const token = query.get("token");
        // A personal link (`?code=…`): the code door opens with it and signs in
        // once. The code leaves the address bar, as a reset token does.
        const linked = codeDoor?.param ? query.get(codeDoor.param) : null;
        if (linked) {
            setLinkedCode(codeDoor?.uppercase ? linked.trim().toUpperCase() : linked.trim());
            setStep("code");
            const url = new URL(window.location.href);
            url.searchParams.delete(codeDoor.param);
            window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        }
        const linkError = query.get("method") === "magic-link" && query.has("error");
        if (linkError)
            setError(labels.errors.SESSION_EXPIRED);
        if (!token && query.get("twoFactor") === "1")
            setStep("twoFactor");
        if (token || (!linkError && query.get("error") === "INVALID_TOKEN")) {
            setRecovery({ token: token || undefined, invalid: !token });
            // Keep bearer reset credentials out of the address bar, referrers and history.
            const url = new URL(window.location.href);
            url.searchParams.delete("token");
            url.searchParams.delete("error");
            window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        }
    }, [labels, codeDoor?.param, codeDoor?.uppercase]);
    const fail = (e) => {
        setError(authErrorText(labels, e));
        setUnverified(e?.code === "EMAIL_NOT_VERIFIED");
        setBusy(false);
    };
    const done = () => window.location.assign(next);
    const conditionalStarted = useRef(false);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    // Passkey Conditional UI (autofill right from the email field): armed lazily
    // when the person focuses the `autocomplete="username webauthn"` email field
    // so it never collides with clicking the explicit "Sign in with a passkey"
    // button or mints unused WebAuthn challenges on every /sign-in page load.
    const startConditionalPasskey = useCallback(() => {
        if (conditionalStarted.current)
            return;
        if (step !== "start" || !methods.passkey || recovery)
            return;
        if (typeof client.signIn?.passkey !== "function")
            return;
        if (typeof PublicKeyCredential === "undefined" ||
            typeof PublicKeyCredential.isConditionalMediationAvailable !== "function")
            return;
        conditionalStarted.current = true;
        void PublicKeyCredential.isConditionalMediationAvailable()
            .then((available) => {
            if (!mounted.current || !available)
                return;
            return client.signIn.passkey({ autoFill: true });
        })
            .then((result) => {
            if (!mounted.current || !result || result.error || !result.data)
                return;
            if (typeof result.data !== "object" || result.data === null)
                return;
            if ("twoFactorRedirect" in result.data &&
                result.data.twoFactorRedirect) {
                setStep("twoFactor");
                return;
            }
            if ("user" in result.data || "session" in result.data) {
                window.location.assign(next);
            }
        })
            .catch(() => {
            /* user ignored or cancelled conditional prompt */
        });
    }, [step, methods.passkey, recovery, client, next]);
    async function withPassword(event) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const { data, error: e } = await client.signIn.email({
            email,
            password,
            callbackURL: next,
        });
        if (e) {
            if (e.code === "INVALID_EMAIL_OR_PASSWORD" && client.account?.identify) {
                try {
                    const looked = await client.account.identify({ email });
                    if (looked?.data && !looked.error) {
                        const info = looked.data;
                        const msg = !info.exists
                            ? (labels.errors.notRegistered ??
                                DEFAULT_AUTH_LABELS.errors.notRegistered)
                            : !info.hasPassword
                                ? (labels.errors.noPasswordSet ??
                                    DEFAULT_AUTH_LABELS.errors.noPasswordSet)
                                : (labels.errors.wrongPassword ??
                                    DEFAULT_AUTH_LABELS.errors.wrongPassword);
                        setError(msg);
                        setUnverified(false);
                        setBusy(false);
                        return;
                    }
                }
                catch {
                    /* strict mode or unavailable: fall through to standard error */
                }
            }
            return fail(e);
        }
        if (data &&
            typeof data === "object" &&
            "twoFactorRedirect" in data &&
            data.twoFactorRedirect) {
            setStep("twoFactor");
            setBusy(false);
            return;
        }
        done();
    }
    async function withSecondFactor(event) {
        event.preventDefault();
        setBusy(true);
        setError(null);
        const input = { code: code.trim(), trustDevice };
        const { error: e } = useBackup
            ? await client.twoFactor.verifyBackupCode(input)
            : await client.twoFactor.verifyTotp(input);
        if (e)
            return fail(e);
        done();
    }
    async function withLink() {
        if (!email)
            return setError(labels.errors.emailFirst);
        setBusy(true);
        setError(null);
        const { data, error: e } = await client.signIn.magicLink({
            email,
            callbackURL: next,
            errorCallbackURL: `${signInPath}?method=magic-link&next=${encodeURIComponent(next)}`,
        });
        if (e)
            return fail(e);
        setCodeSent(Boolean(client.signIn.emailOtp &&
            data &&
            typeof data === "object" &&
            "code" in data &&
            data.code === true));
        setSignInCode("");
        setStep("linkSent");
        setBusy(false);
    }
    async function withCode(event) {
        event.preventDefault();
        if (!client.signIn.emailOtp)
            return;
        setBusy(true);
        setError(null);
        const { data, error: e } = await client.signIn.emailOtp({
            email,
            otp: signInCode.replace(/\s+/g, ""),
        });
        if (e)
            return fail(e);
        if (data &&
            typeof data === "object" &&
            "twoFactorRedirect" in data &&
            data.twoFactorRedirect) {
            setStep("twoFactor");
            setBusy(false);
            return;
        }
        done();
    }
    async function withPasskey() {
        setBusy(true);
        setError(null);
        const result = await client.signIn.passkey();
        if (result?.error)
            return fail(result.error);
        if (result &&
            "data" in result &&
            result.data &&
            typeof result.data === "object" &&
            "twoFactorRedirect" in result.data &&
            result.data.twoFactorRedirect) {
            setStep("twoFactor");
            setBusy(false);
            return;
        }
        done();
    }
    async function resendVerification() {
        setBusy(true);
        const { error: e } = await client.sendVerificationEmail({
            email,
            callbackURL: next,
        });
        if (e)
            return fail(e);
        setUnverified(false);
        setStep("linkSent");
        setBusy(false);
    }
    if (recovery) {
        return (_jsx(PasswordRecoveryForm, { client: client, methods: methods, labels: labels, classes: classes, signInPath: signInPath, next: next, initialEmail: email, token: recovery.token, invalidToken: recovery.invalid, onBack: () => {
                setRecovery(null);
                setError(null);
                setPassword("");
                setStep("start");
            } }));
    }
    if (step === "code" && codeDoor) {
        return (_jsx(CodeSignIn, { client: client, door: codeDoor, labels: labels, classes: c, onDone: done, onBack: () => {
                setError(null);
                setStep("start");
            }, initialCode: linkedCode }));
    }
    if (step === "lightning" && client.lightning) {
        return (_jsx(LightningLogin, { client: client.lightning, labels: labels, classes: c, purpose: "sign-in", onDone: done, onTwoFactor: () => setStep("twoFactor"), onBack: () => setStep("start") }));
    }
    if (step === "linkSent") {
        return (_jsxs("div", { className: c.stack, children: [_jsx("p", { className: c.notice, role: "status", children: fill(labels.checkInbox, { email }) }), codeSent && (_jsxs("form", { onSubmit: withCode, className: c.stack, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-sign-in-code", className: c.label, children: labels.codePrompt ?? DEFAULT_AUTH_LABELS.codePrompt }), _jsx("input", { id: "acct-sign-in-code", className: c.input, inputMode: "numeric", autoComplete: "one-time-code", pattern: "[0-9 ]*", maxLength: 7, value: signInCode, onChange: (e) => setSignInCode(e.target.value), required: true })] }), _jsx(ErrorLine, { message: error, className: c.error }), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(labels.signInWithCode ?? DEFAULT_AUTH_LABELS.signInWithCode) })] })), _jsx("button", { type: "button", className: c.buttonQuiet, onClick: () => {
                        setError(null);
                        setStep("start");
                    }, children: unbroken(labels.back) })] }));
    }
    if (step === "twoFactor") {
        return (_jsxs("form", { onSubmit: withSecondFactor, className: c.stack, children: [_jsx("p", { className: c.hint, children: useBackup ? labels.backupPrompt : labels.totpPrompt }), _jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-code", className: c.label, children: useBackup ? labels.backupCode : labels.totpCode }), _jsx("input", { id: "acct-code", className: c.input, inputMode: useBackup ? "text" : "numeric", autoComplete: "one-time-code", value: code, onChange: (e) => setCode(e.target.value), required: true })] }), _jsxs("label", { className: c.check, children: [_jsx("input", { type: "checkbox", checked: trustDevice, onChange: (e) => setTrustDevice(e.target.checked) }), labels.trustDevice] }), _jsx(ErrorLine, { message: error, className: c.error }), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(labels.verify) }), _jsx("button", { type: "button", className: c.buttonQuiet, onClick: () => setUseBackup(!useBackup), children: unbroken(useBackup ? labels.useTotp : labels.useBackup) })] }));
    }
    // A passwordless product (`passwords: false`): the passkey is the way in
    // people come back by, so it leads; the email field sends a link, which
    // also creates the account, so there is no separate sign-up to point to.
    const passwordless = methods.password === false;
    // On a device that can keep no passkey the button stays, quiet and after the
    // email field: it still takes a phone or a security key.
    const passkeyLeads = passwordless && methods.passkey && passkeyHere !== false;
    const passkeyLast = passwordless && methods.passkey && passkeyHere === false;
    const passkeyButton = (className) => (_jsx("button", { type: "button", className: className, onClick: withPasskey, disabled: busy, children: unbroken(labels.withPasskey) }));
    const lightningButton = methods.lightning && client.lightning && (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: () => {
            setError(null);
            setStep("lightning");
        }, disabled: busy, children: unbroken(lightningWords(labels).withLightning) }));
    return (_jsxs("div", { className: c.stack, children: [passkeyLeads && passkeyButton(c.button), _jsx(OidcButtons, { client: client, methods: methods, labels: labels, classes: classes, callbackURL: next, errorCallbackURL: `${signInPath}?error=oidc&next=${encodeURIComponent(next)}`, onError: fail, locale: locale }), !passwordless && methods.passkey && passkeyButton(c.buttonQuiet), !moreWays && lightningButton, (hasOidc(methods) ||
                (methods.passkey && !passkeyLast) ||
                (methods.lightning && !moreWays)) &&
                (!passwordless || methods.magicLink) && (_jsx(Divider, { label: labels.orEmail, className: c.divider })), passwordless ? (methods.magicLink ? (_jsxs("form", { onSubmit: (event) => {
                    event.preventDefault();
                    void withLink();
                }, className: c.stack, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-email", className: c.label, children: labels.email }), _jsx("input", { id: "acct-email", type: "email", className: c.input, autoComplete: "username webauthn", value: email, onFocus: startConditionalPasskey, onChange: (e) => setEmail(e.target.value), required: true })] }), _jsx(ErrorLine, { message: error, className: c.error }), _jsx("button", { type: "submit", className: passkeyLeads ? c.buttonQuiet : c.button, disabled: busy, children: unbroken(labels.sendLink ?? DEFAULT_AUTH_LABELS.sendLink) })] })) : (_jsx(ErrorLine, { message: error, className: c.error }))) : (_jsxs("form", { onSubmit: withPassword, className: c.stack, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-email", className: c.label, children: labels.email }), _jsx("input", { id: "acct-email", type: "email", className: c.input, autoComplete: "username webauthn", value: email, onFocus: startConditionalPasskey, onChange: (e) => setEmail(e.target.value), required: true })] }), _jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-password", className: c.label, children: labels.password }), _jsx("input", { id: "acct-password", type: "password", className: c.input, autoComplete: "current-password", value: password, onChange: (e) => setPassword(e.target.value), required: true })] }), _jsx(ErrorLine, { message: error, className: c.error }), unverified && methods.verifyEmail && (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: resendVerification, disabled: busy, children: unbroken(labels.resendVerification) })), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(labels.signIn) }), methods.magicLink && (_jsx("button", { type: "button", className: c.textAction, onClick: withLink, disabled: busy, children: unbroken(labels.withLink) })), methods.passwordReset &&
                        client.requestPasswordReset &&
                        client.resetPassword && (_jsx("button", { type: "button", className: c.textAction, disabled: busy, onClick: () => setRecovery({}), children: unbroken((labels.recovery ?? DEFAULT_AUTH_LABELS.recovery).forgot) }))] })), passkeyLast && passkeyButton(c.buttonQuiet), codeDoor && (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: () => {
                    setError(null);
                    setStep("code");
                }, disabled: busy, children: unbroken(codeDoor.open) })), moreWays && (_jsx(MoreWays, { methods: methods, labels: labels, children: lightningButton })), !passwordless && (_jsxs("p", { className: c.hint, children: [labels.noAccount, " ", signUpLink] }))] }));
}
export { PasswordRecoveryForm } from "./recovery.js";
export { PictureField } from "./picture-field.js";
export { MoreWays, ProviderMark, KNOWN_PROVIDERS } from "./providers.js";
export { uiLocalesFor } from "./ui-locales.js";
/**
 * A new account in one step. No real name is asked for — a display name is
 * optional and may be anything. A passkey is added from the account page once
 * the account exists.
 */
export function SignUpForm({ client, methods, labels = DEFAULT_AUTH_LABELS, classes, locale, next, signUpPath, signInPath = signUpPath.endsWith("/sign-up")
    ? signUpPath.replace(/sign-up$/, "sign-in")
    : "/sign-in", signInLink, moreWays = true, }) {
    const c = merge(classes);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [sent, setSent] = useState(null);
    const [lightning, setLightning] = useState(false);
    const fail = (e) => {
        setError(authErrorText(labels, e));
        setBusy(false);
    };
    // Passwordless (`passwords: false`): the link creates the account.
    const passwordless = methods.password === false;
    async function submit(event) {
        event.preventDefault();
        if (passwordless)
            return withLink();
        setError(null);
        setBusy(true);
        const { error: e } = await client.signUp.email({
            // No name is asked for: an account starts nameless and the product
            // shows the address until the person chooses one.
            name: "",
            email,
            password,
            callbackURL: next,
        });
        if (e)
            return fail(e);
        if (methods.verifyEmail) {
            setSent("verify");
            setBusy(false);
            return;
        }
        window.location.assign(next);
    }
    async function withLink() {
        if (!email)
            return setError(labels.errors.emailFirst);
        setBusy(true);
        setError(null);
        const { error: e } = await client.signIn.magicLink({
            email,
            callbackURL: next,
            errorCallbackURL: `${signInPath}?method=magic-link&next=${encodeURIComponent(next)}`,
        });
        if (e)
            return fail(e);
        setSent("link");
        setBusy(false);
    }
    if (sent) {
        return (_jsx("p", { className: c.notice, role: "status", children: fill(sent === "verify" ? labels.confirmInbox : labels.checkInbox, {
                email,
            }) }));
    }
    if (lightning && client.lightning) {
        return (_jsx(LightningLogin, { client: client.lightning, labels: labels, classes: c, purpose: "sign-in", onDone: () => window.location.assign(next), 
            // An existing account with a second factor finishes on sign-in.
            onTwoFactor: () => window.location.assign(`${signInPath}?twoFactor=1&next=${encodeURIComponent(next)}`), onBack: () => setLightning(false) }));
    }
    const lightningButton = methods.lightning && client.lightning && (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: () => setLightning(true), disabled: busy, children: unbroken(lightningWords(labels).withLightning) }));
    return (_jsxs("div", { className: c.stack, children: [_jsx(OidcButtons, { client: client, methods: methods, labels: labels, classes: classes, callbackURL: next, errorCallbackURL: `${signInPath}?error=oidc&next=${encodeURIComponent(next)}`, onError: fail, locale: locale }), !moreWays && lightningButton, (hasOidc(methods) || (methods.lightning && !moreWays)) && (_jsx(Divider, { label: labels.orEmail, className: c.divider })), _jsxs("form", { onSubmit: submit, className: c.stack, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-email", className: c.label, children: labels.email }), _jsx("input", { id: "acct-email", type: "email", className: c.input, autoComplete: "email", value: email, onChange: (e) => setEmail(e.target.value), required: true })] }), !passwordless && (_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-password", className: c.label, children: labels.password }), _jsx(PasswordField, { id: "acct-password", value: password, onChange: setPassword, classes: c, labels: labels })] })), _jsx(ErrorLine, { message: error, className: c.error }), _jsx("button", { type: "submit", className: c.button, disabled: busy || (passwordless && !methods.magicLink), children: unbroken(passwordless
                            ? (labels.sendLink ?? DEFAULT_AUTH_LABELS.sendLink)
                            : labels.createAccount) }), !passwordless && methods.magicLink && (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: withLink, disabled: busy, children: unbroken(labels.signUpWithLink) }))] }), moreWays && (_jsx(MoreWays, { methods: methods, labels: labels, children: lightningButton })), _jsxs("p", { className: c.hint, children: [labels.haveAccount, " ", signInLink] })] }));
}
function Section({ title, id, classes, children, }) {
    return (_jsxs("section", { className: classes.section, "aria-labelledby": id, children: [_jsx("h2", { id: id, className: classes.sectionTitle, children: title }), children] }));
}
/**
 * Can this device keep a passkey itself (a fingerprint reader, a face, a PIN
 * the browser can use)? Null until it is known. A computer that cannot still
 * works with a phone or a security key, but only for somebody who has one at
 * hand: a big "Add a passkey" there opens a window most people can only close.
 */
function usePasskeyHere() {
    const [here, setHere] = useState(null);
    useEffect(() => {
        let live = true;
        const ask = typeof window.PublicKeyCredential === "function"
            ? window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.()
            : undefined;
        void Promise.resolve(ask ?? false)
            .catch(() => false)
            .then((yes) => {
            if (live)
                setHere(yes);
        });
        return () => {
            live = false;
        };
    }, []);
    return here;
}
/** The key inside an otpauth address, in groups of four, for typing it. */
function secretOf(uri) {
    const secret = /[?&]secret=([A-Z2-7]+)/i.exec(uri)?.[1];
    return secret ? secret.replace(/(.{4})(?=.)/g, "$1 ") : null;
}
/** Everything about one's own account, and the way out of it. */
export function AccountPanel({ locale, client, methods, labels = DEFAULT_AUTH_LABELS, classes, user, linked, accountPath, homePath, deletedPath, deletion, ownProfile = false, picture = false, moreWays = true, signInPath = "/sign-in", ways: knownWays, sections, linking = true, heteronyms = false, }) {
    const c = merge(classes);
    const a = labels.account;
    const has = (part) => !sections || sections.includes(part);
    const passkeyWords = { ...DEFAULT_AUTH_LABELS.passkey, ...labels.passkey };
    const passkeyHere = usePasskeyHere();
    const [othersOut, setOthersOut] = useState(false);
    const [problem, setProblem] = useState(null);
    const [confirming, setConfirming] = useState(null);
    const [passkeyAdded, setPasskeyAdded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [name, setName] = useState(user.name);
    const [saved, setSaved] = useState(false);
    const [newEmail, setNewEmail] = useState("");
    const [emailConfirmationSent, setEmailConfirmationSent] = useState(false);
    const [passwordLinkSent, setPasswordLinkSent] = useState(false);
    const [passkeys, setPasskeys] = useState(null);
    const [totp, setTotp] = useState(null);
    const [code, setCode] = useState("");
    const [password, setPassword] = useState("");
    const [twoFactor, setTwoFactor] = useState(user.twoFactorEnabled);
    const [confirmDelete, setConfirmDelete] = useState("");
    /**
     * A failure is said where it happened, not at the top of a page the person
     * has scrolled past. One that only needs a younger session asks for it there
     * and then does what was asked (`again`).
     */
    const fail = (at, e, again) => {
        setBusy(false);
        if (again && needsFreshSession(e)) {
            setProblem(null);
            setConfirming({ at, then: again });
            return;
        }
        setProblem({ at, text: authErrorText(labels, e) ?? labels.errors.generic });
    };
    const begin = () => {
        setBusy(true);
        setProblem(null);
        setConfirming(null);
        setPasskeyAdded(false);
    };
    async function confirmed(by) {
        const then = confirming?.then;
        if (by === "passkey") {
            // The browser may have offered another account's passkey. If none of the
            // passkeys is one this page knew, the page is about somebody else now.
            const { data } = await client.passkey.listUserPasskeys();
            const known = new Set((passkeys ?? []).map((p) => p.id));
            if (!(data ?? []).some((p) => known.has(p.id)))
                return window.location.reload();
        }
        setConfirming(null);
        then?.();
    }
    /** What a section shows under its words: the question, or what went wrong. */
    const answer = (at) => (_jsxs(_Fragment, { children: [_jsx(ErrorLine, { message: problem?.at === at ? problem.text : null, className: c.error }), confirming?.at === at && (_jsx(ConfirmIdentity, { client: client, methods: methods, labels: labels, classes: c, email: user.email, linked: linked, hasPasskey: (passkeys?.length ?? 0) > 0, accountPath: accountPath, signInPath: signInPath, onConfirmed: confirmed, onCancel: () => setConfirming(null) }))] }));
    // Back from a provider that could not be added: said here, once.
    useEffect(() => {
        const url = new URL(window.location.href);
        if (url.searchParams.get("link") !== "failed")
            return;
        const why = url.searchParams.get("error");
        for (const name of ["link", "error", "error_description"])
            url.searchParams.delete(name);
        window.history.replaceState(null, "", url);
        const words = labels.account;
        const text = why === "account_already_linked_to_different_user"
            ? (words.linkTaken ?? DEFAULT_AUTH_LABELS.account.linkTaken)
            : (words.linkFailed ?? DEFAULT_AUTH_LABELS.account.linkFailed);
        // After this drawing: the address is only known in the browser.
        queueMicrotask(() => setProblem({ at: "methods", text }));
    }, [labels]);
    const loadPasskeys = useCallback(async () => {
        const { data } = await client.passkey.listUserPasskeys();
        setPasskeys(data ?? []);
    }, [client]);
    useEffect(() => {
        let alive = true;
        void client.passkey.listUserPasskeys().then(({ data }) => {
            if (alive)
                setPasskeys(data ?? []);
        });
        return () => {
            alive = false;
        };
    }, [client]);
    async function saveName(event) {
        event.preventDefault();
        begin();
        const { error: e } = await client.updateUser({ name: name.trim() });
        if (e)
            return fail("profile", e);
        setSaved(true);
        setBusy(false);
    }
    async function addEmail() {
        if (!client.changeEmail)
            return;
        setEmailConfirmationSent(false);
        begin();
        try {
            const { error } = await client.changeEmail({
                newEmail: newEmail.trim(),
                callbackURL: accountPath,
            });
            if (error)
                return fail("methods", error, () => void addEmail());
            setEmailConfirmationSent(true);
            setBusy(false);
        }
        catch {
            setProblem({ at: "methods", text: labels.errors.unavailable });
            setBusy(false);
        }
    }
    async function addPasswordByEmail() {
        if (!user.email || !client.requestPasswordReset)
            return;
        setPasswordLinkSent(false);
        begin();
        try {
            const { error } = await client.requestPasswordReset({
                email: user.email,
                redirectTo: signInPath,
            });
            if (error)
                return fail("methods", error);
            setPasswordLinkSent(true);
            setBusy(false);
        }
        catch {
            setProblem({ at: "methods", text: labels.errors.unavailable });
            setBusy(false);
        }
    }
    async function addPasskey() {
        const words = passkeyWords;
        begin();
        if (typeof window.PublicKeyCredential !== "function") {
            setProblem({ at: "passkeys", text: words.unsupported });
            setBusy(false);
            return;
        }
        const device = deviceName(navigator.userAgent, navigator.maxTouchPoints);
        const result = await client.passkey.addPasskey({
            name: device ? fill(words.name, device) : a.passkeyDefaultName,
            // Straight to the phone or the security key: this device has no place for one.
            ...(passkeyHere === false
                ? { authenticatorAttachment: "cross-platform" }
                : {}),
        });
        const e = result?.error;
        if (e) {
            const said = e.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED"
                ? words.exists
                : e.code === "ERROR_CEREMONY_ABORTED" ||
                    // What the browser answers when its window is closed or times out.
                    e.code === "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY"
                    ? words.cancelled
                    : null;
            if (!said)
                return fail("passkeys", e, () => void addPasskey());
            setProblem({ at: "passkeys", text: said });
            setBusy(false);
            return;
        }
        await loadPasskeys();
        setPasskeyAdded(true);
        setBusy(false);
    }
    async function removePasskey(id) {
        begin();
        const { error: e } = await client.passkey.deletePasskey({ id });
        if (e)
            return fail("passkeys", e, () => void removePasskey(id));
        await loadPasskeys();
        setBusy(false);
    }
    async function startTwoFactor() {
        begin();
        const { data, error: e } = await client.twoFactor.enable({
            password: password || undefined,
        });
        if (e)
            return fail("twoFactor", e, () => void startTwoFactor());
        if (!data || !("totpURI" in data))
            return fail("twoFactor", {});
        const setup = data;
        setTotp({ uri: setup.totpURI, backupCodes: setup.backupCodes });
        setBusy(false);
    }
    async function confirmTwoFactor(event) {
        event.preventDefault();
        begin();
        const { error: e } = await client.twoFactor.verifyTotp({
            code: code.replace(/\s+/g, ""),
        });
        if (e)
            return fail("twoFactor", e);
        setTwoFactor(true);
        setTotp(null);
        setCode("");
        setBusy(false);
    }
    async function stopTwoFactor() {
        begin();
        const { error: e } = await client.twoFactor.disable({
            password: password || undefined,
        });
        if (e)
            return fail("twoFactor", e, () => void stopTwoFactor());
        setTwoFactor(false);
        setBusy(false);
    }
    // The same request as the sign-in button for that provider (OidcButtons):
    // the shared sign-in is told which one, and goes straight there.
    async function link(way) {
        begin();
        const uiLocales = UI_LOCALES_PROVIDERS.includes(way.id)
            ? uiLocalesFor(locale)
            : undefined;
        const { error: e } = await client.linkSocial({
            provider: way.id,
            callbackURL: accountPath,
            errorCallbackURL: `${accountPath}${accountPath.includes("?") ? "&" : "?"}link=failed`,
            ...(uiLocales || way.hint
                ? {
                    additionalParams: {
                        ...(uiLocales ? { ui_locales: uiLocales } : {}),
                        ...(way.hint ? { idp_hint: way.hint } : {}),
                    },
                }
                : {}),
        });
        if (e)
            fail("methods", e, () => void link(way));
    }
    async function signOutOthers() {
        begin();
        const { error: e } = (await client.revokeOtherSessions?.()) ?? {};
        if (e)
            return fail("devices", e, () => void signOutOthers());
        setOthersOut(true);
        setBusy(false);
    }
    async function signOut() {
        await client.signOut();
        window.location.assign(homePath);
    }
    async function deleteAccount() {
        begin();
        const { error: e } = await client.deleteUser({
            password: password || undefined,
        });
        if (e)
            return fail("leave", e, () => void deleteAccount());
        window.location.assign(deletedPath ?? homePath);
    }
    // A row of the shared sign-in whose provider is not known keeps the general
    // name; every other way is one provider and is listed by its name.
    const methodName = (id) => id === "credential"
        ? a.methodPassword
        : id === "lightning"
            ? lightningWords(labels).name
            : id === "bitbaum-signin"
                ? signinButtonLabel(labels, signinProvidersBeside(methods.signinProviders, {
                    github: methods.github,
                }))
                : (providerName(id) ?? id);
    const [linkingLightning, setLinkingLightning] = useState(false);
    // The shared sign-in is one id for every provider behind it; the server
    // knows which one this person used (./ways). Until it answers, and for an
    // account from before it could say, the row keeps the general name.
    const [asked, setAsked] = useState([]);
    const given = knownWays !== undefined;
    useEffect(() => {
        if (given)
            return;
        let live = true;
        void client.ways
            ?.list()
            .then((r) => {
            if (live && r.data?.ways)
                setAsked(r.data.ways);
        })
            .catch(() => { });
        return () => {
            live = false;
        };
    }, [client, given]);
    const ways = knownWays ?? asked;
    const idps = idpByRow(linked, ways);
    const toLink = linkButtons(labels, methods, linked, ways);
    // A link to their address is a way in too; without it the list was empty for
    // everybody who signs in by nothing else.
    const byLink = methods.magicLink && user.email !== null;
    return (_jsxs("div", { className: c.stack, children: [!ownProfile && has("profile") && (_jsxs(Section, { title: a.profile, id: "acct-profile", classes: c, children: [picture && (_jsx(PictureField, { image: user.image ?? null, name: name, labels: labels, classes: c, onChange: async (image) => {
                            const { error: e } = await client.updateUser({ image });
                            return e
                                ? (authErrorText(labels, e) ?? labels.errors.generic)
                                : null;
                        } })), answer("profile"), _jsxs("form", { onSubmit: saveName, className: c.stack, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-display-name", className: c.label, children: labels.displayName }), _jsx("input", { id: "acct-display-name", className: c.input, maxLength: 80, value: name, onChange: (e) => {
                                            setName(e.target.value);
                                            setSaved(false);
                                        } })] }), _jsxs("dl", { className: c.hint, children: [_jsxs("div", { children: [_jsxs("dt", { style: { display: "inline" }, children: [labels.email, ": "] }), _jsxs("dd", { style: { display: "inline", margin: 0 }, children: [user.email ?? a.noEmail, user.email && !user.emailVerified && ` (${a.unverified})`] })] }), (a.roles[user.role] ?? user.role) && (_jsxs("div", { children: [_jsxs("dt", { style: { display: "inline" }, children: [a.role, ": "] }), _jsx("dd", { style: { display: "inline", margin: 0 }, children: a.roles[user.role] ?? user.role })] }))] }), _jsxs("div", { children: [_jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(a.save) }), " ", saved && _jsx("span", { role: "status", children: a.saved })] })] })] })), has("lives") && heteronyms && (_jsx(Section, { title: (typeof heteronyms === "object" && heteronyms.labels?.title) ||
                    heteronymLabelsFor(locale, typeof heteronyms === "object"
                        ? { informal: heteronyms.informal }
                        : undefined).title, id: "acct-lives", classes: c, children: _jsx(HeteronymPanel, { embedded: true, locale: locale, homePath: homePath, ...(typeof heteronyms === "object" ? heteronyms : {}) }) })), has("methods") && (_jsxs(Section, { title: a.methods, id: "acct-methods", classes: c, children: [(linked.length > 0 || byLink) && (_jsxs("ul", { className: "acct-auth-rows", children: [byLink && !linked.includes("credential") && (_jsx("li", { children: _jsxs("span", { className: "acct-auth-row-words", children: [_jsx("span", { children: labels.email }), _jsx("span", { className: "acct-auth-row-more", children: user.email })] }) })), linked.map((id, i) => {
                                const idp = idps[i];
                                const mark = knownProviderId(idp ?? providerName(id) ?? "");
                                return (_jsx("li", { children: _jsx("span", { className: "acct-auth-row-words", children: _jsxs("span", { className: "acct-auth-row-way", children: [mark && _jsx(ProviderMark, { id: mark }), idp ?? methodName(id)] }) }) }, `${id}:${i}`));
                            })] })), answer("methods"), linking &&
                        methods.emailChange &&
                        !user.email &&
                        client.changeEmail && (_jsxs("form", { className: c.stack, onSubmit: (event) => {
                            event.preventDefault();
                            void addEmail();
                        }, children: [_jsx("p", { className: c.hint, children: a.addEmailHint ?? DEFAULT_AUTH_LABELS.account.addEmailHint }), _jsxs("div", { className: c.field, children: [_jsx("label", { className: c.label, htmlFor: "acct-new-email", children: a.addEmail ?? DEFAULT_AUTH_LABELS.account.addEmail }), _jsx("input", { id: "acct-new-email", className: c.input, type: "email", autoComplete: "email", required: true, value: newEmail, onChange: (event) => {
                                            setNewEmail(event.target.value);
                                            setEmailConfirmationSent(false);
                                        } })] }), _jsx("button", { type: "submit", className: c.buttonQuiet, disabled: busy, children: a.sendEmailVerification ??
                                    DEFAULT_AUTH_LABELS.account.sendEmailVerification }), emailConfirmationSent && (_jsx("p", { role: "status", className: c.hint, children: a.emailVerificationSent ??
                                    DEFAULT_AUTH_LABELS.account.emailVerificationSent }))] })), linking &&
                        methods.password &&
                        methods.passwordReset &&
                        user.email &&
                        !linked.includes("credential") &&
                        client.requestPasswordReset && (_jsxs("div", { className: c.stack, children: [_jsx("button", { type: "button", className: c.buttonQuiet, disabled: busy, onClick: () => void addPasswordByEmail(), children: a.addPasswordByEmail ??
                                    DEFAULT_AUTH_LABELS.account.addPasswordByEmail }), passwordLinkSent && (_jsx("p", { role: "status", className: c.hint, children: a.passwordEmailSent ??
                                    DEFAULT_AUTH_LABELS.account.passwordEmailSent }))] })), _jsxs("div", { className: c.stack, children: [(linking ? toLink : []).map((way) => {
                                const mark = knownProviderId(way.hint ?? way.name);
                                return (_jsxs("button", { type: "button", className: c.buttonQuiet, onClick: () => link(way), disabled: busy, children: [mark && _jsx(ProviderMark, { id: mark }), unbroken(way.label)] }, way.key));
                            }), linking &&
                                methods.lightning &&
                                client.lightning &&
                                !linked.includes("lightning") &&
                                (linkingLightning ? (_jsx(LightningLogin, { client: client.lightning, labels: labels, classes: c, purpose: "link", onDone: () => window.location.reload(), onBack: () => setLinkingLightning(false) })) : (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: () => setLinkingLightning(true), disabled: busy, children: unbroken(fill(a.link, { method: lightningWords(labels).name })) }))), linking && moreWays && (_jsx(MoreWays, { methods: methods, labels: labels }))] })] })), has("passkeys") && (_jsxs(Section, { title: a.passkeys, id: "acct-passkeys", classes: c, children: [_jsx("p", { className: c.hint, children: passkeyHere === false
                            ? (passkeyWords.elsewhere ??
                                DEFAULT_AUTH_LABELS.passkey.elsewhere)
                            : a.passkeysLede }), passkeys && passkeys.length > 0 && (_jsx("ul", { className: "acct-auth-rows", children: passkeys.map((p) => (_jsxs("li", { children: [_jsxs("span", { className: "acct-auth-row-words", children: [_jsx("span", { children: p.name || a.passkeyDefaultName }), p.createdAt && (_jsx("time", { className: "acct-auth-row-more", dateTime: new Date(p.createdAt).toISOString(), children: new Date(p.createdAt).toLocaleDateString(locale, {
                                                dateStyle: "medium",
                                            }) }))] }), _jsx("button", { type: "button", className: "acct-auth-row-action", onClick: () => removePasskey(p.id), disabled: busy, children: unbroken(a.remove) })] }, p.id))) })), passkeyAdded && (_jsx("p", { className: c.hint, role: "status", children: labels.passkey?.added ?? DEFAULT_AUTH_LABELS.passkey.added })), answer("passkeys"), confirming?.at !== "passkeys" && (_jsx("button", { type: "button", className: passkeyHere === false ? c.buttonQuiet : c.button, onClick: addPasskey, disabled: busy, children: unbroken(passkeyHere === false
                            ? (passkeyWords.other ?? DEFAULT_AUTH_LABELS.passkey.other)
                            : a.addPasskey) }))] })), has("twoFactor") && (_jsxs(Section, { title: a.twoFactor, id: "acct-two-factor", classes: c, children: [_jsx("p", { className: c.hint, children: twoFactor ? a.twoFactorOn : a.twoFactorOff }), linked.includes("credential") && (_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-current-password", className: c.label, children: a.currentPassword }), _jsx("input", { id: "acct-current-password", type: "password", className: c.input, autoComplete: "current-password", value: password, onChange: (e) => setPassword(e.target.value), "aria-describedby": "acct-current-password-hint" }), _jsx("p", { id: "acct-current-password-hint", className: c.hint, children: a.currentPasswordHint })] })), answer("twoFactor"), confirming?.at === "twoFactor" ? null : totp ? (_jsxs("form", { onSubmit: confirmTwoFactor, className: c.stack, children: [_jsx("p", { className: c.notice, children: a.scan }), _jsx(QrCode, { text: totp.uri, title: a.scanQr ?? DEFAULT_AUTH_LABELS.account.scanQr }), secretOf(totp.uri) && (_jsxs("p", { className: c.hint, children: [a.secret ?? DEFAULT_AUTH_LABELS.account.secret, " ", _jsx("code", { className: "acct-auth-secret", children: secretOf(totp.uri) })] })), _jsx("a", { href: totp.uri, className: c.link, children: a.openAuthenticator }), _jsx("p", { className: c.hint, children: a.backupCodes }), _jsx("ul", { className: c.hint, children: totp.backupCodes.map((backup) => (_jsx("li", { children: _jsx("code", { children: backup }) }, backup))) }), _jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-totp", className: c.label, children: labels.totpCode }), _jsx("input", { id: "acct-totp", className: c.input, inputMode: "numeric", autoComplete: "one-time-code", value: code, onChange: (e) => setCode(e.target.value), required: true })] }), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(a.turnOn) })] })) : twoFactor ? (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: stopTwoFactor, disabled: busy, children: unbroken(a.turnOff) })) : (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: startTwoFactor, disabled: busy, children: unbroken(a.setUp) }))] })), has("devices") && client.revokeOtherSessions && (_jsxs(Section, { title: a.devices ?? DEFAULT_AUTH_LABELS.account.devices, id: "acct-devices", classes: c, children: [_jsx("p", { className: c.hint, role: othersOut ? "status" : undefined, children: othersOut
                            ? (a.othersSignedOut ??
                                DEFAULT_AUTH_LABELS.account.othersSignedOut)
                            : (a.devicesLede ?? DEFAULT_AUTH_LABELS.account.devicesLede) }), answer("devices"), !othersOut && confirming?.at !== "devices" && (_jsx("button", { type: "button", className: c.buttonQuiet, onClick: signOutOthers, disabled: busy, children: unbroken(a.signOutOthers ?? DEFAULT_AUTH_LABELS.account.signOutOthers) }))] })), has("leave") && (_jsx(Section, { title: a.leave, id: "acct-leave", classes: c, children: _jsxs("div", { className: c.stack, children: [_jsx("button", { type: "button", className: c.buttonQuiet, onClick: signOut, children: unbroken(a.signOut) }), answer("leave"), deletion ?? (_jsxs("details", { className: "acct-auth-more", children: [_jsxs("summary", { children: [_jsx("span", { children: a.delete }), _jsx("svg", { viewBox: "0 0 24 24", width: "18", height: "18", "aria-hidden": "true", focusable: "false", children: _jsx("path", { d: "M6 9l6 6 6-6", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round" }) })] }), _jsxs("div", { className: "acct-auth-more-body", children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-confirm-delete", className: c.label, children: fill(a.deleteConfirm, { word: a.deleteWord }) }), _jsx("input", { id: "acct-confirm-delete", className: c.input, value: confirmDelete, onChange: (e) => setConfirmDelete(e.target.value) })] }), _jsx("button", { type: "button", className: c.buttonQuiet, onClick: deleteAccount, disabled: busy ||
                                                confirmDelete.trim().toLowerCase() !==
                                                    a.deleteWord.toLowerCase(), children: unbroken(a.delete) })] })] }))] }) }))] }));
}
export { DEFAULT_AUTH_LABELS, authErrorText, fill, };
/**
 * Claiming an identity the product provisioned: a code or a claim link, an
 * email and a first password, sent to AccountKit's `/provision/claim` (the
 * server's `provisioning`). The server decides everything that matters: the
 * proof is taken once; an address already in use joins only on its own
 * password; a confirmed address of the identity must match. This form says
 * what happened in AccountKit's words and moves on: signed in, asked to
 * confirm the address, or asked to sign in for a second factor.
 */
export function ClaimForm({ client, labels = DEFAULT_AUTH_LABELS, classes, next, signInPath, signInLink, proof, }) {
    const c = merge(classes);
    const w = claimWords(labels);
    const [code, setCode] = useState(proof.kind === "code" ? (proof.initial ?? "") : "");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [outcome, setOutcome] = useState(null);
    const refusals = {
        CLAIM_INVALID: w.invalid,
        CLAIM_ALREADY_CLAIMED: w.alreadyClaimed,
        CLAIM_EMAIL_TAKEN: w.emailTaken,
        CLAIM_EMAIL_NEEDS_RECOVERY: w.emailNeedsRecovery,
        CLAIM_LINK_PASSWORD_MISMATCH: w.linkPasswordMismatch,
        CLAIM_VERIFIED_EMAIL_MISMATCH: w.verifiedEmailMismatch,
    };
    async function submit(event) {
        event.preventDefault();
        const credential = proof.kind === "given"
            ? proof.credential
            : `${proof.prefix ?? ""}${code.trim()}`;
        setBusy(true);
        setError(null);
        const answer = await post(client, "/provision/claim", {
            credential,
            email: email.trim(),
            password,
            callbackURL: next,
        });
        if (answer.ok) {
            const status = String(answer.data.status ?? "signed_in");
            if (status === "signed_in")
                return window.location.assign(next);
            setOutcome(status === "verify_email" ? "verify_email" : "sign_in");
            setBusy(false);
            return;
        }
        setBusy(false);
        setError(refusals[answer.code] ??
            (answer.status === 429
                ? labels.errors.rateLimited
                : answer.status === 400
                    ? w.emailInvalid
                    : answer.status === 0
                        ? labels.errors.unavailable
                        : labels.errors.generic));
    }
    if (outcome === "verify_email") {
        return (_jsxs("div", { className: c.stack, children: [_jsx("p", { className: c.notice, role: "status", children: fill(w.verifyEmail, { email: email.trim() }) }), _jsx("p", { className: c.hint, children: signInLink })] }));
    }
    if (outcome === "sign_in") {
        return (_jsxs("div", { className: c.stack, children: [_jsx("p", { className: c.notice, role: "status", children: w.signIn }), _jsx("button", { type: "button", className: c.button, onClick: () => window.location.assign(signInPath), children: unbroken(labels.signIn) })] }));
    }
    return (_jsxs("form", { onSubmit: submit, className: c.stack, children: [proof.kind === "code" && (_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-claim-code", className: c.label, children: proof.label }), _jsx("input", { id: "acct-claim-code", className: c.input, autoComplete: "off", autoCapitalize: proof.uppercase ? "characters" : undefined, spellCheck: false, placeholder: proof.placeholder, value: code, onChange: (e) => setCode(proof.uppercase ? e.target.value.toUpperCase() : e.target.value), required: true }), proof.hint && _jsx("p", { className: c.hint, children: proof.hint })] })), _jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-claim-email", className: c.label, children: labels.email }), _jsx("input", { id: "acct-claim-email", type: "email", className: c.input, autoComplete: "email", value: email, onChange: (e) => setEmail(e.target.value), required: true })] }), _jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-password", className: c.label, children: labels.password }), _jsx(PasswordField, { id: "acct-password", value: password, onChange: setPassword, classes: c, labels: labels })] }), _jsx(ErrorLine, { message: error, className: c.error }), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(w.submit) }), _jsxs("p", { className: c.hint, children: [labels.haveAccount, " ", signInLink] })] }));
}
//# sourceMappingURL=react.js.map