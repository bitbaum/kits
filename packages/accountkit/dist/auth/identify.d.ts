import type { BetterAuthPlugin } from "better-auth";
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
export declare function identifyPlugin(): BetterAuthPlugin;
//# sourceMappingURL=identify.d.ts.map