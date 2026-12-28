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
export declare const PAIRING_LETTERS = "BCDFGHJKMNPQRSTVWXZ23456789";
export declare const PAIRING_MS: number;
/** How often the computer asks whether somebody said yes. */
export declare const PAIRING_POLL_SECONDS = 3;
export declare const PAIRING_NAME_MAX = 60;
/** A code while it is typed: capitals, and the dash after the fourth sign. */
export declare function showPairingCode(typed: string): string;
/** What somebody typed, as the code is kept; null when it cannot be one. */
export declare function readPairingCode(typed: unknown): string | null;
/** A computer's own word for itself, shown to a person before they say yes. Empty when nothing is left of it. */
export declare function pairingName(raw: unknown, max?: number): string;
/**
 * The page with the code filled in. Code and name stand behind the "#", so
 * they stay in the browser and are in no request and no server's log.
 */
export declare function pairingAddress(page: string, code: string, name?: string): string;
/**
 * What such an address carries, or null. Anybody can send one, so the page has
 * to ask: it says which computer it is and shows the code, and only the
 * person's yes adds it.
 */
export declare function readPairingHash(hash: string, max?: number): {
    code: string;
    name: string;
} | null;
//# sourceMappingURL=index.d.ts.map