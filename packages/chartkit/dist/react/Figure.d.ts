import type { ReactNode } from "react";
/**
 * One cell of the table behind a chart. A cell with an `href` is a link: a
 * value opens the page it was read from, so the table is proof, not a copy.
 */
export type TableCell = string | number | {
    text: string;
    href?: string;
};
/**
 * The frame every chart shares: a `<figure class="ck-chart">`, the drawing,
 * the caption, and a visually hidden `<table>` of the same values. Nothing a
 * chart says is reachable only by pointing at it. The drawing's decorative
 * parts (the SVG, the ticks, the bars) carry `aria-hidden` themselves; the
 * anchors in it do not, because a keyboard reaches them and a reader must be
 * told what they are.
 */
export declare function ChartFigure({ kind, caption, table, children, style, numbers, title, subtitle, }: {
    kind: string;
    caption: string;
    table: {
        head: string[];
        rows: TableCell[][];
    };
    children: ReactNode;
    style?: Record<string, string | number>;
    /**
     * When set, the table is shown to everyone behind a disclosure with this
     * summary ("Show the numbers"), instead of to screen readers alone.
     */
    numbers?: string;
    /** The finding, above the drawing: "Bavaria has more people than Switzerland". */
    title?: string;
    /** What is measured and in what: "Population, millions, 2024". */
    subtitle?: string;
}): import("react").JSX.Element;
/** The values behind a chart, as a table a screen reader walks and a test reads. */
export declare function DataTable({ caption, head, rows, visible, }: {
    caption: string;
    head: string[];
    rows: TableCell[][];
    /** Shown on the page (scrolling sideways when wide), not only to a screen reader. */
    visible?: boolean;
}): import("react").JSX.Element;
/** A label that is an anchor when it has somewhere to go, else a span. */
export declare function MaybeLink({ href, className, title, children, style, }: {
    href?: string;
    className: string;
    title?: string;
    children: ReactNode;
    style?: Record<string, string | number>;
}): import("react").JSX.Element;
//# sourceMappingURL=Figure.d.ts.map