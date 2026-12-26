import {
  APIError,
  createAuthEndpoint,
  getSessionFromCtx,
  originCheckMiddleware,
} from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { z } from "zod";
import type { AccountWay } from "./ways-rows.js";

export type { AccountWay } from "./ways-rows.js";
export { idpByRow } from "./ways-rows.js";

/**
 * Which provider is behind each way in a person has.
 *
 * The shared sign-in is one provider id here ("bitbaum-signin") whether the
 * person came through Google or GitHub, so the account page could only say
 * "Google or GitHub" and nobody knew which of the two they were connected
 * with (tlonix.com, 2026-12-26). The shared sign-in now says so in the
 * id_token (`idp`, the provider's label).
 *
 * Provider tokens are never kept here (see the account hooks in ./server), and
 * that stays so. Of the id_token only that one label is kept, as `idp:Google`
 * in the account row's otherwise empty id-token column: no new column in any
 * product, and nothing that could act at the provider. An account from before
 * the claim has none until the person signs in again, and the page then keeps
 * the general label.
 */
const MARK = "idp:";

/** What is stored in place of an id_token: its provider label, or nothing. */
export function idpMark(idToken: unknown): string | null {
  const idp = idpOfIdToken(idToken);
  return idp ? `${MARK}${idp}` : null;
}

/** The label back out of the stored mark. */
export function idpOfMark(stored: unknown): string | undefined {
  if (typeof stored !== "string" || !stored.startsWith(MARK)) return undefined;
  const idp = stored.slice(MARK.length);
  return IDP_LABEL.test(idp) ? idp : undefined;
}

/** The label is shown on a page: letters, digits, spaces and a few marks, short. */
const IDP_LABEL = /^[\p{L}\p{N}][\p{L}\p{N} .+-]{0,31}$/u;

/**
 * The `idp` claim of an id_token, or undefined. The token was verified just
 * before (issuer and keys, see `oidcProvider`) and comes straight from that
 * exchange, so it is only decoded here.
 */
export function idpOfIdToken(token: unknown): string | undefined {
  if (typeof token !== "string") return undefined;
  const parts = token.split(".");
  if (parts.length !== 3) return undefined;
  try {
    const claims = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as { idp?: unknown };
    return typeof claims.idp === "string" && IDP_LABEL.test(claims.idp)
      ? claims.idp
      : undefined;
  } catch {
    return undefined;
  }
}

export function waysPlugin(): BetterAuthPlugin {
  return {
    id: "accountkit-ways",
    endpoints: {
      accountWays: createAuthEndpoint(
        "/account/ways",
        { method: "POST", use: [originCheckMiddleware], body: z.object({}) },
        async (ctx) => {
          const current = await getSessionFromCtx(ctx);
          if (!current) throw new APIError("UNAUTHORIZED");
          const accounts = await ctx.context.internalAdapter.findAccounts(
            current.user.id,
          );
          const ways: AccountWay[] = [];
          for (const account of accounts) {
            const idp = idpOfMark(account.idToken);
            ways.push({
              providerId: account.providerId,
              ...(idp ? { idp } : {}),
            });
          }
          return ctx.json({ ways });
        },
      ),
    },
  };
}
