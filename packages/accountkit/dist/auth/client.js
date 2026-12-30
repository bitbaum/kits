import { passkeyClient } from "@better-auth/passkey/client";
import { emailOTPClient, magicLinkClient, twoFactorClient, } from "better-auth/client/plugins";
/** Lightning login's three calls (./lightning), for SignInForm and AccountPanel. */
export function lightningClient() {
    return {
        id: "accountkit-lightning",
        getActions: ($fetch) => ({
            lightning: {
                start: (purpose = "sign-in") => $fetch("/lightning/start", {
                    method: "POST",
                    body: { purpose },
                }),
                signIn: () => $fetch("/sign-in/lightning", {
                    method: "POST",
                    body: {},
                }),
                link: () => $fetch("/lightning/link", { method: "POST", body: {} }),
            },
        }),
    };
}
/**
 * The plugins the browser client needs, the same in every product:
 *
 *   import { createAuthClient } from "better-auth/react";
 *   import { authClientPlugins } from "@bitbaum/accountkit/auth/client";
 *   export const authClient = createAuthClient({ plugins: authClientPlugins() });
 *
 * The client itself is created by the product, because its fully inferred type
 * cannot be written into a published declaration file. It talks only to this
 * origin (/api/auth), which is all a strict CSP's `connect-src 'self'` allows.
 */
/** Which provider is behind each linked way (./ways), for AccountPanel. */
export function waysClient() {
    return {
        id: "accountkit-ways",
        getActions: ($fetch) => ({
            ways: {
                list: () => $fetch("/account/ways", { method: "POST", body: {} }),
            },
        }),
    };
}
/** Opt-in clear sign-in guidance (./identify), for SignInForm when `identify: "clear"`. */
export function identifyClient() {
    return {
        id: "accountkit-identify",
        getActions: ($fetch) => ({
            account: {
                identify: (input) => $fetch("/account/identify", {
                    method: "POST",
                    body: input,
                }),
            },
        }),
    };
}
export function authClientPlugins() {
    return [
        twoFactorClient(),
        passkeyClient(),
        magicLinkClient(),
        emailOTPClient(),
        lightningClient(),
        waysClient(),
        identifyClient(),
    ];
}
//# sourceMappingURL=client.js.map