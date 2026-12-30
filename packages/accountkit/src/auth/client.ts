import { passkeyClient } from "@better-auth/passkey/client";
import {
  emailOTPClient,
  magicLinkClient,
  twoFactorClient,
} from "better-auth/client/plugins";
/**
 * The one call the plugin makes, typed by shape. Naming better-auth's own
 * fetch type here wrote it into the published declaration, and a
 * product whose better-auth resolved another copy of better-auth's fetch could no
 * longer pass authClientPlugins() to createAuthClient (0.26.0).
 */
type PluginFetch = (
  path: string,
  options: { method: "POST"; body: object },
) => Promise<unknown>;

type Fetched<T> = Promise<{
  data: T | null;
  error: { code?: string; message?: string; status?: number } | null;
}>;

/** Lightning login's three calls (./lightning), for SignInForm and AccountPanel. */
export function lightningClient() {
  return {
    id: "accountkit-lightning",
    getActions: ($fetch: PluginFetch) => ({
      lightning: {
        start: (purpose: "sign-in" | "link" = "sign-in") =>
          $fetch("/lightning/start", {
            method: "POST",
            body: { purpose },
          }) as Fetched<{ k1: string; lnurl: string }>,
        signIn: () =>
          $fetch("/sign-in/lightning", {
            method: "POST",
            body: {},
          }) as Fetched<{
            status: "pending" | "signed-in";
            twoFactorRedirect?: boolean;
          }>,
        link: () =>
          $fetch("/lightning/link", { method: "POST", body: {} }) as Fetched<{
            status: "pending" | "linked";
          }>,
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
    getActions: ($fetch: PluginFetch) => ({
      ways: {
        list: () =>
          $fetch("/account/ways", { method: "POST", body: {} }) as Fetched<{
            ways: { providerId: string; idp?: string }[];
          }>,
      },
    }),
  };
}

/** Opt-in clear sign-in guidance (./identify), for SignInForm when `identify: "clear"`. */
export function identifyClient() {
  return {
    id: "accountkit-identify",
    getActions: ($fetch: PluginFetch) => ({
      account: {
        identify: (input: { email: string }) =>
          $fetch("/account/identify", {
            method: "POST",
            body: input,
          }) as Fetched<{
            exists: boolean;
            hasPassword: boolean;
            hasProvider: boolean;
          }>,
      },
    }),
  };
}

export function authClientPlugins(): [
  ReturnType<typeof twoFactorClient>,
  ReturnType<typeof passkeyClient>,
  ReturnType<typeof magicLinkClient>,
  ReturnType<typeof emailOTPClient>,
  ReturnType<typeof lightningClient>,
  ReturnType<typeof waysClient>,
  ReturnType<typeof identifyClient>,
] {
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
