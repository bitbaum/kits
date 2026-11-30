/**
 * Who can manage a product, as the People screen is given it. The shapes are
 * the ones `@bitbaum/accountkit/auth/managers` returns (its `Manager`,
 * `PendingInvite` and `AdminEvent` are assignable to these; `test/types`
 * compiles that), written again here because that module also holds the
 * statements and imports `node:crypto`: a screen must not depend on it.
 */
export type ManagerRole = 'admin' | 'staff';

/** Who is looking. `role` is whatever the session says. */
export type Actor = { userId: string; role: unknown };

export type Manager = {
  userId: string;
  name: string | null;
  email: string | null;
  role: ManagerRole;
};

export type PendingInvite = {
  /** What the `revoke` action is given back. Never the link itself. */
  id: string;
  role: ManagerRole;
  /** ISO. */
  expiresAt: string;
};

export const ACCESS_ACTIONS = [
  'invited',
  'accepted',
  'revoked',
  'removed',
  'made-admin',
  'first-admin',
] as const;
export type AccessAction = (typeof ACCESS_ACTIONS)[number];

export type AccessEvent = {
  id: string;
  /** ISO. */
  at: string;
  action: AccessAction;
  actorName: string | null;
  targetName: string | null;
};

/**
 * May `actor` remove `target`? For the screen (which rows get a button); the
 * product's `remove` action enforces the rules again. The same rules as
 * accountkit's `mayRemove`, compared case by case in `test/people.test.js`:
 * only an admin removes, nobody removes themselves, and the last admin stays.
 */
export function mayRemove(actor: Actor, target: Manager, all: readonly Manager[]): boolean {
  if (actor.role !== 'admin' || actor.userId === target.userId) return false;
  if (target.role === 'admin' && all.filter((m) => m.role === 'admin').length <= 1) return false;
  return true;
}

/** The name to show for an account: its name, else its address if mail reaches it, else null. */
export function accountName(account: {
  name?: string | null;
  email?: string | null;
}): string | null {
  const name = account.name?.trim();
  if (name) return name;
  const email = account.email?.trim();
  return email && !email.endsWith('.invalid') ? email : null;
}
