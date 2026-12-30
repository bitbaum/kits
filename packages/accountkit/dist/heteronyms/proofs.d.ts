import { HETERONYM_KINDS, LIFE_PREFIX, isHeteronymKind, isLifeId, type HeteronymKind } from "./types.js";
export { HETERONYM_KINDS, LIFE_PREFIX, isHeteronymKind, isLifeId, type HeteronymKind, };
export declare function isRootPersona(userId: string, lifeId: string | undefined): boolean;
export interface PairwiseSubjectInput {
    secret: string;
    /** The relying party's host, e.g. "heidi.orangecat.ch". */
    sector: string;
    /** The root keeper's user id. */
    userId: string;
    /** A life under this keeper: `life_<uuid>`. Undefined or `userId` = root. */
    lifeId?: string;
}
export declare function pairwiseSubject({ secret, sector, userId, lifeId, }: PairwiseSubjectInput): string;
/** The sector of a client: the host of its redirect URI (port included). */
export declare function sectorOf(redirectUri: string): string;
export interface PersonTagInput {
    secret: string;
    /** The root keeper's user id (never a heteronym's user id). */
    holderUserId: string;
    /** Scope such as an organization id or ballot id. */
    scope: string;
}
/**
 * Per-scope nullifier for one-keeper-one-vote without a master number.
 * Two scopes produce unlinkable tags for the same keeper.
 */
export declare function personTag({ secret, holderUserId, scope, }: PersonTagInput): string;
/** RFC 2606 unreachable address assigned to a heteronym created under a keeper. */
export declare const HETERONYM_EMAIL_DOMAIN = "heteronym.invalid";
export declare function heteronymPlaceholderEmail(lifeId: string): string;
export declare function isHeteronymPlaceholderEmail(email: unknown): boolean;
//# sourceMappingURL=proofs.d.ts.map