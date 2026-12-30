/**
 * Heteronyms (circles of independent identities under one keeper).
 *
 * Implements the shared identity model across bitbaum products (ADR-0014 and
 * fleet/docs/morulia.md):
 *
 * - An identity is a full, separate user row on an unreachable `.invalid`
 *   address with its own `life_<uuid>` id. Nothing public on the identity
 *   references its keeper.
 * - One-level circles only: a keeper holds identities; an identity never holds
 *   another identity, and a keeper never becomes an identity.
 * - Any active member of a circle may switch to any other active member.
 * - D6a permanent independence: once an identity gets its own login/email
 *   (`markIndependent`), `lost_circle_at` is stamped forever and it can no
 *   longer see, switch into, or sign out the circle.
 * - D9 atomic handover: a single-use token (stored as SHA-256) transfers an
 *   identity to a new person's email, cutting the link and stripping every
 *   prior session and login provider before setting the new address.
 * - D6 circle sign-out: ending sessions across the circle revokes every active
 *   member's sessions together.
 * - Honest disclosure: `sameKeeper(a, b)` answers whether two identities share
 *   an active keeper without revealing the keeper or any sibling names.
 *
 * No React, no Next, no Drizzle runtime: pass one parameterised SQL runner
 * (`Run`), exactly like `@bitbaum/accountkit/auth/managers`.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { AccountSwitchTarget } from "../AccountMenu.js";
import { DEFAULT_ROLE } from "../auth/roles.js";
import {
  HETERONYM_KINDS,
  LIFE_PREFIX,
  heteronymPlaceholderEmail,
  isHeteronymKind,
  isHeteronymPlaceholderEmail,
  isLifeId,
  type HeteronymKind,
} from "./proofs.js";

export {
  HETERONYM_EMAIL_DOMAIN,
  HETERONYM_KINDS,
  LIFE_PREFIX,
  heteronymPlaceholderEmail,
  isHeteronymKind,
  isHeteronymPlaceholderEmail,
  isLifeId,
  isRootPersona,
  pairwiseSubject,
  personTag,
  sectorOf,
  type HeteronymKind,
  type PairwiseSubjectInput,
  type PersonTagInput,
} from "./proofs.js";

export type Run = (
  text: string,
  params: readonly unknown[],
) => Promise<readonly Record<string, unknown>[]>;

export const MAX_HETERONYMS = 25;
export const HANDOVER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const HETERONYM_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export type HeteronymRefusalCode =
  | "signed-out"
  | "not-holder"
  | "not-in-circle"
  | "self-target"
  | "lost-circle"
  | "limit-reached"
  | "holder-needs-email"
  | "already-an-identity"
  | "invalid-input"
  | "handover-invalid"
  | "email-taken";

export class HeteronymRefusal extends Error {
  readonly code: HeteronymRefusalCode;
  constructor(code: HeteronymRefusalCode, detail?: string) {
    super(detail ? `heteronyms: ${code} (${detail})` : `heteronyms: ${code}`);
    this.name = "HeteronymRefusal";
    this.code = code;
  }
}

export interface HeteronymTables {
  users: string;
  sessions: string;
  accounts: string;
  links: string;
  handovers: string;
}

const IDENT = /^[a-z_][a-z0-9_]*$/;

function tableName(name: string): string {
  if (!IDENT.test(name)) {
    throw new Error(`heteronyms: invalid table name "${name}"`);
  }
  return name;
}

export function heteronymTableNames(prefix = ""): HeteronymTables {
  return {
    users: tableName(`${prefix}users`),
    sessions: tableName(`${prefix}sessions`),
    accounts: tableName(`${prefix}accounts`),
    links: tableName(`${prefix}identity_links`),
    handovers: tableName(`${prefix}identity_handovers`),
  };
}

export interface CircleMember {
  id: string;
  /** `life_<uuid>` for a heteronym; null for the root keeper. */
  lifeId: string | null;
  name: string;
  image: string | null;
  kind: HeteronymKind;
  /** Private note visible only to this circle (never exposed publicly). */
  note: string | null;
  disclosed: boolean;
  isHolder: boolean;
  isCurrent: boolean;
}

export interface CreateHeteronymInput {
  name: string;
  kind?: HeteronymKind;
  note?: string | null;
  image?: string | null;
  /** Optional explicit user id (defaults to a random UUID). */
  id?: string;
  now?: Date;
}

export interface SwitchDecision {
  allowed: boolean;
  code?: HeteronymRefusalCode;
  target?: CircleMember;
}

