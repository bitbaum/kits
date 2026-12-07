/**
 * @bitbaum/chartkit/react — the charts every product draws.
 *
 *   import { LineChart, BarChart } from "@bitbaum/chartkit/react";
 *   import "@bitbaum/chartkit/styles.css";
 *
 * Every component renders on the server to SVG and HTML: no effect, no
 * measurement. The look follows the app's tokens through `--ck-*` variables
 * (see styles.css); the behaviour — a table behind every drawing, a label
 * that never clips, a point that is a link — is fixed here.
 */
export { LineChart } from "./LineChart.js";
export type { LineChartProps } from "./LineChart.js";
export { BarChart, ShareBars } from "./Bars.js";
export { ColumnChart, columnScale } from "./Columns.js";
export type { ColumnChartProps, ColumnPoint, ColumnSeries } from "./Columns.js";
export type { BarChartProps, BarRow, ShareBarsProps, ShareRow } from "./Bars.js";
export { Sparkline, Meter, StatTiles } from "./Small.js";
export type { ChartTone, SparklineProps, SparkPoint, MeterProps, StatTile, StatTilesProps, } from "./Small.js";
export { Timeline } from "./Timeline.js";
export type { TimelineProps, TimelineEvent } from "./Timeline.js";
export { ChartFigure, DataTable } from "./Figure.js";
export type { TableCell } from "./Figure.js";
export type { LineMarkers, LinePoint, LineSeries, XValue } from "../index.js";
export { DoughnutChart } from "./Doughnut.js";
export { RaceChart } from "./Race.js";
export type { RaceChartProps, RaceFrame, RaceRow } from "./Race.js";
export type { DoughnutChartProps, DoughnutRow } from "./Doughnut.js";
//# sourceMappingURL=index.d.ts.map