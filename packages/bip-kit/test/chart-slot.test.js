import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { parseContentBlocks } from "../dist/index.js";
import { ArticleBody } from "../dist/react/index.js";

/**
 * 0.12: a chart fence keeps the text it was written in, user-written content
 * can be parsed leniently so one broken chart never takes a page down, and an
 * app can hand every chart to its own renderer (writingkit's
 * ArticleChartBlock, drawn by chartkit) through `components.chart`.
 */

// The spelling writingkit's Chart tool writes: a CSV table, a unit, a source.
const WRITINGKIT_CHART = [
  "```chart",
  "title: Population",
  "kind: ranking",
  "unit: million",
  "source: National statistics offices",
  "region,people",
  "Veneto,4.9",
  "Bavaria,13.4",
  "```",
].join("\n");

test("strict (the default) still throws on a chart bip-kit cannot read", () => {
  assert.throws(() => parseContentBlocks(WRITINGKIT_CHART), /chart block/);
});

test("lenient keeps the text and the problem, and the rest of the article", () => {
  const blocks = parseContentBlocks(`Before.\n\n${WRITINGKIT_CHART}\n\nAfter.`, {
    charts: "lenient",
  });
  const chart = blocks.find((b) => b.type === "chart");
  assert.equal(chart.spec, null);
  assert.match(chart.source, /^title: Population\nkind: ranking/);
  assert.match(chart.problem, /chart block/);
  assert.equal(blocks.filter((b) => b.type === "p").length, 2);
});

test("a chart bip-kit reads keeps its text too", () => {
  const [chart] = parseContentBlocks("```chart\nkind: bar\ntitle: T\nseries A: x=1, y=2\n```");
  assert.equal(chart.spec.kind, "bar");
  assert.equal(chart.source, "kind: bar\ntitle: T\nseries A: x=1, y=2");
});

test("components.chart draws every chart from its text; without it an unread chart is left out", async () => {
  const blocks = parseContentBlocks(WRITINGKIT_CHART, { charts: "lenient" });
  const Drawn = ({ source }) => h("div", { className: "drawn" }, source.split("\n")[0]);
  const withSlot = renderToString(await ArticleBody({ blocks, components: { chart: Drawn } }));
  assert.match(withSlot, /<div class="drawn">title: Population<\/div>/);
  const without = renderToString(await ArticleBody({ blocks }));
  assert.doesNotMatch(without, /title: Population|bp-chart/);
});
