import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHART_TEMPLATE,
  chartBlock,
  chartTableMarkdown,
  chartValuesNotInText,
  chartsToTables,
  drawnKind,
  raceFrames,
  parseChartBlock,
  splitChartBlocks,
} from '@bitbaum/writingkit';

const inner = (fence) => fence.split('\n').slice(1, -1).join('\n');

test('the block the Chart tool inserts parses', () => {
  const parsed = parseChartBlock(inner(CHART_TEMPLATE));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.chart.kind, 'bar');
  assert.deepEqual(parsed.chart.series[0].points[1], ['2025', 14]);
});

test('CSV with key lines: several series, empty cells are gaps, not zero', () => {
  const parsed = parseChartBlock(
    'title: Members by year\nkind: line\nunit: people\nsource: Annual report\nyear,Zurich,Basel\n2024,120,80\n2025,"1,180",\n',
  );
  assert.equal(parsed.ok, true);
  const { chart } = parsed;
  assert.equal(chart.kind, 'line');
  assert.equal(chart.unit, 'people');
  assert.deepEqual(chart.series.map((s) => s.name), ['Zurich', 'Basel']);
  assert.deepEqual(chart.series[0].points[1], ['2025', 1180]);
  assert.deepEqual(chart.series[1].points[1], ['2025', null]);
});

test('problems are said in words', () => {
  for (const [source, re] of [
    ['', /empty/],
    ['{ "title": "x", "series": [ }', /JSON/],
    ['{ "series": [{ "name": "a", "points": [["x", 1]] }] }', /title/],
    ['{ "kind": "pie", "title": "x", "series": [{ "points": [["x", 1]] }] }', /Kind/],
    ['title: x\nyear,a\n2024,lots', /not a number/],
  ]) {
    const parsed = parseChartBlock(source);
    assert.equal(parsed.ok, false, source);
    assert.match(parsed.problem, re);
  }
});

test('time reads left to right; names are a ranking', () => {
  const places = parseChartBlock('title: t\nkind: line\ncity,n\nZurich,1\nBasel,2').chart;
  const placesTwo = parseChartBlock('title: t\nkind: line\ncity,a,b\nZurich,1,2\nBasel,2,3').chart;
  const years = parseChartBlock('title: t\nkind: line\nyear,n\n2024,1\n2025,2').chart;
  const columnsOfNames = parseChartBlock('title: t\nkind: bar\nregion,people\nVeneto,4.9\nBavaria,13.4').chart;
  const columnsOfYears = parseChartBlock('title: t\nkind: bar\nyear,n\n2024,1\n2025,2').chart;
  assert.equal(drawnKind(places), 'ranking');
  assert.equal(drawnKind(placesTwo), 'bar');
  assert.equal(drawnKind(years), 'line');
  assert.equal(drawnKind(columnsOfNames), 'ranking');
  assert.equal(drawnKind(columnsOfYears), 'bar');
});

test('a race plays periods; highlight and subtitle are read', () => {
  const race = parseChartBlock(
    'title: t\nkind: race\nsubtitle: People, millions\nhighlight: Veneto, Bavaria\nseries Veneto: 2000=4.5, 2020=4.9\nseries Bavaria: 2000=12.2, 2020=13.1'
  ).chart;
  assert.equal(drawnKind(race), 'race');
  assert.equal(race.subtitle, 'People, millions');
  assert.deepEqual(race.highlight, ['Veneto', 'Bavaria']);
  assert.deepEqual(raceFrames(race), [
    { period: '2000', rows: [{ label: 'Veneto', value: 4.5 }, { label: 'Bavaria', value: 12.2 }] },
    { period: '2020', rows: [{ label: 'Veneto', value: 4.9 }, { label: 'Bavaria', value: 13.1 }] },
  ]);
  const json = parseChartBlock('{"kind":"race","title":"t","highlight":["A"],"series":[{"name":"A","points":[["x",1]]}]}').chart;
  assert.equal(drawnKind(json), 'ranking');
  assert.deepEqual(json.highlight, ['A']);
});

test('without a drawing the chart is a table with its title and source', () => {
  const { chart } = parseChartBlock('title: Votes | share\nsource: Office\nparty,share\nA,40\nB,');
  const md = chartTableMarkdown(chart);
  assert.match(md, /\*\*Votes \\\| share\*\*/);
  assert.match(md, /\| A \| 40 \|/);
  assert.match(md, /\| B \| — \|/);
  assert.match(md, /Source: Office/);
});

test('split and fallback keep prose order; a broken block is left out for readers', () => {
  const body = `Intro.\n\n${CHART_TEMPLATE}\n\nMiddle.\n\n\`\`\`chart\nnot a chart\n\`\`\`\n\nEnd.`;
  const parts = splitChartBlocks(body);
  assert.deepEqual(parts.map((p) => p.kind), ['markdown', 'chart', 'markdown', 'chart', 'markdown']);
  assert.equal(parts[3].parsed.ok, false);
  const tables = chartsToTables(body);
  assert.match(tables, /^Intro\./);
  assert.match(tables, /\| 2025 \| 14 \|/);
  assert.doesNotMatch(tables, /not a chart/);
  assert.match(tables, /End\.$/);
});

test('chartBlock round-trips, and a proposed chart may only draw the writer\'s numbers', () => {
  const { chart } = parseChartBlock(inner(CHART_TEMPLATE));
  assert.deepEqual(parseChartBlock(inner(chartBlock(chart))).chart, chart);
  assert.deepEqual(chartValuesNotInText(chart, 'We had 10 in 2024, 14 in 2025 and 9 now.'), []);
  assert.deepEqual(chartValuesNotInText(chart, 'We had 10, then 1,400.'), [14, 9]);
});

test("bip-kit's line format draws the same chart", () => {
  const parsed = parseChartBlock('kind: line\ntitle: Weekly signups\nylabel: signups\nseries Organic: Jan=12, Feb=30\nseries Paid: Jan=4, Feb=9');
  assert.equal(parsed.ok, true);
  assert.equal(parsed.chart.unit, 'signups');
  assert.deepEqual(parsed.chart.series[1], { name: 'Paid', points: [['Jan', 4], ['Feb', 9]] });
  assert.equal(parseChartBlock('title: t\nseries A: Jan=x').ok, false);
});
