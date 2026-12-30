/**
 * Browser-safe shared types and constants for Heteronyms.
 * Zero Node.js imports so React client bundles never pull in `node:crypto`.
 */
export declare const LIFE_PREFIX = "life_";
/** Declared kind of a heteronym (self-declared; receiving parties decide what they accept). */
export declare const HETERONYM_KINDS: readonly ["human", "agent", "robot", "organization", "other"];
export type HeteronymKind = (typeof HETERONYM_KINDS)[number];
export declare function isLifeId(value: unknown): value is string;
export declare function isHeteronymKind(value: unknown): value is HeteronymKind;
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
//# sourceMappingURL=types.d.ts.map