import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { parseChartSpec } from "../dist/index.js";
import { Chart } from "../dist/react/index.js";
import { COMPACT_BELOW_PX, COMPACT_VIEW_WIDTH, labelStepFor } from "../dist/react/chart.js";

/**
 * Charts on a phone. The chart was one SVG drawn 640 units wide; an SVG scales
 * its text with it, so in a ~330px phone column the 12px labels came out at
 * ~6px (measured on orangecat.ch, 2026-11-20). A narrow column now gets a
 * compact form, switched by a container query, that keeps text readable.
 */

const TICK_PX = 12; // .bp-chart-tick font-size, in SVG units
const READABLE_PX = 11;

const render = (src) => renderToString(createElement(Chart, { spec: parseChartSpec(src) }));

const BOTS = `kind: bar
title: Requests from named bots
series Requests: GPTBot=8561, Other crawlers=2405, Applebot=1311, Googlebot=408`;

test("a bar chart has a compact form whose labels and values are HTML text", () => {
  const html = render(BOTS);
  const compact = html.slice(html.indexOf('class="bp-chart-compact"'));
  assert.ok(compact.length > 0, "no compact form rendered");
  assert.match(compact, /class="bp-chart-rows"/);
  // Real text, outside any <svg>, so it never scales with the column.
  const rows = compact.slice(0, compact.indexOf("</ul>"));
  assert.doesNotMatch(rows, /<svg/);
  for (const label of ["GPTBot", "Other crawlers", "Applebot", "Googlebot"]) {
    assert.match(rows, new RegExp(`class="bp-chart-row-label">${label}<`));
  }
  assert.match(rows, />8,561</, "values are printed, grouped");
  // Bars are proportional to the largest value.
  assert.match(rows, /width:100%/);
});

test("a line chart's compact SVG keeps labels readable in a 320px column", () => {
  const html = render(`kind: line
series Fines: 2019=190, 2020=115, 2021=100, 2022=74, 2023=72, 2024=28, 2025=29`);
  assert.match(
    html,
    new RegExp(`class="bp-chart-svg bp-chart-svg--compact" viewBox="0 0 ${COMPACT_VIEW_WIDTH} `),
  );
  assert.ok(
    (320 / COMPACT_VIEW_WIDTH) * TICK_PX >= READABLE_PX,
    `compact labels at 320px would be ${((320 / COMPACT_VIEW_WIDTH) * TICK_PX).toFixed(1)}px`,
  );
  // Every year still fits at the compact width.
  assert.equal(
    labelStepFor(["2019", "2020", "2021", "2022", "2023", "2024", "2025"], "compact"),
    1,
  );
});

test("the wide SVG is used only where its labels stay readable", () => {
  // At the switch point the 640-unit SVG draws its labels at this size.
  assert.ok((COMPACT_BELOW_PX / 640) * TICK_PX >= 9, "wide form would be used too narrow");
  const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  assert.match(css, /\.bp-chart-frame\s*\{[^}]*container-type:\s*inline-size/);
  const query = css.match(/@container \(max-width:\s*([\d.]+)px\)\s*\{([^]*?)\n\}/);
  assert.ok(query, "no container query switches the chart layout");
  assert.equal(
    Math.ceil(Number(query[1])),
    COMPACT_BELOW_PX,
    "CSS breakpoint and COMPACT_BELOW_PX disagree",
  );
  assert.match(query[2], /\.bp-chart-svg--wide\s*\{\s*display:\s*none/);
  assert.match(query[2], /\.bp-chart-compact\s*\{\s*display:\s*block/);
});

test("long x labels are thinned so they never overlap", () => {
  const labels = Array.from({ length: 12 }, (_, i) => `Category ${i + 1}`);
  for (const layout of ["wide", "compact"]) {
    const step = labelStepFor(labels, layout);
    const width = layout === "wide" ? 640 - 48 - 12 : COMPACT_VIEW_WIDTH - 40 - 10;
    const gap = (width / labels.length) * step;
    assert.ok(gap >= 11 * 7, `${layout}: labels ${gap.toFixed(0)} units apart, need ${11 * 7}`);
  }
});

test("a multi-series bar chart names the series on each compact bar", () => {
  const html = render(`kind: bar
series Finished: Jul=7, Aug=21
series Failed: Jul=2, Aug=0`);
  assert.match(html, /bp-chart-row-value">Finished: <!-- -->7</);
  assert.match(html, /bp-chart-row-value">Failed: <!-- -->0</);
});
