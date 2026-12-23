/**
 * Who may manage a product, and how they come to (fleet AGENTS.md, "The back
 * office"). Access is the account's role in the product's `users` table:
 * `admin` runs the product, `staff` works in it (./roles). Everybody after the
 * first admin is invited from inside, by a single-use link that carries the
 * role; only the link's SHA-256 hash is stored, so a copy of the table opens
 * nothing.
 *
 * No React, no Next, no Drizzle: the product hands over one function that
 * runs a parameterised statement (`Run`), and every rule below is in the
 * statement that makes the change. Moved here from heidi
 * (`lib/domain/admin/people.ts` and `access.ts`) on 2026-11-30.
 *
 * WHAT THE STATEMENTS GUARANTEE
 * - Every function that changes access takes the ACTOR and checks it twice:
 *   the role the caller says they have, and the role the database has for
 *   them at that moment, inside the statement. A session that still says
 *   `admin` for somebody removed a minute ago changes nothing.
 * - Every change writes exactly one row to the access history, in the same
 *   statement as the change. A refused operation writes none.
 * - The last admin cannot be removed: the statement locks the managers' rows
 *   (in id order) before it counts the admins, so two admins removing each
 *   other at the same moment cannot leave none.
 */
import { createHash, randomBytes } from "node:crypto";
import { DEFAULT_ROLE, ROLES, isStaff } from "./roles.js";
export { isNamedOwner, ownerNamed } from "./owner.js";
export const MANAGER_ROLES = ROLES.filter((role) => isStaff(role));
export const isManagerRole = (value) => isStaff(value);
const ADMIN = "admin";
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** The actor of a change nobody signed in made (a deploy, the owner link). */
export const SYSTEM = "system";
export const ADMIN_ACTIONS = [
    "invited",
    "accepted",
    "revoked",
    "removed",
    "made-admin",
    "first-admin",
];
/** Thrown by `requireManager` and by every function here whose actor may not do what was asked. */
export class ManagerRefusal extends Error {
    code;
    constructor(code) {
        super(`back office: ${code}`);
        this.name = "ManagerRefusal";
        this.code = code;
    }
}
/** Why `actor` may not do something that needs `min`, or null when they may. */
export function managerRefusal(actor, min = "staff") {
    if (!actor || !actor.userId)
        return "signed-out";
    if (!isManagerRole(actor.role))
        return "not-a-manager";
    if (min === ADMIN && actor.role !== ADMIN)
        return "admin-only";
    return null;
}
/**
 * The first line of every back-office server action: the actor, typed as a
 * manager, or a `ManagerRefusal`. Answer a refusal with 404 (the fleet
 * contract: everybody else gets 404 on back-office routes).
 */
export function requireManager(actor, min = "staff") {
    const refused = managerRefusal(actor, min);
    if (refused)
        throw new ManagerRefusal(refused);
    return { userId: actor.userId, role: actor.role };
}
/**
 * May `actor` remove `target`? For the screen (which rows get a button);
 * `remove` enforces the same rules again in its statement.
 */