export interface SwitchedSession {
  sessionId: string;
  token: string;
  expiresAt: Date;
  target: CircleMember;
}

export interface HandoverOffer {
  token: string;
  expiresAt: Date;
}

export interface HandoverPreview {
  identityUserId: string;
  lifeId: string;
  name: string;
  image: string | null;
  kind: HeteronymKind;
  expiresAt: Date;
}

export interface AcceptedHandover {
  userId: string;
  email: string;
  name: string;
}

export interface CreateHeteronymsOptions {
  run: Run;
  tables?: HeteronymTables;
  maxIdentities?: number;
  handoverTtlMs?: number;
}

const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  if (!email || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (isHeteronymPlaceholderEmail(email)) return null;
  return email;
}

function rowToMember(
  row: Record<string, unknown>,
  callerUserId: string,
): CircleMember {
  const id = String(row.id);
  const rawKind = row.kind;
  return {
    id,
    lifeId: typeof row.life_id === "string" ? row.life_id : null,
    name: typeof row.name === "string" ? row.name : "",
    image: typeof row.image === "string" && row.image ? row.image : null,
    kind: isHeteronymKind(rawKind) ? rawKind : "human",
    note: typeof row.note === "string" && row.note ? row.note : null,
    disclosed: Boolean(row.disclosed),
    isHolder: Boolean(row.is_holder),
    isCurrent: id === callerUserId,
  };
}

/**
 * Convert a circle into the exact `AccountTarget[]` shape that `AccountMenu`'s
 * `accounts` prop renders: excludes the active identity, never includes an
 * email address, and attaches optional unread/waiting counts.
 */
export function toAccountTargets(
  circle: readonly CircleMember[],
  waiting?: Readonly<Record<string, number>>,
  holderNote = "Main account",
): AccountSwitchTarget[] {
  return circle
    .filter((m) => !m.isCurrent)
    .map((m) => {
      const count = waiting?.[m.id];
      return {
        id: m.id,
        user: {
          name: m.name || null,
          image: m.image,
        },
        note: m.note ?? (m.isHolder ? holderNote : undefined),
        ...(typeof count === "number" && count > 0 ? { waiting: count } : {}),
      };
    });
}

