import type { BetterAuthPlugin } from "better-auth";
export type { AccountWay } from "./ways-rows.js";
export { idpByRow } from "./ways-rows.js";
/** What is stored in place of an id_token: its provider label, or nothing. */
export declare function idpMark(idToken: unknown): string | null;
/** The label back out of the stored mark. */
export declare function idpOfMark(stored: unknown): string | undefined;
/**
 * The `idp` claim of an id_token, or undefined. The token was verified just
 * before (issuer and keys, see `oidcProvider`) and comes straight from that
 * exchange, so it is only decoded here.
 */
export declare function idpOfIdToken(token: unknown): string | undefined;
export declare function waysPlugin(): BetterAuthPlugin;
//# sourceMappingURL=ways.d.ts.map