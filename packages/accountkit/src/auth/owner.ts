/**
 * The first admin, named by the deployment. Moved here from heidi
 * (`lib/domain/owner/gate.ts`) when a second product needed it.
 *
 *   OWNER_ACTOR_IDS   account ids, comma separated. Nobody else can claim an
 *                     id, so this is the stronger of the two.
 *   OWNER_EMAILS      addresses, comma separated. Counted ONLY when the
 *                     account's address is confirmed: an account works before
 *                     that, so an unconfirmed address proves nothing about
 *                     who typed it.
 *
 * Hand it to `createManagers` as `isBootstrapAdmin`, which asks it only while
 * no admin exists: it names the first admin and nobody after. With neither
 * name set there is no owner, and the back office is closed to everybody.
 */
export type OwnerCandidate = {
  id?: string | null;
  actorId?: string | null;
  email?: string | null;
  emailVerified?: boolean | null;
};

type Env = Readonly<Record<string, string | undefined>>;

const list = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** Does this deployment name an owner at all? */
export function ownerNamed(env: Env = process.env): boolean {
  return (
    list(env.OWNER_ACTOR_IDS).length > 0 || list(env.OWNER_EMAILS).length > 0
  );
}

/** Is this person the owner the deployment names? */
export function isNamedOwner(
  who: OwnerCandidate | null | undefined,
  env: Env = process.env,
): boolean {
  if (!who) return false;
  const ids = list(env.OWNER_ACTOR_IDS);
  if (who.id && ids.includes(who.id)) return true;
  if (who.actorId && ids.includes(who.actorId)) return true;
  const email = who.email?.trim().toLowerCase();
  if (!email || who.emailVerified !== true) return false;
  return list(env.OWNER_EMAILS).some((o) => o.toLowerCase() === email);
}
