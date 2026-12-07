import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * `@bitbaum/writingkit/react/chart` — a ` ```chart ` block drawn by
 * `@bitbaum/chartkit`, on the server or in the browser (no effect, no
 * measurement). Its own entry so a product without chartkit can still use the
 * composer; such a product passes nothing and readers get the table.
 *
 *   import { ArticleChart, ArticleChartBlock } from "@bitbaum/writingkit/react/chart";
 *   import "@bitbaum/chartkit/styles.css";
 */
import { BarChart, ColumnChart, LineChart, RaceChart } from "@bitbaum/chartkit/react";
import { chartTable, drawnKind, parseChartBlock, raceFrames, } from "../chart.js";
export function ArticleChart({ chart, locale, height = 220, }) {
    // The title is the chart's headline, the subtitle says what is measured,
    // and the caption under the drawing is the source alone.
    const caption = chart.source ? `Source: ${chart.source}` : "";
    const head = {
        title: chart.title,
        ...(chart.subtitle ? { subtitle: chart.subtitle } : {}),
    };
    const highlight = chart.highlight ?? [];
    const kind = drawnKind(chart);
    const common = {
        caption,
        ...head,
        ...(chart.unit ? { unit: chart.unit } : {}),
        ...(locale ? { locale } : {}),
    };
    const drawing = kind === "race" ? (_jsx(RaceChart, { frames: raceFrames(chart), highlight: highlight, ...common })) : kind === "ranking" ? (_jsx(BarChart, { rows: (chart.series.at(-1)?.points ?? []).map(([label, value]) => ({ label, value })), highlight: highlight, ...common })) : kind === "bar" ? (_jsx(ColumnChart, { series: chart.series.map((s, i) => ({
            id: `s${i}`,
            label: s.name,
            points: s.points.map(([x, y]) => ({ x, y })),
        })), height: height, ...common })) : (_jsx(LineChart, { series: chart.series.map((s, i) => ({
            id: `s${i}`,
            label: s.name,
            points: s.points
                .filter((p) => p[1] !== null)
                .map(([x, y]) => ({
                x: /^-?\d+(\.\d+)?$/.test(x) && !/^\d{4}$/.test(x) ? Number(x) : x,
                y,
            })),
        })), height: height, area: kind === "area", markers: "auto", ...common }));
    return _jsx("div", { className: "wk-chart", children: drawing });
}
/**
 * The text inside a ` ```chart ` fence, drawn; or, when it does not parse, the
 * problem in words for the writer (`showProblem`) and nothing for a reader.
 */
export function ArticleChartBlock({ source, locale, showProblem = false, }) {
    const parsed = parseChartBlock(source);
    if (parsed.ok)
        return _jsx(ArticleChart, { chart: parsed.chart, ...(locale ? { locale } : {}) });
    return showProblem ? (_jsxs("p", { className: "wk-chart-problem", role: "note", children: ["This chart cannot be drawn yet: ", parsed.problem] })) : null;
}
export { chartTable };
