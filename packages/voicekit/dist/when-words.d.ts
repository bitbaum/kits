/** The words the rules know, per language. Regex source, matched case-insensitively. */
import type { Lang } from "./types.ts";
export type Part = "morning" | "noon" | "afternoon" | "evening" | "night";
export interface LangWords {
    /** January..December, each an alternation. */
    months: string[];
    /** Sunday..Saturday. */
    weekdays: string[];
    /** Longest first: "the day before yesterday" before "yesterday". */
    relative: {
        re: string;
        days: number;
        part?: Part;
    }[];
    /** A part of the day, read only next to a date. */
    parts: {
        re: string;
        part: Part;
    }[];
    /** Words next to a weekday that point to the future: no date is resolved. */
    future: string;
    /** Hour with a marker: group "h", optional "min". */
    times: string[];
    /** 24-hour speech: "3 Uhr" means 03:00 unless a part of day says otherwise. */
    clock24: boolean;
}
export declare const WORDS: Record<Lang, LangWords>;
//# sourceMappingURL=when-words.d.ts.map