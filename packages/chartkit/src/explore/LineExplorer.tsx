"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatX, seriesColour, xPosition, type LineSeries, type XValue } from "../index.js";
import { LineChart, type LineChartProps } from "../react/LineChart.js";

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

const DEFAULT: ExploreView = { hidden: [], from: null, to: null, mode: "value" };

const key = (x: XValue) => String(x);

/**
 * A line chart the reader can work: switch series off and on, narrow the
 * periods, and see change since the first period instead of the figures. The
 * drawing is chartkit's own `LineChart` — the same marks, links and table on
 * the server and after every change — and the view is plain data the app can
 * put in its URL, so what a reader set up is a link they can share.
 */
export function LineExplorer({
  series,
  texts,
  initial,
  defaultView,
  onViewChange,
  changeUnit,
  unit,
  yFrom,
  locale,
  ...chart
}: LineExplorerProps) {
  const home: ExploreView = { ...DEFAULT, ...defaultView };
  const start: ExploreView = { ...home, ...initial };
  const [view, setView] = useState<ExploreView>(start);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    onViewChange?.(view);
    // Only a change of view fires it: the app's callback may be a new function each render.
  }, [view]);

  const coloured = useMemo(
    () => series.map((s, i) => ({ ...s, colour: seriesColour(s, i) })),
    [series],
  );
  const periods = useMemo(
    () =>
      [
        ...new Map(series.flatMap((s) => s.points.map((p) => [key(p.x), p.x] as const))).values(),
      ].sort((a, b) => xPosition(a) - xPosition(b)),
    [series],
  );
  const index = (k: string | null, fallback: number) => {
    const i = k === null ? -1 : periods.findIndex((p) => key(p) === k);
    return i < 0 ? fallback : i;
  };
  const lo = index(view.from, 0);
  const hi = Math.max(lo, index(view.to, periods.length - 1));
  const inRange = (x: XValue) => {
    const pos = xPosition(x);
    return (
      periods.length === 0 || (pos >= xPosition(periods[lo]!) && pos <= xPosition(periods[hi]!))
    );
  };
  const visible = coloured
    .filter((s) => !view.hidden.includes(s.id))
    .map((s) => {
      const points = s.points.filter((p) => inRange(p.x));
      if (view.mode === "value") return { ...s, points };
      const base = points[0]?.y;
      return {
        ...s,
        points: base === undefined ? [] : points.map((p) => ({ ...p, y: p.y - base })),
      };
    })
    .filter((s) => s.points.length > 0);
  const shownCount = coloured.length - view.hidden.length;
  const changed =
    [...view.hidden].sort().join() !== [...home.hidden].sort().join() ||
    lo !== index(home.from, 0) ||
    hi !== index(home.to, periods.length - 1) ||
    view.mode !== home.mode;
  const set = (patch: Partial<ExploreView>) => setView((v) => ({ ...v, ...patch }));
  const toggle = (id: string) =>
    setView((v) => ({
      ...v,
      hidden: v.hidden.includes(id) ? v.hidden.filter((h) => h !== id) : [...v.hidden, id],
    }));
  const changeLabel = texts.change.replace(
    "{period}",
    periods[lo] === undefined ? "" : formatX(periods[lo]!, locale),
  );

  return (
    <div className="ck-explore">
      <div className="ck-explore-controls">
        {coloured.length > 1 && (
          <fieldset className="ck-explore-group">
            <legend className="ck-explore-legend">{texts.series}</legend>
            <div className="ck-explore-chips">
              {coloured.map((s) => {
                const on = !view.hidden.includes(s.id);
                const last = on && shownCount === 1;
                return (
                  <button
                    key={s.id}
                    type="button"
                    className="ck-explore-chip"
                    aria-pressed={on}
                    aria-disabled={last || undefined}
                    title={last ? texts.lastSeries : undefined}
                    onClick={() => !last && toggle(s.id)}
                  >
                    <span className="ck-legend-swatch" data-series={s.colour} aria-hidden="true" />
                    <span className="ck-explore-chip-label">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}
        {periods.length > 2 && (
          <div className="ck-explore-range">
            <label className="ck-explore-field">
              <span>{texts.from}</span>
              <select
                value={key(periods[lo]!)}
                onChange={(e) =>
                  set({ from: e.target.value === key(periods[0]!) ? null : e.target.value })
                }
              >
                {periods.slice(0, hi + 1).map((p) => (
                  <option key={key(p)} value={key(p)}>
                    {formatX(p, locale)}
                  </option>
                ))}
              </select>
            </label>
            <label className="ck-explore-field">
              <span>{texts.to}</span>
              <select
                value={key(periods[hi]!)}
                onChange={(e) =>
                  set({ to: e.target.value === key(periods.at(-1)!) ? null : e.target.value })
                }
              >
                {periods.slice(lo).map((p) => (
                  <option key={key(p)} value={key(p)}>
                    {formatX(p, locale)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <fieldset className="ck-explore-group">
          <legend className="ck-explore-legend">{texts.mode}</legend>
          <div className="ck-explore-chips">
            <button
              type="button"
              className="ck-explore-chip ck-explore-choice"
              aria-pressed={view.mode === "value"}
              onClick={() => set({ mode: "value" })}
            >
              {texts.value}
            </button>
            <button
              type="button"
              className="ck-explore-chip ck-explore-choice"
              aria-pressed={view.mode === "change"}
              onClick={() => set({ mode: "change" })}
            >
              {changeLabel}
            </button>
          </div>
        </fieldset>
        {changed && (
          <button type="button" className="ck-explore-reset" onClick={() => setView(home)}>
            {texts.reset}
          </button>
        )}
      </div>
      <LineChart
        {...chart}
        locale={locale}
        series={visible}
        unit={view.mode === "change" ? (changeUnit ?? unit) : unit}
        yFrom={view.mode === "change" ? undefined : yFrom}
      />
    </div>
  );
}
