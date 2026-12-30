/**
 * Cryptographic proofs and identifiers for heteronyms without a master number.
 *
 * Byte-for-byte compatible with the shared sign-in broker's pairwise subject
 * derivation (`OIDC Core 8.1`):
 *
 *   root:     base64( HMAC-SHA256( secret, "<sector>.<userId>" ) )
 *   life:     base64( HMAC-SHA256( secret, "<sector>.<userId>|persona|<lifeId>" ) )
 *
 * A life id lives in its own id space (`life_<uuid>`), so it can never equal a
 * user id and silently fall back to the root subject. Two apps see unlinkable
 * subjects for the same keeper, and two lives under one keeper are unlinkable
 * inside the same app.
 *
 * Per-scope nullifier (`personTag`) lets an organization enforce one vote per
 * keeper without learning who anyone is or linking members across organizations.
 */
import { createHmac } from "node:crypto";
export const LIFE_PREFIX = "life_";
const LIFE_ID = /^life_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Declared kind of a heteronym (self-declared; receiving parties decide what they accept). */
export const HETERONYM_KINDS = [
    "human",
    "agent",
    "robot",
    "organization",
    "other",
];
export function isLifeId(value) {
    return typeof value === "string" && LIFE_ID.test(value);
}
export function isHeteronymKind(value) {
    return (typeof value === "string" &&
        HETERONYM_KINDS.includes(value));
}
export function isRootPersona(userId, lifeId) {
    return lifeId === undefined || lifeId === userId;
}
export function pairwiseSubject({ secret, sector, userId, lifeId, }) {
    if (!secret || !sector || !userId) {
        throw new Error("pairwiseSubject: secret, sector and userId are required");
    }
    const root = `${sector}.${userId}`;
    let input = root;
    if (!isRootPersona(userId, lifeId)) {
        if (!isLifeId(lifeId)) {
            throw new Error(`pairwiseSubject: lifeId must be undefined, userId, or ${LIFE_PREFIX}<uuid>`);
        }
        input = `${root}|persona|${lifeId}`;
    }
    return createHmac("sha256", secret).update(input).digest("base64");
}
/** The sector of a client: the host of its redirect URI (port included). */
export function sectorOf(redirectUri) {
    return new URL(redirectUri).host;
}
/**
 * Per-scope nullifier for one-keeper-one-vote without a master number.
 * Two scopes produce unlinkable tags for the same keeper.
 */
export function personTag({ secret, holderUserId, scope, }) {
    if (!secret || !holderUserId || !scope) {
        throw new Error("personTag: secret, holderUserId and scope are required");
    }
    if (scope.includes("|") || holderUserId.includes("|")) {
        throw new Error("personTag: scope and holderUserId may not contain '|'");
    }
    return createHmac("sha256", secret)
        .update(`person-tag|${scope}|${holderUserId}`)
        .digest("base64url");
}
/** RFC 2606 unreachable address assigned to a heteronym created under a keeper. */
export const HETERONYM_EMAIL_DOMAIN = "heteronym.invalid";
export function heteronymPlaceholderEmail(lifeId) {
    if (!isLifeId(lifeId)) {
        throw new Error(`heteronymPlaceholderEmail: expected ${LIFE_PREFIX}<uuid>`);
    }
    return `${lifeId.replace("_", "-")}@${HETERONYM_EMAIL_DOMAIN}`;
}
export function isHeteronymPlaceholderEmail(email) {
    if (typeof email !== "string")
        return false;
    const trimmed = email.trim().toLowerCase();
    return trimmed.endsWith(".invalid");
}
//# sourceMappingURL=proofs.js.map