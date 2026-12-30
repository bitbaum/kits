import type { AccountSwitchTarget } from "../AccountMenu.js";
import { type HeteronymKind } from "./proofs.js";
export { HETERONYM_EMAIL_DOMAIN, HETERONYM_KINDS, LIFE_PREFIX, heteronymPlaceholderEmail, isHeteronymKind, isHeteronymPlaceholderEmail, isLifeId, isRootPersona, pairwiseSubject, personTag, sectorOf, type HeteronymKind, type PairwiseSubjectInput, type PersonTagInput, } from "./proofs.js";
export type Run = (text: string, params: readonly unknown[]) => Promise<readonly Record<string, unknown>[]>;
export declare const MAX_HETERONYMS = 25;
export declare const HANDOVER_TTL_MS: number;
export declare const HETERONYM_SESSION_TTL_MS: number;
export type HeteronymRefusalCode = "signed-out" | "not-holder" | "not-in-circle" | "self-target" | "lost-circle" | "limit-reached" | "holder-needs-email" | "already-an-identity" | "invalid-input" | "handover-invalid" | "email-taken";
export declare class HeteronymRefusal extends Error {
    readonly code: HeteronymRefusalCode;
    constructor(code: HeteronymRefusalCode, detail?: string);
}
export interface HeteronymTables {
    users: string;
    sessions: string;
    accounts: string;
    links: string;
    handovers: string;
}
export declare function heteronymTableNames(prefix?: string): HeteronymTables;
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
/**
 * Convert a circle into the exact `AccountTarget[]` shape that `AccountMenu`'s
 * `accounts` prop renders: excludes the active identity, never includes an
 * email address, and attaches optional unread/waiting counts.
 */
export declare function toAccountTargets(circle: readonly CircleMember[], waiting?: Readonly<Record<string, number>>, holderNote?: string): AccountSwitchTarget[];
export declare function createHeteronyms(options: CreateHeteronymsOptions): {
    create: (holderUserId: string, input: CreateHeteronymInput) => Promise<CircleMember>;
    circleOf: (callerUserId: string) => Promise<CircleMember[]>;
    canSwitch: (callerUserId: string, targetUserId: string) => Promise<SwitchDecision>;
    switchSession: (callerUserId: string, targetUserId: string, opts?: {
        currentSessionId?: string;
        ttlMs?: number;
        now?: Date;
    }) => Promise<SwitchedSession>;
    sameKeeper: (userIdA: string, userIdB: string) => Promise<{
        sameKeeper: boolean;
    }>;
    markIndependent: (identityUserId: string, opts?: {
        now?: Date;
    }) => Promise<{
        marked: boolean;
    }>;
    signOutCircle: (callerUserId: string) => Promise<{
        sessionsEnded: number;
        members: string[];
    }>;
    deleteIdentity: (holderUserId: string, identityUserId: string) => Promise<void>;
    offerHandover: (holderUserId: string, identityUserId: string, opts?: {
        now?: Date;
    }) => Promise<HandoverOffer>;
    peekHandover: (token: string, opts?: {
        now?: Date;
    }) => Promise<HandoverPreview | null>;
    cancelHandover: (holderUserId: string, identityUserId: string) => Promise<{
        cancelled: boolean;
    }>;
    acceptHandover: (token: string, input: {
        email: string;
        name?: string;
        now?: Date;
    }) => Promise<AcceptedHandover>;
};
//# sourceMappingURL=index.d.ts.map