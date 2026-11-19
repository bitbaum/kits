import { chartTable, type ArticleChart as ArticleChartSpec } from "../chart.js";
export declare function ArticleChart({ chart, locale, height, }: {
    chart: ArticleChartSpec;
    locale?: string;
    height?: number;
}): import("react").JSX.Element;
/**
 * The text inside a ` ```chart ` fence, drawn; or, when it does not parse, the
 * problem in words for the writer (`showProblem`) and nothing for a reader.
 */
export declare function ArticleChartBlock({ source, locale, showProblem, }: {
    source: string;
    locale?: string;
    showProblem?: boolean;
}): import("react").JSX.Element | null;
export { chartTable };
