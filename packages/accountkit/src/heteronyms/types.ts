/**
 * Browser-safe shared types and constants for Heteronyms.
 * Zero Node.js imports so React client bundles never pull in `node:crypto`.
 */
export const LIFE_PREFIX = "life_";
const LIFE_ID =
  /^life_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Declared kind of a heteronym (self-declared; receiving parties decide what they accept). */
export const HETERONYM_KINDS = [
  "human",
  "agent",
  "robot",
  "organization",
  "other",
] as const;
export type HeteronymKind = (typeof HETERONYM_KINDS)[number];

export function isLifeId(value: unknown): value is string {
  return typeof value === "string" && LIFE_ID.test(value);
}

export function isHeteronymKind(value: unknown): value is HeteronymKind {
  return (
    typeof value === "string" &&
    (HETERONYM_KINDS as readonly string[]).includes(value)
  );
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
