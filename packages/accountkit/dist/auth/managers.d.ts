import { type Role } from "./roles.js";
export { isNamedOwner, ownerNamed, type OwnerCandidate } from "./owner.js";
/** One parameterised statement, its rows back. `pg`: `(text, params) => pool.query(text, [...params]).then((r) => r.rows)`. */
export type Run = (text: string, params: readonly unknown[]) => Promise<readonly Record<string, unknown>[]>;
/** The roles that open the back office: the ones `isStaff` accepts. */
export type ManagerRole = Extract<Role, "admin" | "staff">;
export declare const MANAGER_ROLES: readonly ManagerRole[];
export declare const isManagerRole: (value: unknown) => value is ManagerRole;
export declare const INVITE_TTL_MS: number;
/** The actor of a change nobody signed in made (a deploy, the owner link). */
export declare const SYSTEM = "system";
export declare const ADMIN_ACTIONS: readonly ["invited", "accepted", "revoked", "removed", "made-admin", "first-admin"];
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
/** Who is asking. `role` is whatever the session says; it is checked, never trusted. */
export type Actor = {
    userId: string;
    role: unknown;
};
export type ManagerActor = {
    userId: string;
    role: ManagerRole;
};
export type Manager = {
    userId: string;
    name: string | null;
    email: string | null;
    role: ManagerRole;
};
export type PendingInvite = {
    /** A prefix of the hash: enough to cancel one, useless as a link. */
    id: string;
    role: ManagerRole;
    createdAt: string;
    expiresAt: string;
};
export type AdminEvent = {
    id: string;
    at: string;
    action: AdminAction;
    /** `users.id`, `system`, or what a deleted account leaves behind. */
    actor: string;
    /** A name to show: the account's name, else its address if mail reaches it, else none. */
    actorName: string | null;
    target: string | null;
    targetName: string | null;
    detail: string | null;
};
export type ManagerRefusalCode = "signed-out" | "not-a-manager" | "admin-only";
/** Thrown by `requireManager` and by every function here whose actor may not do what was asked. */
export declare class ManagerRefusal extends Error {
    readonly code: ManagerRefusalCode;
    constructor(code: ManagerRefusalCode);
}
/** Why `actor` may not do something that needs `min`, or null when they may. */
export declare function managerRefusal(actor: Actor | null | undefined, min?: ManagerRole): ManagerRefusalCode | null;
/**
 * The first line of every back-office server action: the actor, typed as a
 * manager, or a `ManagerRefusal`. Answer a refusal with 404 (the fleet
 * contract: everybody else gets 404 on back-office routes).
 */
export declare function requireManager(actor: Actor | null | undefined, min?: ManagerRole): ManagerActor;
/**
 * May `actor` remove `target`? For the screen (which rows get a button);
 * `remove` enforces the same rules again in its statement.
 */
export declare function mayRemove(actor: Actor, target: Manager, all: readonly Manager[]): boolean;
export type ManagerTableNames = {
    users: string;
    invites: string;
    events: string;
};
/** The names `createAuthTables(prefix)` and `createManagerTables(prefix)` (./schema) give their tables. */
export declare function managerTableNames(prefix?: string): ManagerTableNames;
export type ManagersOptions<U extends SessionUser = SessionUser> = {
    run: Run;
    /**
     * Table names, for a product whose account tables carry a prefix:
     * `managerTableNames("auth_")`. Default: `users`, `admin_invites`,
     * `admin_events`. `users` must be AccountKit's (its `id` is text, also with
     * `ids: "uuid"`).
     */
    tables?: Partial<ManagerTableNames>;
    /** How long an invitation stays open. Default: 7 days. */
    inviteTtlMs?: number;
    /**
     * The product's way to name its FIRST admin (an owner address in the
     * deploy's configuration, a signed owner link). Consulted only while no
     * admin exists; it names the first admin and nothing after.
     */
    isBootstrapAdmin?: (user: U) => boolean | Promise<boolean>;
};
/** What a session knows about the person: `getSession().user`. */
export type SessionUser = {
    id: string;
    role?: unknown;
};
export interface Managers<U extends SessionUser = SessionUser> {
    /** Everybody who can manage, admins first. */
    managers(): Promise<Manager[]>;
    /** Is there an admin at all? */
    hasAdmin(): Promise<boolean>;
    /**
     * The signed-in person as a manager, or null. The role decides; without
     * one, `isBootstrapAdmin` is asked, only while no admin exists. READ-ONLY:
     * safe in the header of every page. A failing bootstrap check is a no.
     */
    managerOf(user: U | null | undefined): Promise<ManagerActor | null>;
    /**
     * The first admin's way in becomes the role, once: true when this call made
     * `user` the admin. Does nothing once any admin exists.
     */
    claimFirstAdmin(user: U | null | undefined): Promise<boolean>;
    /**
     * A new invitation; the token is returned once and never stored. Admins
     * only (`ManagerRefusal` otherwise, also when the database no longer has
     * the actor as an admin). Put the token in a link whose page asks with
     * `peek` and accepts on POST.
     */
    invite(actor: Actor, role: ManagerRole, now?: Date): Promise<string>;
    /** Invitations still open, made by somebody who is still an admin. */
    pendingInvites(now?: Date): Promise<PendingInvite[]>;
    /** Cancel an open invitation by its `PendingInvite.id`. Admins only. True when one was cancelled. */
    revoke(actor: Actor, id: string): Promise<boolean>;
    /** What an open invitation offers, WITHOUT using it: for the page that asks before accepting. */
    peek(token: string, now?: Date): Promise<ManagerRole | null>;
    /**
     * Use an invitation: `userId` takes its role. Single use, in one statement,
     * so two people opening one link cannot both get in. Null for a link that
     * is unknown, used, expired, revoked, or whose inviter is no longer an
     * admin. An admin is never lowered by a link. `usedBy` is what the
     * invitation row records (default: `userId`).
     */
    accept(token: string, userId: string, options?: {
        now?: Date;
        usedBy?: string;
    }): Promise<ManagerRole | null>;
    /**
     * Take somebody's access away: they are a `customer` again and their open
     * invitations go with them. Admins only (`ManagerRefusal`). False when the
     * rules say no: yourself, the last admin, somebody who does not manage.
     */
    remove(actor: Actor, targetUserId: string): Promise<boolean>;
    /**
     * Make an account an admin WITHOUT asking who is calling: for a deploy
     * script and a verified owner link, never for a form or an action that
     * takes the user id from a request. `by` is who did it (`system` when
     * nobody says). True when the role changed.
     */
    makeAdmin(userId: string, by?: string): Promise<boolean>;
    /** The access history, newest first, with names for the People screen. */
    recentEvents(limit?: number): Promise<AdminEvent[]>;
}
export declare function createManagers<U extends SessionUser = SessionUser>(options: ManagersOptions<U>): Managers<U>;
//# sourceMappingURL=managers.d.ts.map