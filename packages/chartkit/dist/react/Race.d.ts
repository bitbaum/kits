import type React from "react";
export interface RaceRow {
    label: string;
    /** `null` when the source gives no number for that period: the row sits out that frame. */
    value: number | null;
}
export interface RaceFrame {
    /** The period the frame shows: "1990", "2024-Q2". */
    period: string;
    rows: RaceRow[];
}
export interface RaceChartProps {
    /** Oldest first. Each frame is ranked on its own. */
    frames: RaceFrame[];
    caption: string;
    title?: string;
    subtitle?: string;
    unit?: string;
    /** The row, or rows, to draw in the accent in every frame. */
    highlight?: string | readonly string[];
    /** How many rows each frame shows, largest first. */
    top?: number;
    /** Milliseconds per frame while playing. */
    stepMs?: number;
    locale?: string;
    labels?: {
        play?: string;
        pause?: string;
        period?: string;
        row?: string;
    };
}
/**
 * Ranked bars through time: each period's rows, largest first, re-ranking as
 * the periods play. The bars slide to their new places and grow or shrink;
 * the period stands large behind them.
 *
 * Drawn on the server at the latest period, so a reader without script, a
 * share card and a search engine get the present state. It plays once when it
 * comes into view, unless the reader asked for less motion; play, pause and a
 * period slider are always there. Behind it, every value of every period is a
 * table.
 */
export declare function RaceChart({ frames, caption, title, subtitle, unit, highlight, top, stepMs, locale, labels, }: RaceChartProps): React.JSX.Element;
//# sourceMappingURL=Race.d.ts.map