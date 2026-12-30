/**
 * Browser-safe shared types and constants for Heteronyms.
 * Zero Node.js imports so React client bundles never pull in `node:crypto`.
 */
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
//# sourceMappingURL=types.js.map