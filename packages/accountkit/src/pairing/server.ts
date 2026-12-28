/**
 * The server's half of adding a computer (see "./index"). The computer holds,
 * beside the code it shows, a long secret nobody sees: the code alone never
 * gets a key, so reading it over a shoulder is worth nothing. Only hashes of
 * both are kept.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";
import { PAIRING_LETTERS, showPairingCode } from "./index.js";

/** Eight of 27 signs. */
export function newPairingCode(): string {
  return showPairingCode(
    Array.from(
      { length: 8 },
      () => PAIRING_LETTERS[randomInt(PAIRING_LETTERS.length)],
    ).join(""),
  );
}

export const newPairingSecret = (): string =>
  `pair_${randomBytes(32).toString("hex")}`;

export const isPairingSecret = (value: unknown): value is string =>
  typeof value === "string" && /^pair_[0-9a-f]{64}$/.test(value);

/** Codes, secrets and keys are looked up by this and never stored themselves. */
export const pairingHash = (value: string): string =>
  createHash("sha256").update(value).digest("hex");
