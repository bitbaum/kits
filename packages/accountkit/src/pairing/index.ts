/**
 * Adding a computer to an account by a short code: what both sides of the
 * screen need to know. The computer shows a code and opens a page with it
 * filled in; its person, signed in there, says yes; the computer then collects
 * a key of its own. No key is ever copied by hand.
 *
 * Nothing here needs a server: the page uses it as it is. What only the server
 * does (making and keeping codes) is in "./server".
 */

/** No 0/O, 1/I/L, and no vowels, so a code is read right and never spells anything. */
export const PAIRING_LETTERS = "BCDFGHJKMNPQRSTVWXZ23456789";
const LENGTH = 8;

export const PAIRING_MS = 10 * 60_000;
/** How often the computer asks whether somebody said yes. */
export const PAIRING_POLL_SECONDS = 3;
export const PAIRING_NAME_MAX = 60;

const inFours = (signs: string): string =>
  signs.length > 4 ? `${signs.slice(0, 4)}-${signs.slice(4)}` : signs;

/** A code while it is typed: capitals, and the dash after the fourth sign. */
export function showPairingCode(typed: string): string {
  return inFours(
    typed
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, LENGTH),
  );
}

/** What somebody typed, as the code is kept; null when it cannot be one. */
export function readPairingCode(typed: unknown): string | null {
  if (typeof typed !== "string" || typed.length > 40) return null;
  const plain = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (
    plain.length !== LENGTH ||
    [...plain].some((sign) => !PAIRING_LETTERS.includes(sign))
  )
    return null;
  return inFours(plain);
}

/** A computer's own word for itself, shown to a person before they say yes. Empty when nothing is left of it. */
export function pairingName(raw: unknown, max = PAIRING_NAME_MAX): string {
  if (typeof raw !== "string") return "";
  return raw
    .slice(0, 400)
    .replace(/[^\p{L}\p{N} ._()'’-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/**
 * The page with the code filled in. Code and name stand behind the "#", so
 * they stay in the browser and are in no request and no server's log.
 */
export function pairingAddress(page: string, code: string, name = ""): string {
  const at = new URL(page);
  at.hash = name ? `${code}:${encodeURIComponent(name)}` : code;
  return at.toString();
}

/**
 * What such an address carries, or null. Anybody can send one, so the page has
 * to ask: it says which computer it is and shows the code, and only the
 * person's yes adds it.
 */
export function readPairingHash(
  hash: string,
  max = PAIRING_NAME_MAX,
): { code: string; name: string } | null {
  const [first = "", ...rest] = hash.replace(/^#/, "").split(":");
  const code = readPairingCode(first);
  if (!code) return null;
  let name = "";
  try {
    name = pairingName(decodeURIComponent(rest.join(":")), max);
  } catch {
    // Not a name: the page asks for one.
  }
  return { code, name };
}
