/** Calendar and time-zone arithmetic with Intl only. */
export interface Day {
    y: number;
    m: number;
    d: number;
}
export declare function today(now: Date, zone: string): Day;
export declare function addDays(day: Day, n: number): Day;
/** 0 = Sunday. */
export declare function weekday(day: Day): number;
export declare function validDay(y: number, m: number, d: number): Day | null;
export declare function compareDays(a: Day, b: Day): number;
export declare function isoDay(day: Day): string;
/**
 * The timestamp of a wall time in `zone`, or null when that wall time does not
 * exist (spring forward) or happens twice (autumn back).
 */
export declare function isoTime(day: Day, hour: number, minute: number, zone: string): string | null;
//# sourceMappingURL=zone.d.ts.map