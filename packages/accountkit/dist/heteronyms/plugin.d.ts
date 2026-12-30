import type { BetterAuthPlugin } from "better-auth";
import { type HeteronymTables, type Run } from "./index.js";
/**
 * Better Auth server plugin for Heteronyms (circles of independent identities
 * under one keeper).
 *
 * Mounts under `/api/auth/heteronyms/*`:
 * - `GET  /heteronyms/circle`          — list members & switch targets
 * - `POST /heteronyms/create`          — create a new life under the keeper
 * - `POST /heteronyms/switch`          — switch active browser session atomically
 * - `POST /heteronyms/remove`          — delete a life owned by the keeper
 * - `POST /heteronyms/handover/offer`  — create a single-use handover token
 * - `POST /heteronyms/handover/cancel` — cancel an open handover token
 * - `GET  /heteronyms/handover/peek`   — preview a handover without spending it
 * - `POST /heteronyms/handover/accept` — D9 atomic handover acceptance
 * - `POST /heteronyms/sign-out-all`    — D6 sign out every active life in circle
 */
export interface HeteronymsPluginOptions {
    run: Run;
    tables?: Partial<HeteronymTables>;
    maxHeteronyms?: number;
    handoverTtlMs?: number;
}
export declare function heteronymsPlugin(options: HeteronymsPluginOptions): BetterAuthPlugin;
//# sourceMappingURL=plugin.d.ts.map