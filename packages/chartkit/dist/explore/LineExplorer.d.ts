import { type LineSeries } from "../index.js";
import { type LineChartProps } from "../react/LineChart.js";
/** What a reader has chosen: the state an app can keep in its URL. */
export interface ExploreView {
    /** Ids of the series switched off. */
    hidden: string[];
    /** First and last period shown, as they appear in the points; null is the data's own end. */
    from: string | null;
    to: string | null;
    /** `value` draws the figures; `change` draws each series' change since the first period shown. */
    mode: "value" | "change";
}
/** Every word the controls print, in the product's own language. */
export interface LineExplorerTexts {
    /** Group label for the series toggles: "Places". */
    series: string;
    from: string;
    to: string;
    /** Group label for the value/change switch: "Show". */
    mode: string;
    value: string;
    /** "Change since {period}" — `{period}` is replaced with the first period shown. */
    change: string;
    reset: string;
    /** Read out on a series toggle that would leave nothing drawn. */
    lastSeries?: string;
}
export interface LineExplorerProps extends Omit<LineChartProps, "series" | "yFrom"> {
    series: LineSeries[];
    texts: LineExplorerTexts;
    /** Where the value axis starts in `value` mode (in `change` mode it follows the data). */
    yFrom?: "zero" | "data";
    /** The unit of a change, when it differs from the figure's: "pp" for a percentage. */
    changeUnit?: string;
    /** The view to open with, e.g. read from the URL. */
    initial?: Partial<ExploreView>;
    /**
     * The app's own starting view (a series it keeps off until asked for):
     * what Reset returns to, and what counts as unchanged. Left out, every
     * series on, every period, the figures.
     */
    defaultView?: Partial<ExploreView>;
    /** Called after the reader changes the view, never on the first render. */
    onViewChange?: (view: ExploreView) => void;
}
/**
 * A line chart the reader can work: switch series off and on, narrow the
 * periods, and see change since the first period instead of the figures. The
 * drawing is chartkit's own `LineChart` — the same marks, links and table on
 * the server and after every change — and the view is plain data the app can
 * put in its URL, so what a reader set up is a link they can share.
 */
export declare function LineExplorer({ series, texts, initial, defaultView, onViewChange, changeUnit, unit, yFrom, locale, ...chart }: LineExplorerProps): import("react").JSX.Element;
//# sourceMappingURL=LineExplorer.d.ts.map