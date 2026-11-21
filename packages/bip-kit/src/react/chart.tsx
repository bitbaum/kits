import type { JSX } from "react";
import type { ChartSpec } from "../chart.js";

/**
 * Inline-SVG chart for the tiny declarative ChartSpec — no chart library.
 * Theme-aware through CSS vars only (--bp-chart-1..6, --bp-border,
 * --bp-fg-muted); the SVG itself hardcodes no color.
 *
 * Two layouts, chosen by the column's width with a CSS container query
 * (`.bp-chart-frame`), so it works without JavaScript and on the server:
 *
 * - wide: one SVG drawn at 640 units.
 * - compact (columns under 480px): an SVG scales its text with it, so a
 *   640-unit chart in a 330px phone column drew 12px labels at ~6px
 *   (measured on orangecat.ch, 2026-11-20). Bar charts therefore become
 *   HTML rows — label, bar, value — whose text is real text at the page's
 *   size; line and area charts get an SVG drawn at 340 units, so a 320px
 *   column still shows its labels at ~11px.
 */

const WIDE = { w: 640, h: 360, pad: { top: 16, right: 12, bottom: 34, left: 48 } } as const;
const COMPACT = { w: 340, h: 240, pad: { top: 12, right: 10, bottom: 30, left: 40 } } as const;
const SERIES_COLORS = 6;
/** Rough width of one label character in SVG units at the tick size. */
const CHAR_W = 7;

/** The column width under which the compact layout is used (styles.css). */
export const COMPACT_BELOW_PX = 480;
/** The compact SVG's drawing width, in SVG units. */
export const COMPACT_VIEW_WIDTH = COMPACT.w;

type Layout = typeof WIDE | typeof COMPACT;

function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const n = value / base;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return nice * base;
}

