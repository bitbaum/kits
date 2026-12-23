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
import { DEFAULT_ROLE, ROLES, isStaff, type Role } from "./roles.js";

export { isNamedOwner, ownerNamed, type OwnerCandidate } from "./owner.js";

/** One parameterised statement, its rows back. `pg`: `(text, params) => pool.query(text, [...params]).then((r) => r.rows)`. */
export type Run = (
  text: string,
  params: readonly unknown[],
) => Promise<readonly Record<string, unknown>[]>;

/** The roles that open the back office: the ones `isStaff` accepts. */
export type ManagerRole = Extract<Role, "admin" | "staff">;
export const MANAGER_ROLES: readonly ManagerRole[] = ROLES.filter(
  (role): role is ManagerRole => isStaff(role),
);
export const isManagerRole = (value: unknown): value is ManagerRole =>
  isStaff(value);

const ADMIN: ManagerRole = "admin";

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
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

/** Who is asking. `role` is whatever the session says; it is checked, never trusted. */
export type Actor = { userId: string; role: unknown };
export type ManagerActor = { userId: string; role: ManagerRole };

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

// ── The guard ──────────────────────────────────────────────────────────────

export type ManagerRefusalCode = "signed-out" | "not-a-manager" | "admin-only";

/** Thrown by `requireManager` and by every function here whose actor may not do what was asked. */
export class ManagerRefusal extends Error {
  readonly code: ManagerRefusalCode;
  constructor(code: ManagerRefusalCode) {
    super(`back office: ${code}`);
    this.name = "ManagerRefusal";
    this.code = code;
  }
}

/** Why `actor` may not do something that needs `min`, or null when they may. */
export function managerRefusal(
  actor: Actor | null | undefined,
  min: ManagerRole = "staff",
): ManagerRefusalCode | null {
  if (!actor || !actor.userId) return "signed-out";
  if (!isManagerRole(actor.role)) return "not-a-manager";
  if (min === ADMIN && actor.role !== ADMIN) return "admin-only";
  return null;
}

/**
 * The first line of every back-office server action: the actor, typed as a
 * manager, or a `ManagerRefusal`. Answer a refusal with 404 (the fleet
 * contract: everybody else gets 404 on back-office routes).
 */
export function requireManager(
  actor: Actor | null | undefined,
  min: ManagerRole = "staff",
): ManagerActor {
  const refused = managerRefusal(actor, min);
  if (refused) throw new ManagerRefusal(refused);
  return { userId: actor!.userId, role: actor!.role as ManagerRole };
}

/**
 * May `actor` remove `target`? For the screen (which rows get a button);
 * `remove` enforces the same rules again in its statement.
 */
export function mayRemove(
  actor: Actor,
  target: Manager,
  all: readonly Manager[],
): boolean {
  if (actor.role !== ADMIN || actor.userId === target.userId) return false;
  if (target.role === ADMIN && all.filter((m) => m.role === ADMIN).length <= 1)
    return false;
  return true;
}

// ── Tables ─────────────────────────────────────────────────────────────────

export type ManagerTableNames = {
  users: string;
  invites: string;
  events: string;
};

/** The names `createAuthTables(prefix)` and `createManagerTables(prefix)` (./schema) give their tables. */
export function managerTableNames(prefix = ""): ManagerTableNames {
  return {
    users: `${prefix}users`,
    invites: `${prefix}admin_invites`,
    events: `${prefix}admin_events`,
  };
}

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/** A table name goes into the statement's text, so it is one plain identifier or nothing runs. */
function identifier(name: unknown, what: string): string {
  if (typeof name !== "string" || name.length > 63 || !IDENTIFIER.test(name))
    throw new TypeError(
      `accountkit managers: ${what} table name must match ${IDENTIFIER} (63 characters at most)`,
    );
  return `"${name}"`;
}

// ── The functions ──────────────────────────────────────────────────────────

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
export type SessionUser = { id: string; role?: unknown };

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
  accept(
    token: string,
    userId: string,
    options?: { now?: Date; usedBy?: string },
  ): Promise<ManagerRole | null>;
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

const hashOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const text = (v: unknown) => (v == null || v === "" ? null : String(v));
const iso = (v: unknown) =>
  (v instanceof Date ? v : new Date(String(v))).toISOString();

