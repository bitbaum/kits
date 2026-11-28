import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assessSeries,
  checkIdentity,
  compareSources,
  runBenchmark,
  stateOf,
} from "../dist/index.js";

const series = (from, values) => values.map((value, i) => ({ period: from + i, value }));

test("holds the OECD's zero for Latvia's top income tax rate in 2025", () => {
  // OECD Tax Database, LVA.A..TS_PIT, read 2026-11-28: the rate in per cent.
  const found = assessSeries(
    series(2018, [31.4, 31.4, 31.4, 31.0, 31.155779, 31.155779, 31.155779, 0]),
    { fixedByLaw: true },
  );
  assert.equal(found.length, 1);
  assert.equal(found[0].period, 2025);
  assert.equal(found[0].check, "zero_in_nonzero_series");
  assert.equal(stateOf(found[0].likelihood), "held");
});

test("holds the World Bank's zeros for Venezuela's government consumption", () => {
  const found = assessSeries(series(1986, [0.11, 0.1, 0.09, 0.085, 0.0814, 0, 0, 0, 0.12, 0.13]));
  assert.deepEqual(
    found.map((f) => f.period),
    [1991, 1992, 1993],
  );
  assert.ok(found.every((f) => stateOf(f.likelihood) === "held"));
});

test("leaves real zeros alone", () => {
  // A budget balance crosses zero; a small country has years without a homicide; a small
  // share rounds to nothing; a tax wedge is zero every year.
  assert.deepEqual(
    assessSeries(series(2012, [-0.031, -0.026, -0.006, -0.003, 0, 0.004, 0.005])),
    [],
  );
  assert.deepEqual(assessSeries(series(2002, [1.4, 0, 1.0, 1.0, 0, 0.6, 0, 0.3, 0.6])), []);
  assert.deepEqual(assessSeries(series(2002, [0.006, 0.005, 0.004, 0.004, 0, 0.004, 0.006])), []);
  assert.deepEqual(assessSeries(series(2000, [0, 0, 0, 0, 0, 0, 0, 0])), []);
});

test("needs telling where nothing is an ordinary value", () => {
  // Dwellings built per 1,000 residents, five-year average, a commune of 86 people.
  const commune = series(2019, [10.99, 11.63, 9.2, 9.09, 9.3, 0]);
  assert.deepEqual(assessSeries(commune, { canBeZero: true }), []);
  assert.equal(assessSeries(commune).length, 1);
});

test("marks a spike that returns, without holding it", () => {
  // Capital transfers received, share of GDP: Iceland 2016 is real.
  const found = assessSeries(
    series(2011, [0.004, 0.005, 0.004, 0.005, 0.003, 0.155, 0.006, 0.004]),
  );
  assert.equal(found.length, 1);
  assert.equal(found[0].check, "isolated_spike");
  assert.equal(stateOf(found[0].likelihood), "flagged");
});

test("holds a lone figure of the opposite sign, not a balance in surplus once", () => {
  const found = assessSeries(series(2015, [41, 42, 41.5, 42, -41.8, 42.2, 42, 41.9]));
  assert.equal(found[0].check, "sign_break");
  assert.deepEqual(assessSeries(series(2015, [-3.1, -2.2, -0.8, 0.3, -0.9, -6.5, -4.1, -2.8])), []);
});

test("does not doubt a rate set by law for moving in a step", () => {
  assert.deepEqual(
    assessSeries(series(2015, [20, 20, 20, 20, 20, 20, 20, 22, 22]), { fixedByLaw: true }),
    [],
  );
});

test("finds the year the parts stop adding up", () => {
  const part = (values) => series(2020, values);
  const ok = checkIdentity(
    part([0.48, 0.5]),
    [part([0.2, 0.21]), part([0.181, 0.19]), part([0.1, 0.1])],
    {
      grain: 0.001,
    },
  );
  assert.deepEqual(ok, { compared: 2, gaps: [] });
  const bad = checkIdentity(
    part([0.48, 0.5]),
    [part([0.2, 0.021]), part([0.18, 0.19]), part([0.1, 0.1])],
    {
      grain: 0.001,
    },
  );
  assert.deepEqual(
    bad.gaps.map((g) => g.period),
    [2021],
  );
});

test("compares two publishers year by year", () => {
  const result = compareSources(
    series(2020, [0.33, 0.34, 0.5]),
    series(2020, [0.332, 0.341, 0.35]),
  );
  assert.equal(result.compared, 3);
  assert.equal(result.agreed, 2);
  assert.deepEqual(
    result.disagreements.map((d) => d.period),
    [2022],
  );
});

test("the benchmark is seeded, and steady series score clean", () => {
  const steady = Array.from({ length: 20 }, (_, n) => ({
    id: `s${n}`,
    observations: Array.from({ length: 15 }, (_, i) => ({
      period: 2010 + i,
      value: 30 + n + Math.sin(i + n) * 0.4,
    })),
  }));
  assert.deepEqual(runBenchmark(steady, { seed: 7 }), runBenchmark(steady, { seed: 7 }));
  const score = runBenchmark(steady);
  assert.deepEqual(score.clean, { figures: 300, held: 0, marked: 0 });
  assert.equal(score.planted.zero.held, score.planted.zero.planted);
});

test("does not compare a figure with neighbours years away", () => {
  // Spot price of uranium enrichment, USD per SWU (Substrata, from Centrus's filings): read for
  // 2009, for the 2018 low, then every quarter from 2024. The low is real.
  const swu = [
    [2009.25, 163],
    [2018.58, 34],
    [2024.17, 166],
    [2024.42, 176],
    [2024.67, 180],
    [2024.92, 195],
    [2025.17, 190],
    [2025.42, 190],
    [2025.67, 220],
    [2025.92, 200],
  ].map(([period, value]) => ({ period, value }));
  assert.deepEqual(assessSeries(swu), []);
});
