import { createAuthEndpoint, originCheckMiddleware } from "better-auth/api";
import type { BetterAuthPlugin } from "better-auth";
import { z } from "zod";

/**
 * Opt-in clear sign-in guidance (`identify: "clear"` on `createAuthInstance` /
 * `createAuthRuntime`).
 *
 * Consumer products (Heidi, Loki, OrangeCat, Solon) want to tell a person
 * plainly whether their email is unregistered ("No account with that address
 * yet — create one?") or has no password set (provider-first account), instead
 * of forcing them to guess passwords behind a cryptic "Invalid email or
 * password" error.
 *
 * Sensitive-membership products (clinics, legal aid, AOZ) leave `identify` at
 * its default (`"strict"`), so this route is not mounted at all (404).
 *
 * Even in `"clear"` mode, this endpoint is rate-limited in the strict
 * `credential` bucket (10 per 15 minutes per proxy hop) and returns ONLY
 * booleans — never a name, user id, or provider list.
 */
export interface IdentifyResult {
  exists: boolean;
  hasPassword: boolean;
  hasProvider: boolean;
}

export function identifyPlugin(): BetterAuthPlugin {
  return {
    id: "accountkit-identify",
    endpoints: {
      accountIdentify: createAuthEndpoint(
        "/account/identify",
        {
          method: "POST",
          use: [originCheckMiddleware],
          body: z.object({ email: z.string().trim().email().max(254) }),
        },
        async (ctx) => {
          const email = ctx.body.email.trim().toLowerCase();
          const found = await ctx.context.internalAdapter.findUserByEmail(
            email,
            { includeAccounts: true },
          );
          if (!found) {
            const result: IdentifyResult = {
              exists: false,
              hasPassword: false,
              hasProvider: false,
            };
            return ctx.json(result);
          }
          const accounts = found.accounts ?? [];
          const hasPassword = accounts.some(
            (a) =>
              a.providerId === "credential" &&
              typeof a.password === "string" &&
              a.password.length > 0,
          );
          const hasProvider = accounts.some(
            (a) => a.providerId !== "credential",
          );
          const result: IdentifyResult = {
            exists: true,
            hasPassword,
            hasProvider,
          };
          return ctx.json(result);
        },
      ),
    },
  };
}