export function createManagers<U extends SessionUser = SessionUser>(
  options: ManagersOptions<U>,
): Managers<U> {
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

  const hasAdmin = async () =>
    (await run(`select 1 from ${U} where role = '${ADMIN}' limit 1`, []))
      .length > 0;

  /** Never throws: this decides what a page header shows. */
  const bootstrap = async (user: U): Promise<boolean> => {
    if (!isBootstrapAdmin) return false;
    try {
      if (await hasAdmin()) return false;
      return (await isBootstrapAdmin(user)) === true;
    } catch {
      return false;
    }
  };

  return {
    hasAdmin,

    async managers() {
      const rows = await run(
        `select id, name, email, role from ${U} where role = any($1::text[]) order by role, created_at, id`,
        [MANAGER_ROLES],
      );
      return rows.map((r) => ({
        userId: String(r.id),
        name: text(r.name),
        email: text(r.email),
        role: String(r.role) as ManagerRole,
      }));
    },

    async managerOf(user) {
      if (!user || !user.id) return null;
      if (isManagerRole(user.role)) return { userId: user.id, role: user.role };
      return (await bootstrap(user)) ? { userId: user.id, role: ADMIN } : null;
    },

    async claimFirstAdmin(user) {
      if (!user || !user.id || isManagerRole(user.role)) return false;
      if (!(await bootstrap(user))) return false;
      // "No admin exists" again, in the statement: the check above is a read.
      const changed = await run(
        `with changed as (update ${U} set role = '${ADMIN}' where id = $1::text
           and not exists (select 1 from ${U} where role = '${ADMIN}') returning id)
         insert into ${E} (actor, action, target, detail)
         select id, 'first-admin', id, '${ADMIN}' from changed returning id`,
        [user.id],
      );
      return changed.length > 0;
    },

    async invite(actor, role, now = new Date()) {
      const by = requireManager(actor, ADMIN);
      if (!isManagerRole(role))
        throw new TypeError("accountkit managers: not a manager role");
      const token = randomBytes(24).toString("base64url");
      const made = await run(
        `with made as (insert into ${I} (token_hash, role, invited_by, created_at, expires_at)
           select $1::text, $2::text, u.id, $4::timestamptz, $5::timestamptz from ${U} u
            where u.id = $3::text and u.role = '${ADMIN}' returning role, invited_by)
         insert into ${E} (actor, action, detail) select invited_by, 'invited', role from made returning id`,
        [
          hashOf(token),
          role,
          by.userId,
          now.toISOString(),
          new Date(now.getTime() + ttl).toISOString(),
        ],
      );
      // The session said admin and the database does not.
      if (made.length === 0) throw new ManagerRefusal("admin-only");
      return token;
    },

    async pendingInvites(now = new Date()) {
      const rows = await run(
        `select left(i.token_hash, 16) as id, i.role, i.created_at, i.expires_at from ${I} i
          where i.used_at is null and i.expires_at > $1::timestamptz and i.role = any($2::text[]) and ${inviterIsAdmin}
          order by i.created_at desc, i.token_hash`,
        [now.toISOString(), MANAGER_ROLES],
      );
      return rows.map((r) => ({
        id: String(r.id),
        role: String(r.role) as ManagerRole,
        createdAt: iso(r.created_at),
        expiresAt: iso(r.expires_at),
      }));
    },

    async revoke(actor, id) {
      const by = requireManager(actor, ADMIN);
      if (typeof id !== "string" || !/^[0-9a-f]{16}$/.test(id)) return false;
      // `target` is whose invitation it was; an id that matches nothing writes nothing.
      const gone = await run(
        `with gone as (delete from ${I} where left(token_hash, 16) = $1::text and used_at is null
           and exists (select 1 from ${U} a where a.id = $2::text and a.role = '${ADMIN}') returning role, invited_by)
         insert into ${E} (actor, action, target, detail) select $2::text, 'revoked', invited_by, role from gone returning id`,
        [id, by.userId],
      );
      return gone.length > 0;
    },

    async peek(token, now = new Date()) {
      if (!token || typeof token !== "string") return null;
      const [row] = await run(
        `select i.role from ${I} i where i.token_hash = $1::text and i.used_at is null
           and i.expires_at > $2::timestamptz and ${inviterIsAdmin}`,
        [hashOf(token), now.toISOString()],
      );
      return row && isManagerRole(row.role) ? row.role : null;
    },

    async accept(token, userId, { now = new Date(), usedBy } = {}) {
      if (!token || typeof token !== "string" || !userId) return null;
      // One statement: the link is used, the role is set and the history is
      // written together, or none of it. The inviter must still be an admin
      // (a link outlived the admin who made it, and a removed admin could let
      // themselves back in with one); the account must exist, so a link is
      // not burned on nobody; `is distinct from 'admin'` is what never lowers
      // an admin. The history says what the link carried, also when it
      // changed nothing (an admin opening a staff link stays an admin).
      const [taken] = await run(
        `with taken as (update ${I} i set used_by = $1::text, used_at = $2::timestamptz
            where i.token_hash = $3::text and i.used_at is null and i.expires_at > $2::timestamptz
              and i.role = any($5::text[]) and ${inviterIsAdmin}
              and exists (select 1 from ${U} p where p.id = $4::text)
            returning i.role),
          changed as (update ${U} p set role = taken.role from taken
            where p.id = $4::text and p.role is distinct from '${ADMIN}' returning p.id)
         insert into ${E} (actor, action, target, detail)
         select $4::text, 'accepted', $4::text, role from taken returning detail as role`,
        [
          usedBy || userId,
          now.toISOString(),
          hashOf(token),
          userId,
          MANAGER_ROLES,
        ],
      );
      return taken && isManagerRole(taken.role) ? taken.role : null;
    },

    async remove(actor, targetUserId) {
      const by = requireManager(actor, ADMIN);
      if (!targetUserId || targetUserId === by.userId) return false;
      // `locked` takes a row lock on every manager, in id order, before
      // anything is counted. A second removal running at the same moment
      // waits there, then sees the first one's result: an actor who is no
      // longer an admin, or one admin left. Their open invitations go with
      // them, in the same statement.
      const changed = await run(
        `with locked as (select id, role from ${U} where role = any($3::text[]) order by id for update),
          changed as (update ${U} u set role = $4::text from locked t
            where u.id = $1::text and t.id = u.id and $1::text <> $2::text
              and exists (select 1 from locked a where a.id = $2::text and a.role = '${ADMIN}')
              and (t.role <> '${ADMIN}' or (select count(*) from locked where role = '${ADMIN}') > 1)
            returning u.id, t.role as was),
          swept as (delete from ${I} where invited_by in (select id from changed) and used_at is null)
         insert into ${E} (actor, action, target, detail)
         select $2::text, 'removed', id, was from changed returning id`,
        [targetUserId, by.userId, MANAGER_ROLES, DEFAULT_ROLE],
      );
      return changed.length > 0;
    },

    async makeAdmin(userId, by) {
      if (!userId) return false;
      // `first-admin` when the product had no admin until now (the subselect
      // sees the table as it was before this statement), `made-admin`
      // otherwise; an account that already is one writes nothing.
      const changed = await run(
        `with changed as (update ${U} set role = '${ADMIN}' where id = $1::text and role is distinct from '${ADMIN}' returning id)
         insert into ${E} (actor, action, target, detail)
         select $2::text, case when exists (select 1 from ${U} where role = '${ADMIN}') then 'made-admin' else 'first-admin' end, id, '${ADMIN}'
           from changed returning id`,
        [userId, by || SYSTEM],
      );
      return changed.length > 0;
    },

    async recentEvents(limit = 30) {
      const shown = (alias: string) =>
        `coalesce(nullif(${alias}.name, ''), case when ${alias}.email like '%.invalid' then null else ${alias}.email end)`;
      const rows = await run(
        `select e.id, e.at, e.action, e.actor, e.target, e.detail, ${shown("a")} as actor_name, ${shown("t")} as target_name
           from ${E} e left join ${U} a on a.id = e.actor left join ${U} t on t.id = e.target
          order by e.at desc, e.id limit $1::int`,
        [Math.max(1, Math.min(200, Math.floor(limit) || 30))],
      );
      return rows.map((r) => ({
        id: String(r.id),
        at: iso(r.at),
        action: String(r.action) as AdminAction,
        actor: String(r.actor),
        actorName: text(r.actor_name),
        target: text(r.target),
        targetName: text(r.target_name),
        detail: text(r.detail),
      }));
    },
  };
}
