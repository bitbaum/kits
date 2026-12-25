"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { DEFAULT_AUTH_LABELS, authErrorText, fill, } from "./labels.js";
import { LightningLogin, lightningWords } from "./lightning-login.js";
import { unbroken } from "./unbroken.js";
/**
 * Codes the server answers when a change asks for a younger session than this
 * one (15 minutes, ./server `freshAge`).
 */
export function needsFreshSession(error) {
    return (error?.code === "SESSION_NOT_FRESH" ||
        error?.code === "SESSION_IS_NOT_FRESH" ||
        error?.code === "SESSION_EXPIRED");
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
export function ConfirmIdentity({ client, methods, labels, classes: c, email, linked, hasPasskey, accountPath, signInPath, onConfirmed, onCancel, }) {
    const words = { ...DEFAULT_AUTH_LABELS.confirm, ...labels.confirm };
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);
    const [sent, setSent] = useState(null);
    const [code, setCode] = useState("");
    const [password, setPassword] = useState("");
    const [lightning, setLightning] = useState(false);
    /** One way in: its call, and what its answer means. */
    async function by(way, call) {
        setBusy(true);
        setError(null);
        const answer = (await call().catch(() => ({ error: {} })));
        if (answer?.error) {
            setError(authErrorText(labels, answer.error));
            setBusy(false);
            return;
        }
        const data = answer?.data;
        if (data &&
            typeof data === "object" &&
            "twoFactorRedirect" in data &&
            data.twoFactorRedirect) {
            // The second factor has one screen, the sign-in page's.
            window.location.assign(`${signInPath}?twoFactor=1&next=${encodeURIComponent(accountPath)}`);
            return;
        }
        onConfirmed(way);
    }
    async function sendCode() {
        if (!email)
            return;
        setBusy(true);
        setError(null);
        const { data, error: e } = await client.signIn.magicLink({
            email,
            callbackURL: accountPath,
            errorCallbackURL: `${signInPath}?method=magic-link&next=${encodeURIComponent(accountPath)}`,
        });
        setBusy(false);
        if (e)
            return setError(authErrorText(labels, e));
        setSent(client.signIn.emailOtp && data && "code" in data && data.code === true
            ? "code"
            : "link");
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
            label: labels.withGithub ?? DEFAULT_AUTH_LABELS.withGithub,
            on: Boolean(methods.github) && linked.includes("github"),
        },
    ].filter((way) => way.on);
    const byPassword = methods.password && linked.includes("credential") && email !== null;
    if (lightning && client.lightning)
        return (_jsx("div", { className: "acct-auth-confirm", children: _jsx(LightningLogin, { client: client.lightning, labels: labels, classes: c, purpose: "sign-in", onDone: () => onConfirmed("other"), onBack: () => setLightning(false) }) }));
    return (_jsxs("div", { className: "acct-auth-confirm", role: "group", "aria-label": words.title, tabIndex: -1, 
        // What was pressed is replaced by this: the reader is taken to it.
        ref: (el) => {
            if (el && !el.contains(document.activeElement))
                el.focus();
        }, children: [_jsx("p", { className: "acct-auth-confirm-title", children: words.title }), _jsx("p", { className: c.hint, children: words.why }), _jsx("p", { role: "alert", className: c.error, hidden: !error, children: error }), sent === "link" && (_jsx("p", { className: c.notice, role: "status", children: fill(labels.checkInbox, { email: email ?? "" }) })), sent === "code" ? (_jsxs("form", { className: c.stack, onSubmit: (event) => {
                    event.preventDefault();
                    void by("other", () => client.signIn.emailOtp({
                        email: email,
                        otp: code.replace(/\s+/g, ""),
                    }));
                }, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-confirm-code", className: c.label, children: fill(words.code, { email: email ?? "" }) }), _jsx("input", { id: "acct-confirm-code", className: c.input, inputMode: "numeric", autoComplete: "one-time-code", pattern: "[0-9 ]*", maxLength: 7, value: code, onChange: (e) => setCode(e.target.value), autoFocus: true, required: true })] }), _jsx("button", { type: "submit", className: c.button, disabled: busy, children: unbroken(labels.verify) })] })) : (_jsxs("div", { className: c.stack, children: [hasPasskey && methods.passkey && (_jsx("button", { type: "button", className: c.button, disabled: busy, onClick: () => by("passkey", () => client.signIn.passkey()), children: unbroken(words.withPasskey) })), byPassword && (_jsxs("form", { className: c.stack, onSubmit: (event) => {
                            event.preventDefault();
                            void by("other", () => client.signIn.email({ email: email, password }));
                        }, children: [_jsxs("div", { className: c.field, children: [_jsx("label", { htmlFor: "acct-confirm-password", className: c.label, children: labels.password }), _jsx("input", { id: "acct-confirm-password", type: "password", className: c.input, autoComplete: "current-password", value: password, onChange: (e) => setPassword(e.target.value), required: true })] }), _jsx("button", { type: "submit", className: c.buttonQuiet, disabled: busy, children: unbroken(labels.verify) })] })), methods.magicLink && email && sent === null && (_jsx("button", { type: "button", className: hasPasskey ? c.buttonQuiet : c.button, disabled: busy, onClick: sendCode, children: unbroken(fill(words.byEmail, { email })) })), redirects.map((way) => (_jsx("button", { type: "button", className: c.buttonQuiet, disabled: busy, onClick: async () => {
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
                        }, children: unbroken(way.label) }, way.id))), methods.lightning &&
                        client.lightning &&
                        linked.includes("lightning") && (_jsx("button", { type: "button", className: c.buttonQuiet, disabled: busy, onClick: () => setLightning(true), children: unbroken(lightningWords(labels).withLightning) }))] })), _jsx("button", { type: "button", className: c.textAction, onClick: onCancel, children: unbroken(words.cancel) })] }));
}
//# sourceMappingURL=confirm.js.map