export function mayRemove(actor, target, all) {
    if (actor.role !== ADMIN || actor.userId === target.userId)
        return false;
    if (target.role === ADMIN && all.filter((m) => m.role === ADMIN).length <= 1)
        return false;
    return true;
}
/** The names `createAuthTables(prefix)` and `createManagerTables(prefix)` (./schema) give their tables. */
export function managerTableNames(prefix = "") {
    return {
        users: `${prefix}users`,
        invites: `${prefix}admin_invites`,
        events: `${prefix}admin_events`,
    };
}
const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;
/** A table name goes into the statement's text, so it is one plain identifier or nothing runs. */
function identifier(name, what) {
    if (typeof name !== "string" || name.length > 63 || !IDENTIFIER.test(name))
        throw new TypeError(`accountkit managers: ${what} table name must match ${IDENTIFIER} (63 characters at most)`);
    return `"${name}"`;
}
const hashOf = (token) => createHash("sha256").update(token).digest("hex");
const text = (v) => (v == null || v === "" ? null : String(v));
const iso = (v) => (v instanceof Date ? v : new Date(String(v))).toISOString();
export function createManagers(options) {
    const { run, isBootstrapAdmin } = options;
    const names = { ...managerTableNames(), ...options.tables };
    const U = identifier(names.users, "users");
    const I = identifier(names.invites, "invites");
    const E = identifier(names.events, "events");
    const ttl = options.inviteTtlMs ?? INVITE_TTL_MS;
    if (!Number.isFinite(ttl) || ttl <= 0)
        throw new TypeError("accountkit managers: inviteTtlMs must be positive");
    /** True for an inviter the database has as an admin right now. */
    const inviterIsAdmin = `exists (select 1 from ${U} u where u.id = i.invited_by and u.role = '${ADMIN}')`;
    const hasAdmin = async () => (await run(`select 1 from ${U} where role = '${ADMIN}' limit 1`, []))
        .length > 0;
    /** Never throws: this decides what a page header shows. */
    const bootstrap = async (user) => {
        if (!isBootstrapAdmin)
            return false;
        try {
            if (await hasAdmin())
                return false;
            return (await isBootstrapAdmin(user)) === true;
        }
        catch {
            return false;
        }
    };
    return {
        hasAdmin,
        async managers() {
            const rows = await run(`select id, name, email, role from ${U} where role = any($1::text[]) order by role, created_at, id`, [MANAGER_ROLES]);
            return rows.map((r) => ({
                userId: String(r.id),
                name: text(r.name),
                email: text(r.email),
                role: String(r.role),
            }));
        },
        async managerOf(user) {
            if (!user || !user.id)
                return null;
            if (isManagerRole(user.role))
                return { userId: user.id, role: user.role };
            return (await bootstrap(user)) ? { userId: user.id, role: ADMIN } : null;
        },
        async claimFirstAdmin(user) {
            if (!user || !user.id || isManagerRole(user.role))
                return false;
            if (!(await bootstrap(user)))
                return false;
            // "No admin exists" again, in the statement: the check above is a read.
            const changed = await run(`with changed as (update ${U} set role = '${ADMIN}' where id = $1::text
           and not exists (select 1 from ${U} where role = '${ADMIN}') returning id)
         insert into ${E} (actor, action, target, detail)
         select id, 'first-admin', id, '${ADMIN}' from changed returning id`, [user.id]);
            return changed.length > 0;
        },
        async invite(actor, role, now = new Date()) {
            const by = requireManager(actor, ADMIN);
            if (!isManagerRole(role))
                throw new TypeError("accountkit managers: not a manager role");
            const token = randomBytes(24).toString("base64url");
            const made = await run(`with made as (insert into ${I} (token_hash, role, invited_by, created_at, expires_at)
           select $1::text, $2::text, u.id, $4::timestamptz, $5::timestamptz from ${U} u
            where u.id = $3::text and u.role = '${ADMIN}' returning role, invited_by)
         insert into ${E} (actor, action, detail) select invited_by, 'invited', role from made returning id`, [
                hashOf(token),
                role,
                by.userId,
                now.toISOString(),
                new Date(now.getTime() + ttl).toISOString(),
            ]);
            // The session said admin and the database does not.
            if (made.length === 0)
                throw new ManagerRefusal("admin-only");
            return token;
        },
        async pendingInvites(now = new Date()) {
            const rows = await run(`select left(i.token_hash, 16) as id, i.role, i.created_at, i.expires_at from ${I} i
          where i.used_at is null and i.expires_at > $1::timestamptz and i.role = any($2::text[]) and ${inviterIsAdmin}
          order by i.created_at desc, i.token_hash`, [now.toISOString(), MANAGER_ROLES]);
            return rows.map((r) => ({
                id: String(r.id),
                role: String(r.role),
                createdAt: iso(r.created_at),
                expiresAt: iso(r.expires_at),
            }));
        },
        async revoke(actor, id) {
            const by = requireManager(actor, ADMIN);
            if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id))
                return false;
            // `target` is whose invitation it was; an id that matches nothing writes nothing.
            const gone = await run(`with gone as (delete from ${I} where left(token_hash, 16) = $1::text and used_at is null
           and exists (select 1 from ${U} a where a.id = $2::text and a.role = '${ADMIN}') returning role, invited_by)
         insert into ${E} (actor, action, target, detail) select $2::text, 'revoked', invited_by, role from gone returning id`, [id, by.userId]);
            return gone.length > 0;
        },
        async peek(token, now = new Date()) {
            if (!token || typeof token !== "string")
                return null;
            const [row] = await run(`select i.role from ${I} i where i.token_hash = $1::text and i.used_at is null
           and i.expires_at > $2::timestamptz and ${inviterIsAdmin}`, [hashOf(token), now.toISOString()]);
            return row && isManagerRole(row.role) ? row.role : null;
        },
        async accept(token, userId, { now = new Date(), usedBy } = {}) {
            if (!token || typeof token !== "string" || !userId)
                return null;
            // One statement: the link is used, the role is set and the history is
            // written together, or none of it. The inviter must still be an admin
            // (a link outlived the admin who made it, and a removed admin could let
            // themselves back in with one); the account must exist, so a link is
            // not burned on nobody; `is distinct from 'admin'` is what never lowers
            // an admin. The history says what the link carried, also when it
            // changed nothing (an admin opening a staff link stays an admin).
            const [taken] = await run(`with taken as (update ${I} i set used_by = $1::text, used_at = $2::timestamptz
            where i.token_hash = $3::text and i.used_at is null and i.expires_at > $2::timestamptz
              and i.role = any($5::text[]) and ${inviterIsAdmin}
              and exists (select 1 from ${U} p where p.id = $4::text)
            returning i.role),
          changed as (update ${U} p set role = taken.role from taken
            where p.id = $4::text and p.role is distinct from '${ADMIN}' returning p.id)
         insert into ${E} (actor, action, target, detail)
         select $4::text, 'accepted', $4::text, role from taken returning detail as role`, [
                usedBy || userId,
                now.toISOString(),
                hashOf(token),
                userId,
                MANAGER_ROLES,
            ]);
            return taken && isManagerRole(taken.role) ? taken.role : null;
        },
        async remove(actor, targetUserId) {
            const by = requireManager(actor, ADMIN);
            if (!targetUserId || targetUserId === by.userId)
                return false;
            // `locked` takes a row lock on every manager, in id order, before
            // anything is counted. A second removal running at the same moment
            // waits there, then sees the first one's result: an actor who is no
            // longer an admin, or one admin left. Their open invitations go with
            // them, in the same statement.
            const changed = await run(`with locked as (select id, role from ${U} where role = any($3::text[]) order by id for update),
          changed as (update ${U} u set role = $4::text from locked t
            where u.id = $1::text and t.id = u.id and $1::text <> $2::text
              and exists (select 1 from locked a where a.id = $2::text and a.role = '${ADMIN}')
              and (t.role <> '${ADMIN}' or (select count(*) from locked where role = '${ADMIN}') > 1)
            returning u.id, t.role as was),
          swept as (delete from ${I} where invited_by in (select id from changed) and used_at is null)
         insert into ${E} (actor, action, target, detail)
         select $2::text, 'removed', id, was from changed returning id`, [targetUserId, by.userId, MANAGER_ROLES, DEFAULT_ROLE]);
            return changed.length > 0;
        },
        async makeAdmin(userId, by) {
            if (!userId)
                return false;
            // `first-admin` when the product had no admin until now (the subselect
            // sees the table as it was before this statement), `made-admin`
            // otherwise; an account that already is one writes nothing.
            const changed = await run(`with changed as (update ${U} set role = '${ADMIN}' where id = $1::text and role is distinct from '${ADMIN}' returning id)
         insert into ${E} (actor, action, target, detail)
         select $2::text, case when exists (select 1 from ${U} where role = '${ADMIN}') then 'made-admin' else 'first-admin' end, id, '${ADMIN}'
           from changed returning id`, [userId, by || SYSTEM]);
            return changed.length > 0;
        },
        async recentEvents(limit = 30) {
            const shown = (alias) => `coalesce(nullif(${alias}.name, ''), case when ${alias}.email like '%.invalid' then null else ${alias}.email end)`;
            const rows = await run(`select e.id, e.at, e.action, e.actor, e.target, e.detail, ${shown("a")} as actor_name, ${shown("t")} as target_name
           from ${E} e left join ${U} a on a.id = e.actor left join ${U} t on t.id = e.target
          order by e.at desc, e.id limit $1::int`, [Math.max(1, Math.min(200, Math.floor(limit) || 30))]);
            return rows.map((r) => ({
                id: String(r.id),
                at: iso(r.at),
                action: String(r.action),
                actor: String(r.actor),
                actorName: text(r.actor_name),
                target: text(r.target),
                targetName: text(r.target_name),
                detail: text(r.detail),
            }));
        },
    };
}
//# sourceMappingURL=managers.js.map