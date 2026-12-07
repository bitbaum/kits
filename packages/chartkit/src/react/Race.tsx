"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import { formatNumber, truncate } from "../index.js";
import { ChartFigure } from "./Figure.js";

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
  labels?: { play?: string; pause?: string; period?: string; row?: string };
}

/** One row's height in rem; positions are rank × this, so a row slides to its new place. */
const ROW_REM = 2;
const LABEL_MAX = 24;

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
export function RaceChart({
  frames,
  caption,
  title,
  subtitle,
  unit,
  highlight,
  top = 10,
  stepMs = 900,
  locale,
  labels,
}: RaceChartProps) {
  const words = { play: "Play", pause: "Pause", period: "Period", row: "Row", ...labels };
  const last = Math.max(0, frames.length - 1);
  const [index, setIndex] = useState(last);
  const [playing, setPlaying] = useState(false);
  const figure = useRef<HTMLDivElement>(null);
  const played = useRef(false);

  const highlighted = useMemo(
    () =>
      new Set(
        highlight === undefined ? [] : typeof highlight === "string" ? [highlight] : highlight,
      ),
    [highlight],
  );
  // One scale for every frame: a bar's length means the same in 1990 and 2024.
  const max = useMemo(
    () => Math.max(0, ...frames.flatMap((f) => f.rows.map((r) => r.value ?? 0))),
    [frames],
  );
  // Every label that ever appears, so a row keeps its element (and slides) across frames.
  const everyLabel = useMemo(
    () => [...new Set(frames.flatMap((f) => f.rows.map((r) => r.label)))],
    [frames],
  );

  // Play once when half of it is in view, unless the reader prefers less motion.
  useEffect(() => {
    const el = figure.current;
    if (!el || frames.length < 2 || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !played.current) {
          played.current = true;
          setIndex(0);
          setPlaying(true);
        }
      },
      { threshold: 0.5 },
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [frames.length]);

  useEffect(() => {
    if (!playing) return;
    if (index >= last) {
      setPlaying(false);
      return;
    }
    const tick = window.setTimeout(() => setIndex((i) => Math.min(last, i + 1)), stepMs);
    return () => window.clearTimeout(tick);
  }, [playing, index, last, stepMs]);

  const frame = frames[index];
  const ranked = (frame?.rows ?? [])
    .filter((r): r is { label: string; value: number } => r.value !== null)
    .sort((a, b) => b.value - a.value)
    .slice(0, top);
  const rankOf = new Map(ranked.map((r, i) => [r.label, i]));
  // The plot is as tall as the fullest frame, so it never grows or shrinks while it plays.
  const fullest = Math.max(1, ...frames.map((f) => f.rows.filter((r) => r.value !== null).length));
  const rowsShown = Math.min(top, fullest);

  const table = {
    head: [words.row, ...frames.map((f) => (unit ? `${f.period} (${unit})` : f.period))],
    rows: everyLabel.map((label) => [
      label,
      ...frames.map((f) => {
        const v = f.rows.find((r) => r.label === label)?.value;
        return v === undefined || v === null ? "—" : formatNumber(v, locale);
      }),
    ]),
  };

  return (
    <ChartFigure kind="race" caption={caption} table={table} title={title} subtitle={subtitle}>
      <div ref={figure} className="ck-race">
        <div
          className={`ck-race-plot${highlighted.size ? " ck-bars-focus" : ""}`}
          aria-hidden="true"
          style={{ height: `${rowsShown * ROW_REM}rem` }}
        >
          <span className="ck-race-period">{frame?.period}</span>
          {everyLabel.map((label) => {
            const rank = rankOf.get(label);
            const row = rank === undefined ? undefined : ranked[rank];
            return (
              <div
                key={label}
                className={`ck-race-row${highlighted.has(label) ? " ck-bar-row-hi" : ""}`}
                data-out={rank === undefined ? "" : undefined}
                style={
                  {
                    transform: `translateY(${(rank ?? top) * ROW_REM}rem)`,
                  } as React.CSSProperties
                }
              >
                <span className="ck-bar-label" title={label}>
                  {truncate(label, LABEL_MAX)}
                </span>
                <span className="ck-bar-track">
                  <span
                    className="ck-bar-fill"
                    style={
                      {
                        "--ck-ratio": String(row && max > 0 ? row.value / max : 0),
                      } as React.CSSProperties
                    }
                  />
                  <span className="ck-bar-value">{row ? formatNumber(row.value, locale) : ""}</span>
                </span>
              </div>
            );
          })}
        </div>
        {frames.length > 1 && (
          <div className="ck-race-controls">
            <button
              type="button"
              className="ck-race-play"
              onClick={() => {
                if (playing) return setPlaying(false);
                if (index >= last) setIndex(0);
                setPlaying(true);
              }}
            >
              {playing ? words.pause : words.play}
            </button>
            <input
              className="ck-race-slider"
              type="range"
              min={0}
              max={last}
              step={1}
              value={index}
              aria-label={words.period}
              aria-valuetext={frame?.period}
              onChange={(e) => {
                setPlaying(false);
                setIndex(Number(e.target.value));
              }}
            />
            <span className="ck-race-now">{frame?.period}</span>
          </div>
        )}
      </div>
    </ChartFigure>
  );
}