export function createHeteronyms(options: CreateHeteronymsOptions) {
  const { run } = options;
  const t = options.tables ?? heteronymTableNames();
  const maxIdentities = options.maxIdentities ?? MAX_HETERONYMS;
  const handoverTtlMs = options.handoverTtlMs ?? HANDOVER_TTL_MS;

  /** Resolve a caller's active root holder id, or null if standalone/lost-circle. */
  async function resolveCircleRoot(
    userId: string,
  ): Promise<
    | { state: "holder"; holderId: string }
    | { state: "identity"; holderId: string }
    | { state: "lost-circle" }
    | { state: "missing" }
  > {
    const rows = await run(
      `select u.id, l.holder_user_id, l.lost_circle_at
         from ${t.users} u
         left join ${t.links} l on l.identity_user_id = u.id
        where u.id = $1`,
      [userId],
    );
    const row = rows[0];
    if (!row) return { state: "missing" };
    if (typeof row.holder_user_id === "string") {
      if (row.lost_circle_at !== null && row.lost_circle_at !== undefined) {
        return { state: "lost-circle" };
      }
      return { state: "identity", holderId: row.holder_user_id };
    }
    return { state: "holder", holderId: userId };
  }

  async function loadActiveCircle(
    holderId: string,
    callerUserId: string,
  ): Promise<CircleMember[]> {
    const rows = await run(
      `select u.id, u.name, u.image,
              null::text as life_id,
              'human'::text as kind,
              null::text as note,
              false as disclosed,
              true as is_holder,
              u.created_at as sort_at
         from ${t.users} u
        where u.id = $1
       union all
       select u.id, u.name, u.image,
              l.life_id,
              l.kind,
              l.note,
              l.disclosed,
              false as is_holder,
              l.created_at as sort_at
         from ${t.links} l
         join ${t.users} u on u.id = l.identity_user_id
        where l.holder_user_id = $1
          and l.lost_circle_at is null
        order by is_holder desc, sort_at asc`,
      [holderId],
    );
    return rows.map((row) => rowToMember(row, callerUserId));
  }

  async function create(
    holderUserId: string,
    input: CreateHeteronymInput,
  ): Promise<CircleMember> {
    if (!holderUserId) throw new HeteronymRefusal("signed-out");
    const name = input.name?.trim() ?? "";
    if (!name || name.length > 120) {
      throw new HeteronymRefusal("invalid-input", "name must be 1..120 chars");
    }
    const kind = input.kind ?? "human";
    if (!isHeteronymKind(kind)) {
      throw new HeteronymRefusal(
        "invalid-input",
        `kind must be one of ${HETERONYM_KINDS.join(", ")}`,
      );
    }
    const note = input.note ? input.note.trim().slice(0, 80) : null;
    const image = input.image ? input.image.trim() : null;
    const now = input.now ?? new Date();

    const holderRows = await run(
      `select u.id, u.email, l.holder_user_id as parent_holder
         from ${t.users} u
         left join ${t.links} l on l.identity_user_id = u.id
        where u.id = $1`,
      [holderUserId],
    );
    const holder = holderRows[0];
    if (!holder) throw new HeteronymRefusal("signed-out");
    if (holder.parent_holder) {
      throw new HeteronymRefusal(
        "already-an-identity",
        "only a root account can hold heteronyms",
      );
    }
    if (
      typeof holder.email !== "string" ||
      !holder.email.includes("@") ||
      isHeteronymPlaceholderEmail(holder.email)
    ) {
      throw new HeteronymRefusal(
        "holder-needs-email",
        "add a real email address before creating heteronyms",
      );
    }

    const countRows = await run(
      `select count(*)::int as n from ${t.links} where holder_user_id = $1`,
      [holderUserId],
    );
    const count = Number(countRows[0]?.n ?? 0);
    if (count >= maxIdentities) {
      throw new HeteronymRefusal("limit-reached");
    }

    const lifeId = `${LIFE_PREFIX}${randomUUID()}`;
    const identityUserId = input.id ?? randomUUID();
    if (identityUserId === holderUserId) {
      throw new HeteronymRefusal("self-target");
    }
    const placeholder = heteronymPlaceholderEmail(lifeId);

    await run(
      `insert into ${t.users} (id, name, email, email_verified, image, role, two_factor_enabled, created_at, updated_at)
       values ($1, $2, $3, false, $4, $5, false, $6, $6)`,
      [identityUserId, name, placeholder, image, DEFAULT_ROLE, now],
    );
    await run(
      `insert into ${t.links} (identity_user_id, holder_user_id, life_id, kind, note, disclosed, created_at)
       values ($1, $2, $3, $4, $5, false, $6)`,
      [identityUserId, holderUserId, lifeId, kind, note, now],
    );

    return {
      id: identityUserId,
      lifeId,
      name,
      image,
      kind,
      note,
      disclosed: false,
      isHolder: false,
      isCurrent: false,
    };
  }

  async function circleOf(callerUserId: string): Promise<CircleMember[]> {
    if (!callerUserId) return [];
    const resolved = await resolveCircleRoot(callerUserId);
    if (resolved.state === "missing") return [];
    if (resolved.state === "lost-circle") {
      const selfRows = await run(
        `select u.id, u.name, u.image, l.life_id, l.kind, l.note, l.disclosed, false as is_holder
           from ${t.users} u
           join ${t.links} l on l.identity_user_id = u.id
          where u.id = $1`,
        [callerUserId],
      );
      return selfRows.map((row) => rowToMember(row, callerUserId));
    }
    return loadActiveCircle(resolved.holderId, callerUserId);
  }

  async function canSwitch(
    callerUserId: string,
    targetUserId: string,
  ): Promise<SwitchDecision> {
    if (!callerUserId) return { allowed: false, code: "signed-out" };
    if (callerUserId === targetUserId) {
      return { allowed: false, code: "self-target" };
    }
    const resolved = await resolveCircleRoot(callerUserId);
    if (resolved.state === "missing") {
      return { allowed: false, code: "signed-out" };
    }
    if (resolved.state === "lost-circle") {
      return { allowed: false, code: "lost-circle" };
    }
    const circle = await loadActiveCircle(resolved.holderId, callerUserId);
    const target = circle.find((m) => m.id === targetUserId);
    if (!target) return { allowed: false, code: "not-in-circle" };
    return { allowed: true, target };
  }

  async function switchSession(
    callerUserId: string,
    targetUserId: string,
    opts: {
      currentSessionId?: string;
      ttlMs?: number;
      now?: Date;
    } = {},
  ): Promise<SwitchedSession> {
    const decision = await canSwitch(callerUserId, targetUserId);
    if (!decision.allowed || !decision.target) {
      throw new HeteronymRefusal(decision.code ?? "not-in-circle");
    }
    const now = opts.now ?? new Date();
    const expiresAt = new Date(
      now.getTime() + (opts.ttlMs ?? HETERONYM_SESSION_TTL_MS),
    );
    const sessionId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    await run(
      `insert into ${t.sessions} (id, expires_at, token, ip_address, user_agent, user_id, created_at, updated_at)
       values ($1, $2, $3, null, null, $4, $5, $5)`,
      [sessionId, expiresAt, token, targetUserId, now],
    );
    if (opts.currentSessionId) {
      await run(`delete from ${t.sessions} where id = $1 and user_id = $2`, [
        opts.currentSessionId,
        callerUserId,
      ]);
    }
    return { sessionId, token, expiresAt, target: decision.target };
  }

  /**
   * Honest disclosure check (EU/Swiss self-review rule): answers whether two
   * distinct users share an active keeper without revealing the keeper or any
   * sibling names.
   */
  async function sameKeeper(
    userIdA: string,
    userIdB: string,
  ): Promise<{ sameKeeper: boolean }> {
    if (!userIdA || !userIdB || userIdA === userIdB) {
      return { sameKeeper: false };
    }
    const [a, b] = await Promise.all([
      resolveCircleRoot(userIdA),
      resolveCircleRoot(userIdB),
    ]);
    if (
      (a.state !== "holder" && a.state !== "identity") ||
      (b.state !== "holder" && b.state !== "identity")
    ) {
      return { sameKeeper: false };
    }
    return { sameKeeper: a.holderId === b.holderId };
  }

  /**
   * D6a permanent boundary: once an identity gets its own password, passkey, or
   * deliverable address, stamp `lost_circle_at` so it stands alone forever.
   */
  async function markIndependent(
    identityUserId: string,
    opts: { now?: Date } = {},
  ): Promise<{ marked: boolean }> {
    const now = opts.now ?? new Date();
    const rows = await run(
      `update ${t.links}
          set lost_circle_at = coalesce(lost_circle_at, $2)
        where identity_user_id = $1
        returning identity_user_id`,
      [identityUserId, now],
    );
    await run(`delete from ${t.handovers} where identity_user_id = $1`, [
      identityUserId,
    ]);
    return { marked: rows.length > 0 };
  }

  /** D6: sign out every active member of the caller's circle together. */
  async function signOutCircle(
    callerUserId: string,
  ): Promise<{ sessionsEnded: number; members: string[] }> {
    if (!callerUserId) throw new HeteronymRefusal("signed-out");
    const resolved = await resolveCircleRoot(callerUserId);
    if (resolved.state === "missing") throw new HeteronymRefusal("signed-out");
    if (resolved.state === "lost-circle") {
      throw new HeteronymRefusal("lost-circle");
    }
    const circle = await loadActiveCircle(resolved.holderId, callerUserId);
    const members = circle.map((m) => m.id);
    const deleted = await run(
      `delete from ${t.sessions} where user_id = any($1::text[]) returning id`,
      [members],
    );
    return { sessionsEnded: deleted.length, members };
  }

  /** Only the holder may delete an owned identity (never self or holder). */
  async function deleteIdentity(
    holderUserId: string,
    identityUserId: string,
  ): Promise<void> {
    if (!holderUserId) throw new HeteronymRefusal("signed-out");
    if (holderUserId === identityUserId) {
      throw new HeteronymRefusal("self-target");
    }
    const owned = await run(
      `select identity_user_id from ${t.links}
        where identity_user_id = $1
          and holder_user_id = $2
          and lost_circle_at is null`,
      [identityUserId, holderUserId],
    );
    if (owned.length === 0) throw new HeteronymRefusal("not-holder");
    await run(`delete from ${t.users} where id = $1`, [identityUserId]);
  }

  /** D9: create a single-use handover link (only SHA-256 stored). */
  async function offerHandover(
    holderUserId: string,
    identityUserId: string,
    opts: { now?: Date } = {},
  ): Promise<HandoverOffer> {
    if (!holderUserId) throw new HeteronymRefusal("signed-out");
    const owned = await run(
      `select identity_user_id from ${t.links}
        where identity_user_id = $1
          and holder_user_id = $2
          and lost_circle_at is null`,
      [identityUserId, holderUserId],
    );
    if (owned.length === 0) throw new HeteronymRefusal("not-holder");

    const now = opts.now ?? new Date();
    const expiresAt = new Date(now.getTime() + handoverTtlMs);
    const token = randomBytes(32).toString("base64url");
    const hash = sha256(token);

    await run(`delete from ${t.handovers} where identity_user_id = $1`, [
      identityUserId,
    ]);
    await run(
      `insert into ${t.handovers} (token_hash, identity_user_id, offered_by, created_at, expires_at)
       values ($1, $2, $3, $4, $5)`,
      [hash, identityUserId, holderUserId, now, expiresAt],
    );
    return { token, expiresAt };
  }

  /** Preview a handover offer without consuming it (safe on GET). */
  async function peekHandover(
    token: string,
    opts: { now?: Date } = {},
  ): Promise<HandoverPreview | null> {
    if (!token || token.length < 16) return null;
    const now = opts.now ?? new Date();
    const rows = await run(
      `select h.identity_user_id, h.expires_at, l.life_id, l.kind, u.name, u.image
         from ${t.handovers} h
         join ${t.links} l on l.identity_user_id = h.identity_user_id
         join ${t.users} u on u.id = h.identity_user_id
        where h.token_hash = $1
          and h.expires_at > $2
          and l.lost_circle_at is null`,
      [sha256(token), now],
    );
    const row = rows[0];
    if (!row || !isLifeId(row.life_id)) return null;
    return {
      identityUserId: String(row.identity_user_id),
      lifeId: row.life_id,
      name: typeof row.name === "string" ? row.name : "",
      image: typeof row.image === "string" && row.image ? row.image : null,
      kind: isHeteronymKind(row.kind) ? row.kind : "human",
      expiresAt: new Date(String(row.expires_at)),
    };
  }

  async function cancelHandover(
    holderUserId: string,
    identityUserId: string,
  ): Promise<{ cancelled: boolean }> {
    if (!holderUserId) throw new HeteronymRefusal("signed-out");
    const rows = await run(
      `delete from ${t.handovers}
        where identity_user_id = $1 and offered_by = $2
        returning token_hash`,
      [identityUserId, holderUserId],
    );
    return { cancelled: rows.length > 0 };
  }

  /**
   * D9 atomic acceptance in the exact safety order:
   * 1. Validate email (real address, not `.invalid`) and check availability BEFORE mutating.
   * 2. Atomically spend the handover offer (`DELETE ... RETURNING`).
   * 3. Cut `identity_links` and strip every prior session and linked provider account.
   * 4. Assign the recipient's email (and optional name).
   */
  async function acceptHandover(
    token: string,
    input: { email: string; name?: string; now?: Date },
  ): Promise<AcceptedHandover> {
    const email = normalizeEmail(input.email);
    if (!email) {
      throw new HeteronymRefusal(
        "invalid-input",
        "recipient must provide a deliverable email address",
      );
    }
    const now = input.now ?? new Date();
    const hash = sha256(token);

    const preview = await peekHandover(token, { now });
    if (!preview) throw new HeteronymRefusal("handover-invalid");

    const taken = await run(
      `select id from ${t.users} where lower(email) = $1 and id <> $2`,
      [email, preview.identityUserId],
    );
    if (taken.length > 0) throw new HeteronymRefusal("email-taken");

    // Atomic single-use claim prevents concurrent double acceptance.
    const spent = await run(
      `delete from ${t.handovers}
        where token_hash = $1 and expires_at > $2
        returning identity_user_id`,
      [hash, now],
    );
    if (spent.length === 0) throw new HeteronymRefusal("handover-invalid");
    const identityUserId = String(spent[0]!.identity_user_id);

    // Cut the keeper link BEFORE setting the recipient's email so a failure
    // can never leave a handed-over account one switch away from its former keeper.
    await run(`delete from ${t.links} where identity_user_id = $1`, [
      identityUserId,
    ]);
    await run(`delete from ${t.sessions} where user_id = $1`, [identityUserId]);
    await run(`delete from ${t.accounts} where user_id = $1`, [identityUserId]);

    const nextName = input.name?.trim() || preview.name;
    await run(
      `update ${t.users}
          set email = $2,
              email_verified = false,
              name = $3,
              updated_at = $4
        where id = $1`,
      [identityUserId, email, nextName, now],
    );

    return { userId: identityUserId, email, name: nextName };
  }

  return {
    create,
    circleOf,
    canSwitch,
    switchSession,
    sameKeeper,
    markIndependent,
    signOutCircle,
    deleteIdentity,
    offerHandover,
    peekHandover,
    cancelHandover,
    acceptHandover,
  };
}
