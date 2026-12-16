/**
 * "When" by rules: no network, and never a date the speaker did not say. Where
 * two readings are possible, the words are returned without a date.
 */
import type { Lang, WhenValue } from "./types.ts";
export declare const DEFAULT_ZONE = "Europe/Zurich";
export interface WhenMatch {
    value: WhenValue;
    confidence: number;
}
export declare function matchWhen(input: string, lang: Lang, now: Date, zone?: string): WhenMatch | null;
/** Rules only, no network. */
export declare function extractWhenByRules(text: string, lang: Lang, now: Date, zone?: string): WhenValue | null;
//# sourceMappingURL=when.d.ts.map