function formatTick(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${value / 1_000_000}M`;
  if (Math.abs(value) >= 1_000) return `${value / 1_000}k`;
  return String(Math.round(value * 100) / 100);
}

function formatValue(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function categoriesOf(spec: ChartSpec): string[] {
  // Union of point labels, in order of first appearance.
  const categories: string[] = [];
  for (const series of spec.series) {
    for (const [label] of series.points) {
      const key = String(label);
      if (!categories.includes(key)) categories.push(key);
    }
  }
  return categories;
}

function valueOf(series: ChartSpec["series"][number], category: string): number | null {
  const found = series.points.find(([label]) => String(label) === category);
  return found ? found[1] : null;
}

const color = (i: number) => `var(--bp-chart-${(i % SERIES_COLORS) + 1})`;

/**
 * How many x labels to skip between shown ones so that labels of this length
 * never overlap at this layout's width. Exported for tests.
 */
export function labelStepFor(categories: string[], layout: "wide" | "compact"): number {
  const l: Layout = layout === "wide" ? WIDE : COMPACT;
  const plotW = l.w - l.pad.left - l.pad.right;
  const longest = Math.max(1, ...categories.map((c) => c.length));
  const fit = Math.max(1, Math.floor(plotW / (longest * CHAR_W + 10)));
  return Math.max(1, Math.ceil(categories.length / fit));
}

function ChartSvg({
  spec,
  categories,
  layout,
}: {
  spec: ChartSpec;
  categories: string[];
  layout: "wide" | "compact";
}): JSX.Element {
  const L: Layout = layout === "wide" ? WIDE : COMPACT;
  const PAD = L.pad;
  const values = spec.series.flatMap((s) => s.points.map(([, y]) => y));
  const yMax = niceCeil(Math.max(...values, 0));
  const yMin = Math.min(0, ...values);

  const plotW = L.w - PAD.left - PAD.right;
  const plotH = L.h - PAD.top - PAD.bottom;
  const yScale = (v: number) => PAD.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
  const slotW = plotW / Math.max(1, categories.length);
  const xCenter = (c: number) => PAD.left + slotW * c + slotW / 2;

  const ticks = (layout === "wide" ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1]).map(
    (f) => yMin + (yMax - yMin) * f,
  );
  const labelStep = labelStepFor(categories, layout);

  return (
    <svg
      className={`bp-chart-svg bp-chart-svg--${layout}`}
      viewBox={`0 0 ${L.w} ${L.h}`}
      role="img"
      aria-label={spec.title ?? `${spec.kind} chart`}
    >
      {/* gridlines + y tick labels */}
      {ticks.map((t, i) => (
        <g key={i}>
          <line
            x1={PAD.left}
            x2={L.w - PAD.right}
            y1={yScale(t)}
            y2={yScale(t)}
            className="bp-chart-grid"
          />
          <text x={PAD.left - 8} y={yScale(t) + 4} textAnchor="end" className="bp-chart-tick">
            {formatTick(t)}
          </text>
        </g>
      ))}

      {/* x labels */}
      {categories.map((c, i) =>
        i % labelStep === 0 ? (
          <text
            key={c}
            x={xCenter(i)}
            y={L.h - PAD.bottom + 20}
            textAnchor="middle"
            className="bp-chart-tick"
          >
            {c}
          </text>
        ) : null,
      )}

      {/* marks */}
      {spec.kind === "bar"
        ? spec.series.map((series, si) => {
            const groupW = slotW * 0.7;
            const barW = groupW / spec.series.length;
            return (
              <g key={series.name} fill={color(si)}>
                {categories.map((c, ci) => {
                  const v = valueOf(series, c);
                  if (v === null) return null;
                  const x = xCenter(ci) - groupW / 2 + barW * si;
                  const y0 = yScale(Math.max(0, yMin));
                  const y1 = yScale(v);
                  return (
                    <rect
                      key={c}
                      x={x + barW * 0.06}
                      y={Math.min(y0, y1)}
                      width={barW * 0.88}
                      height={Math.max(1, Math.abs(y0 - y1))}
                      rx={2}
                    />
                  );
                })}
              </g>
            );
          })
        : spec.series.map((series, si) => {
            const pts = categories
              .map((c, ci) => {
                const v = valueOf(series, c);
                return v === null ? null : ([xCenter(ci), yScale(v)] as const);
              })
              .filter((p): p is readonly [number, number] => p !== null);
            if (pts.length === 0) return null;
            const path = pts.map(([x, y]) => `${x},${y}`).join(" ");
            const baseline = yScale(Math.max(0, yMin));
            return (
              <g key={series.name}>
                {spec.kind === "area" ? (
                  <polygon
                    points={`${pts[0][0]},${baseline} ${path} ${pts[pts.length - 1][0]},${baseline}`}
                    fill={color(si)}
                    opacity={0.15}
                  />
                ) : null}
                <polyline
                  points={path}
                  fill="none"
                  stroke={color(si)}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {pts.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={3} fill={color(si)} />
                ))}
              </g>
            );
          })}

      {/* axis line */}
      <line
        x1={PAD.left}
        x2={L.w - PAD.right}
        y1={yScale(Math.max(0, yMin))}
        y2={yScale(Math.max(0, yMin))}
        className="bp-chart-axis"
      />
    </svg>
  );
}

/**
 * A bar chart for a narrow column: one row per category, its label and value
 * as HTML text, one bar per series. Nothing in it scales with the column.
 */
function BarRows({ spec, categories }: { spec: ChartSpec; categories: string[] }): JSX.Element {
  const values = spec.series.flatMap((s) => s.points.map(([, y]) => y));
  const max = Math.max(...values.map((v) => Math.abs(v)), 0) || 1;
  const many = spec.series.length > 1;
  return (
    <ul className="bp-chart-rows" aria-label={spec.title ?? "bar chart"}>
      {categories.map((c) => (
        <li key={c} className="bp-chart-row">
          <span className="bp-chart-row-label">{c}</span>
          {spec.series.map((series, si) => {
            const v = valueOf(series, c);
            if (v === null) return null;
            return (
              <span key={series.name} className="bp-chart-row-bar">
                <span className="bp-chart-row-track" aria-hidden>
                  <span
                    className="bp-chart-row-fill"
                    style={{ width: `${(Math.abs(v) / max) * 100}%`, background: color(si) }}
                  />
                </span>
                <span className="bp-chart-row-value">
                  {many ? `${series.name}: ` : ""}
                  {formatValue(v)}
                </span>
              </span>
            );
          })}
        </li>
      ))}
    </ul>
  );
}

export function Chart({ spec }: { spec: ChartSpec }): JSX.Element | null {
  const categories = categoriesOf(spec);

  return (
    <figure className="bp-chart" data-kind={spec.kind}>
      {spec.title ? <figcaption className="bp-chart-title">{spec.title}</figcaption> : null}
      <div className="bp-chart-frame">
        {spec.yLabel ? <span className="bp-chart-ylabel">{spec.yLabel}</span> : null}
        <ChartSvg spec={spec} categories={categories} layout="wide" />
        <div className="bp-chart-compact">
          {spec.kind === "bar" ? (
            <BarRows spec={spec} categories={categories} />
          ) : (
            <ChartSvg spec={spec} categories={categories} layout="compact" />
          )}
        </div>
      </div>
      {spec.series.length > 1 ? (
        <ul className="bp-chart-legend">
          {spec.series.map((series, si) => (
            <li key={series.name} className="bp-chart-legend-item">
              <span className="bp-chart-swatch" style={{ background: color(si) }} aria-hidden />
              {series.name}
            </li>
          ))}
        </ul>
      ) : null}
    </figure>
  );
}
