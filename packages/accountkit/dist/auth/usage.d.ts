/**
 * Everybody with an account, for the back office's Numbers screen
 * (`@bitbaum/adminkit/numbers`): when they joined, how they sign in and when
 * they were last here, from the account tables every product has. Nothing is
 * stored for it. What people DO in a product is the product's own query.
 *
 * `lastSeen` is the newest sign-in still kept. A session holds its last use
 * only, to the day, and is gone after sign-out: it says who is here now and
 * must not be read as a history.
 */
import type { Run } from "./managers.js";
export type AccountPerson = {
    id: string;
    joined: Date;
    lastSeen: Date | null;
    /** The way in they set up first: "Google", "Passkey", "Password", "Email link". */
    via: string;
    name: string | null;
    email: string | null;
};
export type AccountUsage = {
    people: AccountPerson[];
    /** Admins and staff: their own use is not customers' use. */
    team: string[];
};
export type AccountUsageOptions = {
    /** The tables' name prefix, as given to `createAuthTables`. */
    prefix?: string;
    /** `false`: names and addresses are never read (the product's privacy text says so). */
    who?: boolean;
    /** Names for the product's own providers, by provider id. */
    providers?: Readonly<Record<string, string>>;
};
export declare function accountUsage(run: Run, { prefix, who, providers }?: AccountUsageOptions): Promise<AccountUsage>;
//# sourceMappingURL=usage.d.ts.map