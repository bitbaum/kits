import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/**
 * The frame every chart shares: a `<figure class="ck-chart">`, the drawing,
 * the caption, and a visually hidden `<table>` of the same values. Nothing a
 * chart says is reachable only by pointing at it. The drawing's decorative
 * parts (the SVG, the ticks, the bars) carry `aria-hidden` themselves; the
 * anchors in it do not, because a keyboard reaches them and a reader must be
 * told what they are.
 */
export function ChartFigure({ kind, caption, table, children, style, numbers, title, subtitle, }) {
    // The table behind the drawing is named by what the chart shows, then where it is from.
    const named = title ? (caption ? `${title}. ${caption}` : title) : caption;
    return (_jsxs("figure", { className: `ck-chart ck-chart-${kind}`, style: style, children: [(title || subtitle) && (_jsxs("div", { className: "ck-chart-head", children: [title && _jsx("p", { className: "ck-chart-title", children: title }), subtitle && _jsx("p", { className: "ck-chart-subtitle", children: subtitle })] })), _jsx("div", { className: "ck-chart-draw", children: children }), caption && _jsx("figcaption", { className: "ck-chart-caption", children: caption }), numbers ? (_jsxs("details", { className: "ck-numbers", children: [_jsx("summary", { className: "ck-numbers-summary", children: numbers }), _jsx(DataTable, { caption: named, head: table.head, rows: table.rows, visible: true })] })) : (_jsx(DataTable, { caption: named, head: table.head, rows: table.rows }))] }));
}
/** The values behind a chart, as a table a screen reader walks and a test reads. */
export function DataTable({ caption, head, rows, visible = false, }) {
    return (_jsx("div", { className: visible ? "ck-numbers-scroll" : "ck-sr", children: _jsxs("table", { className: "ck-chart-table", children: [_jsx("caption", { children: caption }), _jsx("thead", { children: _jsx("tr", { children: head.map((h) => (_jsx("th", { scope: "col", children: h }, h))) }) }), _jsx("tbody", { children: rows.map((row, i) => (_jsx("tr", { children: row.map((cell, j) => j === 0 ? (_jsx("th", { scope: "row", children: _jsx(Cell, { cell: cell, link: visible }) }, j)) : (_jsx("td", { children: _jsx(Cell, { cell: cell, link: visible }) }, j))) }, i))) })] }) }));
}
// Only a table on the page carries links: in the hidden one they would be
// keyboard stops nobody can see (the drawing's points already link).
function Cell({ cell, link }) {
    if (typeof cell !== "object")
        return _jsx(_Fragment, { children: cell });
    if (!cell.href || !link)
        return _jsx(_Fragment, { children: cell.text });
    return (_jsx(MaybeLink, { href: cell.href, className: "ck-cell-link", children: cell.text }));
}
/** A label that is an anchor when it has somewhere to go, else a span. */
export function MaybeLink({ href, className, title, children, style, }) {
    if (href) {
        const out = /^https?:\/\//.test(href);
        return (_jsx("a", { href: href, className: className, title: title, style: style, ...(out ? { target: "_blank", rel: "noopener noreferrer" } : {}), children: children }));
    }
    return (_jsx("span", { className: className, title: title, style: style, children: children }));
}
//# sourceMappingURL=Figure.js.map