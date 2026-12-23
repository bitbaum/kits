const list = (value) => (value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
/** Does this deployment name an owner at all? */
export function ownerNamed(env = process.env) {
    return (list(env.OWNER_ACTOR_IDS).length > 0 || list(env.OWNER_EMAILS).length > 0);
}
/** Is this person the owner the deployment names? */
export function isNamedOwner(who, env = process.env) {
    if (!who)
        return false;
    const ids = list(env.OWNER_ACTOR_IDS);
    if (who.id && ids.includes(who.id))
        return true;
    if (who.actorId && ids.includes(who.actorId))
        return true;
    const email = who.email?.trim().toLowerCase();
    if (!email || who.emailVerified !== true)
        return false;
    return list(env.OWNER_EMAILS).some((o) => o.toLowerCase() === email);
}
//# sourceMappingURL=owner.js.map